# Rebuild `x402-facilitator/` on `@x402/core/facilitator`: x402 v2 by default, v1 payloads still accepted, Redis nonce store kept

**How to run:** paste this whole file into a fresh Claude Code chat opened at the root of `nirholas/x402-deploy` (or say "run prompts/01-facilitator-v2-on-sdk.md"). Self-contained; depends on no other order; safe to run alone, in any order and in parallel with every other order. Path: `prompts/01-facilitator-v2-on-sdk.md`.

**Priority:** P1 (standard v2 clients and resource servers cannot use this facilitator today) · **Area:** facilitator · **Dev port:** 6401 · **Written:** 2026-12-18 · **Source:** `TODO.md`, "Migrate to x402 v2" > Progress, item **Facilitator** (`x402-facilitator/`).

## Operating clause (binding)

- Read `CLAUDE.md` and `AGENTS.md` at the x402-deploy repo root first. They override this file where they disagree, except the push rule below, which is the owner's direct instruction.
- Finish 100% in this session. Never end with a question, an option list, a plan you did not execute, or "next steps" an agent could have done. Make the judgment call and note it in one line in the report.
- One task. Stay inside it. Bugs outside scope go in the report under "Found, not fixed".
- **Commit and push to `main` after every verified piece** (owner instruction 2026-12-18; the workspace can be wiped at any moment). `git pull --rebase` first, then `git push origin main`; never force-push, never open a PR or a branch. Work that does not build yet: push a snapshot to a hidden ref `git push origin HEAD:refs/wip/01-facilitator-v2-on-sdk` (not a branch) and delete that ref (`git push origin :refs/wip/01-facilitator-v2-on-sdk`) once the work is on main. This order is the owner's approval to push; it is NOT approval to deploy, publish or post.
- Commit identity: `nirholas <22895867+nirholas@users.noreply.github.com>` only. Check `git config user.email` before the first commit; never commit as `nich` or any other email.
- Stage explicit paths only (never `git add -A` / `git add .`); other sessions may run other orders in the same checkout. Never `git stash`, reset or revert files you did not change. Re-read a file right before editing it. Commit messages describe the diff: `type(scope): what changed and why`.
- Repo rules from `AGENTS.md`, binding here: payment verification stays fail-closed (release a resource only after the facilitator settles; keep the replay guard on the EIP-3009 nonce and the settlement ledger in `src/gateway/settlement.ts`); never log, store or request private keys in product code (`payment.wallet` is a public address; throwaway keys generated in memory inside a test are fine and never leave the test); change `src/types/config.ts` and the docs together; do not bump `version` in `package.json` and do not publish; do not add GitHub Actions workflows; match the existing code style; run `npm run lint`, `npm run typecheck` and `npm test` before every commit.
- From `CLAUDE.md`: run long commands in the background, and stop every process and terminal you start (servers, anvil, Redis) when its step is done, success or failure.
- Real implementations only: no mocks or fake data in product code, no placeholders, no TODO comments, no stubs, no commented-out code, no fake loading. Test doubles belong in `tests/` only. Bug fixes are test-first (failing test, fix, passing test, committed together).
- Never write the em-dash or en-dash characters anywhere (code, docs, generated templates, commits).
- Stop-and-ask gates (do everything else around them, batch every ask into ONE message at the end): production deploys, publishing to npm, PyPI or any registry, posting to X or any outside channel, opening PRs or issues on repos the owner does not own, spending or moving real funds, signing mainnet transactions, paying an x402 endpoint on mainnet, creating accounts, destroying data that cannot be regenerated. Testnets, forks (anvil) and local validators are fine. Never use anvil or Hardhat default keys as payers or payees: their addresses are publicly swept; generate fresh keys.
- Secrets never go into git or the transcript. Keys live in mode-600 files under `~/.config/x402-deploy/`. Never read other sessions' environment variables or processes to find a key.
- Disk: `/home` is usually full on this machine. Clone and build in `/tmp` (`git clone --filter=blob:none https://github.com/nirholas/x402-deploy.git /tmp/01-facilitator-v2-on-sdk`), pass `--cache /tmp/npm-cache` to npm, and push often because `/tmp` is wiped on restart.
- Build on the official x402 packages (`@x402/*`, Python `x402`) instead of hand-writing the wire format (TODO.md decision 2026-12-18). Don't onboard a new paid third-party API without the owner's yes.
- Docs and generated text promise only what the code does at run time. Never call Coinbase a "partner".
- Ports: tests listen on port 0. If you start a server by hand, use **6401** (and 6401 + 1 for a second process); never a port another order uses.
- When every definition-of-done line is verified: tick the matching box in `TODO.md` with the commit hash, and `git mv prompts/01-facilitator-v2-on-sdk.md prompts/done/01-facilitator-v2-on-sdk.md` in its own closing commit, then push. If only an owner step remains, leave the file where it is and add a dated `**Status (YYYY-MM-DD):**` line under the title naming that step.
- Append a dated entry to `prompts/PROGRESS.md` when you stop, finished or not: the order file name, commits pushed, tests run, what is left. Never edit an earlier entry.

