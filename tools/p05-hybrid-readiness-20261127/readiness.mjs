// P05 hybrid-readiness: OFFLINE public/config checks only.
// Reuses the frozen transport contract read-only. No credentials, no fetch,
// no API exchange, no generation, no enabling of any execution gate.
import {
  RUNTIME_BUILD, SDK_VERSION, SDK_ROOT, CLOUD_MODEL, TRANSPORT_VERSION,
  SCENARIOS, GENERATION_CONFIG, RESPONSE_SCHEMA, validNonce, cloudBody,
  cloudEndpoint, allowedCloudRequest, loopbackOrigin, appCheckEndpoint,
  appCheckConfig, appCheckBody, isSDK
} from '../p05-semantic-integrated-20261127/product/transport-policy.mjs';

export const APPROVED_BASELINE = Object.freeze({
  sourceManifestSha256: '1fa157c43321d69fc7eace25e942c8353ce10957616275bc8291d195241b24c5',
  packageZipSha256: 'afe3fd13c4f0d7e5ecaf037e810a4b31597b85a2e2c8710b8942c45016586cde',
  packageZipBytes: 9261815
});
export const WORKING_MANIFEST_SHA256_AT_PREPARATION =
  'bfa5ed1d851c1953093773ce6f5ffc2ed04ed427a6e24e6bb4ecdee8666f2c91';
export const FINAL_FROZEN_PRODUCT_MANIFEST_SHA256 =
  '98a84c99497420a7bf2114940fca74dc21c86ffadc7991d4d2f10bc3d956bb81';
export const INVALIDATED_CONSENT_MANIFEST_HASHES = Object.freeze([
  APPROVED_BASELINE.sourceManifestSha256,
  WORKING_MANIFEST_SHA256_AT_PREPARATION
]);
export const PREVIEW_REQUEST_ID = '00000000-0000-4000-8000-000000000000';
export const CASE_GROUPS = Object.freeze({
  diagnostic: Object.freeze({ ids: Object.freeze(['DIAG_LOCAL_07']), limit: 1, separateAuthorization: false }),
  generalization: Object.freeze({ ids: Object.freeze(['GEN_SCOPE', 'GEN_UNSUPPORTED']), limit: 2, separateAuthorization: true })
});
export const STOP_CONDITIONS = Object.freeze([
  'Stop if Spark has a linked billing account or the project/model quota is not explicitly confirmed in the operator console.',
  'Stop if App Check is not already enabled for this exact web app and the exact judge/origin provider registration.',
  'Stop if debug provider is selected outside an allowed loopback origin, or if the debug token was ever set to boolean true.',
  'Stop if the SDK files are not the pinned 13.3.0 gstatic files or the endpoint template differs from the frozen contract.',
  'Stop if the synthetic payload preview contains any private episode/evidence ID or free text.',
  'Stop if the FINAL source manifest hash differs from the hash this consent is bound to.',
  'Stop on stale source/controller state, session reuse, quota error, App Check failure or any unexpected network request.'
]);

const shaPattern = /^[a-f0-9]{64}$/;
const placeholder = Object.freeze({
  projectId: 'oa-readiness-check',
  appId: 'readinessappid000000',
  apiKey: 'READINESS_PLACEHOLDER_KEY_000',
  sdkVersion: SDK_VERSION
});
const forbiddenKeys = new Set([
  'apikey','debugtoken','sitekey','token','secret','clientsecret','credential',
  'credentials','password','authorization','serviceaccount','privatekey',
  'accesstoken','refreshtoken','apitoken'
]);

export function assertNoSecrets(input) {
  if (input === null || typeof input !== 'object') throw new Error('INPUT');
  const walk = (value, pathName) => {
    if (Array.isArray(value)) { value.forEach((v, i) => walk(v, `${pathName}[${i}]`)); return; }
    if (value && typeof value === 'object') {
      for (const [key, v] of Object.entries(value)) {
        if (forbiddenKeys.has(key.toLowerCase())) throw new Error('SECRET_INPUT_REFUSED:' + pathName + '.' + key);
        walk(v, pathName ? `${pathName}.${key}` : key);
      }
      return;
    }
    if (typeof value === 'string' && /^AIza[0-9A-Za-z_-]{20,}/.test(value)) {
      throw new Error('SECRET_INPUT_REFUSED:' + pathName);
    }
  };
  walk(input, '');
  return true;
}

