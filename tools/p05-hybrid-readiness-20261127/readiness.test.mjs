import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APPROVED_BASELINE, PREVIEW_REQUEST_ID, STOP_CONDITIONS, FINAL_FROZEN_PRODUCT_MANIFEST_SHA256,
  verifyPublicContract, evaluateReadiness, buildConsentPacket, assertNoSecrets
} from './readiness.mjs';

// Hard negative network guard: any outbound attempt in these modules fails the test.
const originalFetch = globalThis.fetch;
globalThis.fetch = () => { throw new Error('OUTBOUND_CALL_ATTEMPTED'); };
test.after(() => { globalThis.fetch = originalFetch; });

const HASH = APPROVED_BASELINE.sourceManifestSha256;
const WORKING = 'bfa5ed1d851c1953093773ce6f5ffc2ed04ed427a6e24e6bb4ecdee8666f2c91';
const refs = { workRef: '11111111-1111-4111-8111-111111111111', userRef: '22222222-2222-4222-8222-222222222222' };
const completeAssertions = {
  sparkNoLinkedBilling: true, modelFreeQuotaInConsole: true, appCheckEnabledForExactApp: true,
  appCheckProvider: 'debug', debugTokenRegisteredInConsole: true,
  origin: 'http://127.0.0.1:8126', sessionFresh: true, debugTokenNotBooleanTrue: true,
  sdkFilesFromPinnedRoot: true, cloudEndpointCanonical: true, appCheckEndpointCanonical: true,
  scenarioId: 'DNS_TIMEOUT', syntheticOnly: true, noPrivateIdsInPayload: true,
  payloadPreviewReviewed: true, noPriorClaim: true, addedUSD: 0, cloudAttempts: 0,
  appCheckExchanges: 0, stopConditionsAcknowledged: true
};
const completeInput = hash => ({
  finalManifestSha256: hash, observedManifestSha256: hash,
  operatorAssertions: completeAssertions,
  grant: { group: 'diagnostic', caseIds: ['DIAG_LOCAL_07'], manifestHash: hash, ...refs }
});

test('public contract is verified locally from the frozen runtime, with zero network calls', () => {
  const c = verifyPublicContract();
  assert.equal(c.passed, true);
  assert.ok(c.checks.every(x => x.status === 'PASS_LOCAL'));
  assert.equal(c.networkCalls, 0);
  assert.ok(c.checks.some(x => x.id === 'appCheckEndpointCanonical:debug'));
  assert.ok(c.checks.some(x => x.id === 'appCheckEndpointCanonical:recaptcha'));
  assert.ok(c.checks.some(x => x.id === 'loopbackPolicy'));
});

test('default report denies dispatch, keeps grants false and preserves historical state', () => {
  const r = evaluateReadiness();
  assert.equal(r.dispatch.decision, 'DENIED');
  assert.equal(r.dispatch.executionEnabled, false);
  assert.equal(r.dispatch.eligibilityValidated, false);
  assert.equal(r.grantState.diagnostic.executable, false);
  assert.equal(r.grantState.generalization.executable, false);
  assert.deepEqual(r.preservedCounts, { local: 1, cloud: 0, appCheckExchange: 0, cloudDispatch: 0 });
  assert.match(r.local07, /authentic INVALID_RESPONSE/);
  assert.match(r.ci01a, /historical ACCEPTED/);
  assert.equal(r.historicalLot, 'READ_ONLY_STOPPED_NOT_REARMED');
  assert.equal(r.networkCalls, 0);
  assert.equal(r.addedUSD, 0);
});

test('secret-bearing input is refused before any evaluation', () => {
  for (const bad of [
    { apiKey: 'AIzaFakeKey_12345678901234567890' },
    { debugToken: '00000000-0000-4000-8000-000000000000' },
    { siteKey: 'registered site key value' },
    { operatorAssertions: { credential: 'private' } }
  ]) {
    assert.throws(() => evaluateReadiness(bad), /SECRET_INPUT_REFUSED/);
    assert.throws(() => buildConsentPacket({ ...bad, finalManifestSha256: HASH }), /SECRET_INPUT_REFUSED/);
  }
  assert.equal(assertNoSecrets({ operatorAssertions: completeAssertions }), true);
});

