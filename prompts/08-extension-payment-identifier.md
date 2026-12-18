# Support the x402 `payment-identifier` extension: client-chosen payment IDs make paid retries idempotent

**How to run:** paste this whole file into a fresh Claude Code chat opened at the root of `nirholas/x402-deploy` (or say "run prompts/08-extension-payment-identifier.md"). Self-contained; depends on no other order; safe to run alone, in any order and in parallel with every other order. Path: `prompts/08-extension-payment-identifier.md`.

**Priority:** P2 · **Area:** gateway / extensions · **Dev port:** 6471 · **Written:** 2026-12-18 · **Source:** `TODO.md`, "Migrate to x402 v2" > Progress, item **Extensions** (`payment_identifier`). `bazaar` and `sign-in-with-x` have their own orders.

## Operating clause (binding)

- Read `CLAUDE.md` and `AGENTS.md` at the x402-deploy repo root first. They override this file where they disagree, except the push rule below, which is the owner's direct instruction.
- Finish 100% in this session. Never end with a question, an option list, a plan you did not execute, or "next steps" an agent could have done. Make the judgment call and note it in one line in the report.
- One task. Stay inside it. Bugs outside scope go in the report under "Found, not fixed".
- **Commit and push to `main` after every verified piece** (owner instruction 2026-12-18; the workspace can be wiped at any moment). `git pull --rebase` first, then `git push origin main`; never force-push, never open a PR or a branch. Work that does not build yet: push a snapshot to a hidden ref `git push origin HEAD:refs/wip/08-extension-payment-identifier` (not a branch) and delete that ref (`git push origin :refs/wip/08-extension-payment-identifier`) once the work is on main. This order is the owner's approval to push; it is NOT approval to deploy, publish or post.
- Commit identity: `nirholas <22895867+nirholas@users.noreply.github.com>` only. Check `git config user.email` before the first commit; never commit as `nich` or any other email.
- Stage explicit paths only (never `git add -A` / `git add .`); other sessions may run other orders in the same checkout. Never `git stash`, reset or revert files you did not change. Re-read a file right before editing it. Commit messages describe the diff: `type(scope): what changed and why`.
- Repo rules from `AGENTS.md`, binding here: payment verification stays fail-closed (release a resource only after the facilitator settles; keep the replay guard on the EIP-3009 nonce and the settlement ledger in `src/gateway/settlement.ts`); never log, store or request private keys in product code (`payment.wallet` is a public address; throwaway keys generated in memory inside a test are fine and never leave the test); change `src/types/config.ts` and the docs together; do not bump `version` in `package.json` and do not publish; do not add GitHub Actions workflows; match the existing code style; run `npm run lint`, `npm run typecheck` and `npm test` before every commit.
- From `CLAUDE.md`: run long commands in the background, and stop every process and terminal you start (servers, anvil, Redis) when its step is done, success or failure.
- Real implementations only: no mocks or fake data in product code, no placeholders, no TODO comments, no stubs, no commented-out code, no fake loading. Test doubles belong in `tests/` only. Bug fixes are test-first (failing test, fix, passing test, committed together).
- Never write the em-dash or en-dash characters anywhere (code, docs, generated templates, commits).
- Stop-and-ask gates (do everything else around them, batch every ask into ONE message at the end): production deploys, publishing to npm, PyPI or any registry, posting to X or any outside channel, opening PRs or issues on repos the owner does not own, spending or moving real funds, signing mainnet transactions, paying an x402 endpoint on mainnet, creating accounts, destroying data that cannot be regenerated. Testnets, forks (anvil) and local validators are fine. Never use anvil or Hardhat default keys as payers or payees: their addresses are publicly swept; generate fresh keys.
- Secrets never go into git or the transcript. Keys live in mode-600 files under `~/.config/x402-deploy/`. Never read other sessions' environment variables or processes to find a key.
- Disk: `/home` is usually full on this machine. Clone and build in `/tmp` (`git clone --filter=blob:none https://github.com/nirholas/x402-deploy.git /tmp/08-extension-payment-identifier`), pass `--cache /tmp/npm-cache` to npm, and push often because `/tmp` is wiped on restart.
- Build on the official x402 packages (`@x402/*`, Python `x402`) instead of hand-writing the wire format (TODO.md decision 2026-12-18). Don't onboard a new paid third-party API without the owner's yes.
- Docs and generated text promise only what the code does at run time. Never call Coinbase a "partner".
- Ports: tests listen on port 0. If you start a server by hand, use **6471** (and 6471 + 1 for a second process); never a port another order uses.
- When every definition-of-done line is verified: tick the matching box in `TODO.md` with the commit hash, and `git mv prompts/08-extension-payment-identifier.md prompts/done/08-extension-payment-identifier.md` in its own closing commit, then push. If only an owner step remains, leave the file where it is and add a dated `**Status (YYYY-MM-DD):**` line under the title naming that step.
- Append a dated entry to `prompts/PROGRESS.md` when you stop, finished or not: the order file name, commits pushed, tests run, what is left. Never edit an earlier entry.

## Step 0: re-derive the current state

