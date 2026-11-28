// Product transport contract. Firebase 13.3.0: generate-content.ts,
// request-helpers.ts (Part.type is stripped), request.ts and GoogleAIBackend.
export const RUNTIME_BUILD = 'oa-evidence-p05-semantic-integrated-20261127-1';
export const UI_VERSION = 8;
export const FILTER_VERSION = 2;
export const TRANSPORT_VERSION = 'oa-counterfactual-v1';
export const CLOUD_MODEL = 'gemini-3.5-flash-lite';
export const SDK_VERSION = '13.3.0';
export const SDK_ROOT = `https://www.gstatic.com/firebasejs/${SDK_VERSION}/`;
const freeze = x => { if(x && typeof x === 'object') { Object.values(x).forEach(freeze); Object.freeze(x); } return x; };
export const SCENARIOS = freeze({
  DNS_TIMEOUT: { label:'Synthetic DNS timeout', evidenceIds:['S_DNS_TIMEOUT'], hypotheses:['RESOLUTION_CONTEXT_DIFFERS','RESOLUTION_PATH_UNAVAILABLE'], checks:['DNS_COMPARAR','DNS_CONTEXTO'], required:{DNS_COMPARAR:['DNS_CONTROL_RESULT'],DNS_CONTEXTO:['RESOLUTION_CONTEXT_RECORD']} },
  HTTP_503: { label:'Synthetic HTTP 503 responder', evidenceIds:['S_HTTP_503'], hypotheses:['INTERMEDIARY_RESPONDED','APPLICATION_RESPONDED'], checks:['HTTP_ESTADO','CONTROL_SERVICIO'], required:{HTTP_ESTADO:['RESPONDER_CONTEXT'],CONTROL_SERVICIO:['FUNCTIONAL_CONTROL_RESULT']} }
});
export const REQUIRED = freeze({PEDIR_DATOS:['SCOPED_OBSERVATION'],HERRAMIENTA_VALIDAR:['TOOL_EXECUTION_RECORD'],ALINEAR:['COMPARABLE_OBSERVATION'],DNS_COMPARAR:['DNS_CONTROL_RESULT'],DNS_TIPO:['NAME_TYPE_EXPECTATION'],DNS_CONTEXTO:['RESOLUTION_CONTEXT_RECORD'],DNS_CONFIRMAR:['OWNER_DNS_EXPECTATION'],TCP_PUERTO:['ENDPOINT_RESULT'],TLS_METADATOS:['TLS_METADATA'],HTTP_ESTADO:['RESPONDER_CONTEXT'],SERVICIO_ESTADO:['OWNER_SERVICE_RECORD'],CONTROL_SERVICIO:['FUNCTIONAL_CONTROL_RESULT'],DOCUMENTAR:['BOUNDED_HANDOFF'],ESCALAR:['AUTHORIZED_OWNER']});
export const RESPONSE_SCHEMA = freeze({type:'object',properties:{contract:{type:'string',enum:['oa-recommendation-v1']},requestId:{type:'string'},decision:{type:'string',enum:['CHECK','ABSTAIN']},catalogId:{type:'string',enum:[...Object.keys(REQUIRED),'ABSTAIN']},evidenceIds:{type:'array',items:{type:'string'}},requiredEvidenceIds:{type:'array',items:{type:'string',enum:[...new Set(Object.values(REQUIRED).flat())]}},hypothesisIds:{type:'array',items:{type:'string'}},conclusion:{type:'string',enum:['UNRESOLVED']}},required:['contract','requestId','decision','catalogId','evidenceIds','requiredEvidenceIds','hypothesisIds','conclusion']});
export const GENERATION_CONFIG = freeze({responseMimeType:'application/json',responseJsonSchema:RESPONSE_SCHEMA,maxOutputTokens:512});
export const validNonce = s => typeof s === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(s);
export function exactValue(x,y) {
  if(y === null || typeof y !== 'object') return x === y;
  if(Array.isArray(y)) return Array.isArray(x) && x.length === y.length && y.every((v,i) => exactValue(x[i],v));
  return x !== null && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).length === Object.keys(y).length && Object.keys(y).every(k => Object.hasOwn(x,k) && exactValue(x[k],y[k]));
}
export function parseClosedJSON(raw,limit = 24000) {
  if(typeof raw !== 'string' || new TextEncoder().encode(raw).length > limit) throw new Error('SIZE');
  const value = JSON.parse(raw), tokens = raw.match(/"(?:[^"\\]|\\.)*"|[{}\[\]:]/g) ?? [], stack = [];
  for(let i=0;i<tokens.length;i++) {
    const t = tokens[i];
    if(t === '{') stack.push(new Set()); else if(t === '[') stack.push(null); else if(t === '}' || t === ']') stack.pop();
    else if(t.startsWith('"') && tokens[i+1] === ':') { const k = JSON.parse(t), keys = stack.at(-1); if(!keys || keys.has(k) || ['__proto__','prototype','constructor'].includes(k)) throw new Error('DUPLICATE'); keys.add(k); }
    if(stack.length > 24) throw new Error('DEPTH');
  }
  return value;
}
export function cloudPrompt(scenarioId,requestId) {
  const scenario = Object.hasOwn(SCENARIOS,scenarioId) && SCENARIOS[scenarioId];
  if(!scenario || !validNonce(requestId)) throw new Error('SCENARIO');
  return 'OutageAtlas counterfactual review. Synthetic enums only; never assert a cause. Compare the two hypotheses and select the next permitted check that could distinguish them. Return the JSON schema, or ABSTAIN with catalogId ABSTAIN and empty requiredEvidenceIds. Use the supplied evidence IDs and both hypothesis IDs exactly.\n'+JSON.stringify({contract:TRANSPORT_VERSION,scenarioId,requestId,evidenceIds:scenario.evidenceIds,hypothesisIds:scenario.hypotheses,permittedChecks:scenario.checks,requiredEvidence:scenario.required,conclusion:'UNRESOLVED'});
}
export function cloudBody(scenarioId,requestId) { return {generationConfig:structuredClone(GENERATION_CONFIG),safetySettings:[],contents:[{role:'user',parts:[{text:cloudPrompt(scenarioId,requestId)}]}]}; }
export function allowedCloudRequest(raw) {
  try {
    const value = parseClosedJSON(raw), text = value?.contents?.[0]?.parts?.[0]?.text;
    if(typeof text !== 'string') return null;
    const requestId = text.match(/"requestId":"([a-f0-9-]+)"/)?.[1];
    if(!validNonce(requestId)) return null;
    for(const scenarioId of Object.keys(SCENARIOS)) {
      const expected = cloudBody(scenarioId,requestId);
      if(exactValue(value,expected)) return {scenarioId,requestId,body:JSON.stringify(expected)};
    }
  } catch { /* All malformed/ambiguous representations fail closed. */ }
  return null;
}
export function cloudEndpoint(projectId) {
  if(typeof projectId !== 'string' || !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId)) throw new Error('PROJECT');
  return `https://firebasevertexai.googleapis.com/v1beta/projects/${projectId}/models/${CLOUD_MODEL}:generateContent`;
}
export const isSDK = input => { const u = new URL(input); return u.origin === 'https://www.gstatic.com' && !u.search && !u.hash && /^\/firebasejs\/13\.3\.0\/firebase-[a-z0-9.-]+\.js$/.test(u.pathname); };

