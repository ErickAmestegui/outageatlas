import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import {
  autoFixPrivateRecord,
  classifyFirebaseFields,
  mergeSnippetIntoRecord,
  normalizeDebugToken,
  parseFirebaseWebConfigSnippet,
} from './appcheck-field-guard.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OPERATOR_DIR = path.join(ROOT, 'operator');
const PRIVATE_CONFIG = path.join(ROOT, 'local/firebase-web-config.private.json');
const CLOUD_CONSENT = path.join(ROOT, 'local/operator-cloud-consent.private.json');
const VERIFY_SCRIPT = path.join(ROOT, 'appcheck-local-verify.mjs');
const ENABLE_SCRIPT = path.join(ROOT, 'enable-after-operator-consent.mjs');
const DIAGNOSE_SCRIPT = path.join(ROOT, 'appcheck-diagnose-offline.mjs');
const CLOUD_ONCE_SCRIPT = path.join(ROOT, 'cloud-synthetic-once.mjs');
const ROOT_CAUSE_JSON = path.join(
  ROOT,
  'output/verification/local07-fa5e0dca/APPCHECK_400_ROOT_CAUSE.json'
);
const REPORT = path.join(
  ROOT,
  'output/verification/local07-semantic-final-20261127/APPCHECK_IDENTITY_REPORT.json'
);
const STATUS_OUT = path.join(ROOT, 'output/verification/local07-semantic-final-20261127/OPERATOR_UI_STATUS.json');

const STATIC = new Set(['index.html', 'setup.mjs', 'setup.css', 'field-guard-client.mjs']);
const AUTOFIX_OUT = path.join(ROOT, 'output/verification/local07-fa5e0dca/APPCHECK_AUTOFIX.json');

function runDiagnose() {
  spawnSync(process.execPath, [DIAGNOSE_SCRIPT], { cwd: ROOT, encoding: 'utf8' });
}

function autoFixPrivateConfig() {
  const summary = { at: new Date().toISOString(), configured: false, changed: false };
  if (!fs.existsSync(PRIVATE_CONFIG)) {
    summary.code = 'PRIVATE_CONFIG_MISSING';
    return summary;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(PRIVATE_CONFIG, 'utf8'));
    summary.configured = true;
    const result = autoFixPrivateRecord(raw);
    if (result.changed) {
      fs.writeFileSync(PRIVATE_CONFIG, JSON.stringify(result.record, null, 2));
      summary.changed = true;
      summary.note = result.note;
      summary.needsWebAppId = result.needsWebAppId ?? false;
    }
    const guard = result.changed
      ? classifyFirebaseFields(JSON.parse(fs.readFileSync(PRIVATE_CONFIG, 'utf8')))
      : result.guard;
    summary.pass = guard.pass;
    summary.swapLikely = guard.swapLikely;
    summary.needsWebAppId = summary.needsWebAppId || (!guard.pass && !guard.swapLikely && !guard.shapes?.appIdKind?.includes?.('web'));
    if (guard.shapes?.appIdKind !== 'web_app_id' && guard.shapes?.appIdKind !== undefined) {
      summary.needsWebAppId = summary.needsWebAppId || guard.shapes.appIdKind !== 'web_app_id';
    }
    runDiagnose();
    spawnSync(process.execPath, [VERIFY_SCRIPT], { cwd: ROOT, encoding: 'utf8' });
    fs.mkdirSync(path.dirname(AUTOFIX_OUT), { recursive: true });
    fs.writeFileSync(AUTOFIX_OUT, JSON.stringify(summary, null, 2) + '\n');
    return summary;
  } catch (e) {
    summary.error = 'AUTOFIX_FAILED';
    return summary;
  }
}

const bootAutoFix = autoFixPrivateConfig();

function loopbackOk(req, res) {
  const origin = 'http://127.0.0.1:' + req.socket.localPort;
  if (req.headers.host !== new URL(origin).host) return false;
  if (req.headers.origin && req.headers.origin !== origin) return false;
  if (req.headers['sec-fetch-site'] === 'cross-site') return false;
  return true;
}

function json(res, code, value) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}

