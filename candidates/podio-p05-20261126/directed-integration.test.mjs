import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolveInferenceMode, REAL_INFERENCE_ENABLED, RUNTIME_MODE } from './execution-gate.mjs';
import { assertGoldenTerminal, rulesContrastForCi01Fixture, lifecycleSteps } from './runtime-golden.mjs';
import { authenticUtilityContrast } from './decision-impact.mjs';

const read = (n) => fs.readFileSync(new URL(n, import.meta.url), 'utf8');

test('Default runtime mode is DOUBLE without OA_REAL_INFERENCE', () => {
  assert.equal(resolveInferenceMode({ env: {}, globals: {} }), 'DOUBLE');
  assert.equal(RUNTIME_MODE, 'DOUBLE');
  assert.equal(REAL_INFERENCE_ENABLED, false);
});

test('OA_REAL_INFERENCE=1 enables AUTHENTIC mode in Node only', () => {
  assert.equal(resolveInferenceMode({ env: { OA_REAL_INFERENCE: '1' }, globals: {} }), 'AUTHENTIC');
});

test('Golden CI01-A terminal fixture matches canonical hito', () => {
  const terminal = assertGoldenTerminal(JSON.parse(read('fixtures/ci01-a-golden-terminal.json')));
  assert.equal(terminal.receipt.requestId, '1798d9db-125a-4057-8e03-b582e5c96d1b');
  assert.ok(lifecycleSteps(terminal.receipt).some((s) => s.state === 'uncertain'));
  assert.ok(lifecycleSteps(terminal.receipt).some((s) => s.state === 'accepted'));
});

test('Utility contrast: rules DNS_COMPARAR vs model PEDIR_DATOS', () => {
  const c = rulesContrastForCi01Fixture();
  assert.equal(c.rulesCatalogId, 'DNS_COMPARAR');
  assert.equal(c.modelCatalogId, 'PEDIR_DATOS');
  assert.equal(c.agreesWithRules, false);
  assert.equal(authenticUtilityContrast().utility, 'VALID_OTHER_CHECK_REVIEW_REQUIRED');
});

test('Shell assets include golden path and runtime-golden module', () => {
  const s = read('serve.mjs');
  const w = read('sw.js');
  for (const n of ['runtime-golden.mjs', 'fixtures/ci01-a-golden-terminal.json']) {
    assert.ok(s.includes(n), 'serve missing ' + n);
    assert.ok(w.includes(n), 'sw missing ' + n);
  }
  for (const n of ['review-delta.mjs', 'decision-impact.mjs', 'presentation.mjs', 'execution-gate.mjs']) {
    assert.ok(s.includes(n));
    assert.ok(w.includes(n));
  }
});

test('INTEGRATION doc states M008-D exclusion', () => {
  assert.match(read('INTEGRATION_P04.md'), /M008-D.*no integrado/i);
});