/**
 * Gateway Middleware Unit Tests
 *
 * Tests for the x402 v2 payment middleware, the X402Server protocol layer and
 * the pricing engine. The middleware runs for real against a fake facilitator
 * client, so the SDK builds the requirements and checks the payment match.
 */

import { describe, it, expect, beforeEach, vi, type Mock } from "vitest";
import type { Request, Response, NextFunction } from "express";
import type { FacilitatorClient } from "@x402/core/server";

vi.mock("../../src/gateway/helpers.js", () => ({
  getPriceForRoute: vi.fn(),
  checkRateLimit: vi.fn().mockResolvedValue({ allowed: true }),
  trackRequest: vi.fn().mockResolvedValue(undefined),
}));

import { x402Middleware } from "../../src/gateway/middleware.js";
import { X402Server, decodePaymentHeader, createTestFacilitator } from "../../src/gateway/x402-server.js";
import { getPriceForRoute, checkRateLimit } from "../../src/gateway/helpers.js";
import { PricingEngine, parsePrice, formatPrice, priceToX402Format } from "../../src/gateway/pricing-engine.js";
import type { X402Config } from "../../src/types/config.js";
import { WALLET, PAYER, REQUIREMENTS_1C, paymentHeader, paymentPayload } from "../helpers/x402.js";

// Helper to create mock request
function createMockRequest(overrides: Partial<Request> = {}): Request {
  return {
    headers: {},
    method: "GET",
    path: "/api/test",
    ...overrides,
  } as Request;
}

// Helper to create mock response
function createMockResponse(): Response & {
  status: Mock;
  json: Mock;
  setHeader: Mock;
} {
  const res = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
    setHeader: vi.fn().mockReturnThis(),
  };
  return res as any;
}

// Test config - matches X402Config schema from types/config.ts
const testConfig: X402Config = {
  name: "test-api",
  version: "1.0.0",
  type: "express-api",
  payment: {
    wallet: WALLET,
    network: "eip155:8453",
    token: "USDC",
    facilitator: "https://x402.org/facilitator",
  },
  pricing: {
    model: "per-call",
    default: "$0.01",
    routes: {
      "GET /api/free": "$0",
      "POST /api/expensive": "$1.00",
      "GET /api/data": "$0.001",
    },
  },
};

/** A facilitator client whose verify/settle answers each test controls. */
function fakeFacilitator() {
  const base = createTestFacilitator("eip155:8453");
  return {
    getSupported: vi.fn(base.getSupported),
    verify: vi.fn().mockResolvedValue({ isValid: true, payer: PAYER }),
    settle: vi.fn().mockResolvedValue({ success: true, transaction: "0xabc123", network: "eip155:8453", payer: PAYER }),
  } satisfies FacilitatorClient;
}

const paidRequest = (nonce = "0x01") =>
  createMockRequest({ headers: { "payment-signature": paymentHeader(nonce) } });

