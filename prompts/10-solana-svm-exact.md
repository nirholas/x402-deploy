# Take payments on Solana: the gateway accepts `solana:*` networks through `@x402/svm` (`exact` scheme)

**How to run:** paste this whole file into a fresh Claude Code chat opened at the root of `nirholas/x402-deploy` (or say "run prompts/10-solana-svm-exact.md"). Self-contained; depends on no other order; safe to run alone, in any order and in parallel with every other order. Path: `prompts/10-solana-svm-exact.md`. Devnet only for any real transfer; nothing on Solana mainnet is signed.

**Priority:** P1 (Solana is in the config enum but refused at startup) · **Area:** gateway / chains · **Dev port:** 6491 · **Written:** 2026-12-18 · **Source:** `TODO.md`, "Migrate to x402 v2" > Progress, item **More schemes and chains** (Solana via `@x402/svm`). `upto` and `batch-settlement` have their own orders.

## Operating clause (binding)

- Read `CLAUDE.md` and `AGENTS.md` at the x402-deploy repo root first. They override this file where they disagree, except the push rule below, which is the owner's direct instruction.
- Finish 100% in this session. Never end with a question, an option list, a plan you did not execute, or "next steps" an agent could have done. Make the judgment call and note it in one line in the report.
- One task. Stay inside it. Bugs outside scope go in the report under "Found, not fixed".
- **Commit and push to `main` after every verified piece** (owner instruction 2026-12-18; the workspace can be wiped at any moment). `git pull --rebase` first, then `git push origin main`; never force-push, never open a PR or a branch. Work that does not build yet: push a snapshot to a hidden ref `git push origin HEAD:refs/wip/10-solana-svm-exact` (not a branch) and delete that ref (`git push origin :refs/wip/10-solana-svm-exact`) once the work is on main. This order is the owner's approval to push; it is NOT approval to deploy, publish or post.
- Commit identity: `nirholas <22895867+nirholas@users.noreply.github.com>` only. Check `git config user.email` before the first commit; never commit as `nich` or any other email.
- Stage explicit paths only (never `git add -A` / `git add .`); other sessions may run other orders in the same checkout. Never `git stash`, reset or revert files you did not change. Re-read a file right before editing it. Commit messages describe the diff: `type(scope): what changed and why`.
- Repo rules from `AGENTS.md`, binding here: payment verification stays fail-closed (release a resource only after the facilitator settles; keep the replay guard on the EIP-3009 nonce and the settlement ledger in `src/gateway/settlement.ts`); never log, store or request private keys in product code (`payment.wallet` is a public address; throwaway keys generated in memory inside a test are fine and never leave the test); change `src/types/config.ts` and the docs together; do not bump `version` in `package.json` and do not publish; do not add GitHub Actions workflows; match the existing code style; run `npm run lint`, `npm run typecheck` and `npm test` before every commit.
- From `CLAUDE.md`: run long commands in the background, and stop every process and terminal you start (servers, anvil, Redis) when its step is done, success or failure.
- Real implementations only: no mocks or fake data in product code, no placeholders, no TODO comments, no stubs, no commented-out code, no fake loading. Test doubles belong in `tests/` only. Bug fixes are test-first (failing test, fix, passing test, committed together).
- Never write the em-dash or en-dash characters anywhere (code, docs, generated templates, commits).
- Stop-and-ask gates (do everything else around them, batch every ask into ONE message at the end): production deploys, publishing to npm, PyPI or any registry, posting to X or any outside channel, opening PRs or issues on repos the owner does not own, spending or moving real funds, signing mainnet transactions, paying an x402 endpoint on mainnet, creating accounts, destroying data that cannot be regenerated. Testnets, forks (anvil) and local validators are fine. Never use anvil or Hardhat default keys as payers or payees: their addresses are publicly swept; generate fresh keys.
- Secrets never go into git or the transcript. Keys live in mode-600 files under `~/.config/x402-deploy/`. Never read other sessions' environment variables or processes to find a key.
- Disk: `/home` is usually full on this machine. Clone and build in `/tmp` (`git clone --filter=blob:none https://github.com/nirholas/x402-deploy.git /tmp/10-solana-svm-exact`), pass `--cache /tmp/npm-cache` to npm, and push often because `/tmp` is wiped on restart.
- Build on the official x402 packages (`@x402/*`, Python `x402`) instead of hand-writing the wire format (TODO.md decision 2026-12-18). Don't onboard a new paid third-party API without the owner's yes.
- Docs and generated text promise only what the code does at run time. Never call Coinbase a "partner".
- Ports: tests listen on port 0. If you start a server by hand, use **6491** (and 6491 + 1 for a second process); never a port another order uses.
- When every definition-of-done line is verified: tick the matching box in `TODO.md` with the commit hash, and `git mv prompts/10-solana-svm-exact.md prompts/done/10-solana-svm-exact.md` in its own closing commit, then push. If only an owner step remains, leave the file where it is and add a dated `**Status (YYYY-MM-DD):**` line under the title naming that step.
- Append a dated entry to `prompts/PROGRESS.md` when you stop, finished or not: the order file name, commits pushed, tests run, what is left. Never edit an earlier entry.

