import type { Request, Response, NextFunction } from "express";
import type { PaymentVerification } from "./payment-verifier.js";
import { paymentKey, headerDigest, PaymentLedger } from "./settlement.js";
import type { CachedPaidResponse } from "./settlement.js";
import { getPriceForRoute, checkRateLimit, trackRequest } from "./helpers.js";
import type { PricingMatch } from "./helpers.js";
import {
  X402Server,
  decodePaymentHeader,
  encodePaymentRequired,
  encodePaymentResponse,
  EXPOSED_PAYMENT_HEADERS,
  LEGACY_PAYMENT_HEADER,
  PAYMENT_REQUIRED_HEADER,
  PAYMENT_RESPONSE_HEADER,
  PAYMENT_SIGNATURE_HEADER,
} from "./x402-server.js";
import type { PaymentPayload, PaymentRequirements, SettleResponse } from "./x402-server.js";
import type { X402Config } from "../types/config.js";

export interface X402MiddlewareOptions {
  config: X402Config;
  facilitatorUrl?: string;
  testMode?: boolean;
  onPaymentVerified?: (payment: PaymentVerification) => void;
  onPaymentFailed?: (error: Error, req: Request) => void;
  /**
   * Ledger of spent payment authorizations. Defaults to a fresh per-middleware
   * ledger; pass one to share it between middleware instances.
   */
  ledger?: PaymentLedger;
  /** Use this x402 server instead of building one from the config (tests, custom facilitators). */
  server?: X402Server;
}

/** x402 v2 HTTP headers (base64-encoded JSON). */
export interface X402Headers {
  "payment-signature": string;
  "payment-required"?: string;
  "payment-response"?: string;
}

/**
 * x402 v2 payment middleware for Express.
 *
 * An unpaid request to a priced route gets 402 with a PAYMENT-REQUIRED header.
 * A request carrying PAYMENT-SIGNATURE is verified and then settled through
 * the facilitator before the route runs, and the reply carries a
 * PAYMENT-RESPONSE header with the settlement result. Each payment
 * authorization buys exactly one execution of one route; a retry of the same
 * payment is answered with the original result.
 */