// Local, read-only verification of the public pinned contract. Never contacts a network.
export function verifyPublicContract() {
  const checks = [];
  const add = (id, ok, detail) => checks.push({ id, status: ok ? 'PASS_LOCAL' : 'BLOCKED', detail });
  add('runtimeBuild', RUNTIME_BUILD === 'oa-evidence-p05-semantic-integrated-20261127-1', RUNTIME_BUILD);
  add('sdkPinned', SDK_VERSION === '13.3.0' && SDK_ROOT === 'https://www.gstatic.com/firebasejs/13.3.0/', SDK_ROOT);
  add('modelPinned', CLOUD_MODEL === 'gemini-3.5-flash-lite', CLOUD_MODEL);
  add('transportVersion', TRANSPORT_VERSION === 'oa-counterfactual-v1', TRANSPORT_VERSION);
  add('syntheticScenarios', JSON.stringify(Object.keys(SCENARIOS).sort()) === JSON.stringify(['DNS_TIMEOUT','HTTP_503']), Object.keys(SCENARIOS).sort().join(','));
  add('cloudEndpointCanonical', cloudEndpoint(placeholder.projectId) === 'https://firebasevertexai.googleapis.com/v1beta/projects/oa-readiness-check/models/gemini-3.5-flash-lite:generateContent', 'firebasevertexai.googleapis.com/v1beta/projects/{projectId}/models/gemini-3.5-flash-lite:generateContent');
  for (const provider of ['debug','recaptcha']) {
    let ok = false, detail = 'unreachable';
    try { detail = appCheckEndpoint({ ...placeholder, provider }); ok = /^https:\/\/content-firebaseappcheck\.googleapis\.com\/v1\/projects\/oa-readiness-check\/apps\/readinessappid000000:exchange(DebugToken|RecaptchaV3Token)\?key=READINESS_PLACEHOLDER_KEY_000$/.test(detail); }
    catch { /* fail closed */ }
    add('appCheckEndpointCanonical:' + provider, ok, detail);
  }
  add('loopbackPolicy', loopbackOrigin('http://127.0.0.1:8126') === true && loopbackOrigin('https://example.test') === false && loopbackOrigin('http://127.0.0.1:8126/') === false, 'http 127.0.0.1|localhost|[::1], exact origin only');
  add('sdkRootAllowlist', isSDK(`${SDK_ROOT}firebase-app.js`) === true && isSDK('https://evil.example/firebase-app.js') === false, SDK_ROOT);
  const preview = cloudBody('DNS_TIMEOUT', PREVIEW_REQUEST_ID);
  add('closedPayloadRoundTrip', allowedCloudRequest(JSON.stringify(preview))?.scenarioId === 'DNS_TIMEOUT', 'synthetic DNS_TIMEOUT preview reconstructs exactly');
  add('debugTokenShape', appCheckBody(JSON.stringify({ debug_token: '00000000-0000-4000-8000-000000000000' }), { ...placeholder, provider: 'debug' }) !== null && appCheckBody(JSON.stringify({ debug_token: true }), { ...placeholder, provider: 'debug' }) === null, 'debug token string accepted; boolean true rejected');
  let cfgOk = false;
  try { cfgOk = appCheckConfig({ ...placeholder, provider: 'debug' }).provider === 'debug'; } catch { /* fail closed */ }
  add('appCheckConfigShape', cfgOk, 'exact keys, pinned sdkVersion, allowed provider, canonical project');
  add('responseSchemaPinned', RESPONSE_SCHEMA.properties.contract.enum?.[0] === 'oa-recommendation-v1' && GENERATION_CONFIG.responseMimeType === 'application/json', 'oa-recommendation-v1 / application/json');
  return { build: RUNTIME_BUILD, checks, passed: checks.every(c => c.status === 'PASS_LOCAL'), networkCalls: 0 };
}

function req(id, status, detail) { return { id, status, detail }; }

function grantShape(grant, finalHash) {
  if (!grant || typeof grant !== 'object') return { group: null, valid: false, reason: 'NO_GRANT' };
  const group = grant.group;
  const rule = CASE_GROUPS[group];
  if (!rule) return { group: group ?? null, valid: false, reason: 'UNKNOWN_GROUP' };
  const ids = Array.isArray(grant.caseIds) ? grant.caseIds : [];
  const exact = ids.length === rule.limit && ids.every(id => rule.ids.includes(id)) && new Set(ids).size === ids.length;
  const hashOk = grant.manifestHash === finalHash && shaPattern.test(String(finalHash));
  const approvalOk = typeof grant.workRef === 'string' && typeof grant.userRef === 'string' &&
    grant.workRef !== grant.userRef && validNonce(grant.workRef) && validNonce(grant.userRef);
  return {
    group, valid: exact && hashOk && approvalOk,
    reason: exact && hashOk && approvalOk ? 'SHAPE_OK_EXECUTION_STILL_DISABLED' : 'GRANT_MISMATCH',
    caseIds: [...ids], limit: rule.limit, separateAuthorization: rule.separateAuthorization,
    manifestMatch: hashOk, distinctFreshRefs: approvalOk
  };
}

