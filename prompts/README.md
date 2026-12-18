# Work orders

One work order per open item of [../TODO.md](../TODO.md) (the x402 v2 migration), written 2026-12-18 against `main` at `15219b1`. Each file is a complete prompt: paste it into a fresh Claude Code chat opened at the repo root, or say "run prompts/NN-name.md".

## Rules

- **Every order is independent.** None depends on another; run them in any order, alone or in parallel. When an order needs something another order would also build, its Step 0 checks `main` first and reuses what is there.
- **Every order pushes to `main` after each verified piece**, not once at the end, because the workspace can be wiped at any moment. No branches, no PRs, never force-push. Pushing is approved by running an order; publishing to npm or PyPI, deploying, and spending real funds are not.
- Each order follows [../CLAUDE.md](../CLAUDE.md) and [../AGENTS.md](../AGENTS.md): fail-closed payment verification, no private keys in product code, config schema and docs change together, no version bumps or publishing, no GitHub Actions, lint + typecheck + tests before every commit.
- When an order is done it ticks its `TODO.md` box and moves itself to `prompts/done/`. Every run, finished or not, appends a dated entry to [PROGRESS.md](PROGRESS.md).

## Index

| # | Order | TODO.md item | What it delivers | Port |
|---|---|---|---|---|
| 01 | [01-facilitator-v2-on-sdk.md](01-facilitator-v2-on-sdk.md) | Facilitator | `x402-facilitator/` rebuilt on `@x402/core/facilitator`: v2 by default, v1 payloads accepted, Redis nonce store kept, fork-tested settlement | 6401 |
| 02 | [02-mcp-transport-x402-mcp.md](02-mcp-transport-x402-mcp.md) | MCP wrapper | `wrapMcpServer` and the generated MCP wrapper charge per tool call over the x402 MCP transport (`@x402/mcp`); `initialize` and `tools/list` free | 6411 |
| 03 | [03-templates-node-next-v2.md](03-templates-node-next-v2.md) | Templates (Node, Next.js) | Generated Node wrapper on `@x402/express`, Next.js middleware and API wrapper on `@x402/next`, v2 CORS headers | 6421 |
| 04 | [04-templates-python-v2.md](04-templates-python-v2.md) | Templates (Python) | Generated FastAPI wrapper on the official Python `x402` package, proven with a TypeScript client | 6431 |
| 05 | [05-discovery-output-v2.md](05-discovery-output-v2.md) | Discovery output | OpenAPI and AI instructions describe `PAYMENT-REQUIRED` / `PAYMENT-SIGNATURE` / `PAYMENT-RESPONSE`; one shared schema | 6441 |
| 06 | [06-docs-match-runtime.md](06-docs-match-runtime.md) | Docs | README, `docs/`, `llms.txt`, `llms-full.txt`, `examples/` describe what `main` does at run time; rerunnable | 6451 |
| 07 | [07-extension-bazaar.md](07-extension-bazaar.md) | Extensions (bazaar) | Per-route discovery info in every 402 (`extensions.bazaar`) | 6461 |
| 08 | [08-extension-payment-identifier.md](08-extension-payment-identifier.md) | Extensions (payment_identifier) | Client payment IDs make paid retries idempotent, wired into the settlement ledger | 6471 |
| 09 | [09-extension-sign-in-with-x.md](09-extension-sign-in-with-x.md) | Extensions (sign-in-with-x) | Wallets that paid sign in instead of paying again, within a configured window; fail closed | 6481 |
| 10 | [10-solana-svm-exact.md](10-solana-svm-exact.md) | More schemes and chains (Solana) | `solana:*` payments through `@x402/svm` `exact`; base58 wallets in config | 6491 |
| 11 | [11-scheme-upto.md](11-scheme-upto.md) | More schemes and chains (upto) | Usage-based pricing: authorize a maximum, settle the actual charge before the response is released | 6501 |
| 12 | [12-scheme-batch-settlement.md](12-scheme-batch-settlement.md) | More schemes and chains (batch-settlement) | Payment channels and vouchers with batched claims; keyless `x402-deploy claim` | 6511 |
| 13 | [13-withdraw-to-balance.md](13-withdraw-to-balance.md) | Found along the way (withdraw) | `withdraw` replaced by an on-chain `balance` check (alias kept one release) | 6521 |
| 14 | [14-e2e-real-client-through-facilitator.md](14-e2e-real-client-through-facilitator.md) | Done when | End-to-end test: `@x402/fetch` pays the gateway through a real HTTP facilitator on a Base Sepolia fork; all headers validated against the spec | 6531 |

Ports are only for servers an agent starts by hand; tests listen on port 0.
