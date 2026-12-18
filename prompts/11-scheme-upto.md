# Usage-based pricing: support the x402 `upto` scheme (client authorizes a maximum, the gateway charges what the request used)

**How to run:** paste this whole file into a fresh Claude Code chat opened at the root of `nirholas/x402-deploy` (or say "run prompts/11-scheme-upto.md"). Self-contained; depends on no other order; safe to run alone, in any order and in parallel with every other order. Path: `prompts/11-scheme-upto.md`. Testnet and local forks only.

**Priority:** P2 · **Area:** gateway / schemes · **Dev port:** 6501 · **Written:** 2026-12-18 · **Source:** `TODO.md`, "Migrate to x402 v2" > Progress, item **More schemes and chains** (`upto`). Solana and `batch-settlement` have their own orders.

## Operating clause (binding)

- Read `CLAUDE.md` and `AGENTS.md` at the x402-deploy repo root first. They override this file where they disagree, except the push rule below, which is the owner's direct instruction.
- Finish 100% in this session. Never end with a question, an option list, a plan you did not execute, or "next steps" an agent could have done. Make the judgment call and note it in one line in the report.
- One task. Stay inside it. Bugs outside scope go in the report under "Found, not fixed".
- **Commit and push to `main` after every verified piece** (owner instruction 2026-12-18; the workspace can be wiped at any moment). `git pull --rebase` first, then `git push origin main`; never force-push, never open a PR or a branch. Work that does not build yet: push a snapshot to a hidden ref `git push origin HEAD:refs/wip/11-scheme-upto` (not a branch) and delete that ref (`git push origin :refs/wip/11-scheme-upto`) once the work is on main. This order is the owner's approval to push; it is NOT approval to deploy, publish or post.
- Commit identity: `nirholas <22895867+nirholas@users.noreply.github.com>` only. Check `git config user.email` before the first commit; never commit as `nich` or any other email.
- Stage explicit paths only (never `git add -A` / `git add .`); other sessions may run other orders in the same checkout. Never `git stash`, reset or revert files you did not change. Re-read a file right before editing it. Commit messages describe the diff: `type(scope): what changed and why`.
- Repo rules from `AGENTS.md`, binding here: payment verification stays fail-closed (release a resource only after the facilitator settles; keep the replay guard on the EIP-3009 nonce and the settlement ledger in `src/gateway/settlement.ts`); never log, store or request private keys in product code (`payment.wallet` is a public address; throwaway keys generated in memory inside a test are fine and never leave the test); change `src/types/config.ts` and the docs together; do not bump `version` in `package.json` and do not publish; do not add GitHub Actions workflows; match the existing code style; run `npm run lint`, `npm run typecheck` and `npm test` before every commit.
- From `CLAUDE.md`: run long commands in the background, and stop every process and terminal you start (servers, anvil, Redis) when its step is done, success or failure.
- Real implementations only: no mocks or fake data in product code, no placeholders, no TODO comments, no stubs, no commented-out code, no fake loading. Test doubles belong in `tests/` only. Bug fixes are test-first (failing test, fix, passing test, committed together).
- Never write the em-dash or en-dash characters anywhere (code, docs, generated templates, commits).
- Stop-and-ask gates (do everything else around them, batch every ask into ONE message at the end): production deploys, publishing to npm, PyPI or any registry, posting to X or any outside channel, opening PRs or issues on repos the owner does not own, spending or moving real funds, signing mainnet transactions, paying an x402 endpoint on mainnet, creating accounts, destroying data that cannot be regenerated. Testnets, forks (anvil) and local validators are fine. Never use anvil or Hardhat default keys as payers or payees: their addresses are publicly swept; generate fresh keys.
- Secrets never go into git or the transcript. Keys live in mode-600 files under `~/.config/x402-deploy/`. Never read other sessions' environment variables or processes to find a key.
- Disk: `/home` is usually full on this machine. Clone and build in `/tmp` (`git clone --filter=blob:none https://github.com/nirholas/x402-deploy.git /tmp/11-scheme-upto`), pass `--cache /tmp/npm-cache` to npm, and push often because `/tmp` is wiped on restart.
- Build on the official x402 packages (`@x402/*`, Python `x402`) instead of hand-writing the wire format (TODO.md decision 2026-12-18). Don't onboard a new paid third-party API without the owner's yes.
- Docs and generated text promise only what the code does at run time. Never call Coinbase a "partner".
- Ports: tests listen on port 0. If you start a server by hand, use **6501** (and 6501 + 1 for a second process); never a port another order uses.
- When every definition-of-done line is verified: tick the matching box in `TODO.md` with the commit hash, and `git mv prompts/11-scheme-upto.md prompts/done/11-scheme-upto.md` in its own closing commit, then push. If only an owner step remains, leave the file where it is and add a dated `**Status (YYYY-MM-DD):**` line under the title naming that step.
- Append a dated entry to `prompts/PROGRESS.md` when you stop, finished or not: the order file name, commits pushed, tests run, what is left. Never edit an earlier entry.