// Firebase App Check 13.3.0 client.ts: one exact exchange for confirmed app.
export const loopbackOrigin = origin => {
  try { const u = new URL(origin); return u.origin === origin && u.protocol === 'http:' && ['127.0.0.1','localhost','[::1]'].includes(u.hostname); } catch { return false; }
};
export function appCheckConfig(x) {
  if(!x || !exactValue(Object.keys(x).sort(),['apiKey','appId','projectId','provider','sdkVersion'].sort()) || x.sdkVersion !== SDK_VERSION || !['debug','recaptcha'].includes(x.provider)) throw new Error('APP_CHECK');
  cloudEndpoint(x.projectId);
  if(typeof x.appId !== 'string' || typeof x.apiKey !== 'string' || !/^[A-Za-z0-9:_-]{8,200}$/.test(x.appId) || !/^[A-Za-z0-9_-]{8,200}$/.test(x.apiKey)) throw new Error('APP_CHECK');
  return {...x};
}
export function appCheckEndpoint(config) {
  const c = appCheckConfig(config);
  return `https://content-firebaseappcheck.googleapis.com/v1/projects/${c.projectId}/apps/${c.appId}:${c.provider === 'debug' ? 'exchangeDebugToken' : 'exchangeRecaptchaV3Token'}?key=${c.apiKey}`;
}
export function appCheckBody(raw,config) {
  try {
    const c = appCheckConfig(config), x = parseClosedJSON(raw,16000), key = c.provider === 'debug' ? 'debug_token' : 'recaptcha_v3_token';
    if(!x || !exactValue(Object.keys(x),[key]) || typeof x[key] !== 'string' || !x[key].length || x[key].length > 8192 || /\s/.test(x[key])) return null;
    if(c.provider === 'debug' && !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x[key])) return null;
    return JSON.stringify({[key]:x[key]});
  } catch { return null; }
}
