# Make the generated OpenAPI spec and AI instructions describe x402 v2 (`PAYMENT-REQUIRED`, `PAYMENT-SIGNATURE`, `PAYMENT-RESPONSE`)

**How to run:** paste this whole file into a fresh Claude Code chat opened at the root of `nirholas/x402-deploy` (or say "run prompts/05-discovery-output-v2.md"). Self-contained; depends on no other order; safe to run alone, in any order and in parallel with every other order. Path: `prompts/05-discovery-output-v2.md`.

**Priority:** P2 (agents that read our OpenAPI or llms.txt are told to send an `x-payment` header the gateway refuses) · **Area:** discovery · **Dev port:** 6441 · **Written:** 2026-12-18 · **Source:** `TODO.md`, "Migrate to x402 v2" > Progress, item **Discovery output** (`src/discovery/openapi.ts`, `src/discovery/ai-instructions.ts`).

## Operating clause (binding)

- Read `CLAUDE.md` and `AGENTS.md` at the x402-deploy repo root first. They override this file where they disagree, except the push rule below, which is the owner's direct instruction.
- Finish 100% in this session. Never end with a question, an option list, a plan you did not execute, or "next steps" an agent could have done. Make the judgment call and note it in one line in the report.
- One task. Stay inside it. Bugs outside scope go in the report under "Found, not fixed".
- **Commit and push to `main` after every verified piece** (owner instruction 2026-12-18; the workspace can be wiped at any moment). `git pull --rebase` first, then `git push origin main`; never force-push, never open a PR or a branch. Work that does not build yet: push a snapshot to a hidden ref `git push origin HEAD:refs/wip/05-discovery-output-v2` (not a branch) and delete that ref (`git push origin :refs/wip/05-discovery-output-v2`) once the work is on main. This order is the owner's approval to push; it is NOT approval to deploy, publish or post.
- Commit identity: `nirholas <22895867+nirholas@users.noreply.github.com>` only. Check `git config user.email` before the first commit; never commit as `nich` or any other email.
- Stage explicit paths only (never `git add -A` / `git add .`); other sessions may run other orders in the same checkout. Never `git stash`, reset or revert files you did not change. Re-read a file right before editing it. Commit messages describe the diff: `type(scope): what changed and why`.
- Repo rules from `AGENTS.md`, binding here: payment verification stays fail-closed (release a resource only after the facilitator settles; keep the replay guard on the EIP-3009 nonce and the settlement ledger in `src/gateway/settlement.ts`); never log, store or request private keys in product code (`payment.wallet` is a public address; throwaway keys generated in memory inside a test are fine and never leave the test); change `src/types/config.ts` and the docs together; do not bump `version` in `package.json` and do not publish; do not add GitHub Actions workflows; match the existing code style; run `npm run lint`, `npm run typecheck` and `npm test` before every commit.
- From `CLAUDE.md`: run long commands in the background, and stop every process and terminal you start (servers, anvil, Redis) when its step is done, success or failure.
- Real implementations only: no mocks or fake data in product code, no placeholders, no TODO comments, no stubs, no commented-out code, no fake loading. Test doubles belong in `tests/` only. Bug fixes are test-first (failing test, fix, passing test, committed together).
- Never write the em-dash or en-dash characters anywhere (code, docs, generated templates, commits).
- Stop-and-ask gates (do everything else around them, batch every ask into ONE message at the end): production deploys, publishing to npm, PyPI or any registry, posting to X or any outside channel, opening PRs or issues on repos the owner does not own, spending or moving real funds, signing mainnet transactions, paying an x402 endpoint on mainnet, creating accounts, destroying data that cannot be regenerated. Testnets, forks (anvil) and local validators are fine. Never use anvil or Hardhat default keys as payers or payees: their addresses are publicly swept; generate fresh keys.
- Secrets never go into git or the transcript. Keys live in mode-600 files under `~/.config/x402-deploy/`. Never read other sessions' environment variables or processes to find a key.
- Disk: `/home` is usually full on this machine. Clone and build in `/tmp` (`git clone --filter=blob:none https://github.com/nirholas/x402-deploy.git /tmp/05-discovery-output-v2`), pass `--cache /tmp/npm-cache` to npm, and push often because `/tmp` is wiped on restart.
- Build on the official x402 packages (`@x402/*`, Python `x402`) instead of hand-writing the wire format (TODO.md decision 2026-12-18). Don't onboard a new paid third-party API without the owner's yes.
- Docs and generated text promise only what the code does at run time. Never call Coinbase a "partner".
- Ports: tests listen on port 0. If you start a server by hand, use **6441** (and 6441 + 1 for a second process); never a port another order uses.
- When every definition-of-done line is verified: tick the matching box in `TODO.md` with the commit hash, and `git mv prompts/05-discovery-output-v2.md prompts/done/05-discovery-output-v2.md` in its own closing commit, then push. If only an owner step remains, leave the file where it is and add a dated `**Status (YYYY-MM-DD):**` line under the title naming that step.
- Append a dated entry to `prompts/PROGRESS.md` when you stop, finished or not: the order file name, commits pushed, tests run, what is left. Never edit an earlier entry.