test('manifest drift invalidates any old consent binding', () => {
  const r = evaluateReadiness({ finalManifestSha256: HASH, observedManifestSha256: WORKING });
  assert.equal(r.manifest.matches, false);
  assert.ok(r.blockers.includes('LATEST_MANIFEST_NOT_APPROVED'));
  assert.equal(r.dispatch.decision, 'DENIED');
  assert.throws(() => buildConsentPacket({}), /FINAL_MANIFEST_REQUIRED/);
  const packet = buildConsentPacket({ finalManifestSha256: HASH, observedManifestSha256: WORKING });
  assert.equal(packet.approved, false);
  assert.equal(packet.bindToFinalManifestSha256, HASH);
  assert.equal(packet.invalidIfManifestHashChanges, true);
  assert.equal(packet.executionEnabled, false);
});

test('missing App Check provider or wrong provider registration is detected', () => {
  const base = { finalManifestSha256: HASH, observedManifestSha256: HASH, operatorAssertions: { ...completeAssertions } };
  const none = evaluateReadiness({ ...base, operatorAssertions: { ...completeAssertions, appCheckProvider: undefined } });
  assert.ok(none.missing.includes('appCheckProvider'));
  assert.equal(none.dispatch.decision, 'DENIED');

  const debugWithoutToken = evaluateReadiness({ ...base, operatorAssertions: { ...completeAssertions, debugTokenRegisteredInConsole: false } });
  assert.ok(debugWithoutToken.missing.includes('debugTokenRegisteredInConsole'));

  const recaptchaWithoutSite = evaluateReadiness({ ...base, operatorAssertions: { ...completeAssertions, appCheckProvider: 'recaptcha', siteKeyRegisteredForExactOrigin: false } });
  assert.ok(recaptchaWithoutSite.missing.includes('siteKeyRegisteredForExactOrigin'));

  const both = evaluateReadiness({ ...base, operatorAssertions: { ...completeAssertions, siteKeyRegisteredForExactOrigin: true } });
  assert.ok(both.blocked.includes('providerMutualExclusion'));
});

test('session freshness, loopback and boolean-true debug token are hard blocks', () => {
  const base = { finalManifestSha256: HASH, observedManifestSha256: HASH };
  const stale = evaluateReadiness({ ...base, operatorAssertions: { ...completeAssertions, sessionFresh: false } });
  assert.ok(stale.blocked.includes('sessionFreshness'));
  const booleanTrue = evaluateReadiness({ ...base, operatorAssertions: { ...completeAssertions, debugTokenNotBooleanTrue: false } });
  assert.ok(booleanTrue.blocked.includes('sessionFreshness'));
  const offLoopback = evaluateReadiness({ ...base, operatorAssertions: { ...completeAssertions, origin: 'https://judge.example' } });
  assert.ok(offLoopback.blocked.includes('loopbackOriginPolicy'));
  assert.equal(offLoopback.dispatch.decision, 'DENIED');
});

test('SDK/endpoint assertions and synthetic-scenario guards are required', () => {
  const base = { finalManifestSha256: HASH, observedManifestSha256: HASH };
  const r = evaluateReadiness({ ...base, operatorAssertions: {
    ...completeAssertions, sdkFilesFromPinnedRoot: false, cloudEndpointCanonical: false,
    appCheckEndpointCanonical: false, syntheticOnly: false, noPrivateIdsInPayload: false,
    scenarioId: 'UNKNOWN', addedUSD: 5, cloudAttempts: 1
  }});
  for (const id of ['sdkFilesFromPinnedRoot','cloudEndpointCanonical','appCheckEndpointCanonical','syntheticScenario','zeroAddedBudget']) {
    assert.ok(r.missing.includes(id) || r.blocked.includes(id), id);
  }
  assert.equal(r.dispatch.decision, 'DENIED');
});