## Step 0: re-derive the current state

```bash
df -h /home /tmp
git clone --filter=blob:none https://github.com/nirholas/x402-deploy.git /tmp/10-solana-svm-exact 2>/dev/null || git -C /tmp/10-solana-svm-exact pull --rebase
cd /tmp/10-solana-svm-exact && git log --oneline -8
grep -n "More schemes and chains" TODO.md; tail -30 prompts/PROGRESS.md
grep -n "isSupportedNetwork\|ExactEvmScheme\|register(" src/gateway/x402-server.ts
grep -n "wallet:\|NetworkSchema" src/types/config.ts
grep -rn "@x402/svm" package.json src | head
npm view @x402/svm version exports --json --cache /tmp/npm-cache | head -20
curl -s -m 20 https://x402.org/facilitator/supported | jq -c '[.kinds[] | select(.network|startswith("solana"))]'
npm ci --cache /tmp/npm-cache && npm test 2>&1 | tail -5
```

If `X402Server` already registers an SVM scheme for `solana:*` and the config accepts a base58 wallet, this landed: run the Definition of done checks, fix gaps, close out.

## What is known (re-verify)

- `src/gateway/x402-server.ts`: `isSupportedNetwork(network)` returns `network.startsWith("eip155:")`; the constructor throws "network ... is not supported yet. Use an EVM network (eip155:*)" otherwise, and registers only `ExactEvmScheme` from `@x402/evm/exact/server`. `createTestFacilitator` derives the payer from an EVM `authorization.from`.
- `src/types/config.ts`: `NetworkSchema` already lists `solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp` (mainnet) and `solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1` (devnet), but `PaymentConfigSchema.wallet` is `/^0x[a-fA-F0-9]{40}$/` ("Invalid EVM address"), so no Solana config can validate. `src/gateway/types.ts` repeats the network union.
- `@x402/svm` 2.34.0 exports `./exact/server` (`ExactSvmScheme` for resource servers), `./exact/client`, `./exact/facilitator`, `./exact/v1/*`, plus `upto` and `batch-settlement` subpaths; it depends on `@solana/program-client-core` 8 and `@solana-program/token`. The default asset for Solana networks is USDC (check the scheme's default asset table in the installed `dist`).
- The public `https://x402.org/facilitator` listed `exact` v2 on `solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1` (devnet) with a `feePayer` in `extra` on 2026-12-18; Solana mainnet needs a facilitator that supports it (the CDP facilitator does, with keys; none are configured here).
- In the SVM `exact` scheme the client builds and partially signs a transfer transaction with the facilitator as fee payer (`extra.feePayer` from `/supported`); the facilitator co-signs and submits. The gateway's ledger (`src/gateway/settlement.ts`) keys on the payment header, so replay protection carries over; check what uniquely identifies a Solana payment (the transaction's signature/blockhash) and that a resubmitted header is refused.
- `tests/unit/gateway-client-interop.test.ts` is the EVM pattern to mirror: a real `@x402/fetch` client with a fresh key against the gateway and a facilitator double that checks the signature offline.

