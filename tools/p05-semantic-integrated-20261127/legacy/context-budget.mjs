import {RESPONSE_SCHEMA,GENERATION_CONFIG,exactValue} from './transport-policy.mjs';
export const SCHEMA_MARKER='\n\nOutageAtlas complete response JSON schema:\n';
export const BUDGET_MODE='explicit-schema-v1';
export const BUDGET_REASONS=['OK','API_UNSUPPORTED','MEASUREMENT_FAILED','MEASUREMENT_INCOMPLETE','INVALID_METRICS','BUDGET_EXCEEDED','REQUEST_MISMATCH'];
export const contextEnvelope=(prompt,schema=RESPONSE_SCHEMA)=>prompt+SCHEMA_MARKER+JSON.stringify(schema);
export const contextPromptOptions=(signal,schema=RESPONSE_SCHEMA)=>({signal,responseConstraint:structuredClone(schema),omitResponseConstraintInput:true});
const metricKeys=['capacity','usage','measured','plain','reserve'];
const legacyKeys=[...metricKeys,'complete'];
const modernKeys=[...legacyKeys,'mode','reason'];
const safe=n=>Number.isSafeInteger(n)&&n>=0;
// Current writes are diagnostic records. Only requireContextBudget authorizes dispatch.
export function assertContextBudget(x){
 const reject=()=>{throw Error('AUDIT_STORAGE');};
 if(!x || typeof x!=='object' || Array.isArray(x) || !exactValue(Object.keys(x).sort(),[...modernKeys].sort()) || typeof x.complete!=='boolean' || x.mode!==BUDGET_MODE || !BUDGET_REASONS.includes(x.reason) || ![512,2048].includes(x.reserve) || !metricKeys.every(k=>x[k]===null || safe(x[k])))reject();
 if(x.complete){
  if(!metricKeys.every(k=>safe(x[k])) || x.capacity<=0 || x.usage>x.capacity || x.measured<=0 || x.plain<=0 || x.measured!==x.plain)reject();
  const total=x.usage+x.measured+x.reserve;
  if(!Number.isSafeInteger(total) || !['OK','BUDGET_EXCEEDED'].includes(x.reason) || (x.reason==='OK')!==(total<=x.capacity))reject();
 }else{
  if(['OK','BUDGET_EXCEEDED'].includes(x.reason))reject();
  // INVALID_METRICS may preserve safe zero/inconsistent native measurements;
  // invalid numbers have already become null. They never authorize dispatch.
  if(x.reason!=='INVALID_METRICS' && ((x.capacity!==null && x.capacity<=0) || (x.usage!==null && x.capacity!==null && x.usage>x.capacity) || (x.measured!==null && x.measured<=0) || (x.plain!==null && x.plain<=0)))reject();
 }
 return x;
}
export function requireContextBudget(x){assertContextBudget(x);if(!x.complete || x.reason!=='OK')throw Error('CONTEXT');return x;}
// Read-only compatibility. Never used by current puts or the dispatch guard.
export function readHistoricalBudget(x){
 if(!x || !exactValue(Object.keys(x).sort(),[...legacyKeys].sort()) || typeof x.complete!=='boolean' || !metricKeys.every(k=>Number.isFinite(x[k])&&x[k]>=0))throw Error('AUDIT_STORAGE');
 return x;
}
// These are closed diagnostic labels, never native exception text or request content.
export function contextStatus(reason){return ({API_UNSUPPORTED:'API de medición incompatible: opción de omisión no reconocida o método ausente.',MEASUREMENT_FAILED:'La medición no pudo completarse.',MEASUREMENT_INCOMPLETE:'Medición incompleta: no se pudo demostrar una entrada única sin esquema implícito.',INVALID_METRICS:'La API devolvió métricas de contexto inválidas.',BUDGET_EXCEEDED:'Presupuesto insuficiente: uso + entrada completa + reserva declarada supera la capacidad.',REQUEST_MISMATCH:'La entrada medible no contiene el esquema completo esperado.',OK:'Entrada completa medida con la reserva de salida declarada.'})[reason]??'Diagnóstico CONTEXT histórico: medición del esquema no acreditada.';}
export async function measurePrivateBudget({native,prompt,signal,mark=()=>{},budget=()=>{},schema=RESPONSE_SCHEMA,reserve=GENERATION_CONFIG.maxOutputTokens}){
 let session;const ensure=()=>{if(signal.aborted)throw signal.reason;};
 const value={capacity:null,usage:null,measured:null,plain:null,reserve,complete:false,mode:BUDGET_MODE,reason:'MEASUREMENT_INCOMPLETE'};
 const emit=reason=>{value.reason=reason;assertContextBudget(value);budget(structuredClone(value));};
 const fail=reason=>{emit(reason);throw Error('CONTEXT');};
 const valid=n=>Number.isSafeInteger(n)&&n>=0;
 try{
  ensure();if(typeof native?.availability!=='function'||typeof native?.create!=='function')throw Error('MODEL_UNAVAILABLE');
  if(typeof prompt!=='string'||!prompt.endsWith(SCHEMA_MARKER+JSON.stringify(schema)))fail('REQUEST_MISMATCH');
  const createOptions={signal,expectedInputs:[{type:'text',languages:['en']}],expectedOutputs:[{type:'text',languages:['en']}]};
  mark('availability','started');const available=await native.availability(createOptions);mark('availability','fulfilled');ensure();
  if(available!=='available')throw Object.assign(Error('MODEL_UNAVAILABLE'),{availability:['downloadable','downloading','unavailable'].includes(available)?available:'api_absent'});
  mark('session_create','started');session=await native.create(createOptions);mark('session_create','fulfilled');ensure();
  if(typeof session?.measureContextUsage!=='function')fail('API_UNSUPPORTED');
  const capacity=session.contextWindow,usage=session.contextUsage;
  value.capacity=valid(capacity)?capacity:null;value.usage=valid(usage)?usage:null;
  if(!valid(capacity)||capacity===0||!valid(usage)||usage>capacity)fail('INVALID_METRICS');
  const messages=[{role:'user',content:[{type:'text',value:prompt}]}],plainOptions={signal};
  const options=contextPromptOptions(signal,schema),seen=new Set(),checked={};
  // WebIDL dictionary conversion reads known members, including an omission
  // member that the C++ measurement implementation may otherwise ignore.
  // This proves member recognition, not successful generation/grammar support.
  for(const k of Object.keys(options))Object.defineProperty(checked,k,{enumerable:true,get(){seen.add(k);return options[k];}});
  let measured,plain;
  try{measured=await session.measureContextUsage(messages,checked);ensure();plain=await session.measureContextUsage(messages,plainOptions);ensure();}
  catch(e){ensure();fail(['NotSupportedError','TypeError'].includes(e?.name)?'API_UNSUPPORTED':'MEASUREMENT_FAILED');}
  value.measured=valid(measured)?measured:null;value.plain=valid(plain)?plain:null;
  if(!valid(measured)||!valid(plain)||measured===0||plain===0)fail('INVALID_METRICS');
  if(!seen.has('responseConstraint')||!seen.has('omitResponseConstraintInput'))fail('API_UNSUPPORTED');
  if(measured!==plain||session.contextWindow!==capacity||session.contextUsage!==usage)fail('MEASUREMENT_INCOMPLETE');
  // Both calls measure ONE identical full message, containing the complete
  // schema in text. Omission prevents an unmeasured implicit duplicate at prompt.
  // No separate-token sums, character estimates, or inferred schema delta.
  value.complete=true;
  const total=usage+measured+value.reserve;
  if(!Number.isSafeInteger(total)) {value.complete=false;fail('INVALID_METRICS');}
  if(total>capacity)fail('BUDGET_EXCEEDED');
  emit('OK');return structuredClone(requireContextBudget(value));
 }finally{try{session?.destroy();}catch{}}
}
