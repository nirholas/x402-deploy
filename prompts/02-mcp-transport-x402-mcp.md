# Charge MCP tool calls the x402 v2 MCP way: move `wrapMcpServer` (and the generated MCP wrapper) to `@x402/mcp`

**How to run:** paste this whole file into a fresh Claude Code chat opened at the root of `nirholas/x402-deploy` (or say "run prompts/02-mcp-transport-x402-mcp.md"). Self-contained; depends on no other order; safe to run alone, in any order and in parallel with every other order. Path: `prompts/02-mcp-transport-x402-mcp.md`.

**Priority:** P1 (today every JSON-RPC call to `/mcp`, `initialize` and `tools/list` included, hits the 402 gate, so standard MCP clients cannot even connect) · **Area:** gateway / MCP · **Dev port:** 6411 · **Written:** 2026-12-18 · **Source:** `TODO.md`, "Migrate to x402 v2" > Progress, item **MCP wrapper** (`src/gateway/mcp-wrapper.ts`).

## Operating clause (binding)

- Read `CLAUDE.md` and `AGENTS.md` at the x402-deploy repo root first. They override this file where they disagree, except the push rule below, which is the owner's direct instruction.
- Finish 100% in this session. Never end with a question, an option list, a plan you did not execute, or "next steps" an agent could have done. Make the judgment call and note it in one line in the report.
- One task. Stay inside it. Bugs outside scope go in the report under "Found, not fixed".
- **Commit and push to `main` after every verified piece** (owner instruction 2026-12-18; the workspace can be wiped at any moment). `git pull --rebase` first, then `git push origin main`; never force-push, never open a PR or a branch. Work that does not build yet: push a snapshot to a hidden ref `git push origin HEAD:refs/wip/02-mcp-transport-x402-mcp` (not a branch) and delete that ref (`git push origin :refs/wip/02-mcp-transport-x402-mcp`) once the work is on main. This order is the owner's approval to push; it is NOT approval to deploy, publish or post.
- Commit identity: `nirholas <22895867+nirholas@users.noreply.github.com>` only. Check `git config user.email` before the first commit; never commit as `nich` or any other email.
- Stage explicit paths only (never `git add -A` / `git add .`); other sessions may run other orders in the same checkout. Never `git stash`, reset or revert files you did not change. Re-read a file right before editing it. Commit messages describe the diff: `type(scope): what changed and why`.
- Repo rules from `AGENTS.md`, binding here: payment verification stays fail-closed (release a resource only after the facilitator settles; keep the replay guard on the EIP-3009 nonce and the settlement ledger in `src/gateway/settlement.ts`); never log, store or request private keys in product code (`payment.wallet` is a public address; throwaway keys generated in memory inside a test are fine and never leave the test); change `src/types/config.ts` and the docs together; do not bump `version` in `package.json` and do not publish; do not add GitHub Actions workflows; match the existing code style; run `npm run lint`, `npm run typecheck` and `npm test` before every commit.
- From `CLAUDE.md`: run long commands in the background, and stop every process and terminal you start (servers, anvil, Redis) when its step is done, success or failure.
- Real implementations only: no mocks or fake data in product code, no placeholders, no TODO comments, no stubs, no commented-out code, no fake loading. Test doubles belong in `tests/` only. Bug fixes are test-first (failing test, fix, passing test, committed together).
- Never write the em-dash or en-dash characters anywhere (code, docs, generated templates, commits).
- Stop-and-ask gates (do everything else around them, batch every ask into ONE message at the end): production deploys, publishing to npm, PyPI or any registry, posting to X or any outside channel, opening PRs or issues on repos the owner does not own, spending or moving real funds, signing mainnet transactions, paying an x402 endpoint on mainnet, creating accounts, destroying data that cannot be regenerated. Testnets, forks (anvil) and local validators are fine. Never use anvil or Hardhat default keys as payers or payees: their addresses are publicly swept; generate fresh keys.
- Secrets never go into git or the transcript. Keys live in mode-600 files under `~/.config/x402-deploy/`. Never read other sessions' environment variables or processes to find a key.
- Disk: `/home` is usually full on this machine. Clone and build in `/tmp` (`git clone --filter=blob:none https://github.com/nirholas/x402-deploy.git /tmp/02-mcp-transport-x402-mcp`), pass `--cache /tmp/npm-cache` to npm, and push often because `/tmp` is wiped on restart.
- Build on the official x402 packages (`@x402/*`, Python `x402`) instead of hand-writing the wire format (TODO.md decision 2026-12-18). Don't onboard a new paid third-party API without the owner's yes.
- Docs and generated text promise only what the code does at run time. Never call Coinbase a "partner".
- Ports: tests listen on port 0. If you start a server by hand, use **6411** (and 6411 + 1 for a second process); never a port another order uses.
- When every definition-of-done line is verified: tick the matching box in `TODO.md` with the commit hash, and `git mv prompts/02-mcp-transport-x402-mcp.md prompts/done/02-mcp-transport-x402-mcp.md` in its own closing commit, then push. If only an owner step remains, leave the file where it is and add a dated `**Status (YYYY-MM-DD):**` line under the title naming that step.
- Append a dated entry to `prompts/PROGRESS.md` when you stop, finished or not: the order file name, commits pushed, tests run, what is left. Never edit an earlier entry.

