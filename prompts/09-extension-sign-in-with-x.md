# Support the x402 `sign-in-with-x` extension: wallets that already paid sign in instead of paying again

**How to run:** paste this whole file into a fresh Claude Code chat opened at the root of `nirholas/x402-deploy` (or say "run prompts/09-extension-sign-in-with-x.md"). Self-contained; depends on no other order; safe to run alone, in any order and in parallel with every other order. Path: `prompts/09-extension-sign-in-with-x.md`.

**Priority:** P3 · **Area:** gateway / extensions · **Dev port:** 6481 · **Written:** 2026-12-18 · **Source:** `TODO.md`, "Migrate to x402 v2" > Progress, item **Extensions** (`sign-in-with-x`). `bazaar` and `payment_identifier` have their own orders.

## Operating clause (binding)

- Read `CLAUDE.md` and `AGENTS.md` at the x402-deploy repo root first. They override this file where they disagree, except the push rule below, which is the owner's direct instruction.
- Finish 100% in this session. Never end with a question, an option list, a plan you did not execute, or "next steps" an agent could have done. Make the judgment call and note it in one line in the report.
- One task. Stay inside it. Bugs outside scope go in the report under "Found, not fixed".
- **Commit and push to `main` after every verified piece** (owner instruction 2026-12-18; the workspace can be wiped at any moment). `git pull --rebase` first, then `git push origin main`; never force-push, never open a PR or a branch. Work that does not build yet: push a snapshot to a hidden ref `git push origin HEAD:refs/wip/09-extension-sign-in-with-x` (not a branch) and delete that ref (`git push origin :refs/wip/09-extension-sign-in-with-x`) once the work is on main. This order is the owner's approval to push; it is NOT approval to deploy, publish or post.
- Commit identity: `nirholas <22895867+nirholas@users.noreply.github.com>` only. Check `git config user.email` before the first commit; never commit as `nich` or any other email.
- Stage explicit paths only (never `git add -A` / `git add .`); other sessions may run other orders in the same checkout. Never `git stash`, reset or revert files you did not change. Re-read a file right before editing it. Commit messages describe the diff: `type(scope): what changed and why`.
- Repo rules from `AGENTS.md`, binding here: payment verification stays fail-closed (release a resource only after the facilitator settles; keep the replay guard on the EIP-3009 nonce and the settlement ledger in `src/gateway/settlement.ts`); never log, store or request private keys in product code (`payment.wallet` is a public address; throwaway keys generated in memory inside a test are fine and never leave the test); change `src/types/config.ts` and the docs together; do not bump `version` in `package.json` and do not publish; do not add GitHub Actions workflows; match the existing code style; run `npm run lint`, `npm run typecheck` and `npm test` before every commit.
- From `CLAUDE.md`: run long commands in the background, and stop every process and terminal you start (servers, anvil, Redis) when its step is done, success or failure.
- Real implementations only: no mocks or fake data in product code, no placeholders, no TODO comments, no stubs, no commented-out code, no fake loading. Test doubles belong in `tests/` only. Bug fixes are test-first (failing test, fix, passing test, committed together).
- Never write the em-dash or en-dash characters anywhere (code, docs, generated templates, commits).
- Stop-and-ask gates (do everything else around them, batch every ask into ONE message at the end): production deploys, publishing to npm, PyPI or any registry, posting to X or any outside channel, opening PRs or issues on repos the owner does not own, spending or moving real funds, signing mainnet transactions, paying an x402 endpoint on mainnet, creating accounts, destroying data that cannot be regenerated. Testnets, forks (anvil) and local validators are fine. Never use anvil or Hardhat default keys as payers or payees: their addresses are publicly swept; generate fresh keys.
- Secrets never go into git or the transcript. Keys live in mode-600 files under `~/.config/x402-deploy/`. Never read other sessions' environment variables or processes to find a key.
- Disk: `/home` is usually full on this machine. Clone and build in `/tmp` (`git clone --filter=blob:none https://github.com/nirholas/x402-deploy.git /tmp/09-extension-sign-in-with-x`), pass `--cache /tmp/npm-cache` to npm, and push often because `/tmp` is wiped on restart.
- Build on the official x402 packages (`@x402/*`, Python `x402`) instead of hand-writing the wire format (TODO.md decision 2026-12-18). Don't onboard a new paid third-party API without the owner's yes.
- Docs and generated text promise only what the code does at run time. Never call Coinbase a "partner".
- Ports: tests listen on port 0. If you start a server by hand, use **6481** (and 6481 + 1 for a second process); never a port another order uses.
- When every definition-of-done line is verified: tick the matching box in `TODO.md` with the commit hash, and `git mv prompts/09-extension-sign-in-with-x.md prompts/done/09-extension-sign-in-with-x.md` in its own closing commit, then push. If only an owner step remains, leave the file where it is and add a dated `**Status (YYYY-MM-DD):**` line under the title naming that step.
- Append a dated entry to `prompts/PROGRESS.md` when you stop, finished or not: the order file name, commits pushed, tests run, what is left. Never edit an earlier entry.

## Step 0: re-derive the current state

