// Keep in sync with ../appcheck-field-guard.mjs (browser operator UI only).

const UUID =
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const WEB_APP_ID = /^1:\d{10,20}:web:[a-zA-Z0-9]{8,32}$/;
const GOOGLE_API_KEY = /^AIza[0-9A-Za-z_-]{30,40}$/;

export function classifyFirebaseFields(raw) {
  const appId = typeof raw?.appId === 'string' ? raw.appId.trim() : '';
  const apiKey = typeof raw?.apiKey === 'string' ? raw.apiKey.trim() : '';
  const debugToken = typeof raw?.debugToken === 'string' ? raw.debugToken.trim() : '';

  const appIdIsWeb = WEB_APP_ID.test(appId);
  const appIdIsApiKey = GOOGLE_API_KEY.test(appId);
  const apiKeyIsGoogle = GOOGLE_API_KEY.test(apiKey);
  const apiKeyIsUuid = UUID.test(apiKey);
  const debugIsUuid = UUID.test(debugToken);

  const issues = [];
  if (!appId) issues.push('APP_ID_MISSING');
  else if (appIdIsApiKey) issues.push('APP_ID_CONTAINS_API_KEY');
  else if (!appIdIsWeb) issues.push('APP_ID_NOT_FIREBASE_WEB_FORMAT');

  if (!apiKey) issues.push('API_KEY_MISSING');
  else if (apiKeyIsUuid && !apiKeyIsGoogle) issues.push('API_KEY_CONTAINS_DEBUG_TOKEN');
  else if (!apiKeyIsGoogle) issues.push('API_KEY_NOT_GOOGLE_FORMAT');

  if (!debugIsUuid) issues.push('DEBUG_TOKEN_BAD_UUID');

  let swapLikely = false;
  if (appIdIsApiKey && apiKeyIsUuid) swapLikely = true;
  else if (appIdIsApiKey) swapLikely = true;

  return { pass: issues.length === 0 && appIdIsWeb && apiKeyIsGoogle && debugIsUuid, issues, swapLikely };
}

/** Moves API key out of appId slot and UUID out of apiKey slot; never sends values to server. */
export function applyFieldSwapFix(fields) {
  const appId = fields.appId?.trim() ?? '';
  const apiKey = fields.apiKey?.trim() ?? '';
  const debugToken = fields.debugToken?.trim() ?? '';

  const appIdIsApiKey = GOOGLE_API_KEY.test(appId);
  const apiKeyIsUuid = UUID.test(apiKey);
  const apiKeyIsGoogle = GOOGLE_API_KEY.test(apiKey);

  if (!appIdIsApiKey) return { applied: false, reason: 'NO_SWAP_PATTERN' };

  const next = { appId: '', apiKey: '', debugToken: '' };

  if (apiKeyIsUuid) {
    next.apiKey = appId;
    next.debugToken = debugToken && UUID.test(debugToken) ? debugToken : apiKey;
    next.appId = '';
    next.needWebAppId = true;
  } else if (apiKeyIsGoogle) {
    next.apiKey = apiKey;
    next.debugToken = debugToken;
    next.appId = '';
    next.needWebAppId = true;
  } else {
    next.apiKey = appId;
    next.debugToken = debugToken && UUID.test(debugToken) ? debugToken : apiKey;
    next.needWebAppId = true;
  }

  return { applied: true, fields: next, note: 'FIELD_SWAP_APPID_APIKEY' };
}