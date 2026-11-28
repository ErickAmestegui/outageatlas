# OutageAtlas Evidence Mode — P05

Build: oa-evidence-podio-p05-20261126-1. Preview: http://127.0.0.1:8126/ . P04 remains frozen.

A private investigation desk for DNS and TCP/HTTP reports: record the source, confirm the report, choose a safe check, correct evidence without rewriting history, and inspect the consequences in Decision Impact. The application performs no diagnostic network probes.

## Start
Node.js is the only runtime dependency. Run: node serve.mjs . Use the exact loopback URL printed by the server. Keep one writing tab per case unless intentionally testing conflict handling. Select light, dark or system theme; keyboard and reduced motion are supported.

## P05 change
The manual view now removes historical AI/rules answers from its presentation, clears hidden rule output and resets an assisted procedure selection to your current manual choice (or the neutral first catalogue entry). CI01-A is a separate, collapsed historical record with its original build/date/request. It is never a live recommendation or a P05 inference. The current receipt list/export separates builds. Correction details are expandable to keep Decision Impact readable.

A person who has already seen assistance cannot become blinded by switching views. Comparative sessions must follow the existing F52 protocol and use fresh, appropriately ordered cases; no human benefit is claimed here.

## Local and cloud safeguards
Firebase AI Logic 13.3.0 and the CI01 private runtime are preserved. Private data uses ONLY_ON_DEVICE, no fallback. Response origin, context, revision, catalogue requirements, cancellation and durable commit semantics remain enforced. Production AI execution is locked; no model runs when opening the preview or historical record. Cloud requires a separate build-scoped approval, permitted synthetic input, confirmed free quota, App Check and one-action consent. No credentials or prior consent are supplied. Reconnection sends nothing automatically.

Shell preparation is separate from model preparation. Prepare the application once with the server available; the cached shell, manual and saved investigations can reopen without network in the same browser storage. This does not prove authentic model inference offline.

## Reproduce the scoped tests
node --test p04.test.mjs directed-integration.test.mjs focused.test.mjs p05.test.mjs

The existing p03.test.mjs is retained as historical coverage; p04.test.mjs covers its corresponding current integration scenarios. Do not add duplicate suites as independent observations.

Browser checks use the already-installed Playwright/Chromium (no installation required): set OA_QA_OUT to a new output directory and run node qa/verify-product.mjs or node qa/verify-runtime.mjs. PLAYWRIGHT_MODULE and CHROMIUM_PATH can point at equivalent existing local installations; runtime harness paths are documented in the source. Tests run only on ephemeral loopback origins, with no external/model access. Runtime checks create a labelled SDK/native DOUBLE fixture; its receipts are not authentic inference evidence.

## Evidence and limits
CI01-A historical receipt: ACCEPTED, on_device, PEDIR_DATOS, stored; utility VALID_OTHER_CHECK_REVIEW_REQUIRED. The receipt does not identify Gemini Nano 4 and does not prove superiority over the manual or rules. P05 has performed zero genuine inferences and zero cloud requests. Evidence Intelligence is developed and evaluated in a separate laboratory and is NOT integrated into this build. Its contribution remains conditional on independent correctness and usefulness evidence.

MIT licence. Nothing is published by starting this local preview. Work remains the independent auditor.