## Step 0: re-derive the current state

```bash
df -h /home /tmp
git clone --filter=blob:none https://github.com/nirholas/x402-deploy.git /tmp/02-mcp-transport-x402-mcp 2>/dev/null || git -C /tmp/02-mcp-transport-x402-mcp pull --rebase
cd /tmp/02-mcp-transport-x402-mcp && git log --oneline -8
grep -n "MCP wrapper" TODO.md; tail -30 prompts/PROGRESS.md
grep -n "import\|x402Middleware\|app.use(\"/mcp\"" src/gateway/mcp-wrapper.ts
grep -n "@modelcontextprotocol\|@x402/mcp" package.json
grep -n "export function generateMcpWrapper" -A30 src/templates/wrapper-code.ts | head -40
npm ci --cache /tmp/npm-cache && npm run typecheck && npm test 2>&1 | tail -5
```

If `src/gateway/mcp-wrapper.ts` already imports from `@x402/mcp` and `/mcp` no longer goes through `x402Middleware`, the move landed: run the Definition of done checks, fix gaps, close out.

## What is known (re-verify)

- `src/gateway/mcp-wrapper.ts` `wrapMcpServer({ config, server, testMode, generateDiscoveryDocument })` takes a low-level MCP `Server` (`@modelcontextprotocol/sdk/server/index.js`), builds an Express app with free `/health`, `/.well-known/x402`, `/openapi.json`, then `app.use("/mcp", x402Middleware({ config, testMode }))` (HTTP-level charging) and a Streamable HTTP transport per session (`StreamableHTTPServerTransport`, sessions in a `Map`, 30 minute idle cleanup). It also exports a deprecated `createMCPWrapper` that only throws; remove it (and its export) unless something imports it.
- It is exported publicly through `src/gateway/index.ts` (`@nirholas/x402-deploy/gateway`) and documented in `src/gateway/README.md` (section `wrapMcpServer(options)`), `README.md` (line "`wrapMcpServer` charges per request on the `/mcp` route") and `docs/mcp-servers.md`.
- MCP pricing keys in configs are `tool:<name>` (see `examples/mcp-calculator/x402.config.json`: `tool:add` `$0.001` ... `tool:power` `$0.003`), with `pricing.default` for unlisted tools.
- Spec `specs/transports-v2/mcp.md` (x402-foundation/x402 `main`): a paid tool without payment returns a tool result with `isError: true`, `structuredContent` = the `PaymentRequired` object, and `content[0].text` = `JSON.stringify(structuredContent)`; the client retries `tools/call` with the payment in `params._meta["x402/payment"]`; success carries the settlement in `result._meta["x402/payment-response"]`; settlement failure after execution returns only the payment error, never the tool output. `initialize`, `tools/list` and free tools are never gated.
- `@x402/mcp` 2.34.0 depends on `@x402/core ~2.34.0`, `zod ^4.6.6` and `@modelcontextprotocol/sdk ^1.32.0`. It exports `createPaymentWrapper(resourceServer, { accepts, hooks })` (wraps one tool handler; hooks `onBeforeExecution` and friends) and `x402ResourceServer`, plus client helpers `createx402MCPClient` / `x402MCPClient`. The root `package.json` pins `@modelcontextprotocol/sdk` `^1.12.0`: raise it to satisfy `@x402/mcp`.
- Wrapping problem to solve: `createPaymentWrapper` wraps a tool handler, but `wrapMcpServer` receives an already-built low-level `Server` whose `tools/call` handler is private. Choose one and justify it in the report: (a) a front `Server` that proxies `initialize`/`tools/list`/other requests to the user's server over an in-memory transport pair (`InMemoryTransport.createLinkedPair()` from the MCP SDK) and runs `tools/call` through the payment wrapper per tool price; or (b) a new overload that also accepts an `McpServer` and wraps its registered tools. Keep `wrapMcpServer`'s current signature working either way.
- The payment state must stay fail-closed and replay-safe: reuse the gateway's `X402Server` (`src/gateway/x402-server.ts`) for requirements, verify and settle so test mode, the facilitator URL and the unsupported-network startup error behave exactly as on the HTTP path, and reuse `PaymentLedger` (`src/gateway/settlement.ts`) so one authorization buys one tool execution.
- `src/templates/wrapper-code.ts` `generateMcpWrapper(config)` writes `.x402/wrapper.js` for `type: "mcp-server"` projects (called from `src/builders/node-builder.ts`). It still emits v1 code: hand-rolled `verifyPayment`, `FACILITATOR_URL` default `https://facilitator.x402.org` (not an official facilitator; the SDK default is `https://x402.org/facilitator`), SSE transport. It belongs to this order: generate code on `@x402/mcp` instead.