async function readJson(req, limit = 16000) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (Buffer.byteLength(raw) > limit) throw new Error('SIZE');
  }
  return raw ? JSON.parse(raw) : {};
}

function redactConfigExists() {
  if (!fs.existsSync(PRIVATE_CONFIG)) return { configured: false };
  try {
    const raw = JSON.parse(fs.readFileSync(PRIVATE_CONFIG, 'utf8'));
    return {
      configured: true,
      projectId: raw.projectId,
      provider: raw.provider,
      debugTokenConsoleLabel: raw.debugTokenConsoleLabel ?? null,
      appIdTail: typeof raw.appId === 'string' ? '…' + raw.appId.slice(-8) : null,
    };
  } catch {
    return { configured: false, parseError: true };
  }
}

function runVerify() {
  const r = spawnSync(process.execPath, [VERIFY_SCRIPT], { cwd: ROOT, encoding: 'utf8' });
  let summary = { exitCode: r.status, pass: false, identityMatch: null, blockers: [] };
  try {
    const report = JSON.parse(fs.readFileSync(REPORT, 'utf8'));
    summary.identityMatch = report.identityMatch;
    summary.blockers = report.blockers ?? [];
    summary.pass = report.identityMatch === 'LOCAL_CONFIG_SHAPE_OK_CONSOLE_BIND_NOT_MEASURED';
    summary.fieldSwap = report.identityMatch === 'LOCAL_CONFIG_FIELD_SWAP_DETECTED';
    summary.likelyCause = report.operatorConfig?.invalidArgumentLikelyCause ?? null;
  } catch {
    summary.blockers = ['REPORT_MISSING'];
  }
  return summary;
}

function readRootCauseSummary() {
  try {
    const report = JSON.parse(fs.readFileSync(ROOT_CAUSE_JSON, 'utf8'));
    return {
      rootCause: report.rootCause,
      confidence: report.confidence,
      googleErrorKind: report.googleErrorKind,
      fix: report.fix,
      swapLikely: report.fieldDiagnosis?.swapLikely ?? null,
      fieldPass: report.fieldDiagnosis?.pass ?? null,
    };
  } catch {
    return null;
  }
}

function persistStatus(extra = {}) {
  const status = {
    at: new Date().toISOString(),
    loopbackOnly: true,
    firebase: redactConfigExists(),
    cloudConsent: fs.existsSync(CLOUD_CONSENT)
      ? { recorded: true, packetId: JSON.parse(fs.readFileSync(CLOUD_CONSENT, 'utf8')).consentPacketId }
      : { recorded: false },
    verify: fs.existsSync(REPORT)
      ? { identityMatch: JSON.parse(fs.readFileSync(REPORT, 'utf8')).identityMatch }
      : null,
    appCheck400: readRootCauseSummary(),
    ...extra,
  };
  fs.mkdirSync(path.dirname(STATUS_OUT), { recursive: true });
  fs.writeFileSync(STATUS_OUT, JSON.stringify(status, null, 2));
  return status;
}

function validateFirebaseBody(body) {
  const errors = [];
  if (body.projectId !== 'outageatlas-dev') errors.push('PROJECT_ID');
  if (body.provider !== 'debug') errors.push('PROVIDER');
  if (!body.sparkConfirmed) errors.push('SPARK_CONFIRM');
  const fieldGuard = classifyFirebaseFields(body);
  if (!fieldGuard.pass) errors.push(...fieldGuard.issues);
  if (fieldGuard.swapLikely) errors.push('LIKELY_400_FIELD_SWAP');
  return { errors, fieldGuard };
}