test('grant must match exact final manifest, group/cases and distinct fresh refs', () => {
  const base = { finalManifestSha256: HASH, observedManifestSha256: HASH, operatorAssertions: completeAssertions };
  const wrongHash = evaluateReadiness({ ...base, grant: { group: 'diagnostic', caseIds: ['DIAG_LOCAL_07'], manifestHash: WORKING, ...refs } });
  assert.ok(wrongHash.blocked.includes('grantMatchesFinalManifest'));
  const wrongGroup = evaluateReadiness({ ...base, grant: { group: 'generalization', caseIds: ['DIAG_LOCAL_07'], manifestHash: HASH, ...refs } });
  assert.ok(wrongGroup.blocked.includes('grantMatchesFinalManifest'));
  const sameRef = evaluateReadiness({ ...base, grant: { group: 'diagnostic', caseIds: ['DIAG_LOCAL_07'], manifestHash: HASH, workRef: refs.workRef, userRef: refs.workRef } });
  assert.ok(sameRef.blocked.includes('grantMatchesFinalManifest'));
  for (const r of [wrongHash, wrongGroup, sameRef]) {
    assert.equal(r.dispatch.decision, 'DENIED');
    assert.equal(r.dispatch.executionEnabled, false);
  }
});

test('fully asserted state is only REVIEW_READY, never an execution allowance', () => {
  const r = evaluateReadiness(completeInput(HASH));
  assert.deepEqual(r.missing, []);
  assert.deepEqual(r.blocked, []);
  assert.equal(r.dispatch.decision, 'REVIEW_READY');
  assert.equal(r.dispatch.executionEnabled, false);
  assert.equal(r.dispatch.eligibilityValidated, false);
  assert.equal(r.dispatch.externalAuthorizationRequired, true);
  assert.ok(r.externalGates.length >= 2);
  assert.equal(r.grantState.generalization.executable, false);
});

test('regenerated consent binds the design-frozen product manifest and supersedes the prior draft', () => {
  const p = buildConsentPacket({
    finalManifestSha256: FINAL_FROZEN_PRODUCT_MANIFEST_SHA256,
    observedManifestSha256: FINAL_FROZEN_PRODUCT_MANIFEST_SHA256
  });
  assert.equal(p.packetId, 'oa-hybrid-consent-draft-20261127-02');
  assert.equal(p.supersedesPacketId, 'oa-hybrid-consent-draft-20261127-01');
  assert.equal(p.bindToFinalManifestSha256, FINAL_FROZEN_PRODUCT_MANIFEST_SHA256);
  assert.equal(p.bindingStatus, 'DESIGN_CLOSED_FINAL_MANIFEST_FROZEN');
  assert.equal(p.designFreeze.finalManifestSha256, FINAL_FROZEN_PRODUCT_MANIFEST_SHA256);
  assert.equal(p.executionEnabled, false);
});

test('single grouped consent packet: one diagnostic case, USD 0, no generalization slot, preview only', () => {
  const p = buildConsentPacket(completeInput(HASH));
  assert.equal(p.status, 'DRAFT_NOT_APPROVED');
  assert.equal(p.approved, false);
  assert.equal(p.action.group, 'diagnostic');
  assert.deepEqual(p.action.caseIds, ['DIAG_LOCAL_07']);
  assert.equal(p.action.cases, 1);
  assert.equal(p.action.slots, 1);
  assert.equal(p.action.cloudAttemptsIncluded, 0);
  assert.equal(p.action.generalization.includedNow, false);
  assert.equal(p.action.generalization.authorization, 'SEPARATE_FUTURE_APPROVAL_REQUIRED');
  assert.equal(p.budget.addedUSD, 0);
  assert.equal(p.budget.cloudAttempts, 0);
  assert.equal(p.budget.appCheckExchanges, 0);
  assert.equal(p.payloadPreview.label, 'PREVIEW_ONLY_NOT_DISPATCHED_NO_APPROVAL');
  assert.equal(p.payloadPreview.requestId, PREVIEW_REQUEST_ID);
  const previewText = JSON.stringify(p.payloadPreview);
  assert.doesNotMatch(previewText, /episodeId/);
  assert.ok(previewText.includes('S_DNS_TIMEOUT'), 'only the frozen synthetic DNS evidence ID is previewed');
  const uuids = previewText.match(/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/g) ?? [];
  assert.ok(uuids.every(u => u === PREVIEW_REQUEST_ID), 'only the fixed preview nonce may appear');
  assert.deepEqual(p.stopConditions, [...STOP_CONDITIONS]);
  assert.equal(p.futureWorkApprovalRequired, true);
  assert.equal(p.noPublicationPermission, true);
});