## Tasks

1. Baseline: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`. Record counts.
2. Dependencies: add `@x402/mcp` (same version as `@x402/core`), raise `@modelcontextprotocol/sdk` to the version `@x402/mcp` needs, `npm install --cache /tmp/npm-cache`; `npm ls @x402/core` shows one version.
3. Rewrite `src/gateway/mcp-wrapper.ts` per the chosen approach: no `x402Middleware` on `/mcp`; `initialize`, `tools/list`, `ping`, resources and prompts pass free; `tools/call` for a priced tool (`tool:<name>` or `pricing.default`) returns the spec's payment-required tool result, verifies and settles `_meta["x402/payment"]` before running the tool, and returns `_meta["x402/payment-response"]`; a free tool runs directly. Keep `/health`, `/.well-known/x402`, `/openapi.json`, sessions and cleanup. Update the `/openapi.json` schema text so it no longer says "requires x402 payment" for the whole endpoint.
4. Tests in `tests/unit/` (new file, for example `mcp-wrapper-x402.test.ts`): a real MCP `Client` over Streamable HTTP (port 0) against `wrapMcpServer` wrapping a small real server with one free and one priced tool, and the facilitator double from `tests/unit/gateway-client-interop.test.ts` (signature-checking, offline). Cases: `initialize` and `tools/list` succeed with no payment; free tool runs; priced tool without payment returns `isError: true` with a `PaymentRequired` in `structuredContent` and the same JSON in `content[0].text`; `createx402MCPClient` (or `x402MCPClient`) with `ExactEvmScheme` from `@x402/evm/exact/client` and a fresh in-memory key pays and gets the tool result plus `_meta["x402/payment-response"]` with `success: true`; replaying the same payment does not run the tool twice; a facilitator that fails settlement returns only the payment error.
5. Template: rewrite `generateMcpWrapper` to emit code on `@x402/mcp` + `@x402/core` + `@x402/evm` with `DEFAULT_FACILITATOR_URL` `https://x402.org/facilitator`, Streamable HTTP, `tool:` prices from the config. Make the builder add the dependencies it needs (`generateWrapperPackageAdditions` or `node-builder.ts`, whichever writes them). Add a test that generates the wrapper for `examples/mcp-calculator/x402.config.json`, writes it to a temp dir with a tiny server, installs nothing new (resolve from the repo's `node_modules`), starts it on port 0, and runs the paid client against it.
6. Docs: `src/gateway/README.md` `wrapMcpServer` section, `docs/mcp-servers.md`, the `README.md` FAQ line, `examples/mcp-calculator/README.md`: describe per-tool charging over the MCP transport, free discovery calls, and a paying client snippet using `@x402/mcp`. `CHANGELOG.md`: one entry under Unreleased (breaking: `/mcp` is no longer HTTP-gated; clients must use the MCP payment flow).
7. Tick **MCP wrapper** in `TODO.md`; progress entry; close out.