describe("x402 Gateway Middleware", () => {
  let mockNext: Mock;
  let facilitator: ReturnType<typeof fakeFacilitator>;
  let middleware: ReturnType<typeof x402Middleware>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockNext = vi.fn();
    facilitator = fakeFacilitator();
    const server = new X402Server({ network: "eip155:8453", payTo: WALLET, facilitator });
    middleware = x402Middleware({ config: testConfig, server });
    (getPriceForRoute as Mock).mockReturnValue({ price: "$0.01", route: "GET /api/test" });
  });

  describe("Payment Required (402) Responses", () => {
    it("returns 402 with v2 payment requirements when no payment header is provided", async () => {
      const res = createMockResponse();

      await middleware(createMockRequest(), res, mockNext);

      expect(res.status).toHaveBeenCalledWith(402);
      expect(res.setHeader).toHaveBeenCalledWith("PAYMENT-REQUIRED", expect.any(String));
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          x402Version: 2,
          code: "payment_required",
          accepts: [REQUIREMENTS_1C],
        }),
      );
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("passes through for free endpoints (no pricing)", async () => {
      const req = createMockRequest({ path: "/api/free" });
      const res = createMockResponse();
      (getPriceForRoute as Mock).mockReturnValue(null);

      await middleware(req, res, mockNext);

      expect(res.status).not.toHaveBeenCalled();
      expect(mockNext).toHaveBeenCalled();
      expect(facilitator.getSupported).not.toHaveBeenCalled();
    });

    it("prices each route on its own: $1.00 asks for 1000000 atomic USDC", async () => {
      (getPriceForRoute as Mock).mockReturnValue({ price: "$1.00", route: "POST /api/expensive" });
      const res = createMockResponse();

      await middleware(createMockRequest({ method: "POST", path: "/api/expensive" }), res, mockNext);

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ accepts: [expect.objectContaining({ amount: "1000000" })] }),
      );
    });
  });

  describe("Valid Payment Handling", () => {
    it("allows request with a valid payment", async () => {
      const res = createMockResponse();

      await middleware(paidRequest(), res, mockNext);

      expect(facilitator.verify).toHaveBeenCalledWith(
        expect.objectContaining({ x402Version: 2, accepted: REQUIREMENTS_1C }),
        REQUIREMENTS_1C,
      );
      expect(facilitator.settle).toHaveBeenCalled();
      expect(res.setHeader).toHaveBeenCalledWith("PAYMENT-RESPONSE", expect.any(String));
      expect(mockNext).toHaveBeenCalled();
    });

    it("attaches x402 payment info to request", async () => {
      const req = paidRequest();

      await middleware(req, createMockResponse(), mockNext);

      expect((req as any).x402).toMatchObject({
        payer: PAYER,
        amount: "$0.01",
        atomicAmount: "10000",
        network: "eip155:8453",
        txHash: "0xabc123",
      });
    });
  });

  describe("Invalid Payment Handling", () => {
    it("returns 402 when payment verification fails", async () => {
      facilitator.verify.mockResolvedValue({ isValid: false, invalidReason: "insufficient_funds" });
      const res = createMockResponse();

      await middleware(paidRequest(), res, mockNext);

      expect(res.status).toHaveBeenCalledWith(402);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ code: "payment_invalid", error: expect.stringContaining("insufficient_funds") }),
      );
      expect(facilitator.settle).not.toHaveBeenCalled();
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("returns 402 for a header that is not a v2 payment payload", async () => {
      const res = createMockResponse();
      const v1Shaped = Buffer.from(JSON.stringify({ x402Version: 1, scheme: "exact", payload: {} })).toString("base64");

      await middleware(createMockRequest({ headers: { "payment-signature": v1Shaped } }), res, mockNext);

      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ code: "invalid_payment_header" }));
      expect(facilitator.verify).not.toHaveBeenCalled();
    });

    it("calls onPaymentFailed callback on invalid payment", async () => {
      facilitator.verify.mockResolvedValue({ isValid: false, invalidReason: "invalid_signature" });
      const onPaymentFailed = vi.fn();
      const server = new X402Server({ network: "eip155:8453", payTo: WALLET, facilitator });

      await x402Middleware({ config: testConfig, server, onPaymentFailed })(paidRequest(), createMockResponse(), mockNext);

      expect(onPaymentFailed).toHaveBeenCalledWith(
        expect.objectContaining({ message: expect.stringContaining("invalid_signature") }),
        expect.anything(),
      );
    });
  });

  describe("Rate Limiting", () => {
    it("returns 429 when rate limit exceeded", async () => {
      (checkRateLimit as Mock).mockResolvedValueOnce({
        allowed: false,
        limit: 10,
        window: "1m",
        retryAfter: 30,
      });
      const res = createMockResponse();

      await middleware(paidRequest(), res, mockNext);

      expect(res.status).toHaveBeenCalledWith(429);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ error: "rate_limit_exceeded" }));
      expect(facilitator.settle).not.toHaveBeenCalled();
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  describe("Callback Handlers", () => {
    it("calls onPaymentVerified on successful payment", async () => {
      const onPaymentVerified = vi.fn();
      const server = new X402Server({ network: "eip155:8453", payTo: WALLET, facilitator });

      await x402Middleware({ config: testConfig, server, onPaymentVerified })(paidRequest(), createMockResponse(), mockNext);

      expect(onPaymentVerified).toHaveBeenCalledWith(
        expect.objectContaining({ valid: true, payer: PAYER, amount: "$0.01", txHash: "0xabc123" }),
      );
    });
  });
});