```bash
df -h /home /tmp
git clone --filter=blob:none https://github.com/nirholas/x402-deploy.git /tmp/08-extension-payment-identifier 2>/dev/null || git -C /tmp/08-extension-payment-identifier pull --rebase
cd /tmp/08-extension-payment-identifier && git log --oneline -8
grep -n "Extensions" TODO.md; tail -30 prompts/PROGRESS.md
grep -rn "payment-identifier\|payment_identifier\|paymentIdentifier" src tests | head
sed -n 1,200p src/gateway/settlement.ts | grep -n "export\|claim\|lookup\|complete\|ttl\|max"
gh api repos/x402-foundation/x402/contents/specs/extensions/payment_identifier.md -H "Accept: application/vnd.github.raw"
npm ci --cache /tmp/npm-cache && npm test -- tests/unit/gateway-idempotency.test.ts tests/unit/gateway-settlement.test.ts 2>&1 | tail -5
```

If the gateway already declares `extensions["payment-identifier"]` and dedupes on it, this landed: run the Definition of done checks, fix gaps, close out.

## What is known (re-verify)

- Spec `specs/extensions/payment_identifier.md`: the server advertises `extensions["payment-identifier"]` in `PaymentRequired` with `info.required` (boolean) and a JSON `schema` (`id` string, 16 to 128 chars); the client puts `{ id }` (and echoes `required`) under `extensions["payment-identifier"]` in its `PaymentPayload`. Same `id` + same request = return the cached result without charging again; same `id` bound to a different request = reject (read the "Request Binding" and "Idempotency Behavior" sections for the exact rules and error); when `required: true`, a payment without an id is rejected.
- The gateway already has replay and idempotency machinery keyed on the payment authorization: `src/gateway/settlement.ts` exports `paymentKey(paymentHeader)`, `headerDigest(paymentHeader)`, `ReplayGuard`, `PaymentLedger` with `claim(key, route, digest)`, `lookup(...)`, `release(key)`, `complete(key, txHash, response)` and `CachedPaidResponse`; `src/gateway/middleware.ts` uses it so a retry of the same payment gets the original result, and a concurrent duplicate gets `payment_in_progress` style answers. Tests: `tests/unit/gateway-idempotency.test.ts`, `tests/unit/gateway-settlement.test.ts`. `TODO.md` "Keep": the ledger stays; only the wire format around it changes.
- `@x402/extensions/payment-identifier` (2.34.0) provides the declaration and parsing helpers; `@x402/extensions` is not yet a dependency here. Read its `dist/esm/payment-identifier/*.d.mts`.
- Client support: `@x402/fetch` / `@x402/core/client` can attach a payment identifier when the 402 declares the extension (check the installed client for the hook or option); the test must use the real client path if one exists, otherwise build the payload with the extension helper.

## Tasks

1. Baseline: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`.
2. Config: add an optional `payment.idempotency` (or similarly named) setting with `required: boolean` (default false) to `src/types/config.ts`, documented in `docs/configuration.md` in the same commit.
3. Add `@x402/extensions` (same version as `@x402/core`). Advertise `payment-identifier` in every 402 the gateway sends (with `required` from config). On a paid request, read the id from the decoded payload's extensions; validate it with the helper (length, charset).
4. Wire it into the ledger, not beside it: when an id is present, key the ledger entry on the id (bound to route + request digest as the spec requires) in addition to the authorization key, so (a) the same id and same request returns the cached paid response with its original `PAYMENT-RESPONSE` and does not verify or settle again, (b) the same id with a different request is refused with the spec's error, (c) the same id while the first is still settling gets the in-progress answer, (d) `required: true` without an id gets a 402 naming the missing extension. The authorization-nonce replay guard stays exactly as it is.
5. Tests (`tests/unit/gateway-payment-identifier.test.ts`) with the signature-checking facilitator double from `tests/unit/gateway-client-interop.test.ts`, counting settle calls: cases (a) to (d), an id shorter than 16 chars refused, and a client without the extension still pays when `required` is false. Keep `gateway-idempotency` and `gateway-settlement` green.
6. Docs: `docs/configuration.md`, a short "Idempotent retries" section in `docs/pricing.md` or `src/gateway/README.md`, `CHANGELOG.md` Unreleased "Added".
7. Tick the payment_identifier part of **Extensions** in `TODO.md`. Progress entry; close out.

## Definition of done

- [ ] A real 402 decodes to `extensions["payment-identifier"]` with `info.required` and the schema (test output).
- [ ] Tests (a) to (d) pass, with settle called exactly once for (a) (assert the counter).
- [ ] Existing idempotency, settlement and interop tests pass unchanged.
- [ ] `src/types/config.ts` and `docs/configuration.md` change in the same commit.
- [ ] `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass.
- [ ] `CHANGELOG.md`, `TODO.md`, `prompts/PROGRESS.md` updated; `git log origin/main --oneline -5` shows the commits.

## Never blocked

| Blocker | Answer |
|---|---|
| The ledger is in-memory, so ids are lost on restart | Same as today's authorization ledger; document it. A shared store is a separate change, not this order. |
| The spec's error code for a conflicting id is unclear | Use the code the `@x402/extensions` helper returns or documents; otherwise answer 402 with `code: "payment_identifier_conflict"`, and say so. |
| The `@x402/fetch` client has no id option | Build the payload with the extension helper in the test and note that client support is upstream. |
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
