# Sub-cent calls without per-call gas: support the x402 `batch-settlement` scheme (payment channels, vouchers, batched claims)

**How to run:** paste this whole file into a fresh Claude Code chat opened at the root of `nirholas/x402-deploy` (or say "run prompts/12-scheme-batch-settlement.md"). Self-contained; depends on no other order; safe to run alone, in any order and in parallel with every other order. Path: `prompts/12-scheme-batch-settlement.md`. Local forks and testnets only.

**Priority:** P3 · **Area:** gateway / schemes · **Dev port:** 6511 · **Written:** 2026-12-18 · **Source:** `TODO.md`, "Migrate to x402 v2" > Progress, item **More schemes and chains** (`batch-settlement`). Solana and `upto` have their own orders.

## Operating clause (binding)

- Read `CLAUDE.md` and `AGENTS.md` at the x402-deploy repo root first. They override this file where they disagree, except the push rule below, which is the owner's direct instruction.
- Finish 100% in this session. Never end with a question, an option list, a plan you did not execute, or "next steps" an agent could have done. Make the judgment call and note it in one line in the report.
- One task. Stay inside it. Bugs outside scope go in the report under "Found, not fixed".
- **Commit and push to `main` after every verified piece** (owner instruction 2026-12-18; the workspace can be wiped at any moment). `git pull --rebase` first, then `git push origin main`; never force-push, never open a PR or a branch. Work that does not build yet: push a snapshot to a hidden ref `git push origin HEAD:refs/wip/12-scheme-batch-settlement` (not a branch) and delete that ref (`git push origin :refs/wip/12-scheme-batch-settlement`) once the work is on main. This order is the owner's approval to push; it is NOT approval to deploy, publish or post.
- Commit identity: `nirholas <22895867+nirholas@users.noreply.github.com>` only. Check `git config user.email` before the first commit; never commit as `nich` or any other email.
- Stage explicit paths only (never `git add -A` / `git add .`); other sessions may run other orders in the same checkout. Never `git stash`, reset or revert files you did not change. Re-read a file right before editing it. Commit messages describe the diff: `type(scope): what changed and why`.
- Repo rules from `AGENTS.md`, binding here: payment verification stays fail-closed (release a resource only after the facilitator settles; keep the replay guard on the EIP-3009 nonce and the settlement ledger in `src/gateway/settlement.ts`); never log, store or request private keys in product code (`payment.wallet` is a public address; throwaway keys generated in memory inside a test are fine and never leave the test); change `src/types/config.ts` and the docs together; do not bump `version` in `package.json` and do not publish; do not add GitHub Actions workflows; match the existing code style; run `npm run lint`, `npm run typecheck` and `npm test` before every commit.
- From `CLAUDE.md`: run long commands in the background, and stop every process and terminal you start (servers, anvil, Redis) when its step is done, success or failure.
- Real implementations only: no mocks or fake data in product code, no placeholders, no TODO comments, no stubs, no commented-out code, no fake loading. Test doubles belong in `tests/` only. Bug fixes are test-first (failing test, fix, passing test, committed together).
- Never write the em-dash or en-dash characters anywhere (code, docs, generated templates, commits).
- Stop-and-ask gates (do everything else around them, batch every ask into ONE message at the end): production deploys, publishing to npm, PyPI or any registry, posting to X or any outside channel, opening PRs or issues on repos the owner does not own, spending or moving real funds, signing mainnet transactions, paying an x402 endpoint on mainnet, creating accounts, destroying data that cannot be regenerated. Testnets, forks (anvil) and local validators are fine. Never use anvil or Hardhat default keys as payers or payees: their addresses are publicly swept; generate fresh keys.
- Secrets never go into git or the transcript. Keys live in mode-600 files under `~/.config/x402-deploy/`. Never read other sessions' environment variables or processes to find a key.
- Disk: `/home` is usually full on this machine. Clone and build in `/tmp` (`git clone --filter=blob:none https://github.com/nirholas/x402-deploy.git /tmp/12-scheme-batch-settlement`), pass `--cache /tmp/npm-cache` to npm, and push often because `/tmp` is wiped on restart.
- Build on the official x402 packages (`@x402/*`, Python `x402`) instead of hand-writing the wire format (TODO.md decision 2026-12-18). Don't onboard a new paid third-party API without the owner's yes.
- Docs and generated text promise only what the code does at run time. Never call Coinbase a "partner".
- Ports: tests listen on port 0. If you start a server by hand, use **6511** (and 6511 + 1 for a second process); never a port another order uses.
- When every definition-of-done line is verified: tick the matching box in `TODO.md` with the commit hash, and `git mv prompts/12-scheme-batch-settlement.md prompts/done/12-scheme-batch-settlement.md` in its own closing commit, then push. If only an owner step remains, leave the file where it is and add a dated `**Status (YYYY-MM-DD):**` line under the title naming that step.
- Append a dated entry to `prompts/PROGRESS.md` when you stop, finished or not: the order file name, commits pushed, tests run, what is left. Never edit an earlier entry.