describe("Pricing Engine", () => {
  describe("Price Parsing", () => {
    it("parses dollar notation correctly", () => {
      expect(parsePrice("$0.01")).toEqual({ value: 0.01, currency: "USD" });
      expect(parsePrice("$1.50")).toEqual({ value: 1.5, currency: "USD" });
      expect(parsePrice("$0.001")).toEqual({ value: 0.001, currency: "USD" });
      expect(parsePrice("$100")).toEqual({ value: 100, currency: "USD" });
    });

    it("parses token notation correctly", () => {
      expect(parsePrice("0.001 USDC")).toEqual({ value: 0.001, currency: "USDC" });
      expect(parsePrice("1000000 wei")).toEqual({ value: 1000000, currency: "WEI" });
      expect(parsePrice("10 ETH")).toEqual({ value: 10, currency: "ETH" });
    });

    it("throws on invalid price format", () => {
      expect(() => parsePrice("invalid")).toThrow("Invalid price format");
      expect(() => parsePrice("")).toThrow("Invalid price format");
    });
  });

  describe("Price Formatting", () => {
    it("formats USD prices correctly", () => {
      expect(formatPrice(0.01, "USD")).toBe("$0.010000");
      expect(formatPrice(1.5, "USD")).toBe("$1.500000");
    });

    it("formats token prices correctly", () => {
      expect(formatPrice(1000, "USDC")).toBe("1000 USDC");
      expect(formatPrice(0.001, "ETH")).toBe("0.001 ETH");
    });
  });

  describe("x402 Format Conversion", () => {
    it("converts price to x402 format", () => {
      const result = priceToX402Format("$0.01", 6);
      expect(result.amount).toBe("10000"); // 0.01 * 10^6
    });

    it("handles zero price", () => {
      const result = priceToX402Format("$0", 6);
      expect(result.amount).toBe("0");
    });

    it("handles different decimal precisions", () => {
      const result18 = priceToX402Format("$0.01", 18);
      expect(result18.amount).toBe("10000000000000000"); // 0.01 * 10^18
    });
  });

  describe("PricingEngine Class", () => {
    let engine: PricingEngine;

    beforeEach(() => {
      engine = new PricingEngine({
        "GET /api/free": "$0",
        "POST /api/expensive": "$1.00",
        "GET /api/data": "$0.001",
      });
    });

    it("stores base pricing configuration", () => {
      // Engine is created successfully with pricing config
      expect(engine).toBeDefined();
    });

    it("tracks payment history", () => {
      const record = {
        id: "test-1",
        payer: "0x123",
        route: "GET /api/data",
        amount: "$0.001",
        asset: "USDC",
        network: "eip155:8453" as const,
        timestamp: new Date(),
        settled: true,
      };

      engine.recordPayment("0x123", record);
      const history = engine.getPayerHistory("0x123");

      expect(history).toHaveLength(1);
      expect(history[0].route).toBe("GET /api/data");
    });

    it("counts payer requests", () => {
      engine.recordPayment("0x123", { id: "t1", payer: "0x123", route: "GET /api/data", amount: "$0.001", asset: "USDC", network: "eip155:8453" as const, timestamp: new Date(), settled: true });
      engine.recordPayment("0x123", { id: "t2", payer: "0x123", route: "GET /api/data", amount: "$0.001", asset: "USDC", network: "eip155:8453" as const, timestamp: new Date(), settled: true });
      engine.recordPayment("0x123", { id: "t3", payer: "0x123", route: "POST /api/expensive", amount: "$1.00", asset: "USDC", network: "eip155:8453" as const, timestamp: new Date(), settled: true });

      expect(engine.getPayerRequestCount("0x123")).toBe(3);
      expect(engine.getPayerRequestCount("0x123", "GET /api/data")).toBe(2);
      expect(engine.getPayerRequestCount("0x456")).toBe(0);
    });

    it("updates load factor within bounds", () => {
      engine.updateLoad(0.5);
      engine.updateLoad(-0.5); // Should clamp to 0
      engine.updateLoad(1.5); // Should clamp to 1
      // No errors thrown, bounds are enforced internally
    });

    it("sets and retrieves dynamic pricing", () => {
      const dynamicConfig = {
        basePrice: "$0.001",
        loadMultiplier: 1.5,
        tiers: [
          { minRequests: 100, price: "$0.0008" },
          { minRequests: 1000, price: "$0.0005" },
        ],
      };

      engine.setDynamicPricing("GET /api/data", dynamicConfig);
      const retrieved = engine.getDynamicPricing("GET /api/data");

      expect(retrieved).toEqual(dynamicConfig);
    });

    it("returns undefined for non-existent dynamic pricing", () => {
      expect(engine.getDynamicPricing("GET /api/unknown")).toBeUndefined();
    });
  });
});