## Step 0: re-derive the current state

```bash
df -h /home /tmp
git clone --filter=blob:none https://github.com/nirholas/x402-deploy.git /tmp/11-scheme-upto 2>/dev/null || git -C /tmp/11-scheme-upto pull --rebase
cd /tmp/11-scheme-upto && git log --oneline -8
grep -n "More schemes and chains" TODO.md; tail -30 prompts/PROGRESS.md
grep -rn "upto\|Upto" src tests | head
grep -n "scheme: \"exact\"\|ExactEvmScheme\|register(" src/gateway/x402-server.ts
grep -n "Step [0-9]" src/gateway/middleware.ts
curl -s -m 20 https://x402.org/facilitator/supported | jq -c '[.kinds[] | select(.scheme=="upto")]'
gh api repos/x402-foundation/x402/contents/specs/schemes/upto/scheme_upto_evm.md -H "Accept: application/vnd.github.raw" | sed -n 1,160p
npm ci --cache /tmp/npm-cache && npm test 2>&1 | tail -5
```

If `X402Server` already registers an `upto` scheme and a route can declare it, this landed: run the Definition of done checks, fix gaps, close out.

## What is known (re-verify)

- Spec `specs/schemes/upto/scheme_upto.md` and `scheme_upto_evm.md` (x402-foundation/x402 `main`): the client authorizes a maximum (`PaymentRequirements.amount`); the actual charge is decided after the handler runs; each authorization settles at most once; time-bound (`validAfter`, deadline). On EVM two transfer methods: EIP-3009 through `x402UptoERC3009Proxy` (pulls the maximum, pays the actual amount to `payTo`, refunds the rest; requires `extra.assetTransferMethod`) and Permit2 through `x402UptoPermit2Proxy` (transfers only the actual amount). `extra.facilitatorAddress` is the only address that may settle. `upto` cannot settle up front.
- `@x402/evm` 2.34.0 exports `./upto/server`, `./upto/client`, `./upto/facilitator`; `@x402/svm` has `./upto/*` too (out of scope here unless the gateway already takes Solana payments on main; Step 0 decides). The public `https://x402.org/facilitator` listed `upto` on `eip155:84532` with `extra.facilitatorAddress` on 2026-12-18.
- The gateway today (`src/gateway/middleware.ts`): price lookup, 402 if unpaid, decode `PAYMENT-SIGNATURE`, ledger claim, verify, settle, then run the route ("The resource is only released after the facilitator confirms settlement"), then `PAYMENT-RESPONSE`. `AGENTS.md`: verification stays fail-closed; release a resource only after the facilitator settles.
- Reconciling `upto` with that rule: verify before the handler, run the handler with its response buffered (not sent), read the actual charge, settle that amount, and only then flush the buffered response with `PAYMENT-RESPONSE`. If settlement fails, the client gets the payment error and never the body (the same rule the MCP spec uses). Streaming responses cannot be buffered this way: refuse `upto` on routes that stream, at config validation time.
- Pricing config (`src/types/config.ts` `RoutePricingSchema`): string or `{ price, currency, description, rateLimit, premium, route }`. There is no scheme field and no way for a handler to report usage yet. `src/gateway/pricing-engine.ts` holds dynamic pricing helpers; check whether any of it already models per-request usage.

