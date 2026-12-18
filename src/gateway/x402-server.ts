/**
 * x402 v2 protocol layer for the gateway, built on Coinbase's official
 * packages (@x402/core and @x402/evm).
 *
 * The SDK owns the wire format: building PaymentRequirements (price to atomic
 * units, the asset address and the token's EIP-712 domain), the base64
 * PAYMENT-REQUIRED / PAYMENT-SIGNATURE / PAYMENT-RESPONSE headers, and the
 * facilitator /verify, /settle and /supported calls. This module adds what the
 * gateway needs around it: lazy start-up, an offline facilitator for test mode,
 * and a clear split between a definite payment failure and an unknown outcome.
 */

import {
  x402ResourceServer,
  HTTPFacilitatorClient,
  type FacilitatorClient,
} from "@x402/core/server";
import {
  decodePaymentSignatureHeader,
  encodePaymentRequiredHeader,
  encodePaymentResponseHeader,
} from "@x402/core/http";
import { SettleError, VerifyError } from "@x402/core/types";
import type {
  Network as X402Network,
  PaymentPayload,
  PaymentRequired,
  PaymentRequirements,
  ResourceInfo,
  SettleResponse,
  VerifyResponse,
} from "@x402/core/types";
import { ExactEvmScheme } from "@x402/evm/exact/server";

export type {
  PaymentPayload,
  PaymentRequired,
  PaymentRequirements,
  ResourceInfo,
  SettleResponse,
  VerifyResponse,
};

/** The facilitator used when the config names none: the x402 SDK default. */
export const DEFAULT_FACILITATOR_URL = "https://x402.org/facilitator";

/** v2 HTTP transport headers (specs/transports-v2/http.md). */
export const PAYMENT_SIGNATURE_HEADER = "PAYMENT-SIGNATURE";
export const PAYMENT_REQUIRED_HEADER = "PAYMENT-REQUIRED";
export const PAYMENT_RESPONSE_HEADER = "PAYMENT-RESPONSE";
/** v1 request header. Only used to tell a v1 client what this server speaks. */
export const LEGACY_PAYMENT_HEADER = "X-PAYMENT";

/** Headers a browser client must be allowed to read on a cross-origin reply. */
export const EXPOSED_PAYMENT_HEADERS = [PAYMENT_REQUIRED_HEADER, PAYMENT_RESPONSE_HEADER];

export interface X402ServerOptions {
  /** CAIP-2 network the seller is paid on, e.g. "eip155:8453". */
  network: string;
  /** Address that receives payments. */
  payTo: string;
  /** Facilitator base URL. Defaults to DEFAULT_FACILITATOR_URL. */
  facilitatorUrl?: string;
  /**
   * Accept any well-formed payment without contacting a facilitator or a
   * chain. For local development and tests only: nothing is ever charged.
   */
  testMode?: boolean;
  /** Use this facilitator client instead of an HTTP one (tests, custom auth). */
  facilitator?: FacilitatorClient;
  /** Seconds a signed payment stays valid. Default 60. */
  maxTimeoutSeconds?: number;
}

export type VerifyOutcome =
  | { kind: "valid"; payer?: string; response: VerifyResponse }
  | { kind: "invalid"; reason: string; payer?: string }
  /** The facilitator could not be reached or gave no usable answer. */
  | { kind: "unavailable"; error: string };

export type SettleOutcome =
  | { kind: "settled"; response: SettleResponse }
  /** The facilitator answered and the payment did not settle. */
  | { kind: "failed"; reason: string; response?: SettleResponse }
  /** No definitive answer: funds may or may not have moved. */
  | { kind: "unknown"; error: string };

/**
 * True for CAIP-2 networks this gateway can take payments on: EVM chains with
 * a default stablecoin in @x402/evm.
 */
export function isSupportedNetwork(network: string): boolean {
  return network.startsWith("eip155:");
}

export class X402Server {
  readonly network: X402Network;
  readonly payTo: string;
  readonly facilitatorUrl: string;
  readonly testMode: boolean;
  private readonly maxTimeoutSeconds: number;
  private readonly server: x402ResourceServer;
  private ready?: Promise<void>;

