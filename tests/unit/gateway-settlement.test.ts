/**
 * Gateway settlement and wire-format tests (x402 v2).
 *
 * These run the real middleware and Coinbase's HTTP facilitator client against
 * a stubbed facilitator (global fetch) to prove that the 402 carries a v2
 * PAYMENT-REQUIRED header, that the facilitator is sent the standard v2
 * /verify and /settle bodies, that a paid resource is only released after
 * /settle succeeds, and that a payment authorization cannot buy a second
 * request.
 */

import { describe, it, expect, beforeEach, afterEach, vi, type Mock } from "vitest";
import type { Request, Response, NextFunction } from "express";
import { decodePaymentResponseHeader } from "@x402/core/http";

vi.mock("../../src/gateway/helpers.js", () => ({
  getPriceForRoute: vi.fn().mockReturnValue({ price: "$0.01", route: "GET /api/test" }),
  checkRateLimit: vi.fn().mockResolvedValue({ allowed: true }),
  trackRequest: vi.fn().mockResolvedValue(undefined),
}));

import { x402Middleware } from "../../src/gateway/middleware.js";
import type { X402Config } from "../../src/types/config.js";
import {
  WALLET,
  PAYER,
  REQUIREMENTS_1C,
  paymentHeader,
  decodePaymentRequired,
  jsonReply as reply,
  supportedReply,
} from "../helpers/x402.js";

const FACILITATOR = "https://facilitator.example.test";

const config = {
  name: "test-api",
  version: "1.0.0",
  type: "express-api",
  payment: { wallet: WALLET, network: "eip155:8453", token: "USDC", facilitator: FACILITATOR },
  pricing: { default: "$0.01" },
} as unknown as X402Config;

function req(headers: Record<string, string> = {}): Request {
  return {
    headers: { host: "api.example.test", ...headers },
    method: "GET",
    path: "/api/test",
    originalUrl: "/api/test?q=1",
    protocol: "https",
  } as unknown as Request;
}
const paid = (nonce: string) => req({ "payment-signature": paymentHeader(nonce) });

type MockRes = Response & { status: Mock; json: Mock; setHeader: Mock; header(name: string): string | undefined };
function res(): MockRes {
  const headers = new Map<string, string>();
  const r = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
    setHeader: vi.fn((name: string, value: string) => {
      headers.set(name.toLowerCase(), String(value));
      return r;
    }),
    getHeader: (name: string) => headers.get(name.toLowerCase()),
    header: (name: string) => headers.get(name.toLowerCase()),
  };
  return r as unknown as MockRes;
}

/** Route facilitator calls to handlers; /supported is always answered. */
function facilitator(handlers: { verify?: () => Promise<globalThis.Response>; settle?: () => Promise<globalThis.Response> }) {
  return (url: string) => {
    if (url.endsWith("/supported")) return supportedReply();
    if (url.endsWith("/verify")) return (handlers.verify ?? (() => reply({ isValid: true, payer: PAYER })))();
    if (url.endsWith("/settle")) {
      return (handlers.settle ?? (() => reply({ success: true, transaction: "0xtx", network: "eip155:8453", payer: PAYER })))();
    }
    throw new Error(`unexpected facilitator call ${url}`);
  };
}

