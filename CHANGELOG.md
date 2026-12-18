# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Changed (breaking)

- The gateway speaks x402 v2, built on Coinbase's `@x402/core` and `@x402/evm`. A 402 reply carries the v2 `PaymentRequired` object base64-encoded in the `PAYMENT-REQUIRED` header (and in the JSON body, with a `code` such as `payment_required` or `payment_already_used`). Clients pay with the `PAYMENT-SIGNATURE` header; a settled reply carries `PAYMENT-RESPONSE`. Payments in the v1 `X-PAYMENT` header get a 402 explaining that the server speaks v2.
- Payment requirements are built by the SDK: `amount` in the token's atomic units, the USDC contract address as `asset`, the token's EIP-712 domain in `extra`, and `resource` as a `{url, description, mimeType}` object. Before, the price string, a CAIP-19 asset id and the app's own name were sent, so no standard client could sign a valid payment.
- The default facilitator is `https://x402.org/facilitator` (the x402 SDK default) instead of `https://facilitator.x402.dev`.
- Networks without a default stablecoin in `@x402/evm` (BSC, Solana) are refused when the middleware starts, instead of producing payment requirements that cannot be paid.
- Removed `verifyPayment`, `settlePayment` and `buildFacilitatorRequest`; use `X402Server` (`verify`, `settle`, `requirements`). `verifyPaymentOnChain` is unchanged.
- The discovery validator's `PaymentRequirements` type is now `EndpointPaymentRequirements`, read from the v2 `PAYMENT-REQUIRED` header first.

### Added

- `X402Server`, `decodePaymentHeader`, `createTestFacilitator` and the v2 header constants, exported from `@nirholas/x402-deploy/gateway`.
- When the facilitator cannot be reached to verify a payment, the gateway answers 502 `facilitator_unavailable` (retryable) instead of 402.

### Fixed

- `x402-deploy status` checks the facilitator with `/supported`, the endpoint the x402 spec defines, instead of `/health`.
- `x402-deploy --version` reports the version from `package.json` instead of a hardcoded `0.1.0`.
- `npm run ci` uses npm instead of pnpm, so it runs in a clone that was installed with `npm ci`.
- Gateway settles every verified payment through the facilitator `/settle` endpoint and releases the paid resource only after settlement succeeds.
- Gateway rejects a payment authorization that already bought a request (replay guard keyed on the EIP-3009 nonce) and lets a client retry after a failed settlement.
- Gateway sends the facilitator the standard `paymentPayload` and `paymentRequirements` bodies (the previous request failed to serialize a BigInt and never verified).
- Bundled facilitator binds `/verify` and `/settle` to the supplied payment requirements (chain, asset, recipient, amount, expiry).
- Bundled facilitator uses `REDIS_URL`: it records every settled authorization in its nonce store (Redis when `REDIS_URL` is set, shared across instances; in-memory otherwise) and `/verify` refuses an authorization that was already settled. Startup logs which store is in use. Before, `REDIS_URL` was read by nothing and a settled payment could pass `/verify` again.

## [1.0.0] - 2026-02-11

### Added

- Initial release
