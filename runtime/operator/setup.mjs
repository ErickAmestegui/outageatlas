import { classifyFirebaseFields, applyFieldSwapFix } from './field-guard-client.mjs';

const $ = id => document.getElementById(id);

async function api(path, body) {
  const r = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}

function readForm() {
  return {
    appId: $('appId').value.trim(),
    apiKey: $('apiKey').value.trim(),
    debugToken: $('debugToken').value.trim(),
  };
}

function writeForm(fields) {
  if (fields.appId !== undefined) $('appId').value = fields.appId;
  if (fields.apiKey !== undefined) $('apiKey').value = fields.apiKey;
  if (fields.debugToken !== undefined) $('debugToken').value = fields.debugToken;
}

function formatVerifyFail(data) {
  const fg = data.fieldGuard;
  const fix = data.rootCause?.fix ?? data.diagnosis?.fix;
  const lines = [];
  if (data.errors?.length) lines.push('Errores: ' + data.errors.join(', '));
  if (fg?.swapLikely) {
    lines.push('Causa probable INVALID_ARGUMENT: API key en Web app ID y/o UUID en Web API key.');
    lines.push('Pulsa «Corregir campos intercambiados» y pega el appId 1:…:web:… desde Firebase.');
  }
  if (fg?.shapes) lines.push('Formas: ' + JSON.stringify(fg.shapes));
  if (fix?.length) lines.push('Pasos:\n• ' + fix.join('\n• '));
  return lines.join('\n') || JSON.stringify(data);
}

async function refreshStatus() {
  const r = await fetch('/operator/status');
  const data = await r.json();
  $('status').textContent = JSON.stringify(
    {
      firebase: data.firebase,
      verify: data.verify,
      appCheck400: data.appCheck400,
      cloudConsent: data.cloudConsent,
      local07Enabled: data.local07Enabled ?? false,
    },
    null,
    2
  );
  if ($('run-cloud-once') && data.cloudConsent?.recorded) {
    $('run-cloud-once').disabled = false;
  }
  await refreshDiagnosis();
}

async function ensureDiagnosis() {
  const r = await fetch('/operator/appcheck-root-cause');
  if (r.ok) return true;
  await api('/operator/diagnose-appcheck', {});
  return true;
}

async function refreshDiagnosis() {
  const el = $('diag-panel');
  if (!el) return;
  try {
    await ensureDiagnosis();
    const r = await fetch('/operator/appcheck-root-cause');
    const data = await r.json();
    if (!r.ok) {
      el.textContent =
        'Diagnóstico no disponible (' + (data.code ?? r.status) + '). Pulsa «Diagnóstico offline App Check 400».';
      return;
    }
    const summary = {
      rootCause: data.rootCause,
      confidence: data.confidence,
      googleErrorKind: data.googleErrorKind,
      swapLikely: data.fieldDiagnosis?.swapLikely,
      issues: data.fieldDiagnosis?.issues,
      fix: data.fix,
      redacted: data.fieldDiagnosis?.redacted,
    };
  if (data.rootCause === 'WEB_APP_ID_MISSING_AFTER_SWAP_FIX') {
    summary.oneStep =
      'Pega firebaseConfig en el cuadro superior → «Rellenar formulario» → guarda con Mi Token y Spark.';
  }
  el.textContent = JSON.stringify(summary, null, 2);
    $('fix-swap').hidden = !(data.fieldDiagnosis?.swapLikely || data.rootCause === 'FIELD_SWAP_APPID_APIKEY');
  } catch {
    el.textContent = 'No se pudo cargar diagnóstico.';
  }
}

$('import-snippet')?.addEventListener('click', async () => {
  const snippet = $('firebase-snippet').value.trim();
  if (!snippet) {
    $('verify-result').textContent = 'Pega el JSON firebaseConfig de la consola.';
    return;
  }
  $('verify-result').textContent = 'Importando…';
  const { status, data } = await api('/operator/import-firebase-snippet', { snippet, persist: true });
  if (status === 200 && data.fields) {
    writeForm(data.fields);
    $('verify-result').textContent =
      'Importado sin secretos en chat. Revisa debug token, marca Spark y pulsa Guardar y verificar offline.';
    await refreshDiagnosis();
  } else {
    $('verify-result').textContent = 'Importación fallida: ' + JSON.stringify(data);
  }
});

$('fix-swap')?.addEventListener('click', () => {
  const fix = applyFieldSwapFix(readForm());
  if (!fix.applied) {
    $('verify-result').textContent = 'No hay patrón de intercambio appId/apiKey en el formulario.';
    return;
  }
  writeForm(fix.fields);
  $('verify-result').textContent = fix.needWebAppId
    ? 'Corregido: API key y debug token reubicados. Pega el Web app ID (1:…:web:…) y guarda.'
    : 'Corregido. Revisa y guarda.';
  $('appId').focus();
});