## Definition of done

- [ ] `grep -n "x402Middleware" src/gateway/mcp-wrapper.ts` prints nothing; `grep -n "@x402/mcp" src/gateway/mcp-wrapper.ts src/templates/wrapper-code.ts` prints matches.
- [ ] The new tests pass and cover: free `initialize`/`tools/list`, payment-required tool result shape, paid call with `_meta["x402/payment-response"]`, replay refused, settlement failure hides tool output (`npm test` output).
- [ ] The generated MCP wrapper test passes against the calculator config.
- [ ] `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass.
- [ ] Docs and `CHANGELOG.md` updated; `TODO.md` box ticked; `prompts/PROGRESS.md` entry; `git log origin/main --oneline -5` shows the commits.

## Never blocked

| Blocker | Answer |
|---|---|
| `@x402/mcp` wrapper does not fit a low-level `Server` | Use approach (a), the in-memory proxy, which works with any server; or call the `x402ResourceServer` methods directly inside your `tools/call` handler following the spec. Either way the wire shapes come from the SDK types. |
| MCP SDK bump breaks other imports | Fix the imports (`streamableHttp.js` paths, `Server` options) in this order; it is part of the bump. |
| The `x402MCPClient` API differs from the README | Read `node_modules/@x402/mcp/dist/esm/index.d.mts`; the installed types win. |
| Streamable HTTP session handling differs on the new SDK | Follow the SDK's `StreamableHTTPServerTransport` example for stateful sessions; keep one transport per session. |
| `/home` is full | Work in `/tmp` (fresh `--filter=blob:none` clone), `npm ... --cache /tmp/npm-cache`, `TMPDIR=/tmp`. |
| `/tmp` wiped mid-task | Everything verified is already pushed. Re-clone and continue from `git log origin/main`. |
| Push rejected (non-fast-forward) | `git pull --rebase`, rerun lint, typecheck and the tests the rebase could affect, push again. Never force-push. |
| Another session edited the same file | Re-read it, rebase, keep both changes; never revert theirs. |
| npm 429 / registry flake | Retry with backoff (30 s, 60 s, 120 s), then `npm ci --prefer-offline --cache /tmp/npm-cache`. |
| A test fails on code this order did not touch | Run it on `origin/main` in a second clone or `git worktree add /tmp/...` (never `git stash`). Same failure there: "Found, not fixed". New failure: it is yours, fix it test-first. |
| An SDK export or option is not where this order says | Read the installed package (`node_modules/@x402/<pkg>/dist/esm/**/*.d.mts`) and the upstream source on `x402-foundation/x402` `main`; the installed version wins. Record the real name in the report. |

## Report

The final message contains, in this order and nothing else:

1. Step 0 output (the commands and what they printed, trimmed to the lines that matter).
2. Commits pushed (`git log origin/main --oneline -5`), one line each on what it changed.
3. Output of `npm run lint`, `npm run typecheck`, `npm test` and every other Definition of done check.
4. What is live vs only on `main` (this order publishes and deploys nothing; say which publish would ship it).
5. Owner steps, batched in ONE numbered list with the exact command or click for each (or "none").
6. One line per judgment call.
7. "Found, not fixed": bugs outside this order's scope, with file and line.
