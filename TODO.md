# TODO

## Migrate to x402 v2

Status: in progress. Recorded 2026-12-18.

### Decisions (2026-12-18)

- Build on Coinbase's official packages (`@x402/core`, `@x402/evm`, `@x402/fetch`) instead of hand-writing the wire format. The gateway uses `x402ResourceServer` with `HTTPFacilitatorClient` and the `exact` EVM scheme. The facilitator moves to `@x402/core/facilitator` with `@x402/evm/exact/facilitator`.
- The gateway speaks v2 only, like Coinbase's own resource servers. Its old v1 path never worked with standard clients, so there are no v1 users to keep. (Coinbase's v2 client still pays v1 servers, and the facilitator can keep accepting v1 payloads through `@x402/evm/exact/v1/facilitator`.)
- The default facilitator becomes the SDK default, `https://x402.org/facilitator`. The old default, `https://facilitator.x402.dev`, is not an official x402 facilitator.
- Networks without a default asset in `@x402/evm` (BSC, Solana for now) fail with a clear error at startup instead of building bad requirements.

x402-deploy still speaks x402 v1, and parts of it do not match v1 either. Standard x402 clients and facilitators will not accept its payments as they are today. This list compares the code at `f976b09` with the upstream spec in [coinbase/x402 `specs/`](https://github.com/coinbase/x402/tree/main/specs) (`x402-specification-v2.md`, `transports-v2/http.md`).

### Progress

- [x] **Gateway (HTTP)**: `src/gateway/` speaks x402 v2 through `X402Server` (`src/gateway/x402-server.ts`) on `@x402/core` + `@x402/evm`. 402 replies carry `PAYMENT-REQUIRED`, payments arrive in `PAYMENT-SIGNATURE`, settled replies carry `PAYMENT-RESPONSE`, all base64 v2 objects. Requirements come from the SDK: `amount` in atomic units, the USDC address, the token's EIP-712 domain in `extra`, `resource` as a `{url, description, mimeType}` object, `accepts` as an array. A v1 `X-PAYMENT` request gets a 402 that says the server speaks v2. Proven by `tests/unit/gateway-client-interop.test.ts`: Coinbase's `@x402/fetch` client pays the gateway and the stub facilitator checks the signature.
- [x] **Discovery validator** reads the v2 `PAYMENT-REQUIRED` header first, then a v1 body.
- [x] **Default facilitator** is `https://x402.org/facilitator` everywhere (CLI, config, examples). `x402-deploy status` checks it with `/supported` (the spec endpoint) instead of `/health`.
- [ ] **Facilitator** (`x402-facilitator/`): still v1 only (`z.literal(1)` schemas, `/supported` without `extensions`/`signers`, v1 network names). Rebuild on `@x402/core/facilitator` with `@x402/evm/exact/facilitator`, keeping v1 payloads through `@x402/evm/exact/v1/facilitator`, and keep the Redis nonce store.
- [ ] **MCP wrapper** (`src/gateway/mcp-wrapper.ts`): it charges at the HTTP level, so every JSON-RPC call to `/mcp` (including `initialize` and `tools/list`) passes the 402 gate. x402 v2 has its own MCP transport (`specs/transports-v2/mcp.md`): payment requests as a tool result with `isError: true`, payment in `_meta["x402/payment"]`, settlement in `_meta["x402/payment-response"]`. Move it to `@x402/mcp`.
- [ ] **Templates**: `src/templates/vercel.ts` and `src/templates/wrapper-code.ts` (Node and Python) still generate v1 code with invented `X-Payment-Required` / `X-Payment-Accepts` headers. Generate code on `@x402/express` / `@x402/next` and the Python `x402` package instead.
- [ ] **Discovery output**: `src/discovery/openapi.ts` and `src/discovery/ai-instructions.ts` still describe `x-payment`.
- [ ] **Docs**: README, `docs/`, `llms.txt`, `llms-full.txt`, `examples/`.
- [ ] **Extensions**: no `bazaar` (discovery listing), `payment_identifier`, `sign-in-with-x` yet. `@x402/extensions` provides them.
- [ ] **More schemes and chains**: only EVM `exact`. Solana (`@x402/svm`), `upto` and `batch-settlement` are follow-ups. BSC has no default asset in `@x402/evm`, so the gateway refuses it at startup.

### Found along the way

- `x402-deploy withdraw` posts to a facilitator `/withdraw` endpoint that no facilitator has. x402 pays the seller's wallet directly (`payTo`), so there is nothing to withdraw: the command should be removed or turned into a balance check.

### Original findings (2026-12-18, at `f976b09`)

Where it differed from v2: `x402Version` 1 everywhere; payment read from `x-payment`; 402 requirements only in a JSON body; `x-payment-response` plain JSON; `maxAmountRequired` instead of `amount`; `resource` a route pattern inside the requirement; `accepts` a single object; no `extensions`; facilitator `/supported` without `extensions`/`signers`; EVM `exact` only.

Bugs that broke payments even under v1: v1 version numbers with CAIP-2 network IDs (no standard facilitator accepts that mix); `extra` held the app's name and version instead of the token's EIP-712 domain, so client signatures failed; `maxAmountRequired` was the price string (`"$0.001"`) instead of atomic units; `asset` was a CAIP-19 string instead of the token address; the facilitator request sent `chainId` instead of `network` and had no `scheme`.

### Keep

- The settlement and replay ledger in `src/gateway/settlement.ts`. Only the wire format around it changes.

### Done when

- An end-to-end test pays the gateway with a real v2 client (`@x402/fetch`) through the facilitator, and the 402, payment and response headers all decode to the shapes in the spec.