$('firebase-form').addEventListener('submit', async e => {
  e.preventDefault();
  const local = classifyFirebaseFields({ ...readForm(), projectId: $('projectId').value });
  if (!local.pass && local.swapLikely) {
    $('verify-result').textContent =
      'Bloqueado localmente: intercambio detectado. Usa «Corregir campos intercambiados» antes de guardar.';
    return;
  }
  $('verify-result').textContent = 'Verificando…';
  const { status, data } = await api('/operator/save-firebase', {
    projectId: $('projectId').value.trim(),
    appId: $('appId').value.trim(),
    apiKey: $('apiKey').value.trim(),
    provider: 'debug',
    debugTokenConsoleLabel: $('debugLabel').value.trim(),
    debugToken: $('debugToken').value.trim(),
    sparkConfirmed: $('sparkConfirmed').checked,
  });
  if (status === 200 && data.verify?.pass) {
    $('verify-result').textContent = 'PASS_LOCAL — forma App Check OK (consola no medida aquí).';
  } else if (status === 422) {
    $('verify-result').textContent = 'FAIL —\n' + formatVerifyFail(data);
    $('fix-swap').hidden = !data.fieldGuard?.swapLikely;
  } else {
    $('verify-result').textContent = 'FAIL — ' + JSON.stringify(data.verify ?? data);
  }
  refreshStatus();
});

$('diagnose-offline')?.addEventListener('click', async () => {
  $('verify-result').textContent = 'Regenerando diagnóstico offline…';
  const { status, data } = await api('/operator/diagnose-appcheck', {});
  $('verify-result').textContent =
    status === 200
      ? 'Diagnóstico actualizado: ' + (data.diagnosis?.rootCause ?? 'ok')
      : 'Error diagnóstico';
  refreshStatus();
});

$('cloud-once').addEventListener('click', async () => {
  $('cloud-result').textContent = 'Registrando consentimiento…';
  const { status, data } = await api('/operator/consent-cloud-once', { confirm: true });
  $('cloud-result').textContent =
    status === 200 ? 'Consentimiento cloud sintético registrado (sin red aún).' : 'Error: ' + JSON.stringify(data);
  $('run-cloud-once').disabled = status !== 200;
  refreshStatus();
});

$('run-cloud-once')?.addEventListener('click', async () => {
  $('cloud-result').textContent = 'Ejecutando intercambio App Check + prueba sintética (una vez)…';
  const { status, data } = await api('/operator/run-cloud-synthetic-once', { confirm: true });
  if (status === 200 && data.ok) {
    $('cloud-result').textContent = 'Cloud sintético OK.';
  } else if (data.code === 'APPCHECK_FIELDS_NOT_READY') {
    $('cloud-result').textContent = 'Bloqueado: corrige campos Firebase antes de red.\n' + JSON.stringify(data.verify);
    $('fix-swap').hidden = false;
  } else {
    $('cloud-result').textContent =
      'Resultado: ' +
      JSON.stringify(data.result ?? data, null, 2) +
      (data.result?.detail?.errorKind === 'INVALID_ARGUMENT'
        ? '\nSi sigue INVALID_ARGUMENT tras PASS_LOCAL, confirma Mi Token en la misma app Web.'
        : '');
  }
  refreshStatus();
});

$('enable-local07').addEventListener('click', async () => {
  if (!$('local07Confirm').checked) {
    $('local07-result').textContent = 'Marca la casilla de autorización.';
    return;
  }
  $('local07-result').textContent = 'Habilitando…';
  const { status, data } = await api('/operator/enable-local07', { confirm: true });
  $('local07-result').textContent =
    status === 200
      ? 'Diagnostic habilitado. Abre /integrated/ en Chrome con Prompt API disponible.'
      : 'Bloqueado: ' + JSON.stringify(data);
  refreshStatus();
});

async function bootstrapOperator() {
  try {
    const r = await fetch('/operator/local-config');
    const data = await r.json().catch(() => ({}));
    if (r.ok && data.ok) {
      if (data.projectId) $('projectId').value = data.projectId;
      if (data.appId !== undefined) $('appId').value = data.appId;
      if (data.apiKey) $('apiKey').value = data.apiKey;
      if (data.debugToken) $('debugToken').value = data.debugToken;
      if (data.debugTokenConsoleLabel) $('debugLabel').value = data.debugTokenConsoleLabel;
      if (data.autoFixAtBoot?.changed) {
        $('verify-result').textContent =
          'Auto-corrección: API key y debug token reubicados desde config local. ' +
          (data.needsWebAppId
            ? 'Falta Web app ID (1:…:web:…): pégalo, marca Spark y guarda.'
            : 'Revisa y guarda.');
        $('fix-swap').hidden = !data.fieldGuard?.swapLikely;
      } else if (data.fieldGuard?.swapLikely) {
        $('fix-swap').hidden = false;
        $('verify-result').textContent =
          'Intercambio appId/apiKey detectado — usa «Corregir campos intercambiados» o guarda tras corregir.';
      } else if (data.needsWebAppId) {
        $('verify-result').textContent =
          'Falta Web app ID válido (1:…:web:…). Pégalo desde Firebase → Project settings → Your apps → Web.';
        $('appId').focus();
      }
    }
  } catch {
    /* loopback only */
  }
  await refreshStatus();
  await ensureDiagnosis();
  await refreshDiagnosis();
}

bootstrapOperator();