export function x402Middleware(options: X402MiddlewareOptions) {
  const { config, testMode, onPaymentVerified, onPaymentFailed } = options;
  const ledger = options.ledger ?? new PaymentLedger();
  const server =
    options.server ??
    new X402Server({
      network: config.payment.network,
      payTo: config.payment.wallet,
      facilitatorUrl: options.facilitatorUrl || config.payment.facilitator,
      testMode,
    });

  return async (req: Request, res: Response, next: NextFunction) => {
    const startTime = Date.now();
    const route = `${req.method} ${req.path}`;

    try {
      // Step 1: Get pricing for this route
      const pricing = getPriceForRoute(route, config);

      // If no pricing configured, pass through (free endpoint)
      if (!pricing) {
        return next();
      }

      exposePaymentHeaders(res);
      const requirements = await server.requirements(pricing.price);
      const paymentRequired = (code: PaymentErrorCode, error?: string) =>
        sendPaymentRequired(res, server, requirements, resourceInfo(req, pricing), code, error);

      // Step 2: Read the PAYMENT-SIGNATURE header
      const paymentHeader = readHeader(req, PAYMENT_SIGNATURE_HEADER);
      if (!paymentHeader) {
        if (readHeader(req, LEGACY_PAYMENT_HEADER)) {
          return paymentRequired(
            "unsupported_x402_version",
            "This server speaks x402 v2: send the payment in the PAYMENT-SIGNATURE header.",
          );
        }
        return paymentRequired("payment_required");
      }

      let payment: PaymentPayload;
      try {
        payment = decodePaymentHeader(paymentHeader);
      } catch (error) {
        return paymentRequired("invalid_payment_header", `Invalid PAYMENT-SIGNATURE header: ${(error as Error).message}`);
      }

      // A retry of a payment that already bought this route gets the original
      // result before re-verifying: once settled, the facilitator may (rightly)
      // reject the spent authorization.
      const claimKey = paymentKey(paymentHeader);
      const digest = headerDigest(paymentHeader);
      if (!testMode) {
        const known = ledger.lookup(claimKey, route, digest);
        if (known?.kind === "replay") return replayPaidResponse(res, known.response);
        if (known?.kind === "in_progress") return sendInProgress(res);
      }

      const accepted = server.match(requirements, payment);
      if (!accepted) {
        onPaymentFailed?.(new Error("Payment does not match any accepted requirement"), req);
        return paymentRequired("payment_mismatch", "The payment does not match any of this route's payment requirements.");
      }

      // Step 3: Verify the payment with the facilitator
      const verification = await server.verify(payment, accepted);
      if (verification.kind === "unavailable") {
        onPaymentFailed?.(new Error(verification.error), req);
        return res.status(502).json({
          error: "facilitator_unavailable",
          message: `The payment facilitator could not verify the payment: ${verification.error}`,
          retryable: true,
        });
      }
      if (verification.kind === "invalid") {
        onPaymentFailed?.(new Error(verification.reason), req);
        return paymentRequired("payment_invalid", `Payment invalid: ${verification.reason}`);
      }
      const payer = verification.payer ?? payerOf(payment);

      // Step 4: Check rate limits for this payer
      const rateLimitResult = await checkRateLimit({
        payerAddress: payer,
        route,
        config,
      });

      if (!rateLimitResult.allowed) {
        return res.status(429).json({
          error: "rate_limit_exceeded",
          message: `Rate limit: ${rateLimitResult.limit} requests per ${rateLimitResult.window}`,
          retryAfter: rateLimitResult.retryAfter,
        });
      }

      // Step 5: Claim the authorization so it buys exactly one execution of
      // this route, then settle it on-chain. The resource is only released
      // after the facilitator confirms settlement.
      let claimed = false;
      if (!testMode) {
        const claim = ledger.claim(claimKey, route, digest);
        switch (claim.kind) {
          case "in_progress":
            return sendInProgress(res);
          case "other_resource":
            return paymentRequired(
              "payment_already_used",
              `This payment authorization already bought ${claim.route}. Sign a new payment for ${route}.`,
            );
          case "spent":
            return paymentRequired("payment_already_used", "This payment authorization has already been used. Sign a new payment.");
          case "replay":
            return replayPaidResponse(res, claim.response);
          case "claimed":
            claimed = true;
            break;
        }
      }

      let settlement: SettleResponse;
      try {
        const outcome = await server.settle(payment, accepted);
        if (outcome.kind !== "settled") {
          ledger.release(claimKey);
          const reason = outcome.kind === "failed" ? outcome.reason : outcome.error;
          onPaymentFailed?.(new Error(reason), req);
          if (outcome.kind === "unknown") {
            return res.status(502).json({
              error: "settlement_state_unknown",
              message: `The facilitator did not confirm settlement: ${reason}. Retrying with the same payment is safe: its authorization nonce can be spent at most once, so it cannot be charged twice.`,
              retryable: true,
            });
          }
          if (outcome.response) {
            res.setHeader(PAYMENT_RESPONSE_HEADER, encodePaymentResponse(outcome.response));
          }
          return paymentRequired("payment_settlement_failed", `Payment settlement failed: ${reason}`);
        }
        settlement = outcome.response;
      } catch (error) {
        ledger.release(claimKey);
        throw error;
      }
      const txHash = settlement.transaction;

      // Step 6: Payment settled - track and continue
      onPaymentVerified?.({ valid: true, payer, amount: pricing.price, txHash });

      // Add payment info to request for downstream use
      (req as any).x402 = {
        payer,
        amount: pricing.price,
        atomicAmount: accepted.amount,
        asset: accepted.asset,
        network: accepted.network,
        txHash,
        timestamp: Date.now(),
      };

      // Track the request. The payment has settled, so a tracking failure
      // must not keep the buyer from the resource they paid for.
      try {
        await trackRequest({
          route,
          payer,
          amount: pricing.price,
          config,
          duration: Date.now() - startTime,
          txHash,
          network: config.payment.network,
        });
      } catch (error) {
        console.error("x402 request tracking failed:", error);
      }

      // Settlement result for the client (base64 SettleResponse)
      res.setHeader(PAYMENT_RESPONSE_HEADER, encodePaymentResponse(settlement));

      if (claimed) {
        captureResponse(res, ledger.maxResponseBytes, (response) => ledger.complete(claimKey, txHash, response));
      }

      next();
    } catch (error) {
      console.error("x402 middleware error:", error);
      onPaymentFailed?.(error as Error, req);

      res.status(500).json({
        error: "payment_processing_error",
        message: "Failed to process payment",
      });
    }
  };
}

function sendInProgress(res: Response) {
  res.setHeader("Retry-After", "1");
  return res.status(409).json({
    error: "payment_in_progress",
    message: "This payment authorization is already being settled for another request. Retry shortly to receive its result.",
  });
}

/**
 * Serve the original result of a payment that already bought this route,
 * without running the handler (or charging) again.
 */
function replayPaidResponse(res: Response, response: CachedPaidResponse) {
  for (const [name, value] of Object.entries(response.headers)) {
    res.setHeader(name, value);
  }
  res.setHeader("x-payment-replay", "original");
  res.status(response.status);
  res.end(response.body);
}

/**
 * Record what the downstream handler sends, so a retry of the same payment can
 * be answered with it. Bodies over maxBytes are not kept. Calls onDone once,
 * with the response when it finished normally, or undefined when it was too
 * large, the connection closed early, or res cannot be observed.
 */