describe("X402Server", () => {
  it("rejects networks it cannot take payments on", () => {
    expect(() => new X402Server({ network: "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp", payTo: WALLET })).toThrow(
      /not supported/,
    );
  });

  it("fails clearly for an EVM network without a default stablecoin", async () => {
    const server = new X402Server({ network: "eip155:56", payTo: WALLET, testMode: true });
    await expect(server.requirements("$0.01")).rejects.toThrow(/default asset/);
  });

  it("builds exact-scheme requirements with atomic amounts and the token's EIP-712 domain", async () => {
    const server = new X402Server({ network: "eip155:8453", payTo: WALLET, testMode: true });
    expect(await server.requirements("$0.01")).toEqual([REQUIREMENTS_1C]);
    expect(await server.requirements("0.01")).toEqual([REQUIREMENTS_1C]);
  });

  it("verifies and settles anything well-formed in test mode, without a facilitator", async () => {
    const server = new X402Server({ network: "eip155:8453", payTo: WALLET, testMode: true });
    const [requirements] = await server.requirements("$0.01");
    const payload = paymentPayload("0x01", requirements);

    expect(await server.verify(payload, requirements)).toMatchObject({ kind: "valid", payer: PAYER });
    const settled = await server.settle(payload, requirements);
    expect(settled.kind).toBe("settled");
  });

  it("retries facilitator start-up after a failure instead of failing forever", async () => {
    const facilitator = fakeFacilitator();
    facilitator.getSupported.mockRejectedValueOnce(new Error("down"));
    const server = new X402Server({ network: "eip155:8453", payTo: WALLET, facilitator });

    await expect(server.requirements("$0.01")).rejects.toThrow();
    await expect(server.requirements("$0.01")).resolves.toEqual([REQUIREMENTS_1C]);
  });

  it("decodes only v2 PAYMENT-SIGNATURE payloads", () => {
    expect(decodePaymentHeader(paymentHeader("0x02")).accepted).toEqual(REQUIREMENTS_1C);
    expect(() => decodePaymentHeader("not base64 json")).toThrow();
    expect(() =>
      decodePaymentHeader(Buffer.from(JSON.stringify({ x402Version: 1, payload: {} })).toString("base64")),
    ).toThrow();
  });
});