export function evaluateReadiness(input = {}) {
  assertNoSecrets(input);
  const a = input.operatorAssertions && typeof input.operatorAssertions === 'object' ? input.operatorAssertions : {};
  const finalHash = typeof input.finalManifestSha256 === 'string' ? input.finalManifestSha256 : null;
  const observed = typeof input.observedManifestSha256 === 'string' ? input.observedManifestSha256 : null;
  const isTrue = key => a[key] === true;
  const contract = verifyPublicContract();
  const requirements = [];

  requirements.push(req('publicContractPinned', contract.passed ? 'PASS_LOCAL' : 'BLOCKED',
    contract.passed ? 'pinned SDK/model/endpoints/loopback verified from frozen contract' : 'pinned public contract failed'));

  const hashShape = shaPattern.test(String(finalHash ?? '')) && shaPattern.test(String(observed ?? ''));
  const hashMatch = hashShape && finalHash === observed;
  requirements.push(req('finalManifestBound', !hashShape ? 'MISSING' : hashMatch ? 'PASS_LOCAL' : 'BLOCKED',
    !hashShape ? 'final and observed manifest SHA-256 values required'
      : hashMatch ? 'consent bound to observed FINAL manifest'
        : `manifest mismatch: approved baseline ${APPROVED_BASELINE.sourceManifestSha256}; working ${observed ?? 'unknown'}; final supplied ${finalHash}`));

  const asserted = (id, key, detail) => requirements.push(req(id, isTrue(key) ? 'OPERATOR_ASSERTED' : 'MISSING', detail));
  asserted('sparkNoLinkedBilling', 'sparkNoLinkedBilling', 'operator console confirmation only; public pricing docs are not quota evidence');
  asserted('modelFreeQuotaInConsole', 'modelFreeQuotaInConsole', 'operator console confirmation of remaining free access for gemini-3.5-flash-lite');
  asserted('appCheckEnabledForExactApp', 'appCheckEnabledForExactApp', 'existing web app registration, no console changes');

  const provider = a.appCheckProvider;
  if (provider === 'debug') {
    requirements.push(req('appCheckProvider', 'OPERATOR_ASSERTED', 'debug provider selected'));
    asserted('debugTokenRegisteredInConsole', 'debugTokenRegisteredInConsole', 'token already authorized in console; value never read or stored here');
  } else if (provider === 'recaptcha') {
    requirements.push(req('appCheckProvider', 'OPERATOR_ASSERTED', 'reCAPTCHA v3 provider selected'));
    asserted('siteKeyRegisteredForExactOrigin', 'siteKeyRegisteredForExactOrigin', 'site key registered for the exact judge origin');
  } else {
    requirements.push(req('appCheckProvider', 'MISSING', 'provider must be exactly debug or recaptcha'));
  }
  if (provider === 'debug' && isTrue('siteKeyRegisteredForExactOrigin')) {
    requirements.push(req('providerMutualExclusion', 'BLOCKED', 'debug session must not also assert reCAPTCHA registration'));
  }
  if (provider === 'recaptcha' && isTrue('debugTokenRegisteredInConsole')) {
    requirements.push(req('providerMutualExclusion', 'BLOCKED', 'reCAPTCHA session must not also assert a registered debug token'));
  }

  const origin = typeof a.origin === 'string' ? a.origin : '';
  requirements.push(req('loopbackOriginPolicy', loopbackOrigin(origin) ? 'PASS_LOCAL' : 'BLOCKED',
    `origin '${origin || 'missing'}' must be an exact http loopback origin for this build`));
  requirements.push(req('sessionFreshness', isTrue('sessionFresh') && isTrue('debugTokenNotBooleanTrue') ? 'OPERATOR_ASSERTED' : 'BLOCKED',
    'fresh document/session required; boolean true would mint and persist a new debug token'));
  asserted('sdkFilesFromPinnedRoot', 'sdkFilesFromPinnedRoot', 'only https://www.gstatic.com/firebasejs/13.3.0/ files');
  asserted('cloudEndpointCanonical', 'cloudEndpointCanonical', 'firebasevertexai.googleapis.com v1beta generateContent only');
  asserted('appCheckEndpointCanonical', 'appCheckEndpointCanonical', 'content-firebaseappcheck.googleapis.com v1 exchange only');

  const scenarioId = a.scenarioId;
  const scenarioOk = typeof scenarioId === 'string' && Object.hasOwn(SCENARIOS, scenarioId);
  requirements.push(req('syntheticScenario', scenarioOk && isTrue('syntheticOnly') && isTrue('noPrivateIdsInPayload') ? 'OPERATOR_ASSERTED' : 'MISSING',
    scenarioOk ? `${scenarioId} is a frozen synthetic scenario; private IDs excluded by assertion` : 'scenario must be DNS_TIMEOUT or HTTP_503'));
  asserted('payloadPreviewReviewed', 'payloadPreviewReviewed', 'exact closed JSON preview reviewed before any future approval');

  const grant = grantShape(input.grant, hashShape ? finalHash : null);
  requirements.push(req('grantMatchesFinalManifest', grant.valid ? 'OPERATOR_ASSERTED' : 'BLOCKED', grant.reason));
  requirements.push(req('singleUseAuthorizations', isTrue('noPriorClaim') ? 'OPERATOR_ASSERTED' : 'MISSING',
    'distinct fresh work/user references; one group only; no prior claim'));
  requirements.push(req('zeroAddedBudget', a.addedUSD === 0 && a.cloudAttempts === 0 && a.appCheckExchanges === 0 ? 'OPERATOR_ASSERTED' : 'BLOCKED',
    'USD 0; no cloud attempts and no App Check exchanges in this preparation'));
  asserted('stopConditionsAcknowledged', 'stopConditionsAcknowledged', 'all stop conditions acknowledged by operator');

  const missing = requirements.filter(r => r.status === 'MISSING').map(r => r.id);
  const blocked = requirements.filter(r => r.status === 'BLOCKED').map(r => r.id);
  const blockers = [...blocked];
  if (!hashShape || !hashMatch) blockers.push('LATEST_MANIFEST_NOT_APPROVED');
  const externalGates = [
    'PRIVATE_PROJECT_APPCHECK_QUOTA_AND_CONFIRMATION_UNRESOLVED_OFFLINE',
    'FINAL_WORK_USER_APPROVAL_REQUIRED_OUT_OF_BAND'
  ];

  const dispatchReasons = [...missing, ...blockers];
  const reviewReady = dispatchReasons.length === 0;
  return {
    kind: 'offline-hybrid-readiness',
    build: RUNTIME_BUILD,
    baseline: { ...APPROVED_BASELINE },
    manifest: { finalSupplied: finalHash, observed, matches: hashMatch },
    requirements,
    missing,
    blocked,
    blockers,
    externalGates,
    grantState: {
      diagnostic: { shapeValid: grant.valid && grant.group === 'diagnostic', executable: false },
      generalization: { shapeValid: grant.valid && grant.group === 'generalization', executable: false },
      grant
    },
    historicalLot: 'READ_ONLY_STOPPED_NOT_REARMED',
    preservedCounts: { local: 1, cloud: 0, appCheckExchange: 0, cloudDispatch: 0 },
    ci01a: 'historical ACCEPTED / PEDIR_DATOS / on_device (unchanged)',
    local07: 'authentic INVALID_RESPONSE / PENDING (unchanged, not repaired)',
    dispatch: {
      decision: reviewReady ? 'REVIEW_READY' : 'DENIED',
      executionEnabled: false,
      eligibilityValidated: false,
      externalAuthorizationRequired: true,
      reasons: reviewReady ? ['all offline checks satisfied; out-of-band Work/user approval still required'] : dispatchReasons
    },
    publicContract: contract,
    operatorAssertionsAreNotIndependentProof: true,
    networkCalls: 0,
    addedUSD: 0
  };
}

