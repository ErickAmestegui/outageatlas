import { createEpisode, recordObservation, deriveSuggestion } from './core.mjs';
import { RUNTIME_MODE, REAL_INFERENCE_ENABLED } from './execution-gate.mjs';

const GOLDEN_REQUEST_ID = '1798d9db-125a-4057-8e03-b582e5c96d1b';
const GOLDEN_BUILD = 'oa-evidence-context-integration-20261123-ci01';

function dnsSyntheticFixture() {
  const at = '2026-11-24T12:00:00.000Z';
  return recordObservation(createEpisode('Synthetic DNS timeout local acceptance', at), {
    family: 'dns',
    outcome: 'timeout',
    target: 'dns-acceptance.test',
    protocol: 'dns',
    port: null,
    queryType: 'A',
    httpStatus: null,
    context: 'Synthetic resolution context; comparable read-only control available.',
    source: 'Synthetic operator report',
    observedAt: at,
    note: 'Synthetic fixture only; no DNS query executed.',
    hypothesis: '',
    comparisonAvailable: true,
    ownerAvailable: false,
    authorized: true,
  }, null, at);
}

export function rulesContrastForCi01Fixture() {
  const rules = deriveSuggestion(dnsSyntheticFixture());
  return {
    rulesCatalogId: rules.catalogId,
    rulesReason: rules.reason,
    modelCatalogId: 'PEDIR_DATOS',
    utility: 'VALID_OTHER_CHECK_REVIEW_REQUIRED',
    agreesWithRules: rules.catalogId === 'PEDIR_DATOS',
    agreesWithPromptExample: true,
  };
}

export function assertGoldenTerminal(terminal) {
  if (!terminal || terminal.kind !== 'RECEIPT') throw new Error('GOLDEN');
  if (terminal.receipt?.requestId !== GOLDEN_REQUEST_ID || terminal.receipt?.build !== GOLDEN_BUILD) throw new Error('GOLDEN');
  if (terminal.receipt?.code !== 'ACCEPTED' || terminal.receipt?.origin !== 'on_device') throw new Error('GOLDEN');
  if (terminal.receipt?.catalogId !== 'PEDIR_DATOS') throw new Error('GOLDEN');
  if (terminal.utility !== 'VALID_OTHER_CHECK_REVIEW_REQUIRED') throw new Error('GOLDEN');
  return terminal;
}

export function lifecycleSteps(receipt) {
  const events = receipt?.lifecycle?.events;
  if (!Array.isArray(events)) return [];
  return events.map((e) => ({ state: e.state, at: e.at }));
}

export function runtimeBannerText() {
 return REAL_INFERENCE_ENABLED ? 'Authorized local runtime. A verified response is still required for each request.' : 'Preview without model execution. Your manual evidence and rules remain available. Historical technical evidence is separate.';
}

export async function fetchGoldenTerminal(fetcher = globalThis.fetch) {
  if (typeof fetcher !== 'function') throw new Error('GOLDEN');
  const r = await fetcher('./fixtures/ci01-a-golden-terminal.json', { cache: 'no-store' });
  if (!r.ok) throw new Error('GOLDEN');
  return assertGoldenTerminal(await r.json());
}