```bash
df -h /home /tmp
git clone --filter=blob:none https://github.com/nirholas/x402-deploy.git /tmp/09-extension-sign-in-with-x 2>/dev/null || git -C /tmp/09-extension-sign-in-with-x pull --rebase
cd /tmp/09-extension-sign-in-with-x && git log --oneline -8
grep -n "Extensions" TODO.md; tail -30 prompts/PROGRESS.md
grep -rn "sign-in-with-x\|SIGN-IN-WITH-X\|siwx" src tests | head
grep -n "export class\|export function\|export interface" src/gateway/subscriptions.ts src/gateway/credits.ts | head -20
gh api repos/x402-foundation/x402/contents/specs/extensions/sign-in-with-x.md -H "Accept: application/vnd.github.raw" | sed -n 1,140p
npm ci --cache /tmp/npm-cache && npm test 2>&1 | tail -5
```

If the gateway already advertises `sign-in-with-x` and honors the `SIGN-IN-WITH-X` header, this landed: run the Definition of done checks, fix gaps, close out.

## What is known (re-verify)

- Spec `specs/extensions/sign-in-with-x.md`: a server-client extension (no facilitator). The server adds `extensions["sign-in-with-x"]` to the 402 with `info` (`domain`, `uri`, `version: "1"`, a server-generated 32-hex `nonce`, `issuedAt`, optional `statement`, `expirationTime` default 5 minutes, `notBefore`, `requestId`, `resources`) and `supportedChains[]` (`chainId` CAIP-2, `type` `eip191` for EVM or `ed25519` for Solana, optional `signatureScheme` hint `eip191`/`eip1271`/`eip6492`/`siws`). The client signs the CAIP-122 message and sends base64 JSON in the `SIGN-IN-WITH-X` request header. If the signature is valid, the nonce is fresh, and the address has previously paid for that resource, the server serves it without a new payment.
- `@x402/extensions/sign-in-with-x` (2.34.0) has the declaration, message building and verification helpers (EIP-191 via viem, smart-wallet schemes via a public client, Solana ed25519). Read `node_modules/@x402/extensions/dist/esm/sign-in-with-x/*.d.mts` for exact names.
- The gateway has no record today of "address X paid for resource Y". What exists: the per-payment ledger in `src/gateway/settlement.ts` (keyed on the payment authorization, short-lived), and `src/gateway/subscriptions.ts` / `src/gateway/credits.ts` (in-memory subscription and credit models). The settled payer address is known after settlement (`SettleResponse.payer`, used in `middleware.ts` around "Step 6: Payment settled").
- Policy the order must define and document: what "previously paid" grants (for example, access to the same route for a configurable window after payment, `0` meaning SIWX disabled). Without a configured window, do not advertise the extension.
- AGENTS.md: payment verification stays fail-closed. SIWX is a bypass of payment, so every failure (bad signature, wrong domain or uri, expired, reused nonce, unknown address, store error) must fall back to the normal 402, never to serving the resource.

## Tasks

1. Baseline: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`.
2. Config: add `payment.signIn` (or similar) to `src/types/config.ts`: `accessWindow` (duration string such as `"24h"`, default off), optional `statement`; document in `docs/configuration.md` in the same commit.
3. Entitlement store: a small interface (`hasPaid(address, routeKey, now)`, `recordPayment(address, routeKey, paidAt)`) with an in-memory implementation in `src/gateway/` (bounded, expiring at the window), recorded right after a successful settlement. Keep it pluggable like `PaymentLedger`; document that it is per process.
4. Nonce store: server-issued SIWX nonces, single use, expiring with `expirationTime`.
5. Gateway: when enabled, every 402 carries the `sign-in-with-x` declaration for the configured network (`eip191` for `eip155:*`); a request with `SIGN-IN-WITH-X` is verified with the extension helper (domain = request host, uri = request URL, nonce issued by us and unused, time bounds), then checked against the entitlement store; success serves the route with no payment and no `PAYMENT-RESPONSE`; any failure falls through to the normal payment path with a 402. A request carrying both headers uses the payment. Expose and allow the `SIGN-IN-WITH-X` header in CORS (`exposePaymentHeaders` / allowed request headers in `middleware.ts`).
6. Tests (`tests/unit/gateway-siwx.test.ts`): fresh key pays once through the `@x402/fetch` client and the signature-checking facilitator double, then signs in with the helper and gets 200 with zero further settle calls; a different address that never paid gets 402; reused nonce, wrong domain, expired message, tampered signature each get 402; window expiry gets 402; disabled config sends no declaration.
7. Docs: `docs/configuration.md`, a "Sign-in for returning payers" section in `src/gateway/README.md`, `CHANGELOG.md` Unreleased "Added".
8. Tick the sign-in-with-x part of **Extensions** in `TODO.md`. Progress entry; close out.

## Definition of done

- [ ] With the window set, a real 402 decodes to `extensions["sign-in-with-x"]` with `info` and `supportedChains` per the spec; unset, no declaration (tests).
- [ ] Pay once, then sign in: 200 with the settle counter unchanged (test output).
- [ ] Every failure case in Task 6 returns 402 (fail closed).
- [ ] `src/types/config.ts` and `docs/configuration.md` change in the same commit.
- [ ] `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass.
- [ ] `CHANGELOG.md`, `TODO.md`, `prompts/PROGRESS.md` updated; `git log origin/main --oneline -5` shows the commits.

## Never blocked

| Blocker | Answer |
|---|---|
| Smart-wallet signatures (EIP-1271/6492) need a chain read | Support `eip191` (EOA) fully; enable the others only if the helper verifies them with a public client you already configure, and test them on a fork; otherwise do not advertise them. |
| Solana sign-in | Advertise `ed25519` only if the gateway accepts Solana payments on main (Step 0); otherwise EVM only. |
| Entitlements lost on restart | Expected for the in-memory store; document it; a durable store is a follow-up outside this order. |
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