function captureResponse(
  res: Response,
  maxBytes: number,
  onDone: (response?: CachedPaidResponse) => void,
) {
  if (typeof res.on !== "function" || typeof res.write !== "function" || typeof res.end !== "function") {
    onDone(undefined);
    return;
  }

  const chunks: Buffer[] = [];
  let size = 0;
  let overflow = false;
  let done = false;

  const add = (chunk: unknown, encoding: unknown) => {
    if (overflow || chunk == null || typeof chunk === "function") return;
    const buf = Buffer.isBuffer(chunk)
      ? chunk
      : chunk instanceof Uint8Array
        ? Buffer.from(chunk)
        : Buffer.from(String(chunk), typeof encoding === "string" ? (encoding as BufferEncoding) : "utf8");
    size += buf.length;
    if (size > maxBytes) {
      overflow = true;
      chunks.length = 0;
      return;
    }
    chunks.push(buf);
  };

  const originalWrite = res.write.bind(res) as (...args: unknown[]) => boolean;
  const originalEnd = res.end.bind(res) as (...args: unknown[]) => Response;
  const patchable = res as unknown as {
    write: (...args: unknown[]) => boolean;
    end: (...args: unknown[]) => Response;
  };
  patchable.write = (...args: unknown[]) => {
    add(args[0], args[1]);
    return originalWrite(...args);
  };
  patchable.end = (...args: unknown[]) => {
    add(args[0], args[1]);
    return originalEnd(...args);
  };

  const finish = (response?: CachedPaidResponse) => {
    if (done) return;
    done = true;
    onDone(response);
  };

  res.on("finish", () => {
    if (overflow) return finish(undefined);
    const headers: Record<string, string | string[]> = {};
    for (const [name, value] of Object.entries(res.getHeaders())) {
      if (value === undefined) continue;
      headers[name] = Array.isArray(value) ? value : String(value);
    }
    finish({ status: res.statusCode, headers, body: Buffer.concat(chunks) });
  });
  res.on("close", () => finish(undefined));
}

/** Why a request got 402, for clients that branch on it (sent as `code` in the body). */
export type PaymentErrorCode =
  | "payment_required"
  | "unsupported_x402_version"
  | "invalid_payment_header"
  | "payment_mismatch"
  | "payment_invalid"
  | "payment_already_used"
  | "payment_settlement_failed";

/**
 * Send 402 Payment Required: the v2 PaymentRequired object goes in the
 * PAYMENT-REQUIRED header (the protocol carrier) and, for people and tools
 * reading the body, in the JSON body too, with a machine-readable `code`.
 */
async function sendPaymentRequired(
  res: Response,
  server: X402Server,
  requirements: PaymentRequirements[],
  resource: { url: string; description?: string; mimeType?: string },
  code: PaymentErrorCode,
  error?: string,
) {
  const paymentRequired = await server.paymentRequired(requirements, resource, error);
  res.setHeader(PAYMENT_REQUIRED_HEADER, encodePaymentRequired(paymentRequired));
  res.setHeader("Cache-Control", "no-store");
  return res.status(402).json({ ...paymentRequired, code });
}

function resourceInfo(req: Request, pricing: PricingMatch) {
  const host = typeof req.get === "function" ? req.get("host") : req.headers?.host;
  const path = req.originalUrl || req.url || req.path;
  const url = host ? `${req.protocol || "http"}://${host}${path}` : path;
  return {
    url,
    description: pricing.description || `API access: ${pricing.price}`,
    mimeType: "application/json",
  };
}

function readHeader(req: Request, name: string): string | undefined {
  const value = req.headers?.[name.toLowerCase()];
  const first = Array.isArray(value) ? value[0] : value;
  return typeof first === "string" && first.length > 0 ? first : undefined;
}

function exposePaymentHeaders(res: Response) {
  if (typeof res.getHeader !== "function") return;
  const existing = res.getHeader("Access-Control-Expose-Headers");
  const names = new Set(
    String(existing ?? "")
      .split(",")
      .map((h) => h.trim())
      .filter(Boolean),
  );
  for (const h of EXPOSED_PAYMENT_HEADERS) names.add(h);
  res.setHeader("Access-Control-Expose-Headers", [...names].join(", "));
}

function payerOf(payment: PaymentPayload): string {
  const from = (payment.payload as { authorization?: { from?: unknown } })?.authorization?.from;
  return typeof from === "string" ? from : "unknown";
}

/**
 * Create middleware that allows certain routes to be free
 */
export function x402WithFreeRoutes(
  options: X402MiddlewareOptions,
  freeRoutes: string[]
) {
  const middleware = x402Middleware(options);
  
  return (req: Request, res: Response, next: NextFunction) => {
    const route = `${req.method} ${req.path}`;
    
    // Check if this route is free
    for (const freeRoute of freeRoutes) {
      if (matchRoute(route, freeRoute)) {
        return next();
      }
    }
    
    return middleware(req, res, next);
  };
}

function matchRoute(actual: string, pattern: string): boolean {
  // Convert pattern to regex
  const regex = new RegExp(
    "^" + pattern.replace(/\*/g, ".*").replace(/\//g, "\\/") + "$"
  );
  return regex.test(actual);
}