describe("x402 gateway settlement", () => {
  let fetchMock: Mock;
  let next: Mock;
  const calls = (path: string) => fetchMock.mock.calls.filter(([u]) => String(u).endsWith(path));

  beforeEach(() => {
    fetchMock = vi.fn(facilitator({}));
    vi.stubGlobal("fetch", fetchMock);
    next = vi.fn();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("answers an unpaid request with 402 and a v2 PAYMENT-REQUIRED header", async () => {
    const response = res();
    await x402Middleware({ config })(req(), response, next as NextFunction);

    expect(next).not.toHaveBeenCalled();
    expect(response.status).toHaveBeenCalledWith(402);
    const required = decodePaymentRequired(response.header("PAYMENT-REQUIRED"));
    expect(required.x402Version).toBe(2);
    expect(required.resource).toMatchObject({ url: "https://api.example.test/api/test?q=1" });
    expect(required.accepts).toEqual([REQUIREMENTS_1C]);
    expect(response.json).toHaveBeenCalledWith(expect.objectContaining({ x402Version: 2, code: "payment_required" }));
    expect(response.header("Access-Control-Expose-Headers")).toContain("PAYMENT-REQUIRED");
  });

  it("tells a v1 client (X-PAYMENT) that this server speaks v2, without calling the facilitator to verify", async () => {
    const response = res();
    await x402Middleware({ config })(req({ "x-payment": "e30=" }), response, next as NextFunction);

    expect(response.status).toHaveBeenCalledWith(402);
    expect(response.json).toHaveBeenCalledWith(expect.objectContaining({ code: "unsupported_x402_version" }));
    expect(decodePaymentRequired(response.header("PAYMENT-REQUIRED")).error).toContain("PAYMENT-SIGNATURE");
    expect(calls("/verify")).toHaveLength(0);
  });

  it("rejects a payment for less than the route's price before verifying", async () => {
    const response = res();
    const cheap = { ...REQUIREMENTS_1C, amount: "1" };
    await x402Middleware({ config })(req({ "payment-signature": paymentHeader("0x09", cheap) }), response, next as NextFunction);

    expect(next).not.toHaveBeenCalled();
    expect(response.json).toHaveBeenCalledWith(expect.objectContaining({ code: "payment_mismatch" }));
    expect(calls("/verify")).toHaveLength(0);
  });

  it("sends the facilitator the standard v2 verify and settle bodies", async () => {
    await x402Middleware({ config })(paid("0xaa"), res(), next as NextFunction);

    for (const path of ["/verify", "/settle"]) {
      const body = JSON.parse(calls(path)[0][1].body);
      expect(body.x402Version).toBe(2);
      expect(body.paymentPayload.x402Version).toBe(2);
      expect(body.paymentPayload.accepted).toEqual(REQUIREMENTS_1C);
      expect(body.paymentPayload.payload.authorization.nonce).toBe("0xaa");
      expect(body.paymentRequirements).toEqual(REQUIREMENTS_1C);
    }
  });

  it("settles after verifying, only then releases the resource, and returns PAYMENT-RESPONSE", async () => {
    const order: string[] = [];
    fetchMock.mockImplementation((url: string) => {
      order.push(String(url).replace(FACILITATOR, ""));
      return facilitator({})(String(url));
    });
    next.mockImplementation(() => order.push("next"));

    const response = res();
    await x402Middleware({ config })(paid("0xbb"), response, next as NextFunction);

    expect(order).toEqual(["/supported", "/verify", "/settle", "next"]);
    const settlement = decodePaymentResponseHeader(response.header("PAYMENT-RESPONSE")!);
    expect(settlement).toMatchObject({ success: true, transaction: "0xtx", network: "eip155:8453", payer: PAYER });
  });

  it("does not release the resource when settlement fails", async () => {
    fetchMock.mockImplementation(
      facilitator({ settle: () => reply({ success: false, errorReason: "insufficient_funds", transaction: "", network: "eip155:8453" }, 400) }),
    );

    const response = res();
    await x402Middleware({ config })(paid("0xcc"), response, next as NextFunction);

    expect(next).not.toHaveBeenCalled();
    expect(response.status).toHaveBeenCalledWith(402);
    expect(response.json).toHaveBeenCalledWith(expect.objectContaining({ code: "payment_settlement_failed" }));
    expect(decodePaymentRequired(response.header("PAYMENT-REQUIRED")).error).toContain("insufficient_funds");
  });

  it("does not release the resource when the facilitator rejects the payment", async () => {
    fetchMock.mockImplementation(
      facilitator({ verify: () => reply({ isValid: false, invalidReason: "invalid_exact_evm_payload_signature" }) }),
    );

    const response = res();
    await x402Middleware({ config })(paid("0xc1"), response, next as NextFunction);

    expect(next).not.toHaveBeenCalled();
    expect(response.json).toHaveBeenCalledWith(expect.objectContaining({ code: "payment_invalid" }));
    expect(calls("/settle")).toHaveLength(0);
  });

  it("rejects a replay of an authorization that already bought a request", async () => {
    const middleware = x402Middleware({ config });
    await middleware(paid("0xdd"), res(), next as NextFunction);
    expect(next).toHaveBeenCalledTimes(1);

    const replay = res();
    await middleware(paid("0xdd"), replay, next as NextFunction);

    expect(next).toHaveBeenCalledTimes(1);
    expect(replay.status).toHaveBeenCalledWith(402);
    expect(replay.json).toHaveBeenCalledWith(expect.objectContaining({ code: "payment_already_used" }));
    expect(calls("/settle")).toHaveLength(1);
  });

  it("lets the client retry the same authorization after a failed settlement", async () => {
    let settleAttempts = 0;
    fetchMock.mockImplementation(
      facilitator({
        settle: () => {
          settleAttempts += 1;
          return settleAttempts === 1
            ? reply({ success: false, errorReason: "rpc_timeout", transaction: "", network: "eip155:8453" }, 502)
            : reply({ success: true, transaction: "0xtx", network: "eip155:8453" });
        },
      }),
    );

    const middleware = x402Middleware({ config });
    await middleware(paid("0xee"), res(), next as NextFunction);
    expect(next).not.toHaveBeenCalled();

    await middleware(paid("0xee"), res(), next as NextFunction);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it("answers 502 when the facilitator cannot be reached to verify", async () => {
    fetchMock.mockImplementation(
      facilitator({ verify: () => Promise.reject(new TypeError("fetch failed")) }),
    );

    const response = res();
    await x402Middleware({ config })(paid("0xef"), response, next as NextFunction);

    expect(next).not.toHaveBeenCalled();
    expect(response.status).toHaveBeenCalledWith(502);
    expect(response.json).toHaveBeenCalledWith(expect.objectContaining({ error: "facilitator_unavailable" }));
  });
});