## Tasks

1. Baseline: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`.
2. Config: `payment.wallet` validates per network (EVM `0x` address for `eip155:*`, base58 32-byte public key for `solana:*`); implement as a `superRefine` on the payment object so the error names the network. Update `docs/configuration.md` and `docs/networks.md` in the same commit.
3. Add `@x402/svm` (same version as `@x402/core`). In `X402Server`, register `ExactSvmScheme` for `solana:*` networks; make `isSupportedNetwork` accept Solana networks the SDK has a default asset for; keep the clear startup error for anything else (BSC stays refused until it has a default asset). Make `createTestFacilitator` derive the payer for SVM payloads too (decode the transaction's transfer source owner, or the scheme's helper), so test mode works on Solana.
4. `x402-deploy init` and `status`: offer Solana devnet/mainnet where networks are chosen (check `src/cli/commands/init.ts` and the network prompts), and make `status` show the facilitator's `/supported` result for the configured Solana network (and a clear warning when the facilitator does not list it).
5. Tests: (a) offline interop (`tests/unit/gateway-svm-interop.test.ts`): `@x402/fetch` client with `ExactSvmScheme` from `@x402/svm/exact/client` and a fresh keypair pays the gateway on `solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1`; the facilitator double verifies the partially signed transaction offline (signature valid, transfer of the right amount of the right mint to the `payTo` associated token account, fee payer = the advertised one); expect 200 and `PAYMENT-RESPONSE`; a replayed header is refused. (b) config validation tests for both address kinds. (c) optional live devnet test, skipped unless `X402_SVM_TEST_SECRET` (a devnet keypair holding devnet USDC, saved mode 600 in `~/.config/x402-deploy/svm-devnet.env`) is set: pays through `https://x402.org/facilitator` and checks the signature on devnet with `getSignatureStatuses`.
6. If no funded devnet key exists, generate a fresh devnet keypair, save it mode 600, print only its public key, and put the funding step in the owner list (devnet USDC from faucet.circle.com, Solana Devnet; devnet SOL is not needed by the payer because the facilitator pays fees).
7. Docs: `docs/networks.md` (Solana rows, facilitator support per network), `README.md` networks line, `CHANGELOG.md` Unreleased "Added: Solana payments (exact)". Tick the Solana part of **More schemes and chains** in `TODO.md`. Progress entry; close out.

## Definition of done

- [ ] A config with `network: "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1"` and a base58 wallet validates; the gateway starts and a 402 decodes to an `accepts` entry with the Solana network, the USDC mint as `asset`, and `extra.feePayer` (test output).
- [ ] The offline SVM interop test pays and gets 200 with `PAYMENT-RESPONSE`; replay is refused.
- [ ] EVM tests still pass unchanged; BSC still fails at startup with the clear error.
- [ ] Live devnet test passed with a signature (in the report) or is skipped with the owner funding step listed.
- [ ] `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass; docs, `CHANGELOG.md`, `TODO.md`, `prompts/PROGRESS.md` updated; `git log origin/main --oneline -5` shows the commits.

## Never blocked

| Blocker | Answer |
|---|---|
| Verifying a Solana transaction offline in the test double is hard | Use `@solana/kit` (already a transitive dependency of `@x402/svm`) to decode the wire transaction and verify the payer signature; check the transfer instruction fields. No RPC needed. |
| The SDK needs an RPC for requirements (for example the fee payer or mint decimals) | Use the facilitator's `/supported` `extra.feePayer` and the scheme's static asset table; the test facilitator double returns a fee payer you generate. |
| No devnet USDC | Owner step (browser faucet). The offline test proves the integration meanwhile. |
| Devnet RPC rate-limits | Use `https://api.devnet.solana.com` with backoff, or another public devnet RPC. |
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
