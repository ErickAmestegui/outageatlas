# OutageAtlas — judge access (free, no account required)

Build **oa-evidence-p05-semantic-integrated-20261127-1** with design overlay **workingp05design-20261127**.  
Main workspace: **http://127.0.0.1:8126/** (loopback only).

## What works without billing, tokens or network

- Create or import investigations; review synthetic sample incidents (clearly labelled).
- Evidence versioning, Decision Impact, export, offline shell preparation.
- Rules-only workflow and field manual; themes (system / light / dark) and responsive layout.
- Assistance panel and `/intelligence/` show **prepared** diagnostics only — **no model is invoked** by opening pages in the default judge build.

**Node:** 24+ (or compatible ES modules + WebCrypto). From this repository root (competitive jury build with operator):

```text
node runtime/supervisor-operator.mjs
```

Legacy single-tool supervisor (no `/operator/`):

```text
node tools/p05-semantic-integrated-20261127/supervisor.mjs
```

If the supervisor is already running on ports 8126–8128, use it; do not start duplicate listeners.

Reproduce checks:

```text
cd tools/p05-semantic-integrated-20261127
node --test integrated.test.mjs product-mount.test.mjs
```

## Source integrity (frozen)

> This public repo is the **#BuildHybridAI 2026** jury build. Competitive staging manifest `8f6259f85bfa77f8d67e5fb4b794068c72f4b8e90145a55922082a6dbd64d6f1` — design freeze reference `98a84c99497420a7bf2114940fca74dc21c86ffadc7991d4d2f10bc3d956bb81`. See upstream `REQUIREMENT_STATUS.md` for Gemini Nano 4 honesty (no fabricated compliance).

| Item | SHA-256 |
| --- | --- |
| Product `source-manifest.json` (FINAL, design frozen) | `98a84c99497420a7bf2114940fca74dc21c86ffadc7991d4d2f10bc3d956bb81` |
| Working manifest at design overlay install | `bfa5ed1d851c1953093773ce6f5ffc2ed04ed427a6e24e6bb4ecdee8666f2c91` |
| Superseded pre-design manifest | `1fa157c43321d69fc7eace25e942c8353ce10957616275bc8291d195241b24c5` |

Hybrid inference groups (`diagnostic`, `generalization`) are **locked** (`executable: false`) until independent Work review and fresh, manifest-bound user consent. Historical **LOCAL_07** remains `INVALID_RESPONSE` / `PENDING` — not re-run in this package.

## Optional hybrid (Firebase AI Logic + App Check) — operator only

The competition requires **Firebase App Check** for Firebase AI Logic. Official [#BuildHybridAI 2026 FAQs](https://firebasehybridaihackathon.devpost.com/details/faqs) state that **debug tokens are accepted in submissions** and that debug tokens, service account keys and `.env` files must **not** be committed to a public repository.

This repository and judge ZIP contain **no** App Check debug tokens, API keys, `.env` files or Firebase project secrets.

### Loopback judge / developer setup (debug provider)

1. Use a **Spark** Firebase project with **no linked billing** (operator verifies in console).
2. Enable **App Check** for the exact web app used by OutageAtlas.
3. For local review on loopback (`http://127.0.0.1:<port>`), use the [Firebase App Check debug provider](https://firebase.google.com/docs/app-check/web/debug-provider):
   - In a **private local session only**, enable debug mode per Firebase docs (e.g. set `self.FIREBASE_APPCHECK_DEBUG_TOKEN` before App Check init — see Firebase documentation for the pinned Web SDK **13.3.0**).
   - Copy the **debug token from the browser console** and register it under Firebase console → **App Check → Manage debug tokens**.
   - **Never** commit the token, paste it in chat, or store it in this repo.
4. Alternatively, register **reCAPTCHA v3** for the **exact** loopback origin (not `localhost` domain allowlisting shortcuts — follow Firebase warnings).

Cloud scenarios are **synthetic only** (`DNS_TIMEOUT`, `HTTP_503`); payloads exclude private episode IDs. Model pin: `gemini-3.5-flash-lite`. Transport: `oa-counterfactual-v1`.

Offline readiness checker (no network):

```text
node tools/p05-hybrid-readiness-20261127/check.mjs \
  --manifest-file tools/p05-semantic-integrated-20261127/source-manifest.json \
  --final-manifest 98a84c99497420a7bf2114940fca74dc21c86ffadc7991d4d2f10bc3d956bb81 \
  --consent
```

Default decision: **DENIED** until operator assertions and out-of-band approvals are complete.

## License

MIT — see `LICENSE` in the portable package (2026 OutageAtlas contributors).

## Publication

- **Repo:** https://github.com/ErickAmestegui/outageatlas (public, MIT)
- **Demo video:** contest YouTube link on Devpost when submitted; local file `OUTAGEATLAS_DEMO_FINAL.mp4` in release assets when published
- **Devpost:** [#BuildHybridAI 2026](https://firebasehybridaihackathon.devpost.com/) — see project page for final links