## Step 0: re-derive the current state

```bash
df -h /home /tmp
git clone --filter=blob:none https://github.com/nirholas/x402-deploy.git /tmp/12-scheme-batch-settlement 2>/dev/null || git -C /tmp/12-scheme-batch-settlement pull --rebase
cd /tmp/12-scheme-batch-settlement && git log --oneline -8
grep -n "More schemes and chains" TODO.md; tail -30 prompts/PROGRESS.md
grep -rn "batch-settlement\|batchSettlement\|BatchSettlement" src tests | head
curl -s -m 20 https://x402.org/facilitator/supported | jq -c '[.kinds[] | select(.scheme=="batch-settlement")]'
for f in scheme_batch_settlement.md scheme_batch_settlement_evm.md; do gh api repos/x402-foundation/x402/contents/specs/schemes/batch-settlement/$f -H "Accept: application/vnd.github.raw" | sed -n 1,200p; done
npm view @x402/evm exports --json --cache /tmp/npm-cache | jq -r '.[0] // . | keys[]' | grep batch
npm ci --cache /tmp/npm-cache && npm test 2>&1 | tail -5
```

If `X402Server` already registers a batch-settlement scheme and a claim path exists, this landed: run the Definition of done checks, fix gaps, close out.

## What is known (re-verify)

- Spec `specs/schemes/batch-settlement/scheme_batch_settlement.md`: the client sends a commitment; verification checks it, "settlement" stores it and returns a commitment identifier (not a transaction hash); value moves later through redemption. Dynamic pricing: the client commits up to `amount`, the server may charge less and reports the actual charge.
- EVM binding `scheme_batch_settlement_evm.md`: capital-backed unidirectional payment channels in an `x402BatchSettlement` contract; `channelId = EIP712Hash(ChannelConfig)` (payer, payerAuthorizer, receiver, receiverAuthorizer, token, salt...); deposits via `eip3009` or Permit2; each request carries a voucher with a cumulative `maxClaimableAmount`; the server tracks `chargedCumulativeAmount` per channel; the server claims the latest voucher per channel with `claimWithSignature(claims, signature)` (aggregating channels), then `settle` sweeps claimed funds to `receiver`; cooperative refunds and a timed-withdrawal escape hatch protect the payer. Two voucher-management modes: self-managed by the resource server (default) or facilitator-managed.
- `@x402/evm` 2.34.0 exports `./batch-settlement`, `./batch-settlement/client`, `./batch-settlement/server`, `./batch-settlement/server/file-storage`, `./batch-settlement/server/redis-storage`, `./batch-settlement/facilitator`, `./batch-settlement/client/file-storage`. The upstream example facilitator is `examples/typescript/facilitator/batch-settlement/index.ts` on `x402-foundation/x402`.
- The public `https://x402.org/facilitator` listed `batch-settlement` on `eip155:84532` on 2026-12-18.
- The gateway today settles per request before releasing the route (`src/gateway/middleware.ts`), with the replay ledger in `src/gateway/settlement.ts`. AGENTS.md: release a resource only after the facilitator settles. For batch-settlement, "settled" means the facilitator (or the server-side scheme) verified the voucher against the on-chain channel balance and stored it; serve only after that, never on an unverified voucher.
- `x402-deploy withdraw` (`src/cli/commands/withdraw.ts`) posts to a `/withdraw` endpoint no facilitator has. Batch settlement is the one place where the seller really must act to collect (claim + settle). A claim command belongs to this order; the withdraw command itself is another order's subject, so do not edit `withdraw.ts` here.