## Step 0: re-derive the current state

```bash
df -h /home /tmp
git clone --filter=blob:none https://github.com/nirholas/x402-deploy.git /tmp/05-discovery-output-v2 2>/dev/null || git -C /tmp/05-discovery-output-v2 pull --rebase
cd /tmp/05-discovery-output-v2 && git log --oneline -8
grep -n "Discovery output" TODO.md; tail -30 prompts/PROGRESS.md
grep -n "x-payment\|X-Payment\|WWW-Authenticate\|payment proof\|facilitator" src/discovery/openapi.ts src/discovery/ai-instructions.ts
grep -rn "generateOpenAPISpec\|generateAIInstructions\|generateLlmsTxt\|generateMCPManifest\|generateEndpointDocs" src tests --include=*.ts | grep -v "^src/discovery/\(openapi\|ai-instructions\).ts"
npm ci --cache /tmp/npm-cache && npm test -- tests/unit/discovery.test.ts 2>&1 | tail -5
```

If neither file mentions `x-payment` and both describe the three v2 headers, this landed: run the Definition of done checks, fix gaps, close out.

## What is known (re-verify)

- `src/discovery/openapi.ts` `generateOpenAPISpec(config)` (exported through `src/discovery/index.ts`) puts an `info["x-payment"]` object (`method`, `wallet`, `network`, `facilitator`), a security scheme `x402Payment` of type `apiKey` in header `x-payment` ("x402 payment proof from facilitator"), `security: [{ x402Payment: [] }]` globally, and per-operation 402 responses with headers `WWW-Authenticate` and `X-Payment-Required` ("Base64 encoded payment requirements") and a `PaymentRequired` schema with `message`, `price`, `currency`, `facilitator` (not the v2 object). It also has `generateOpenAPIYaml`, `validateOpenAPISpec`, `mergeOpenAPISpecs`. The `OpenAPISpec` interface types `info["x-payment"]`.
- `src/discovery/ai-instructions.ts` `generateAIInstructions(config, endpoints)` tells agents to "include an x-payment header with your payment proof", get proofs "from" the facilitator, read `WWW-Authenticate`, and shows `curl -H "x-payment: <payment-proof>"`. `generateLlmsTxt` embeds that text; `generateEndpointDocs`, `generateRobotsTxt`, `publishToMCPRegistry`, `generateMCPManifest` are in the same file. It hardcodes "Currency: USDC" and "(Base)" after the network.
- What the gateway really does (the truth to describe), from `src/gateway/x402-server.ts` and `src/gateway/middleware.ts`: an unpaid priced request gets HTTP 402 with the v2 `PaymentRequired` object base64-encoded in the `PAYMENT-REQUIRED` header (and in the JSON body with a `code`); the client signs one of `accepts` and retries with `PAYMENT-SIGNATURE` (base64 v2 `PaymentPayload`); a settled reply carries `PAYMENT-RESPONSE` (base64 `SettleResponse`); a v1 `X-PAYMENT` request gets a 402 saying the server speaks v2; free routes pass. A correct `PaymentRequired` schema already exists in `src/gateway/mcp-wrapper.ts` `generateOpenApiSpec` (`components.schemas.PaymentRequired` with `x402Version` 2, `resource {url, description, mimeType}`, `accepts[] {scheme, network, amount, asset, payTo, maxTimeoutSeconds, extra}`, `extensions`). Share one definition instead of two copies.
- Agents do not get "payment proofs from the facilitator": the client signs the payment itself (for `exact` on EVM, an EIP-3009 authorization); the server's facilitator verifies and settles. Clients that do this: `@x402/fetch`, `@x402/axios`, Python `x402`.
- Consumers of the OpenAPI output: the x402scan registration code in `src/discovery/x402scan.ts` and `src/discovery/register.ts`, and the discovery document in `src/discovery/document.ts`. Check what fields (if any) they read from the OpenAPI before renaming the `info` extension; keep any field a consumer reads.