export function buildConsentPacket(input = {}) {
  assertNoSecrets(input);
  const finalHash = input.finalManifestSha256;
  if (!shaPattern.test(String(finalHash ?? ''))) throw new Error('FINAL_MANIFEST_REQUIRED');
  const readiness = evaluateReadiness({ ...input, finalManifestSha256: finalHash, observedManifestSha256: input.observedManifestSha256 ?? finalHash });
  const scenarioId = Object.hasOwn(SCENARIOS, input.operatorAssertions?.scenarioId) ? input.operatorAssertions.scenarioId : 'DNS_TIMEOUT';
  const bindingStatus = finalHash === FINAL_FROZEN_PRODUCT_MANIFEST_SHA256
    ? 'DESIGN_CLOSED_FINAL_MANIFEST_FROZEN'
    : finalHash === APPROVED_BASELINE.sourceManifestSha256
      ? 'BASELINE_ONLY_NOT_FINAL_INVALIDATED'
      : finalHash === WORKING_MANIFEST_SHA256_AT_PREPARATION
        ? 'WORKING_CANDIDATE_NOT_FINAL_REGENERATE_AFTER_DESIGN_CLOSE'
        : 'OPERATOR_SUPPLIED_FINAL_UNVERIFIED_REGENERATE_AFTER_REVIEW';
  return {
    packetId: 'oa-hybrid-consent-draft-20261127-02',
    supersedesPacketId: 'oa-hybrid-consent-draft-20261127-01',
    status: 'DRAFT_NOT_APPROVED',
    approved: false,
    workApprovedObserved: false,
    userAuthorizedObserved: false,
    executionEnabled: false,
    eligibilityValidated: false,
    bindToFinalManifestSha256: finalHash,
    bindingStatus,
    invalidIfManifestHashChanges: true,
    invalidatedBaselineBindings: [APPROVED_BASELINE.sourceManifestSha256],
    invalidatedDraftBindings: ['oa-hybrid-consent-draft-20261127-01'],
    approvedBaselineManifestSha256: APPROVED_BASELINE.sourceManifestSha256,
    observedWorkingManifestAtPreparation: WORKING_MANIFEST_SHA256_AT_PREPARATION,
    finalFrozenProductManifestSha256: FINAL_FROZEN_PRODUCT_MANIFEST_SHA256,
    concreteBlocker: 'App Check debug/reCAPTCHA registration, Spark project identity, free-model quota and operator budget confirmation are private/offline-unresolvable; no credential, token, console or account was read.',
    requiredOperatorAssertions: [
      'sparkNoLinkedBilling','modelFreeQuotaInConsole','appCheckEnabledForExactApp',
      'appCheckProvider','debugTokenRegisteredInConsole|siteKeyRegisteredForExactOrigin',
      'origin','sessionFresh','debugTokenNotBooleanTrue','sdkFilesFromPinnedRoot',
      'cloudEndpointCanonical','appCheckEndpointCanonical','scenarioId','syntheticOnly',
      'noPrivateIdsInPayload','payloadPreviewReviewed','noPriorClaim','addedUSD',
      'cloudAttempts','appCheckExchanges','stopConditionsAcknowledged'
    ],
    action: {
      kind: 'DIAGNOSTIC_REPEAT_LOCAL_07',
      group: 'diagnostic',
      caseIds: ['DIAG_LOCAL_07'],
      cases: 1,
      slots: 1,
      cloudAttemptsIncluded: 0,
      historicalLocal07: 'authentic INVALID_RESPONSE/PENDING preserved; repeat is a NEW case with NEW single approval',
      generalization: { caseIds: ['GEN_SCOPE','GEN_UNSUPPORTED'], cases: 2, slots: 0, authorization: 'SEPARATE_FUTURE_APPROVAL_REQUIRED', includedNow: false }
    },
    budget: { addedUSD: 0, cloudAttempts: 0, appCheckExchanges: 0 },
    stopConditions: [...STOP_CONDITIONS],
    payloadPreview: {
      label: 'PREVIEW_ONLY_NOT_DISPATCHED_NO_APPROVAL',
      scenarioId,
      requestId: PREVIEW_REQUEST_ID,
      body: cloudBody(scenarioId, PREVIEW_REQUEST_ID)
    },
    evidenceToRetainIfEverApproved: [
      'final manifest SHA-256 bound to this packet',
      'sanitized receipt without tokens or private IDs',
      'terminal code and timing under the stopped-lot protection',
      'record that no gate was re-enabled during preparation'
    ],
    readinessSummary: {
      missing: readiness.missing,
      blocked: readiness.blocked,
      dispatch: readiness.dispatch.decision
    },
    futureWorkApprovalRequired: true,
    noPublicationPermission: true,
    ...(finalHash === FINAL_FROZEN_PRODUCT_MANIFEST_SHA256 ? {
      regeneratedAfterDesignApproval: true,
      designFreeze: {
        workingManifestSha256AtDesignClose: WORKING_MANIFEST_SHA256_AT_PREPARATION,
        finalManifestSha256: FINAL_FROZEN_PRODUCT_MANIFEST_SHA256
      }
    } : {})
  };
}