## Tasks

1. Baseline: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`. Read the spec files and the installed `batch-settlement/server` and `facilitator` types end to end before designing.
2. Config: route `scheme: "batch-settlement"` (the route object already in `src/types/config.ts`; add the `scheme` field if no other order has, accepting `exact` too), plus `payment.batchSettlement` with voucher storage (`memory` | `file` path | `redis` URL) and claim policy (minimum unclaimed amount, maximum age). Document in `docs/configuration.md` in the same commit.
3. `X402Server`: register the batch-settlement server scheme with the configured storage (`server/file-storage` or `server/redis-storage`); requirements for batch routes; after the handler, record the actual charge per channel as the scheme expects. Voucher storage must survive restarts when `file` or `redis` is configured, because unclaimed vouchers are money.
4. Claim path, without ever touching a private key (AGENTS.md: never log, store or request private keys): a CLI command `x402-deploy claim` (new file `src/cli/commands/claim.ts`, registered in `src/cli/index.ts` and in `src/cli/commands/completions.ts`) that reads the voucher store and shows per-channel unclaimed totals. For collection it supports the two modes the binding defines: facilitator-managed (the facilitator holds the receiver-authorizer role and claims; the command asks the facilitator to claim if the SDK exposes that call, and shows the result) and self-managed (the command prints the exact `claimWithSignature` and `settle` call data, the contract address and the EIP-712 payload the receiver authorizer must sign, ready for the owner's own wallet or `cast`). Document both. The command itself never signs or sends a transaction.
5. Tests: (a) offline unit tests for config, requirements shape, voucher accounting (cumulative amounts, dynamic charge, out-of-order and replayed vouchers refused). (b) Fork integration test (skipped with a clear message when `anvil` is absent; install foundry into `/tmp` if needed): `anvil --fork-url https://sepolia.base.org --port 6512`, fresh payer and receiver keys, USDC dealt with `anvil_setStorageAt`, the SDK facilitator from `@x402/evm/batch-settlement/facilitator` in-process, a `@x402/fetch` client with the batch-settlement client scheme opens a channel, pays ten requests, then `x402-deploy claim` prints the claim data, the test signs it with the in-memory receiver-authorizer key and submits `claimWithSignature` and `settle` on the fork, and the receiver's USDC balance rises by the sum of actual charges. If the `x402BatchSettlement` contract is not on Base Sepolia at the fork block, deploy it on the fork from the upstream sources or say why you could not.
6. Docs: "Batched micropayments (batch-settlement)" in `docs/pricing.md`, the `claim` command in `README.md` and `docs/`, `CHANGELOG.md` Unreleased "Added". Tick the batch-settlement part of **More schemes and chains** in `TODO.md`. Progress entry; close out.

## Definition of done

- [ ] A 402 for a batch route decodes to an `accepts` entry with `scheme: "batch-settlement"` per the EVM binding (test output).
- [ ] Offline voucher tests pass; replayed or lower-cumulative vouchers are refused.
- [ ] Fork test: ten paid requests, one claim + settle, receiver balance delta equals the summed charges (output in the report), or skipped with its message and the reason.
- [ ] `x402-deploy claim` never signs or sends a transaction and never reads a private key (test asserts no RPC write call; `grep -n "privateKey\|PRIVATE_KEY" src/cli/commands/claim.ts` prints nothing).
- [ ] Existing gateway tests pass; `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass; docs, `CHANGELOG.md`, `TODO.md`, `prompts/PROGRESS.md` updated; `git log origin/main --oneline -5` shows the commits.

## Never blocked

| Blocker | Answer |
|---|---|
| The channel contract address per network is unknown | Read it from the installed `@x402/evm` batch-settlement constants; on the fork, check code exists at that address (`eth_getCode`). |
| Redis storage needs a server | `redis-server --port 6513 --save '' --daemonize yes` for the test; stop it after. |
| The scheme's server API does not fit the per-request middleware | Follow the upstream server example for batch-settlement; adapt the middleware with a branch for this scheme rather than bending the `exact` path. |
| A receiver-authorizer key is needed for the fork test | Generate a fresh one in memory inside the test; never write it to disk. |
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
