# Cloud + App Check — checklist Spark (gratis, pre-ejecución)

**Estado P04:** preparación documental · **0** llamadas `generateContent` / App Check exchange en este build.

Use before enabling `send-cloud` in a future authorized session.

## Proyecto (Spark)

- [ ] Proyecto Firebase existente, plan **Spark**, **sin** cuenta de facturación vinculada.
- [ ] Modelo permitido: `gemini-3.5-flash-lite` (coincide con `transport-policy.mjs`).
- [ ] Cuota diaria revisada en consola; acción de demo acotada a **un** intento cloud si el checklist de cierre está activo.

## App Check

- [ ] App Check habilitado para la app web exacta (`appId` del formulario).
- [ ] **reCAPTCHA v3:** site key registrada para el origen loopback mostrado por `serve.mjs` (`127.0.0.1`, puerto elegido).
- [ ] **Debug (solo loopback):** token ya autorizado en consola; nunca exportar ni pegar en chat.
- [ ] Confirmar `spark-confirm` en UI solo tras revisar lo anterior.

## Seguridad de datos

- [ ] Escenario cloud = sintético (`DNS_TIMEOUT` / `HTTP_503`); **sin** episodio privado en payload.
- [ ] Previsualizar JSON en diálogo; consentimiento por acción.
- [ ] CSP ya limita endpoints a Firebase vertex + App Check + reCAPTCHA; no ampliar sin auditoría.

## Evidencia a guardar (post-autorización futura)

- Recibo cloud sanitizado (`stage: cloud`, `origin: in_cloud`).
- Captura de configuración **sin** tokens en claro.
- Tiempo y código terminal; utility según política del build.

## Presupuesto

**USD 0** objetivo; Spark no garantiza disponibilidad ilimitada — abstener si cuota o App Check fallan.