  constructor(options: X402ServerOptions) {
    if (!isSupportedNetwork(options.network)) {
      throw new Error(
        `x402: network ${options.network} is not supported yet. Use an EVM network (eip155:*) such as eip155:8453 (Base).`,
      );
    }
    this.network = options.network as X402Network;
    this.payTo = options.payTo;
    this.facilitatorUrl = options.facilitatorUrl || DEFAULT_FACILITATOR_URL;
    this.testMode = options.testMode === true;
    this.maxTimeoutSeconds = options.maxTimeoutSeconds ?? 60;

    const facilitator =
      options.facilitator ??
      (this.testMode
        ? createTestFacilitator(this.network)
        : new HTTPFacilitatorClient({ url: this.facilitatorUrl }));

    this.server = new x402ResourceServer(facilitator);
    this.server.register(this.network, new ExactEvmScheme());
  }

  /**
   * Fetch the facilitator's supported kinds once. A failed attempt is
   * forgotten, so the next request tries again instead of failing forever.
   */
  initialize(): Promise<void> {
    if (!this.ready) {
      this.ready = this.server.initialize().catch((error: unknown) => {
        this.ready = undefined;
        throw error;
      });
    }
    return this.ready;
  }

  /** Payment requirements for one charge at `price` ("$0.01", "0.01" or a number). */
  async requirements(price: string | number): Promise<PaymentRequirements[]> {
    await this.initialize();
    return this.server.buildPaymentRequirements({
      scheme: "exact",
      network: this.network,
      payTo: this.payTo,
      price,
      maxTimeoutSeconds: this.maxTimeoutSeconds,
    });
  }

  /** The v2 PaymentRequired object for a 402 reply. */
  paymentRequired(
    requirements: PaymentRequirements[],
    resource: ResourceInfo,
    error?: string,
  ): Promise<PaymentRequired> {
    return this.server.createPaymentRequiredResponse(requirements, resource, error);
  }

  /** The requirement among `requirements` that the client chose to pay. */
  match(requirements: PaymentRequirements[], payload: PaymentPayload): PaymentRequirements | undefined {
    return this.server.findMatchingRequirements(requirements, payload);
  }

  async verify(payload: PaymentPayload, requirements: PaymentRequirements): Promise<VerifyOutcome> {
    try {
      const response = await this.server.verifyPayment(payload, requirements);
      if (response.isValid) return { kind: "valid", payer: response.payer, response };
      return { kind: "invalid", reason: describe(response.invalidReason, response.invalidMessage), payer: response.payer };
    } catch (error) {
      if (error instanceof VerifyError) {
        return { kind: "invalid", reason: describe(error.invalidReason, error.invalidMessage) };
      }
      return { kind: "unavailable", error: errorMessage(error) };
    }
  }

  async settle(payload: PaymentPayload, requirements: PaymentRequirements): Promise<SettleOutcome> {
    try {
      const response = await this.server.settlePayment(payload, requirements);
      if (response.success) return { kind: "settled", response };
      return { kind: "failed", reason: describe(response.errorReason, response.errorMessage), response };
    } catch (error) {
      if (error instanceof SettleError) {
        return { kind: "failed", reason: describe(error.errorReason, error.errorMessage) };
      }
      return { kind: "unknown", error: errorMessage(error) };
    }
  }
}

/** Decode a PAYMENT-SIGNATURE header. Throws on anything that is not a v2 payload. */
export function decodePaymentHeader(header: string): PaymentPayload {
  const payload = decodePaymentSignatureHeader(header);
  if (payload?.x402Version !== 2 || typeof payload.accepted !== "object" || payload.accepted === null) {
    throw new Error("PAYMENT-SIGNATURE is not an x402 v2 payment payload");
  }
  return payload;
}

export const encodePaymentRequired = encodePaymentRequiredHeader;
export const encodePaymentResponse = encodePaymentResponseHeader;

/**
 * Offline facilitator for test mode: every well-formed payment verifies and
 * "settles" with a fake transaction hash. No chain or network is touched.
 */
export function createTestFacilitator(network: X402Network): FacilitatorClient {
  const payerOf = (payload: PaymentPayload) => {
    const auth = (payload.payload as { authorization?: { from?: unknown } } | undefined)?.authorization;
    return typeof auth?.from === "string" ? auth.from : "0xTestPayer";
  };
  return {
    async getSupported() {
      return { kinds: [{ x402Version: 2, scheme: "exact", network }], extensions: [], signers: {} };
    },
    async verify(payload) {
      return { isValid: true, payer: payerOf(payload) };
    },
    async settle(payload, requirements) {
      return {
        success: true,
        payer: payerOf(payload),
        transaction: `0xtest_${Date.now().toString(16)}`,
        network: requirements.network,
        amount: requirements.amount,
      };
    },
  };
}

function describe(reason?: string, message?: string): string {
  if (reason && message) return `${reason}: ${message}`;
  return reason || message || "unknown reason";
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
