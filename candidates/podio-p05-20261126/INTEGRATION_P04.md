# P04 — integración runtime auténtico (sin nueva inferencia)

**Build:** `oa-evidence-podio-p04-20261126-1`  
**Copia de:** `podio-p03-20261125`  
**M008-D:** no integrado · **Benchmark reservado:** cerrado · **USD 0**

## Objetivo

Mostrar el terminal CI01-A auténtico en el shell P04, contrastar utilidad (reglas vs modelo), y preparar cloud/App Check **sin** ejecutar inferencia ni cloud hasta autorización explícita.

## Riesgos controlados

| Área | Riesgo | Mitigación P04 |
| --- | --- | --- |
| **CSP** (`serve.mjs`) | Nuevo módulo o fixture bloqueado | `runtime-golden.mjs` en `script-src 'self'`; golden JSON servido same-origin; lista cerrada sin ampliar `connect-src` cloud hasta ensayo |
| **Service worker** (`sw.js`) | Cache incompleto offline → BUILD drift | `FILES` incluye `runtime-golden.mjs` + fixture; comprobación `includes(BUILD)` en `core.mjs` / `transport-policy.mjs` |
| **review-delta** | Impact panel asume diff de observación | Sin cambios de contrato; `observationChanges` intacto; contraste IA en `decision-impact.mjs` + `impact-content-extra` |
| **execution-gate** | Permiso heredado de ensayos viejos | Default `RUNTIME_MODE=DOUBLE`; `OA_REAL_INFERENCE=1` solo Node/CI explícito |
| **Validador** | Relajar para demo | Byte-alineado CI01 core; golden es **lectura**; botones IA bloqueados en `UI_REVIEW_ONLY` |

## Módulos nuevos

- `runtime-golden.mjs` — assert golden, lifecycle, rules contrast.
- `fixtures/ci01-a-golden-terminal.json` — copia canónica (`20261126-authentic-accepted`).
- `presentation.mjs` — lifecycle rail + benchmark panel + utility contrast motion.
- `directed-integration.test.mjs` — pruebas de integración estática.

## Autorización

1. **Shell DOUBLE (actual):** UI + tests; 0 inferencia real.
2. **AUTHENTIC:** `OA_REAL_INFERENCE=1` en entorno Node o `globalThis.__OA_REAL_INFERENCE__` — aún requiere consentimiento de usuario para clic en navegador.
3. **Cloud:** ver `CLOUD_APPCHECK_SPARK_CHECKLIST.md`; no `send-cloud` hasta checklist + autorización.

## Validación reproducible

```text
cd outputs/EvidenceMode/candidates/podio-p04-20261126
node --test p04.test.mjs directed-integration.test.mjs focused.test.mjs
```

## P03 preservado

`candidates/podio-p03-20261125/` sin modificaciones en esta misión.