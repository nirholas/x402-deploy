# TODO

## Migrate to x402 v2

Status: in progress. Recorded 2026-12-18.

### Decisions (2026-12-18)

- Build on Coinbase's official packages (`@x402/core`, `@x402/evm`, `@x402/fetch`) instead of hand-writing the wire format. The gateway uses `x402ResourceServer` with `HTTPFacilitatorClient` and the `exact` EVM scheme. The facilitator moves to `@x402/core/facilitator` with `@x402/evm/exact/facilitator`.
- The gateway speaks v2 only, like Coinbase's own resource servers. Its old v1 path never worked with standard clients, so there are no v1 users to keep. (Coinbase's v2 client still pays v1 servers, and the facilitator can keep accepting v1 payloads through `@x402/evm/exact/v1/facilitator`.)
- The default facilitator becomes the SDK default, `https://x402.org/facilitator`. The old default, `https://facilitator.x402.dev`, is not an official x402 facilitator.
- Networks without a default asset in `@x402/evm` (BSC, Solana for now) fail with a clear error at startup instead of building bad requirements.

x402-deploy still speaks x402 v1, and parts of it do not match v1 either. Standard x402 clients and facilitators will not accept its payments as they are today. This list compares the code at `f976b09` with the upstream spec in [coinbase/x402 `specs/`](https://github.com/coinbase/x402/tree/main/specs) (`x402-specification-v2.md`, `transports-v2/http.md`).

### Where it differs from v2

- [ ] `x402Version` is `1` everywhere (`src/gateway/payment-verifier.ts`, `src/gateway/middleware.ts`), and the facilitator accepts only `z.literal(1)` (`x402-facilitator/src/middleware/validate.ts`).
- [ ] The client payment is read from `x-payment`. v2 uses the `PAYMENT-SIGNATURE` header (base64 `PaymentPayload`).
- [ ] The 402 puts its requirements in a JSON body. v2 sends them in the `PAYMENT-REQUIRED` header (base64 `PaymentRequired`).
- [ ] `x-payment-response` is plain JSON `{status, txHash, balance}`. v2 sends a base64 `SettlementResponse` in `PAYMENT-RESPONSE`.
- [ ] `maxAmountRequired` is renamed `amount` in v2.
- [ ] `resource` must be a top-level `{url, description, mimeType}` object. Today it sits inside the requirement and holds a route pattern (`"*"`).
- [ ] `accepts` is a single object. It must be an array.
- [ ] No `extensions` support (`bazaar`, `payment_identifier`, `sign-in-with-x`, and the others).
- [ ] The facilitator's `/supported` returns only `kinds`. v2 also requires `extensions` and `signers`, and expects CAIP-2 network IDs instead of v1 names (`base`, `arbitrum`).
- [ ] Only the EVM `exact` scheme exists. Solana networks appear in the types, but nothing verifies them. `upto` and `batch-settlement` are not supported.

### Bugs that break payments even under v1

- [ ] The gateway sends v1 version numbers with CAIP-2 network IDs (`eip155:8453`). A v1 facilitator expects `base`, and a v2 facilitator expects version 2, so neither accepts the request.
- [ ] `extra` holds the app's own name and version (`buildPaymentRequirements` in `src/gateway/middleware.ts`). It must hold the token's EIP-712 domain (USDC: `USD Coin` / `2`), otherwise client signatures fail verification.
- [ ] `maxAmountRequired` receives the price as written in config (e.g. `"$0.001"`) instead of atomic token units.
- [ ] `asset` is a CAIP-19 string. The spec wants the token contract address.
- [ ] `buildFacilitatorRequest` (`src/gateway/payment-verifier.ts`) sends `chainId` instead of `network`, and its requirements have no `scheme`.

### Scope

- Gateway: `src/gateway/` (middleware, payment-verifier, mcp-wrapper, pricing-engine).
- Facilitator: `x402-facilitator/` (validation schemas, `/verify`, `/settle`, `/supported`).
- Templates: `src/templates/vercel.ts` and `src/templates/wrapper-code.ts`, including the Python wrapper. Remove the invented `X-Payment-Required` / `X-Payment-Accepts` headers.
- Discovery: `src/discovery/openapi.ts`, `src/discovery/ai-instructions.ts`, `src/discovery/validate.ts`.
- Docs: README, `docs/`, `llms.txt`, `llms-full.txt`.

### Keep

- The settlement and replay ledger in `src/gateway/settlement.ts`. Only the wire format around it changes.

### Done when

- An end-to-end test pays the gateway with a real v2 client (`@x402/fetch`) through the facilitator, and the 402, payment and response headers all decode to the shapes in the spec.
