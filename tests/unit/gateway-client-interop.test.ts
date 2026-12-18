/**
 * Interop test: Coinbase's own x402 v2 client (@x402/fetch with the exact EVM
 * scheme) pays this gateway.
 *
 * The client reads the gateway's 402, signs an EIP-3009 authorization with a
 * fresh key, and retries with PAYMENT-SIGNATURE. The stub facilitator checks
 * that signature with viem against the token's EIP-712 domain, so the test
 * fails if the gateway asks for anything a standard client cannot sign
 * correctly (wrong amount units, asset, domain name/version or payTo).
 */

import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import express from "express";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { verifyTypedData, getAddress } from "viem";
import { wrapFetchWithPayment, x402Client, decodePaymentResponseHeader } from "@x402/fetch";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { toClientEvmSigner } from "@x402/evm";
import type { FacilitatorClient } from "@x402/core/server";
import type { PaymentPayload, PaymentRequirements } from "@x402/core/types";

vi.mock("../../src/gateway/helpers.js", () => ({
  getPriceForRoute: vi.fn((route: string) => (route === "GET /api/weather" ? { price: "$0.01", route } : null)),
  checkRateLimit: vi.fn().mockResolvedValue({ allowed: true }),
  trackRequest: vi.fn().mockResolvedValue(undefined),
}));

import { x402Middleware } from "../../src/gateway/middleware.js";
import { X402Server, createTestFacilitator } from "../../src/gateway/x402-server.js";
import type { X402Config } from "../../src/types/config.js";
import { WALLET } from "../helpers/x402.js";

const NETWORK = "eip155:8453";

const transferWithAuthorization = {
  TransferWithAuthorization: [
    { name: "from", type: "address" },
    { name: "to", type: "address" },
    { name: "value", type: "uint256" },
    { name: "validAfter", type: "uint256" },
    { name: "validBefore", type: "uint256" },
    { name: "nonce", type: "bytes32" },
  ],
} as const;

/** Verifies the EIP-3009 signature offline; settles without a chain. */
function signatureCheckingFacilitator(): FacilitatorClient & { verified: number } {
  const base = createTestFacilitator(NETWORK);
  const facilitator = {
    verified: 0,
    getSupported: base.getSupported,
    async verify(payload: PaymentPayload, requirements: PaymentRequirements) {
      const { authorization, signature } = payload.payload as {
        authorization: { from: string; to: string; value: string; validAfter: string; validBefore: string; nonce: `0x${string}` };
        signature: `0x${string}`;
      };
      const valid = await verifyTypedData({
        address: getAddress(authorization.from),
        domain: {
          name: String(requirements.extra.name),
          version: String(requirements.extra.version),
          chainId: Number(requirements.network.split(":")[1]),
          verifyingContract: getAddress(requirements.asset),
        },
        types: transferWithAuthorization,
        primaryType: "TransferWithAuthorization",
        message: {
          from: getAddress(authorization.from),
          to: getAddress(authorization.to),
          value: BigInt(authorization.value),
          validAfter: BigInt(authorization.validAfter),
          validBefore: BigInt(authorization.validBefore),
          nonce: authorization.nonce,
        },
        signature,
      });
      const pays =
        valid &&
        getAddress(authorization.to) === getAddress(requirements.payTo) &&
        BigInt(authorization.value) >= BigInt(requirements.amount);
      if (pays) facilitator.verified += 1;
      return pays
        ? { isValid: true, payer: authorization.from }
        : { isValid: false, invalidReason: "invalid_exact_evm_payload_signature" };
    },
    async settle(payload: PaymentPayload, requirements: PaymentRequirements) {
      const { authorization } = payload.payload as { authorization: { from: string } };
      return { success: true, transaction: "0x" + "ab".repeat(32), network: requirements.network, payer: authorization.from };
    },
  };
  return facilitator;
}

describe("Coinbase x402 v2 client against the gateway", () => {
  let server: Server;
  let base: string;
  let facilitator: ReturnType<typeof signatureCheckingFacilitator>;

  beforeAll(async () => {
    facilitator = signatureCheckingFacilitator();
    const config = {
      name: "weather",
      version: "1.0.0",
      type: "express-api",
      payment: { wallet: WALLET, network: NETWORK, token: "USDC" },
      pricing: { default: "$0.01" },
    } as unknown as X402Config;

    const app = express();
    app.use(
      x402Middleware({
        config,
        server: new X402Server({ network: NETWORK, payTo: WALLET, facilitator }),
      }),
    );
    app.get("/api/weather", (_req, res) => res.json({ forecast: "sunny" }));
    server = app.listen(0);
    await new Promise<void>((r) => server.once("listening", () => r()));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await new Promise<void>((r) => server.close(() => r()));
  });

  it("reads the 402, signs a payment the facilitator accepts, and gets the resource", async () => {
    const account = privateKeyToAccount(generatePrivateKey());
    const client = new x402Client().register(NETWORK, new ExactEvmScheme(toClientEvmSigner(account)));
    const payingFetch = wrapFetchWithPayment(fetch, client);

    const response = await payingFetch(`${base}/api/weather`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ forecast: "sunny" });
    expect(facilitator.verified).toBe(1);
    const settlement = decodePaymentResponseHeader(response.headers.get("PAYMENT-RESPONSE")!);
    expect(settlement).toMatchObject({ success: true, network: NETWORK });
    expect(getAddress(settlement.payer!)).toBe(account.address);
  });

  it("a plain request without the client still gets a 402 the client format describes", async () => {
    const response = await fetch(`${base}/api/weather`);
    expect(response.status).toBe(402);
    expect(response.headers.get("PAYMENT-REQUIRED")).toBeTruthy();
  });
});