## Tasks

1. Baseline: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`.
2. Config: route object gains `scheme: "exact" | "upto"` (default `exact`); for `upto`, `price` is the maximum. Validate that `upto` routes are on EVM networks the SDK supports. Document in `docs/configuration.md` and `docs/pricing.md` in the same commit.
3. Handler API: a small exported helper (for example `setX402Charge(res, "$0.0123")` or `res.locals.x402Charge`) that a route uses to report the actual amount; amounts above the maximum are clamped to the maximum and logged; no report means the full maximum is charged (say so in the docs).
4. `X402Server`: register `UptoEvmScheme` (`@x402/evm/upto/server`) next to `ExactEvmScheme`; `requirements()` takes the scheme; settlement takes the actual amount (read how the upto server scheme expects the settle amount to be passed: requirements override or a settle option).
5. Middleware: for `upto` routes, verify, run the handler into a buffer (wrap `res.write`/`res.end`/`res.json` for that request), settle the actual amount, then send status, headers, body and `PAYMENT-RESPONSE`; on settle failure send only the payment error; keep the ledger claim/complete semantics so a retried header returns the cached response and never settles twice. `exact` routes behave exactly as before.
6. Tests: (a) offline (`tests/unit/gateway-upto.test.ts`): `@x402/fetch` with `UptoEvmScheme` from `@x402/evm/upto/client` and a fresh key pays an `upto` route through a facilitator double that checks the signed maximum and records the settled amount; a handler reporting `$0.003` on a `$0.01` maximum settles 3000 atomic units; no report settles the maximum; over-report clamps; settle failure hides the body; replay returns the cached response with one settle. (b) Live testnet (skipped unless `X402_UPTO_TEST_SECRET` points at a Base Sepolia key with USDC, file `~/.config/x402-deploy/upto-base-sepolia.env` mode 600): pays through `https://x402.org/facilitator` and checks the receipt and the receiver's balance change equal the actual charge.
7. If no funded key exists, generate one, save it mode 600, print only the address, and put the faucet step (faucet.circle.com, Base Sepolia USDC) in the owner list.
8. Docs: "Usage-based pricing (upto)" in `docs/pricing.md`, `src/gateway/README.md`, `CHANGELOG.md` Unreleased "Added". Tick the `upto` part of **More schemes and chains** in `TODO.md`. Progress entry; close out.

## Definition of done

- [ ] A 402 for an `upto` route decodes to an `accepts` entry with `scheme: "upto"`, the maximum as `amount`, and `extra.facilitatorAddress` / `assetTransferMethod` as the scheme requires (test output).
- [ ] Offline tests (a) pass, including "settle failure hides the body" and "replay settles once".
- [ ] Live Base Sepolia test passed with a transaction hash and balance delta (in the report) or is skipped with the owner funding step listed.
- [ ] `exact` behavior unchanged: existing gateway, idempotency, settlement and interop tests pass.
- [ ] `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass; docs, `CHANGELOG.md`, `TODO.md`, `prompts/PROGRESS.md` updated; `git log origin/main --oneline -5` shows the commits.

## Never blocked

| Blocker | Answer |
|---|---|
| Buffering breaks a route that streams | Refuse `upto` for that route at config validation with a clear message; streaming stays on `exact`. |
| The upto server scheme's settle-amount API is unclear | Read `node_modules/@x402/evm/dist/esm/upto/server/*.d.mts` and the upstream `examples/typescript/servers/` upto example; follow the installed types. |
| The facilitator double cannot validate the proxy flow offline | Validate the signed authorization fields offline and leave the proxy transfer to the live testnet test. |
| The live facilitator refuses the settle amount | Decode its `errorReason`; check units (atomic), the maximum, and `facilitatorAddress`; fix test-first. |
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
