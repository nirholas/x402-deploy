# The "Done when" proof: a real `@x402/fetch` client pays the gateway through a real facilitator, and every header decodes to the spec shapes

**How to run:** paste this whole file into a fresh Claude Code chat opened at the root of `nirholas/x402-deploy` (or say "run prompts/14-e2e-real-client-through-facilitator.md"). Self-contained; depends on no other order; safe to run alone, in any order and in parallel with every other order. Path: `prompts/14-e2e-real-client-through-facilitator.md`. Settles on a local fork (and optionally Base Sepolia); never on mainnet.

**Priority:** P1 (this is the migration's acceptance test) · **Area:** tests / end to end · **Dev port:** 6531 · **Written:** 2026-12-18 · **Source:** `TODO.md`, "Migrate to x402 v2" > **Done when**: "An end-to-end test pays the gateway with a real v2 client (`@x402/fetch`) through the facilitator, and the 402, payment and response headers all decode to the shapes in the spec."

## Operating clause (binding)

- Read `CLAUDE.md` and `AGENTS.md` at the x402-deploy repo root first. They override this file where they disagree, except the push rule below, which is the owner's direct instruction.
- Finish 100% in this session. Never end with a question, an option list, a plan you did not execute, or "next steps" an agent could have done. Make the judgment call and note it in one line in the report.
- One task. Stay inside it. Bugs outside scope go in the report under "Found, not fixed".
- **Commit and push to `main` after every verified piece** (owner instruction 2026-12-18; the workspace can be wiped at any moment). `git pull --rebase` first, then `git push origin main`; never force-push, never open a PR or a branch. Work that does not build yet: push a snapshot to a hidden ref `git push origin HEAD:refs/wip/14-e2e-real-client-through-facilitator` (not a branch) and delete that ref (`git push origin :refs/wip/14-e2e-real-client-through-facilitator`) once the work is on main. This order is the owner's approval to push; it is NOT approval to deploy, publish or post.
- Commit identity: `nirholas <22895867+nirholas@users.noreply.github.com>` only. Check `git config user.email` before the first commit; never commit as `nich` or any other email.
- Stage explicit paths only (never `git add -A` / `git add .`); other sessions may run other orders in the same checkout. Never `git stash`, reset or revert files you did not change. Re-read a file right before editing it. Commit messages describe the diff: `type(scope): what changed and why`.
- Repo rules from `AGENTS.md`, binding here: payment verification stays fail-closed (release a resource only after the facilitator settles; keep the replay guard on the EIP-3009 nonce and the settlement ledger in `src/gateway/settlement.ts`); never log, store or request private keys in product code (`payment.wallet` is a public address; throwaway keys generated in memory inside a test are fine and never leave the test); change `src/types/config.ts` and the docs together; do not bump `version` in `package.json` and do not publish; do not add GitHub Actions workflows; match the existing code style; run `npm run lint`, `npm run typecheck` and `npm test` before every commit.
- From `CLAUDE.md`: run long commands in the background, and stop every process and terminal you start (servers, anvil, Redis) when its step is done, success or failure.
- Real implementations only: no mocks or fake data in product code, no placeholders, no TODO comments, no stubs, no commented-out code, no fake loading. Test doubles belong in `tests/` only. Bug fixes are test-first (failing test, fix, passing test, committed together).
- Never write the em-dash or en-dash characters anywhere (code, docs, generated templates, commits).
- Stop-and-ask gates (do everything else around them, batch every ask into ONE message at the end): production deploys, publishing to npm, PyPI or any registry, posting to X or any outside channel, opening PRs or issues on repos the owner does not own, spending or moving real funds, signing mainnet transactions, paying an x402 endpoint on mainnet, creating accounts, destroying data that cannot be regenerated. Testnets, forks (anvil) and local validators are fine. Never use anvil or Hardhat default keys as payers or payees: their addresses are publicly swept; generate fresh keys.
- Secrets never go into git or the transcript. Keys live in mode-600 files under `~/.config/x402-deploy/`. Never read other sessions' environment variables or processes to find a key.
- Disk: `/home` is usually full on this machine. Clone and build in `/tmp` (`git clone --filter=blob:none https://github.com/nirholas/x402-deploy.git /tmp/14-e2e-real-client-through-facilitator`), pass `--cache /tmp/npm-cache` to npm, and push often because `/tmp` is wiped on restart.
- Build on the official x402 packages (`@x402/*`, Python `x402`) instead of hand-writing the wire format (TODO.md decision 2026-12-18). Don't onboard a new paid third-party API without the owner's yes.
- Docs and generated text promise only what the code does at run time. Never call Coinbase a "partner".
- Ports: tests listen on port 0. If you start a server by hand, use **6531** (and 6531 + 1 for a second process); never a port another order uses.
- When every definition-of-done line is verified: tick the matching box in `TODO.md` with the commit hash, and `git mv prompts/14-e2e-real-client-through-facilitator.md prompts/done/14-e2e-real-client-through-facilitator.md` in its own closing commit, then push. If only an owner step remains, leave the file where it is and add a dated `**Status (YYYY-MM-DD):**` line under the title naming that step.
- Append a dated entry to `prompts/PROGRESS.md` when you stop, finished or not: the order file name, commits pushed, tests run, what is left. Never edit an earlier entry.

## Step 0: re-derive the current state

```bash
df -h /home /tmp
git clone --filter=blob:none https://github.com/nirholas/x402-deploy.git /tmp/14-e2e-real-client-through-facilitator 2>/dev/null || git -C /tmp/14-e2e-real-client-through-facilitator pull --rebase
cd /tmp/14-e2e-real-client-through-facilitator && git log --oneline -8
grep -n "Done when" -A2 TODO.md; tail -30 prompts/PROGRESS.md
ls tests/e2e; cat vitest.e2e.config.ts | head -30
# Does the repo's own facilitator speak v2 on main today?
grep -n "@x402/core" x402-facilitator/package.json; grep -n "x402Version" x402-facilitator/src/routes/supported.ts
which anvil || ls /tmp/foundry/bin 2>/dev/null
npm view @x402/core exports --json --cache /tmp/npm-cache | jq -r '.[0] // . | keys[]' | grep schemas
npm ci --cache /tmp/npm-cache && npm run build && npm run test:e2e 2>&1 | tail -5
```

If `tests/e2e/` already has a test that pays through a facilitator over HTTP with `@x402/fetch` and settles on a chain, this landed: run the Definition of done checks, fix gaps, close out.

## What is known (re-verify)

- Today's closest proof is `tests/unit/gateway-client-interop.test.ts`: `@x402/fetch` (`wrapFetchWithPayment`, `x402Client`, `decodePaymentResponseHeader`) with `ExactEvmScheme` from `@x402/evm/exact/client` and a fresh key pays `x402Middleware` in-process, but the facilitator is an in-process double that checks the EIP-712 signature and fakes settlement (transaction `0xabab...`). No HTTP facilitator, no chain. It is a unit test; this order adds the end-to-end one.
- E2E runner: `npm run test:e2e` uses `vitest.e2e.config.ts` (`tests/e2e/**/*.test.ts`, 60 s timeouts, single fork, `retry: 1`, `setupFiles: ./tests/setup.ts`). `tests/e2e/full-flow.test.ts` drives the built CLI (`dist/cli/index.js`) and skips when it is not built.
- The gateway: `wrapExpressApp({ config, app })` (`src/gateway/express-wrapper.ts`) or `x402Middleware({ config })` (`src/gateway/middleware.ts`); the facilitator comes from `config.payment.facilitator`, defaulting to `https://x402.org/facilitator`. `X402Server` (`src/gateway/x402-server.ts`) talks to it with `HTTPFacilitatorClient` (`/supported`, `/verify`, `/settle`).
- Facilitator choice, decided by Step 0 so this order never waits: if `x402-facilitator/` on main is built on `@x402/core` and its `/supported` returns v2 kinds, run THAT service as a child process (it is the repo's facilitator, and the TODO says "through the facilitator"). If not, serve the SDK's own facilitator over HTTP inside the test: `x402Facilitator` from `@x402/core/facilitator` with `ExactEvmScheme` from `@x402/evm/exact/facilitator` and `toFacilitatorEvmSigner` (upstream example `examples/typescript/facilitator/basic/index.ts`), exposed as `GET /supported`, `POST /verify`, `POST /settle` on a free port. Write the test so the facilitator is one pluggable start function, and add the repo-facilitator variant as a second `describe` that runs only when the Step 0 check is true, so it switches on by itself once the repo's facilitator speaks v2.
- Chain: a local anvil fork of Base Sepolia (`anvil --fork-url https://sepolia.base.org --port 6532 --fork-block-number <recent>`), USDC at `0x036CbD53842c5426634e7929541eC2318f3dCF7e` (6 decimals, EIP-712 domain name `USDC`, version `2`; check the gateway's 402 `extra` for the exact values), payer balance dealt with `anvil_setStorageAt` (FiatToken v2 balances mapping slot 9), facilitator key given ETH with `anvil_setBalance`. Fresh keys only, generated in memory; never anvil default accounts.
- Spec shapes: `specs/x402-specification-v2.md` and `specs/transports-v2/http.md` on `x402-foundation/x402` `main`. `@x402/core/schemas` exports the zod schemas for `PaymentRequired`, `PaymentPayload` and `SettleResponse`; validate decoded headers with them, plus explicit field assertions so a schema loosening upstream cannot hide a regression.

## Tasks

1. Baseline: `npm ci`, `npm run build`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`.
2. Foundry: if `anvil` is missing, install into `/tmp` (`curl -L https://foundry.paradigm.xyz | FOUNDRY_DIR=/tmp/foundry bash && /tmp/foundry/bin/foundryup`) or use `docker run --rm -p 6532:8545 ghcr.io/foundry-rs/foundry anvil --host 0.0.0.0 ...`. The test finds anvil via `ANVIL_BIN` or `PATH` and skips with a one-line reason when absent.
3. Write `tests/e2e/x402-v2-payment.test.ts`:
   a. `beforeAll`: start anvil (fork, pinned block), deal USDC to a fresh payer, fund a fresh facilitator key with ETH, start the facilitator (per the Step 0 choice) on port 0 or 6533, start the gateway with `wrapExpressApp` and a real config (`network: "eip155:84532"`, `wallet` = a fresh receiver address, `facilitator` = the local facilitator URL, `pricing.routes["GET /api/weather"] = "$0.01"`) on port 0. `afterAll` stops all three.
   b. Unpaid `GET` returns 402; decode `PAYMENT-REQUIRED` with `decodePaymentRequiredHeader` and validate: `x402Version === 2`, `resource.url` ends with `/api/weather`, `accepts[0]` has `scheme: "exact"`, `network: "eip155:84532"`, `amount: "10000"`, `asset` = the USDC address, `payTo` = the receiver, `maxTimeoutSeconds` > 0, `extra.name`/`extra.version` = the token's EIP-712 domain read on chain (`name()` and `version()` or `eip712Domain()`).
   c. Paid call with `wrapFetchWithPayment(fetch, new x402Client().register("eip155:84532", new ExactEvmScheme(toClientEvmSigner(account))))` around a recording fetch that captures the outgoing `PAYMENT-SIGNATURE`: decode it (`decodePaymentSignatureHeader`) and validate `x402Version: 2`, `accepted` deep-equals the chosen requirement, `payload.authorization` fields (`from` = payer, `to` = receiver, `value` = `amount`, time window, 32-byte nonce) and a 65-byte signature.
   d. Response is 200 with the route body; decode `PAYMENT-RESPONSE` (`decodePaymentResponseHeader`) and validate `success: true`, `network`, `payer`, 32-byte `transaction`; then on anvil: `getTransactionReceipt` status `success`, receiver USDC balance +10000, payer -10000, and `authorizationState(payer, nonce)` is true on the token.
   e. Replay: send the same `PAYMENT-SIGNATURE` again with plain fetch: the gateway answers with the cached result and the chain shows no second transfer (balances unchanged).
   f. v1 client: a request with `X-PAYMENT` gets 402 with the "server speaks v2" code.
4. Optional live leg, skipped unless `X402_E2E_BASE_SEPOLIA_SECRET` is set (a Base Sepolia key with USDC, kept mode 600 in `~/.config/x402-deploy/e2e-base-sepolia.env`): the same paid call against `https://x402.org/facilitator`, transaction checked on `https://sepolia.base.org`. If no funded key exists, generate one, save it mode 600, print only the address, and add the faucet step (faucet.circle.com, Base Sepolia USDC) to the owner list.
5. Make `npm run test:e2e` run it (it matches the include glob); make sure `npm test` (unit config) does not pick it up. Mention the command in `README.md` (testing section) and `CONTRIBUTING.md` if it lists test commands.
6. Tick **Done when** in `TODO.md` only if the run used a real HTTP facilitator and a real chain (the fork counts); say which facilitator variant ran. Progress entry; close out.

## Definition of done

- [ ] `npm run test:e2e -- tests/e2e/x402-v2-payment.test.ts` passes with anvil present (full output in the report, including the settlement transaction hash on the fork and the balance deltas).
- [ ] All three headers are decoded and validated against `@x402/core/schemas` and explicit field checks (code in the diff).
- [ ] Replay causes no second transfer (balance assertion), and the v1 header gets the v2 explanation.
- [ ] The repo-facilitator variant runs when `x402-facilitator` speaks v2, and is skipped with a reason otherwise (output shows which).
- [ ] `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass; `TODO.md`, `prompts/PROGRESS.md` updated; `git log origin/main --oneline -5` shows the commits.

## Never blocked

| Blocker | Answer |
|---|---|
| Fork RPC rate-limits | Pin `--fork-block-number`, use `https://base-sepolia-rpc.publicnode.com` as the fork URL, retry once. |
| The SDK facilitator refuses the fork's chain id | The fork keeps chain id 84532; if the SDK needs an explicit chain, pass `baseSepolia` from `viem/chains` with the anvil RPC URL. |
| The repo's facilitator does not start (env) | Give it `FACILITATOR_PRIVATE_KEY` (the fresh in-memory key, passed only through the child's env), `ENABLE_BASE_SEPOLIA=true`, `BASE_SEPOLIA_RPC_URL` = the anvil URL, `PORT`; if it still fails, record the error and let the SDK-facilitator variant carry the proof. |
| USDC domain name differs on Base Sepolia | Read `name()`/`version()` from the token on the fork and compare with the 402's `extra`; a mismatch is a real gateway bug: fix it test-first. |
| Docker not allowed and foundry install fails | Skip with the reason, keep the test committed, and put "install foundry on the test host" in the owner list. |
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