## Tasks

1. Baseline: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`.
2. Move the v2 `PaymentRequired` (and `PaymentPayload`, `SettleResponse` header descriptions) OpenAPI schema into one exported constant (for example in `src/discovery/openapi.ts`) and make `src/gateway/mcp-wrapper.ts` import it instead of its inline copy. Behavior of the MCP wrapper must not change otherwise.
3. Rewrite `generateOpenAPISpec`: security scheme named for v2 (type `apiKey`, `in: header`, `name: PAYMENT-SIGNATURE`, description says it is a base64 x402 v2 payment payload signed by the client), applied per priced operation only (free routes get `security: []`); 402 responses document the `PAYMENT-REQUIRED` header and the JSON body with the shared schema; 200 responses of priced operations document `PAYMENT-RESPONSE`; per-operation price, network and asset info under one vendor extension whose name you choose after checking consumers (keep `x-payment` only if a consumer reads it, and say which). Update the `OpenAPISpec` type accordingly. `validateOpenAPISpec` must accept the new output.
4. Rewrite `generateAIInstructions` and `generateLlmsTxt` text to the real flow: call, read the 402 `PAYMENT-REQUIRED` header, sign with an x402 v2 client, retry with `PAYMENT-SIGNATURE`, read `PAYMENT-RESPONSE`; a short `@x402/fetch` example instead of the fake curl header; currency and chain derived from the config (`payment.token`, `payment.network`) instead of hardcoded "USDC" and "(Base)". Same for `generateMCPManifest` if it describes payment.
5. Tests in `tests/unit/discovery.test.ts`: assert the new security scheme and headers, that free routes have no security requirement, that the 402 schema matches the shape the gateway sends (build a real 402 with `X402Server` in test mode and validate its decoded `PAYMENT-REQUIRED` against the shared schema with a JSON-schema check or field-by-field), that no generated text contains `x-payment` (case-insensitive) except where a consumer requires it, and that `generateLlmsTxt` names `PAYMENT-SIGNATURE`.
6. Docs: `docs/api.md` and `docs/configuration.md` where they show the OpenAPI or instructions output. `CHANGELOG.md` Unreleased: discovery output now describes x402 v2.
7. Tick **Discovery output** in `TODO.md`; progress entry; close out.

## Definition of done

- [ ] `grep -ni "x-payment\|X-Payment-Required\|payment proof" src/discovery/openapi.ts src/discovery/ai-instructions.ts` prints nothing (or only a consumer-required field, named in the report).
- [ ] One shared `PaymentRequired` schema; `grep -n "PaymentRequired: {" src/gateway/mcp-wrapper.ts` prints nothing.
- [ ] New discovery tests pass, including the check against a real gateway 402.
- [ ] `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass.
- [ ] `CHANGELOG.md` entry; `TODO.md` box ticked; `prompts/PROGRESS.md` entry; `git log origin/main --oneline -5` shows the commits.

## Never blocked

| Blocker | Answer |
|---|---|
| Another order rewrote `mcp-wrapper.ts` meanwhile | Rebase, re-read, and swap only its inline schema for the shared import; leave its transport code alone. |
| x402scan expects an exact OpenAPI field | Keep that field and document why in a code comment that states the consumer and the field. |
| No JSON-schema validator in devDependencies | Compare field by field in the test; do not add a dependency for one test unless it is already in the tree (`npm ls ajv`). |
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
