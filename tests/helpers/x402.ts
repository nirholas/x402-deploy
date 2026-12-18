/**
 * x402 v2 fixtures shared by the gateway tests: the requirements the gateway
 * builds for $0.01 on Base, PAYMENT-SIGNATURE headers that answer them, and
 * replies in the shape a facilitator gives to /supported, /verify and /settle.
 */

import { encodePaymentSignatureHeader, decodePaymentRequiredHeader } from "@x402/core/http";
import type { PaymentPayload, PaymentRequirements, PaymentRequired } from "@x402/core/types";

export const WALLET = "0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb1";
export const PAYER = "0x1111111111111111111111111111111111111111";
export const USDC_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
export const NETWORK = "eip155:8453";

/** What the gateway asks for a $0.01 route on Base, per the x402 v2 exact EVM scheme. */
export const REQUIREMENTS_1C: PaymentRequirements = {
  scheme: "exact",
  network: NETWORK,
  amount: "10000",
  asset: USDC_BASE,
  payTo: WALLET,
  maxTimeoutSeconds: 60,
  extra: { name: "USD Coin", version: "2" },
};

/** A v2 PaymentPayload answering `accepted` with an EIP-3009 authorization. */
export function paymentPayload(
  nonce: string,
  accepted: PaymentRequirements = REQUIREMENTS_1C,
  from = PAYER,
): PaymentPayload {
  return {
    x402Version: 2,
    accepted,
    payload: {
      signature: "0xsig",
      authorization: {
        from,
        to: accepted.payTo,
        value: accepted.amount,
        validAfter: "0",
        validBefore: "99999999999",
        nonce,
      },
    },
  };
}

/** base64 PAYMENT-SIGNATURE header for `paymentPayload(nonce, accepted)`. */
export function paymentHeader(nonce: string, accepted: PaymentRequirements = REQUIREMENTS_1C): string {
  return encodePaymentSignatureHeader(paymentPayload(nonce, accepted));
}

export function decodePaymentRequired(header: string | null | undefined): PaymentRequired {
  if (!header) throw new Error("no PAYMENT-REQUIRED header");
  return decodePaymentRequiredHeader(header);
}

export function jsonReply(body: unknown, status = 200): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }),
  );
}

/** A facilitator /supported reply for the exact scheme on `network`. */
export function supportedReply(network = NETWORK): Promise<Response> {
  return jsonReply({ kinds: [{ x402Version: 2, scheme: "exact", network }], extensions: [], signers: {} });
}

export const verifyOk = () => jsonReply({ isValid: true, payer: PAYER });
export const settleOk = (transaction = "0xtx") =>
  jsonReply({ success: true, transaction, network: NETWORK, payer: PAYER });
