# P05 hybrid readiness (preparation only, offline)

This directory contains a small **readiness checker**, not an activation tool. It
answers one question: *what must be true before a future, separately approved
hybrid activity could be attempted?* It never makes that attempt.

- No credentials, tokens, API keys, project configuration, console, account or
  private incident data is read.
- No network request, Firebase initialization, App Check exchange, model
  session, prompt or generation is performed. `fetch` is guarded in the CLI and
  in the tests.
- No execution gate is re-enabled. The historical `LOCAL_07` authentic
  rejection (`INVALID_RESPONSE` / `PENDING`), the stopped original lot
  (`local=1`, `cloud=0`, `NOT_REARMED`) and the historical CI01-A
  `ACCEPTED / PEDIR_DATOS / on_device` receipt are preserved unchanged.
- No new case is reserved. The two generalization cases need a **separate**
  future authorization and are never included in the current consent draft.

## Files

| File | Role |
| --- | --- |
| `readiness.mjs` | Pure public/config logic. Reuses the frozen transport contract read-only from `../p05-semantic-integrated-20261127/product/transport-policy.mjs`. |
| `check.mjs` | Offline CLI. Reads only a named public `source-manifest.json` and a local non-secret assertions form; prints a JSON report. |
| `readiness.test.mjs` | 10 negative/positive tests with a hard outbound guard. |
| `example-assertions.json` | Blank, non-secret template. Fill it locally; never store real tokens or config in it. |
| `LICENSE`, `README.md` | MIT license and this English judge-facing note (reused from the existing submission material). |

## Run (Node 24, no install)

```text
node check.mjs --help
node check.mjs --manifest-file ../p05-semantic-integrated-20261127/source-manifest.json
node check.mjs --manifest-file ../p05-semantic-integrated-20261127/source-manifest.json --assertions ./my-local-nonsecret-assertions.json --consent
node --test --test-reporter=tap readiness.test.mjs
```

`--final-manifest <sha256>` overrides the manifest hash the consent is bound
to. The default decision is `DENIED`. A fully asserted state can reach only
`REVIEW_READY`; it still reports `executionEnabled:false`,
`eligibilityValidated:false` and `externalAuthorizationRequired:true`. There is
no code path that returns `ALLOWED`.

## What is checked locally (verifiable, `PASS_LOCAL`)

Pinned build `oa-evidence-p05-semantic-integrated-20261127-1`, Firebase SDK
13.3.0 from `https://www.gstatic.com/firebasejs/13.3.0/`, model
`gemini-3.5-flash-lite`, transport `oa-counterfactual-v1`, the two frozen
synthetic scenarios, exact `firebasevertexai.googleapis.com/v1beta/...:generateContent`
and `content-firebaseappcheck.googleapis.com/v1/...:exchange...` templates,
loopback origin policy (`http` on `127.0.0.1`/`localhost`/`[::1]`, exact origin),
debug-token string shape with boolean `true` rejected, and the closed payload
round trip. These are read from the frozen runtime, not rewritten here.

## What must be asserted by an operator (never independently resolved here)

Spark project with **no linked billing account**; remaining free model quota
confirmed in that project's console; App Check already enabled for the exact
web app; exactly one provider (`debug` with a console-registered token **or**
`reCAPTCHA v3` with a site key registered for the exact origin); fresh document
session; SDK files from the pinned root; canonical endpoint templates; a
synthetic-only scenario with no private IDs; preview reviewed; distinct fresh
work/user references; `USD 0`; zero cloud attempts and zero App Check exchanges;
all stop conditions acknowledged.

Public pricing documentation is explicitly **not** treated as proof of project
quota. A checkbox is an attestation, not a backend entitlement check.

## Manifest binding

The Work-reviewed package carried manifest
`1fa157c43321d69fc7eace25e942c8353ce10957616275bc8291d195241b24c5` and ZIP
`afe3fd13c4f0d7e5ecaf037e810a4b31597b85a2e2c8710b8942c45016586cde`.
Post-design working hash at overlay install:
`bfa5ed1d851c1953093773ce6f5ffc2ed04ed427a6e24e6bb4ecdee8666f2c91`.
**FINAL** product manifest after design closure:
`98a84c99497420a7bf2114940fca74dc21c86ffadc7991d4d2f10bc3d956bb81`
(see `operations/.../hybrid-readiness/FINAL_FREEZE.json`). Consent draft
**`oa-hybrid-consent-draft-20261127-02`** binds the FINAL hash, supersedes
packet `-01`, remains `DRAFT_NOT_APPROVED` / `DENIED`. Baseline `1fa157…` is invalidated.

## Free judge setup and offline constraints

The existing product needs only Node 24 or a compatible modern Node with
WebCrypto and ES modules, the portable ZIP, and a loopback browser. Manual
incident creation, rules, evidence review, Decision Impact, export and the
offline shell work with no account, no billing, no token and no network.
Optional on-device or cloud inference is **not** promised to every judge: it
needs compatible hardware/browser and separate legitimate access/approval.
No public repository, video upload or Devpost entry was created here.

## Model availability context / proof plan (no native claim)

The archived report records Chrome 158 `gemma4_gpu_high_tier_model` at
**2375.07 MiB**, installed version **2026.11.3.1140**, GPU backend, alongside
Nano v3. That is **not equivalent** to the competition label **Gemini Nano 4**
and does not identify which component served any receipt. Public Chrome
documentation says JavaScript cannot query the exact model version. The
existing organizer question is preserved and was **not sent**; no new official
clarification was retrievable in this offline preparation, so nothing is
claimed beyond the archived primary references. If approval is ever given, the
proof plan is: official organizer mapping first, then a fresh, consented,
sanitized receipt with a stopped-lot-safe terminal code — never a fabricated
or retrospectively repaired result.

## Scope

Runtime, UI, styles, logo, servers, workers, policy/engineering modules and
managed-server maneuvers are untouched. This is a truthful requirements
checklist that the presentation owner may expose as a read-only module; it adds
no competing UI asset and no execution path.