## Step 0: re-derive the current state

```bash
df -h /home /tmp
git clone --filter=blob:none https://github.com/nirholas/x402-deploy.git /tmp/01-facilitator-v2-on-sdk 2>/dev/null || git -C /tmp/01-facilitator-v2-on-sdk pull --rebase
cd /tmp/01-facilitator-v2-on-sdk && git log --oneline -8
grep -n "Facilitator" TODO.md; tail -30 prompts/PROGRESS.md
cd x402-facilitator && jq '{name, version, dependencies, scripts}' package.json && ls src src/*
grep -rn "z.literal(1)\|X402_VERSION\|x402Version" src | head -20
grep -rn "@x402/" package.json src | head
```

If `package.json` already depends on `@x402/core` and `src/routes/supported.ts` returns `x402Version: 2` kinds with `extensions` and `signers`, the rebuild landed: run the Definition of done checks, fix gaps, close out.

## What is known (re-verify)

- `x402-facilitator/` is a separate Hono service (`@sperax/x402-facilitator` 1.0.0, own `package.json`, `pnpm-lock.yaml`, `Dockerfile`, `docker-compose.yml`, `railway.json`, `.env.example`). Entry `src/index.ts` builds `Facilitator` (`src/core/facilitator.ts`) with a nonce store from `initNonceStore(env.REDIS_URL)` and mounts `/verify`, `/settle`, `/health`, `/info`, `/supported` with `secureHeaders`, CORS, a 10 KB body limit and `rateLimitMiddleware` on verify/settle. `src/server.ts` is an empty leftover (`export {}`).
- It is v1 only: `src/constants.ts` `X402_VERSION = 1`, `SUPPORTED_NETWORKS = ['base', 'base-sepolia']`; `src/middleware/validate.ts` schemas use `x402Version: z.literal(1)` and a `chainId` union (1, 8453, 84532, 42161, 421614) instead of `network`; `src/routes/supported.ts` returns `{ kinds: [{ x402Version: 1, scheme: 'exact', network: <v1 name>, extra: { name, decimals, token } }] }` with no `extensions` and no `signers`. `src/types/index.ts` `X402Payment` carries `chainId`, `token`, `authorization`, `signature`. `src/middleware/x402-resource-server.ts` is a v1 resource-server middleware reading `x-402-payment`.
- Keep: `src/core/nonce-store.ts` (`NonceStore` with `has(network, authorizer, nonce)` / `set(..., expiresAt)`, `MemoryNonceStore` on `lru-cache`, `RedisNonceStore` on `ioredis`, key `x402:nonce:<network>:<authorizer>:<nonce>`, `initNonceStore` falls back to memory with a warning when Redis is unreachable), and its tests `tests/unit/nonce-store.test.ts`, `tests/unit/replay-protection.test.ts`. Keep `src/config/env.ts` semantics (`FACILITATOR_PRIVATE_KEY` required, per-chain `ENABLE_*` flags and RPC URLs, `envFlag` parsing, rate-limit and CORS vars) and `tests/unit/env-flags.test.ts`.
- `tests/integration/full-flow.test.ts` holds only three `it.todo` lines. Replace them with real tests or delete the file; never leave `todo`.
- SDK pieces (2.34.0): `x402Facilitator` from `@x402/core/facilitator` with `.register(network, scheme)`, `.registerV1(...)`, and hooks `onBeforeVerify`, `onAfterVerify`, `onBeforeSettle`, `onAfterSettle`, `onSettleFailure`; `ExactEvmScheme` from `@x402/evm/exact/facilitator` (options include `eip6492AllowedFactories`); the v1 EVM facilitator scheme from `@x402/evm/exact/v1/facilitator`; `toFacilitatorEvmSigner` from `@x402/evm` wrapping a viem wallet client extended with `publicActions`. Upstream reference: `examples/typescript/facilitator/basic/index.ts` on `x402-foundation/x402` `main`. Check every name in the installed `dist` before you use it.
- Spec: `specs/x402-specification-v2.md` and `specs/transports-v2/http.md` on `x402-foundation/x402`. v2 `/supported` returns `{ kinds: [{ x402Version, scheme, network, extra? }], extensions: [...], signers: { "<caip2 pattern>": [addresses] } }`; `/verify` and `/settle` take `{ x402Version, paymentPayload, paymentRequirements }`.
- The gateway in `src/gateway/x402-server.ts` (repo root) already speaks v2 through `HTTPFacilitatorClient`, and `tests/unit/gateway-client-interop.test.ts` proves an `@x402/fetch` client against a stub facilitator. Your rebuilt facilitator should be usable as the `facilitatorUrl` of that gateway.