export function createOperatorHandler() {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (!loopbackOk(req, res)) {
      res.writeHead(403);
      res.end('LOOPBACK_ONLY');
      return;
    }

    const url = req.url?.split('?')[0] ?? '';

    if (req.method === 'GET' && url === '/operator/status') {
      return json(res, 200, { ...persistStatus(), autoFix: bootAutoFix });
    }

    if (req.method === 'GET' && url === '/operator/local-config') {
      if (!fs.existsSync(PRIVATE_CONFIG)) {
        return json(res, 404, { ok: false, code: 'PRIVATE_CONFIG_MISSING' });
      }
      try {
        const raw = JSON.parse(fs.readFileSync(PRIVATE_CONFIG, 'utf8'));
        const guard = classifyFirebaseFields(raw);
        return json(res, 200, {
          ok: true,
          loopbackOnly: true,
          projectId: raw.projectId ?? 'outageatlas-dev',
          appId: raw.appId ?? '',
          apiKey: raw.apiKey ?? '',
          debugToken: raw.debugToken ?? '',
          debugTokenConsoleLabel: raw.debugTokenConsoleLabel ?? 'Mi Token',
          provider: raw.provider ?? 'debug',
          fieldGuard: {
            pass: guard.pass,
            swapLikely: guard.swapLikely,
            issues: guard.issues,
            shapes: guard.shapes,
          },
          needsWebAppId: !guard.pass && guard.shapes?.appIdKind !== 'web_app_id',
          autoFixAtBoot: bootAutoFix,
        });
      } catch {
        return json(res, 422, { ok: false, code: 'CONFIG_PARSE' });
      }
    }

    if (req.method === 'GET' && url === '/operator/appcheck-root-cause') {
      try {
        const report = JSON.parse(fs.readFileSync(ROOT_CAUSE_JSON, 'utf8'));
        const { fieldDiagnosis, ...safe } = report;
        return json(res, 200, {
          ok: true,
          ...safe,
          fieldDiagnosis: fieldDiagnosis
            ? {
                pass: fieldDiagnosis.pass,
                issues: fieldDiagnosis.issues,
                swapLikely: fieldDiagnosis.swapLikely,
                invalidArgumentLikelyCause: fieldDiagnosis.invalidArgumentLikelyCause,
                shapes: fieldDiagnosis.shapes,
                hints: fieldDiagnosis.hints,
                redacted: fieldDiagnosis.redacted,
              }
            : null,
        });
      } catch {
        return json(res, 404, { ok: false, code: 'ROOT_CAUSE_MISSING' });
      }
    }

    if (req.method === 'GET' && (url === '/operator' || url === '/operator/')) {
      try {
        const body = fs.readFileSync(path.join(OPERATOR_DIR, 'index.html'));
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy':
            "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
        });
        res.end(body);
      } catch {
        res.writeHead(500);
        res.end('OPERATOR_UI');
      }
      return;
    }

    if (req.method === 'GET' && url.startsWith('/operator/')) {
      const file = url.slice('/operator/'.length);
      if (!STATIC.has(file)) {
        res.writeHead(404);
        res.end('NOT_FOUND');
        return;
      }
      try {
        const body = fs.readFileSync(path.join(OPERATOR_DIR, file));
        const type = file.endsWith('.css') ? 'text/css' : file.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/javascript';
        res.writeHead(200, { 'Content-Type': type });
        res.end(body);
      } catch {
        res.writeHead(404);
        res.end('NOT_FOUND');
      }
      return;
    }

    if (req.method === 'POST' && url === '/operator/import-firebase-snippet') {
      try {
        const body = await readJson(req);
        const parsed = parseFirebaseWebConfigSnippet(body.snippet ?? '');
        if (!parsed.ok) return json(res, 422, { ok: false, code: parsed.code });
        if (parsed.fields.projectId && parsed.fields.projectId !== 'outageatlas-dev') {
          return json(res, 422, { ok: false, code: 'PROJECT_ID', expected: 'outageatlas-dev' });
        }
        let record = parsed.fields;
        if (fs.existsSync(PRIVATE_CONFIG)) {
          try {
            const existing = JSON.parse(fs.readFileSync(PRIVATE_CONFIG, 'utf8'));
            record = mergeSnippetIntoRecord(existing, parsed.fields);
            if (existing.debugToken && !body.debugToken) record.debugToken = existing.debugToken;
            if (existing.debugTokenConsoleLabel) record.debugTokenConsoleLabel = existing.debugTokenConsoleLabel;
            record.provider = 'debug';
          } catch {
            record = { ...parsed.fields, provider: 'debug', debugTokenConsoleLabel: 'Mi Token' };
          }
        } else {
          record = { ...parsed.fields, provider: 'debug', debugTokenConsoleLabel: 'Mi Token' };
        }
        const merged = autoFixPrivateRecord(record);
        const finalRecord = merged.changed ? merged.record : record;
        const guard = classifyFirebaseFields(finalRecord);
        if (body.persist === true && guard.shapes?.appIdKind === 'web_app_id' && guard.shapes?.apiKeyKind === 'google_api_key') {
          fs.mkdirSync(path.dirname(PRIVATE_CONFIG), { recursive: true });
          fs.writeFileSync(
            PRIVATE_CONFIG,
            JSON.stringify(
              {
                ...finalRecord,
                projectId: 'outageatlas-dev',
                debugToken: normalizeDebugToken(finalRecord.debugToken ?? ''),
                savedAt: new Date().toISOString(),
                importedFromSnippetAt: new Date().toISOString(),
              },
              null,
              2
            )
          );
          runDiagnose();
          spawnSync(process.execPath, [VERIFY_SCRIPT], { cwd: ROOT, encoding: 'utf8' });
        }
        return json(res, 200, {
          ok: true,
          fields: {
            projectId: 'outageatlas-dev',
            appId: finalRecord.appId ?? '',
            apiKey: finalRecord.apiKey ?? '',
          },
          fieldGuard: guard,
          persisted: Boolean(body.persist),
          needsWebAppId: guard.shapes?.appIdKind !== 'web_app_id',
        });
      } catch (e) {
        return json(res, 422, { ok: false, code: e.message === 'SIZE' ? 'SIZE' : 'BODY' });
      }
    }

    if (req.method === 'POST' && url === '/operator/save-firebase') {
      try {
        const body = await readJson(req);
        const { errors, fieldGuard } = validateFirebaseBody(body);
        if (errors.length) {
          spawnSync(process.execPath, [DIAGNOSE_SCRIPT], { cwd: ROOT, encoding: 'utf8' });
          let rootCause = null;
          try {
            rootCause = JSON.parse(fs.readFileSync(ROOT_CAUSE_JSON, 'utf8'));
          } catch {
            /* optional */
          }
          return json(res, 422, {
            ok: false,
            errors,
            fieldGuard: {
              issues: fieldGuard.issues,
              shapes: fieldGuard.shapes,
              hints: fieldGuard.hints,
              swapLikely: fieldGuard.swapLikely,
              invalidArgumentLikelyCause: fieldGuard.invalidArgumentLikelyCause,
            },
            rootCause: rootCause
              ? { rootCause: rootCause.rootCause, confidence: rootCause.confidence, fix: rootCause.fix }
              : null,
          });
        }
        fs.mkdirSync(path.dirname(PRIVATE_CONFIG), { recursive: true });
        const record = {
          projectId: body.projectId,
          appId: body.appId,
          apiKey: body.apiKey,
          provider: 'debug',
          debugTokenConsoleLabel: body.debugTokenConsoleLabel ?? 'Mi Token',
          debugToken: normalizeDebugToken(body.debugToken),
          savedAt: new Date().toISOString(),
        };
        fs.writeFileSync(PRIVATE_CONFIG, JSON.stringify(record, null, 2));
        spawnSync(process.execPath, [DIAGNOSE_SCRIPT], { cwd: ROOT, encoding: 'utf8' });
        const verify = runVerify();
        const status = persistStatus({ lastSave: { verifyPass: verify.pass } });
        let rootCause = null;
        try {
          rootCause = JSON.parse(fs.readFileSync(ROOT_CAUSE_JSON, 'utf8'));
        } catch {
          /* optional */
        }
        return json(res, 200, {
          ok: true,
          verify,
          rootCause: rootCause
            ? { rootCause: rootCause.rootCause, confidence: rootCause.confidence, fix: rootCause.fix }
            : null,
          status: { firebase: status.firebase, verify: status.verify },
        });
      } catch (e) {
        return json(res, 422, { ok: false, code: e.message === 'SIZE' ? 'SIZE' : 'BODY' });
      }
    }

    if (req.method === 'POST' && url === '/operator/consent-cloud-once') {
      try {
        const body = await readJson(req);
        if (!body.confirm) return json(res, 422, { ok: false, code: 'CONFIRM_REQUIRED' });
        const packet = {
          consentPacketId: 'oa-hybrid-consent-draft-20261127-02',
          kind: 'synthetic_cloud_once',
          consentRef: randomUUID(),
          operatorRef: '9e46c7af-3eaa-42ca-950a-3432240fb5ba',
          at: new Date().toISOString(),
          addedUSD: 0,
          networkUntilClick: false,
        };
        fs.mkdirSync(path.dirname(CLOUD_CONSENT), { recursive: true });
        fs.writeFileSync(CLOUD_CONSENT, JSON.stringify(packet, null, 2));
        return json(res, 200, { ok: true, consentPacketId: packet.consentPacketId, recorded: true });
      } catch {
        return json(res, 422, { ok: false });
      }
    }

    if (req.method === 'POST' && url === '/operator/auto-fix-swap') {
      const summary = autoFixPrivateConfig();
      return json(res, summary.changed || summary.pass ? 200 : 422, { ok: summary.pass || summary.changed, ...summary });
    }

    if (req.method === 'POST' && url === '/operator/diagnose-appcheck') {
      try {
        autoFixPrivateConfig();
        runDiagnose();
        const report = JSON.parse(fs.readFileSync(ROOT_CAUSE_JSON, 'utf8'));
        return json(res, 200, { ok: true, diagnosis: report });
      } catch {
        return json(res, 422, { ok: false, code: 'DIAGNOSE_FAILED' });
      }
    }

    if (req.method === 'POST' && url === '/operator/run-cloud-synthetic-once') {
      try {
        const body = await readJson(req);
        if (!body.confirm) return json(res, 422, { ok: false, code: 'CONFIRM_REQUIRED' });
        if (!fs.existsSync(CLOUD_CONSENT)) {
          return json(res, 422, { ok: false, code: 'CLOUD_CONSENT_MISSING', hint: 'Authorize packet -02 first' });
        }
        const pre = runVerify();
        if (!pre.pass) {
          return json(res, 422, {
            ok: false,
            code: 'APPCHECK_FIELDS_NOT_READY',
            verify: pre,
            hint: 'Fix Web app ID / API key / debug token in form above',
          });
        }
        const r = spawnSync(process.execPath, [CLOUD_ONCE_SCRIPT], { cwd: ROOT, encoding: 'utf8', maxBuffer: 2_000_000 });
        let artifact = null;
        try {
          artifact = JSON.parse(fs.readFileSync(path.join(ROOT, 'output/verification/local07-fa5e0dca/CLOUD_SYNTHETIC_ONCE.json'), 'utf8'));
        } catch {
          artifact = { ok: false, code: 'ARTIFACT_MISSING', exit: r.status };
        }
        return json(res, artifact.ok ? 200 : 422, { ok: artifact.ok, result: artifact, stdoutTail: (r.stdout || '').slice(-400) });
      } catch {
        return json(res, 422, { ok: false });
      }
    }

    if (req.method === 'POST' && url === '/operator/enable-local07') {
      try {
        const body = await readJson(req);
        if (!body.confirm) return json(res, 422, { ok: false, code: 'CONFIRM_REQUIRED' });
        const pre = runVerify();
        if (!pre.pass) return json(res, 422, { ok: false, code: 'APPCHECK_NOT_READY', verify: pre });
        const r = spawnSync(process.execPath, [ENABLE_SCRIPT, '--operator-confirmed'], {
          cwd: ROOT,
          encoding: 'utf8',
        });
        let result = null;
        try {
          result = JSON.parse(r.stdout || r.stderr);
        } catch {
          result = { ok: false, code: 'ENABLE_FAILED', exit: r.status };
        }
        if (!result.ok) return json(res, 422, result);
        persistStatus({ local07Enabled: true });
        return json(res, 200, {
          ok: true,
          userRef: result.userRef,
          nextStep: 'Restart supervisor-operator if needed, open /integrated/ in Chrome with Prompt API',
        });
      } catch {
        return json(res, 422, { ok: false });
      }
    }

    res.writeHead(404);
    res.end('NOT_FOUND');
  };
}