## Tasks

1. Baseline: in `x402-facilitator/`, install with the repo's tool (`npx -y pnpm@9 install --frozen-lockfile`, or `corepack pnpm`), then `pnpm test`, `pnpm typecheck`, `pnpm lint`. Record counts.
2. Add `@x402/core`, `@x402/evm` (2.34.0 or the newest published, the same minor for both) and, only if a test needs it, `@x402/fetch` as a dev dependency. Update `pnpm-lock.yaml` with pnpm (do not switch the package manager).
3. Build `src/core/x402.ts` (or rework `src/core/facilitator.ts`): one viem wallet client per enabled chain from `loadConfig()`, wrapped with `toFacilitatorEvmSigner`; one `x402Facilitator` with `ExactEvmScheme` registered per enabled CAIP-2 network (`eip155:8453`, `eip155:84532`, `eip155:42161`, `eip155:421614`, `eip155:1`) and the v1 scheme registered per v1 network name for v1 payloads. Keep the `MIN_PAYMENT_AMOUNT`/`MAX_PAYMENT_AMOUNT` guards as an `onBeforeVerify` check if they are still wanted (decide; say why).
4. Wire the nonce store through hooks: `onBeforeVerify` and `onBeforeSettle` refuse an authorization whose `(network, from, nonce)` is in the store (return the SDK's abort shape with a clear reason); `onAfterSettle` records it with `expiresAt = validBefore`. Keep the in-flight guard that stops two concurrent settles of the same nonce (the current `inflightNonces` set) so one authorization can never be submitted twice by this process. Fail closed: a store error during verify or settle refuses the payment.
5. Routes: `/verify` and `/settle` accept the v2 body `{ x402Version, paymentPayload, paymentRequirements }` and a v1 body, validate with the SDK's schemas (`@x402/core/schemas`) instead of the hand-written zod in `src/middleware/validate.ts`, and return the SDK's `VerifyResponse` / `SettleResponse`. `/supported` returns `facilitator.getSupported()` (kinds for v2 and v1, `extensions`, `signers`). Keep `/health` and `/info` (update `/info` to list protocol versions and networks). Keep body limit, rate limit, CORS, secure headers.
6. Remove what the SDK replaces: hand-written `src/core/verifier.ts`, `src/core/settler.ts`, `src/abi/erc20-permit.ts`, v1-only types and schemas, the dead `src/server.ts`, and `src/middleware/x402-resource-server.ts` (the gateway in `src/gateway/` is the resource server). Move or rewrite their tests so every behavior that still exists is still tested (signature checks, expiry, amount, recipient, replay); delete tests only for code that is gone.
7. Tests. Unit tests (offline, in `tests/unit/`): the hooks (nonce refused, recorded, store error fails closed), the routes (v2 body, v1 body, malformed body), and the `/supported` shape, with payloads signed for real by `ExactEvmScheme` from `@x402/evm/exact/client` and a fresh in-memory key. Integration test (in `tests/integration/`, replacing the `it.todo` file): a real settlement on a local fork. If foundry is not installed, install it under `/tmp` (`curl -L https://foundry.paradigm.xyz | FOUNDRY_DIR=/tmp/foundry bash && /tmp/foundry/bin/foundryup`) or use the `ghcr.io/foundry-rs/foundry` image, and add an integration test (skipped with a clear message when `anvil` is absent) that forks Base Sepolia (`anvil --fork-url https://sepolia.base.org --port 6402`), funds a fresh payer with USDC by writing its balance slot (`anvil_setStorageAt` on `0x036CbD53842c5426634e7929541eC2318f3dCF7e`), gives the facilitator key ETH with `anvil_setBalance`, and runs v2 verify + settle end to end, then the same authorization again (must be refused by the nonce store), then a v1 payload.
8. Docs: `x402-facilitator/README.md` (v2 endpoints and shapes, v1 compatibility, networks, Redis), `.env.example` (unchanged variables unless you changed them), `docs/` pages that describe the facilitator. Update the root `README.md` only where it describes the facilitator.
9. Tick the **Facilitator** box in `TODO.md` with the commit. Progress entry, close out.

## Definition of done

- [ ] `curl -s localhost:6401/supported | jq` (service started with a fresh test key and `ENABLE_BASE_SEPOLIA=true`) lists `x402Version: 2` kinds with CAIP-2 networks, v1 kinds, `extensions` and `signers` (output in the report). Process stopped afterwards.
- [ ] `grep -rn "z.literal(1)\|chainId: chainIdSchema\|x-402-payment" x402-facilitator/src` prints nothing.
- [ ] The nonce store is wired: a test shows the second settle of the same authorization is refused, with Redis (`redis-server --port 6403 --save '' &`) and with memory.
- [ ] `pnpm test`, `pnpm typecheck`, `pnpm lint` pass in `x402-facilitator/`; no `it.todo` remains (`grep -rn "it.todo" x402-facilitator/tests` prints nothing).
- [ ] The anvil integration test passes when anvil is present (output in the report) or is skipped with its message.
- [ ] Root `npm run lint && npm run typecheck && npm test` still pass.
- [ ] `TODO.md` box ticked; `prompts/PROGRESS.md` entry; `git log origin/main --oneline -5` shows the commits.

## Never blocked

| Blocker | Answer |
|---|---|
| pnpm not installed | `npx -y pnpm@9 ...` or `corepack enable --install-directory /tmp/bin pnpm`. Do not convert to npm. |
| Base Sepolia public RPC rate-limits the fork | Use `https://base-sepolia-rpc.publicnode.com`, or pin a block with `--fork-block-number` so anvil caches state. |
| USDC balance slot unknown for `anvil_setStorageAt` | Compute it: USDC (FiatToken v2) stores balances in mapping slot 9; verify with `cast storage` and `balanceOf` before relying on it. |
| The SDK v1 facilitator rejects a payload the old code accepted | The old code accepted invalid v1 (CAIP-2 network with version 1, `chainId` instead of `network`). Follow the v1 spec; list the dropped shapes in the report. |
| Redis not running | `redis-server --port 6403 --save '' --daemonize yes` in `/tmp`, stop it at the end. |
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
