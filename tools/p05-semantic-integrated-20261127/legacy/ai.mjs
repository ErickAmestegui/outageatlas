import { BUILD, CATALOG_VERSION, createContext, isContextCurrent, currentObservations, availability, CATALOG } from './core.mjs';
import { RUNTIME_BUILD, UI_VERSION, FILTER_VERSION, TRANSPORT_VERSION, SDK_ROOT, CLOUD_MODEL, GENERATION_CONFIG, RESPONSE_SCHEMA, REQUIRED, SCENARIOS, validNonce, parseClosedJSON, exactValue, cloudPrompt, cloudEndpoint, loopbackOrigin, SDK_VERSION } from './transport-policy.mjs';

import {contextEnvelope,contextPromptOptions,assertContextBudget,readHistoricalBudget,measurePrivateBudget} from './context-budget.mjs';
export {measurePrivateBudget} from './context-budget.mjs';

export const identityMatches = x => !!x && x.build === BUILD && x.build === RUNTIME_BUILD && x.ui === UI_VERSION && x.filter === FILTER_VERSION && x.contract === TRANSPORT_VERSION;
export async function workerMessage(controller,message,timeout = 2500) {
  if(!controller) throw new Error('WORKER');
  const id = crypto.randomUUID();
  return new Promise((resolve,reject) => {
    const channel = new MessageChannel();
    const finish = (error,value) => { clearTimeout(timer); channel.port1.close(); channel.port2.close(); error ? reject(error) : resolve(value); };
    const timer = setTimeout(() => finish(new Error('WORKER')),timeout);
    channel.port1.onmessage = e => { if(e.data?.id === id) finish(null,e.data); else finish(new Error('WORKER')); };
    try { controller.postMessage({...message,id},[channel.port2]); } catch { finish(new Error('WORKER')); }
  });
}
export async function verifyController(service = globalThis.navigator?.serviceWorker,htmlBuild = globalThis.document?.documentElement.dataset.build) {
  const controller = service?.controller;
  if(htmlBuild !== BUILD || BUILD !== RUNTIME_BUILD) throw new Error('BUILD');
  const info = await workerMessage(controller,{type:'identity'});
  if(service.controller !== controller || !identityMatches(info)) throw new Error('WORKER');
  return {controller,...info};
}
export async function prepareRuntime(service = navigator.serviceWorker,load = loadSDK) {
  if(!service) throw new Error('WORKER');
  const registration = await service.register('./sw.js',{type:'module',updateViaCache:'none'});
  await registration.update();
  const end = Date.now()+12000;
  while(Date.now() < end) {
    if(registration.waiting) registration.waiting.postMessage({type:'activate'});
    if(service.controller) { try { const info = await verifyController(service); await load(); const ready = await workerMessage(info.controller,{type:'prime-sdk'},20000); if(!ready.ready) throw new Error('SDK_CACHE'); return {...info,sdkCached:true}; } catch(e) { if(e.message === 'SDK_CACHE') throw e; } }
    await new Promise(r => setTimeout(r,100));
  }
  throw new Error('WORKER');
}
let sdkPromise;
export function loadSDK() {
  // Dynamic imports are only called after a user prepares the runtime or requests
  // inference. No Firebase initialization, App Check or network request at boot.
  sdkPromise ??= Promise.all([import(SDK_ROOT+'firebase-app.js'),import(SDK_ROOT+'firebase-ai.js'),import(SDK_ROOT+'firebase-app-check.js')]).then(([app,ai,check]) => { app.setLogLevel?.('silent'); return {app,ai,check}; }).catch(() => { sdkPromise = null; throw new Error('SDK'); });
  return sdkPromise;
}
export function validateRecommendation(raw,context,ep,requestId,scenarioId = null) {
  let x; try { x = parseClosedJSON(raw,8000); } catch { throw new Error('INVALID_RESPONSE'); }
  const keys = RESPONSE_SCHEMA.required;
  if(!x || Array.isArray(x) || typeof x !== 'object' || Object.keys(x).length !== keys.length || !keys.every(k => Object.hasOwn(x,k))) throw new Error('INVALID_RESPONSE');
  if(x.contract !== 'oa-recommendation-v1' || x.requestId !== requestId || !validNonce(requestId) || x.conclusion !== 'UNRESOLVED') throw new Error('INVALID_RESPONSE');
  const scenario = scenarioId ? SCENARIOS[scenarioId] : null;
  if(scenarioId && !scenario) throw new Error('INVALID_RESPONSE');
  const evidence = scenario ? scenario.evidenceIds : context.evidenceIds;
  if(!exactValue(x.evidenceIds,evidence) || !exactValue(x.hypothesisIds,scenario?.hypotheses ?? [])) throw new Error('EVIDENCE');
  if(!scenario && !isContextCurrent(context,ep)) throw new Error('STALE');
  if(x.decision === 'ABSTAIN' && x.catalogId === 'ABSTAIN' && exactValue(x.requiredEvidenceIds,[])) return x;
  if(x.decision !== 'CHECK' || !Object.hasOwn(REQUIRED,x.catalogId) || !exactValue(x.requiredEvidenceIds,REQUIRED[x.catalogId])) throw new Error('ACTION');
  if(scenario ? !scenario.checks.includes(x.catalogId) : !availability(ep,x.catalogId).allowed || evidence.length === 0) throw new Error('PREREQUISITE');
  return x;
}
export function privatePrompt(ep,requestId) {
  const context = createContext(ep);
  // Private input stays on-device. Notes, target strings and operator hypotheses
  // are unnecessary for selecting this bounded catalogue step and are omitted.
  // A manual procedure may be available without observations, but a private CHECK
  // also requires current evidence. Do not offer an option the validator rejects.
  const checks = context.evidenceIds.length === 0 ? [] : CATALOG.filter(p => availability(ep,p.id).allowed).map(p => ({id:p.id,requiredEvidenceIds:REQUIRED[p.id]}));
  const abstain = {contract:'oa-recommendation-v1',requestId,decision:'ABSTAIN',catalogId:'ABSTAIN',evidenceIds:[...context.evidenceIds],requiredEvidenceIds:[],hypothesisIds:[],conclusion:'UNRESOLVED'};
  const examples = {note:'Synthetic response examples bound to this request; not observations, model results, a ranking or a required choice.',...(checks.length ? {CHECK:{...abstain,decision:'CHECK',catalogId:checks[0].id,requiredEvidenceIds:[...checks[0].requiredEvidenceIds]}} : {}),ABSTAIN:abstain};
  return [
    'OutageAtlas private catalogue review. Return exactly one JSON object with all eight response fields, no markdown or extra fields. Never assert a cause.',
    'Use contract oa-recommendation-v1, this requestId, evidenceIds exactly equal to context.evidenceIds, hypothesisIds [] and conclusion UNRESOLVED.',
    'For decision CHECK, select one permitted checks entry: copy catalogId from its id and requiredEvidenceIds from the same checks entry exactly, including array order. Do not mix identifiers or requirements from different procedures.',
    'evidenceIds are UUIDs of existing observations. requiredEvidenceIds are codes for additional evidence still needed by the selected procedure, not observation UUIDs or evidence already obtained. Do not invent evidence.',
    'To abstain, use decision ABSTAIN, catalogId ABSTAIN and requiredEvidenceIds [], retaining the same requestId, evidenceIds, hypothesisIds and conclusion.',
    'If checks is empty, only ABSTAIN is permitted. No CHECK is supported without observations; obtaining the initial scoped observation remains a manual procedure.',
    'The synthetic response examples illustrate the complete format, not a ranking or a prescribed answer. Choose any supported checks entry or abstain; do not select a procedure merely because it appears in an example.'
  ].join(' ')+'\n'+JSON.stringify({requestId,context,evidence:currentObservations(ep).map(o => ({id:o.id,family:o.family,outcome:o.outcome,protocol:o.protocol,queryType:o.queryType,httpStatus:o.httpStatus,comparisonAvailable:o.comparisonAvailable,ownerAvailable:o.ownerAvailable})),checks,examples});
}
export function validateCloudConfig(config,origin = globalThis.location?.origin) {
  if(!config || config.sparkConfirmed !== true) throw new Error('CONFIG');
  const provider = config.provider ?? 'recaptcha';
  const keys = ['apiKey','appId','projectId','sparkConfirmed',provider === 'debug' ? 'debugToken' : 'siteKey',...(Object.hasOwn(config,'provider') ? ['provider'] : [])];
  if(!['debug','recaptcha'].includes(provider) || !exactValue(Object.keys(config).sort(),keys.sort())) throw new Error('CONFIG');
  cloudEndpoint(config.projectId);
  if(typeof config.appId !== 'string' || typeof config.apiKey !== 'string' || !/^[A-Za-z0-9:_-]{8,200}$/.test(config.appId) || !/^[A-Za-z0-9_-]{8,200}$/.test(config.apiKey)) throw new Error('CONFIG');
  if(provider === 'debug') {
    if(!loopbackOrigin(origin) || typeof config.debugToken !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(config.debugToken)) throw new Error('CONFIG');
  } else if(typeof config.siteKey !== 'string' || !/^[A-Za-z0-9_-]{8,200}$/.test(config.siteKey)) throw new Error('CONFIG');
  return {...structuredClone(config),provider};
}
const providerSessions = new WeakSet(), quietConsoles = new WeakSet();
export function initializeSessionAppCheck(sdk,app,config,{origin = globalThis.location?.origin,globals = globalThis,logger = console} = {}) {
  if(providerSessions.has(sdk.check) || Object.hasOwn(globals,'FIREBASE_APPCHECK_DEBUG_TOKEN')) throw new Error('SESSION_RELOAD');
  if(config.provider === 'debug' && !loopbackOrigin(origin)) throw new Error('CONFIG');
  // 13.3.0 api.ts logs this exact prefix from an async callback. Keep a narrow
  // prefix filter for this document's debug session; never capture a token in it.
  if(config.provider === 'debug' && !quietConsoles.has(logger)) {
    const previous = logger.log;
    if(typeof previous !== 'function') throw new Error('APP_CHECK');
    const safeLog = function(...args) { if(typeof args[0] === 'string' && args[0].startsWith('Firebase App Check debug token:')) return; return Reflect.apply(previous,logger,args); };
    try { logger.log = safeLog; } catch { throw new Error('APP_CHECK'); }
    if(logger.log !== safeLog) throw new Error('APP_CHECK');
    quietConsoles.add(logger);
  }
  providerSessions.add(sdk.check); // Failed initialization also needs a fresh document.
  try {
    if(config.provider === 'debug') globals.FIREBASE_APPCHECK_DEBUG_TOKEN = config.debugToken;
    const provider = config.provider === 'debug'
      ? new sdk.check.CustomProvider({getToken:async () => { throw new Error('APP_CHECK'); }})
      : new sdk.check.ReCaptchaV3Provider(config.siteKey);
    return sdk.check.initializeAppCheck(app,{provider,isTokenAutoRefreshEnabled:false});
  } finally { if(config.provider === 'debug') delete globals.FIREBASE_APPCHECK_DEBUG_TOKEN; }
}
const allowedCodes = ['ACCEPTED','ABSTAIN','VALIDATED','MODEL_UNAVAILABLE','INVALID_RESPONSE','EVIDENCE','ACTION','PREREQUISITE','STALE','ORIGIN','WORKER','BUILD','SDK','CONFIG','APP_CHECK','SESSION_RELOAD','QUOTA','TRANSPORT','INFERENCE','CANCELLED','AUDIT_STORAGE','AUDIT_CONFLICT','COMMIT_UNCERTAIN','CONTEXT'];
const rejectionCodes=allowedCodes.filter(code=>!['ACCEPTED','ABSTAIN','VALIDATED','COMMIT_UNCERTAIN'].includes(code));
const states = ['started','preflight','generating','validating','persisting','finalizing','accepted','abstained','rejected','cancelled','timeout','storage_error','uncertain'];
export function assertReceipt(x) {
  const fields = ['version','build','requestId','stage','origin','code','context','scenarioId','catalogId','requiredEvidenceIds','at',...([2,3].includes(x?.version) ? ['lifecycle'] : [])];
  if(!x || !exactValue(Object.keys(x).sort(),fields.sort()) || ![1,2,3].includes(x.version) || !['oa-evidence-m005-1','oa-evidence-m006-1','oa-evidence-m006-r1-1','oa-evidence-m006-r2-1','oa-evidence-m006-r3-1','oa-evidence-final-20261122-1','oa-evidence-final-20261122-2','oa-evidence-final-20261122-2-critical-a','oa-evidence-final-20261122-2-focused-b',BUILD].includes(x.build) || !validNonce(x.requestId) || !['private','cloud'].includes(x.stage) || ![null,'on_device','in_cloud'].includes(x.origin) || !allowedCodes.includes(x.code) || !Number.isFinite(Date.parse(x.at)) || !Array.isArray(x.requiredEvidenceIds) || x.requiredEvidenceIds.some(v => !Object.values(REQUIRED).flat().includes(v))) throw new Error('RECEIPT');
  if(x.catalogId !== null && x.catalogId !== 'ABSTAIN' && !Object.hasOwn(REQUIRED,x.catalogId)) throw new Error('RECEIPT');
  if(x.stage === 'private') { const c = x.context; if(c === null && [2,3].includes(x.version) && !['ACCEPTED','ABSTAIN','VALIDATED','COMMIT_UNCERTAIN'].includes(x.code)) { /* failed preflight */ }
    else if(!c || !exactValue(Object.keys(c).sort(),['episodeId','revision','catalogVersion','evidenceIds'].sort()) || !validNonce(c.episodeId) || !Number.isInteger(c.revision) || c.revision < 0 || c.catalogVersion !== CATALOG_VERSION || !Array.isArray(c.evidenceIds) || c.evidenceIds.length > 300 || !c.evidenceIds.every(validNonce)) throw new Error('RECEIPT');
    if(x.scenarioId !== null) throw new Error('RECEIPT');
  } else if(x.context !== null || !Object.hasOwn(SCENARIOS,x.scenarioId)) throw new Error('RECEIPT');
  if([2,3].includes(x.version)) {
    const l=x.lifecycle;
    if(!l || !exactValue(Object.keys(l).sort(),['state','controllerBuild','originKind','originType','originLength','originDigest','failureCode','persistence','events'].sort()) || !states.includes(l.state) || ![null,'oa-evidence-m005-1','oa-evidence-m006-1','oa-evidence-m006-r1-1','oa-evidence-m006-r2-1','oa-evidence-m006-r3-1','oa-evidence-final-20261122-1','oa-evidence-final-20261122-2','oa-evidence-final-20261122-2-critical-a','oa-evidence-final-20261122-2-focused-b',BUILD].includes(l.controllerBuild) || !['unobserved','known','unknown','absent'].includes(l.originKind) || !['undefined','null','string','number','boolean','object','function','symbol','bigint'].includes(l.originType) || !Number.isInteger(l.originLength) || l.originLength < 0 || l.originLength > 1000000 || !(l.failureCode === null || allowedCodes.includes(l.failureCode) && !['ACCEPTED','ABSTAIN','VALIDATED'].includes(l.failureCode)) || !(l.originDigest === null || typeof l.originDigest === 'string' && /^[a-f0-9]{64}$/.test(l.originDigest)) || !['stored','volatile'].includes(l.persistence) || !Array.isArray(l.events) || l.events.length > 40 || !l.events.every(e=>e && exactValue(Object.keys(e).sort(),['state','at'].sort()) && states.includes(e.state) && Number.isFinite(Date.parse(e.at)))) throw new Error('RECEIPT');
    if(x.version===3 && x.code==='COMMIT_UNCERTAIN' && (l.state!=='uncertain' || l.persistence!=='stored' || l.originKind!=='known' || x.origin!==(x.stage==='private'?'on_device':'in_cloud') || x.catalogId!==null || x.requiredEvidenceIds.length))throw new Error('RECEIPT');
    if(['ACCEPTED','ABSTAIN'].includes(x.code) && (l.persistence !== 'stored' || l.originKind !== 'known' || x.origin !== (x.stage === 'private' ? 'on_device' : 'in_cloud') || !['accepted','abstained'].includes(l.state))) throw new Error('RECEIPT');
  }
  return x;
}
// Export only request diagnostics. Private episode/evidence IDs and all free text
// remain in the local ledger, never in the diagnostic export.
export function exportReceipt(receipt) {
  const r=assertReceipt(receipt);
  return {version:r.version,build:r.build,requestId:r.requestId,stage:r.stage,origin:r.origin,code:r.code,revision:r.context?.revision ?? null,scenarioId:r.scenarioId,catalogId:r.catalogId,requiredEvidenceIds:[...r.requiredEvidenceIds],at:r.at,...(r.lifecycle ? {lifecycle:structuredClone(r.lifecycle)} : {})};
}
// R2 uses the existing receipts store and key. COMMIT_UNCERTAIN is a durable
// intent, never acceptance. Terminal v3 records are immutable; reads serialize
// behind writes in the same IndexedDB store. No compensating acceptance rewrite.
export function openAudit(factory = globalThis.indexedDB,{timeoutMs=2500} = {}) {
  return new Promise((resolve,reject) => {
    let ended=false,r;
    const timer=setTimeout(()=>{ended=true;reject(new Error('AUDIT_STORAGE'));},timeoutMs);
    const fail=()=>{clearTimeout(timer);ended=true;reject(new Error('AUDIT_STORAGE'));};
    try { r=factory.open('outageatlas-p05-evaluation-runtime-v1',1); } catch {fail();return;}
    r.onupgradeneeded=()=>r.result.createObjectStore('receipts',{keyPath:'requestId'});
    r.onerror=r.onblocked=fail;
    r.onsuccess=()=>{
      if(ended){r.result.close();return;}clearTimeout(timer);ended=true;
      const db=r.result;db.onversionchange=()=>db.close();
      function transaction(mode,{value,key,signal,guard=()=>true}={}) {
        return new Promise((ok,no)=>{
          let tx,done=false,result,failure='AUDIT_STORAGE';
          const finish=(error)=>{if(done)return;done=true;clearTimeout(deadline);signal?.removeEventListener('abort',abort);error?no(error):ok(result);};
          const abort=()=>{failure=signal?.reason?.message==='CANCELLED'?'CANCELLED':failure;try{tx?.abort();}catch{}finish(new Error(failure));};
          const deadline=setTimeout(abort,timeoutMs);
          try {
            if(signal?.aborted || !guard()){abort();return;}
            tx=db.transaction('receipts',mode);signal?.addEventListener('abort',abort,{once:true});
            const store=tx.objectStore('receipts');
            tx.oncomplete=()=>finish(); // Durable commit wins: never recheck cancellation here.
            tx.onerror=tx.onabort=()=>finish(new Error(failure));
            if(mode==='readonly') {
              const request=key===undefined?store.getAll():store.get(key);
              request.onsuccess=()=>{try{result=key===undefined?request.result.map(assertReceipt):request.result?assertReceipt(request.result):null;}catch{abort();}};
            } else {
              const read=store.get(value.requestId);
              read.onsuccess=()=>{
                try {
                  if(signal?.aborted || !guard()){abort();return;}
                  const prior=read.result?assertReceipt(read.result):null;
                  if(prior && exactValue(prior,value)){result=prior;return;}
                  const sameRequest=prior && prior.version===3 && prior.build===value.build && prior.stage===value.stage && prior.scenarioId===value.scenarioId && exactValue(prior.context,value.context);
                  if(prior && (!sameRequest || prior.code!=='COMMIT_UNCERTAIN') || !prior && value.version===3 && ['ACCEPTED','ABSTAIN'].includes(value.code)){
                    failure='AUDIT_CONFLICT';abort();return;
                  }
                  if(prior && value.code==='COMMIT_UNCERTAIN'){failure='AUDIT_CONFLICT';abort();return;}
                  const write=store.put(value);result=value;
                  write.onsuccess=()=>{if(signal?.aborted || !guard()){failure='STALE';abort();}};
                }catch{abort();}
              };
            }
          }catch{abort();}
        });
      }
      resolve({put(value,options){const copy=structuredClone(assertReceipt(value));if(copy.build!==BUILD)throw new Error('RECEIPT');return transaction('readwrite',{...options,value:copy});},get(key){if(!validNonce(key))throw new Error('RECEIPT');return transaction('readonly',{key});},list(){return transaction('readonly');},close(){db.close();}});
    };
  });
}
// All asynchronous stages are bounded. Racing a timeout observes late promises,
// but does not claim to stop Chrome's underlying prompt computation.
function bounded(operation,{signal,milliseconds,code='INFERENCE'}) {
  return new Promise((resolve,reject)=>{
    let done=false;
    const finish=(error,value)=>{if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener('abort',aborted);error?reject(error):resolve(value);};
    const aborted=()=>finish(signal.reason instanceof Error?signal.reason:new Error('CANCELLED'));
    const timer=setTimeout(()=>finish(new Error(code)),Math.max(1,milliseconds));
    signal?.addEventListener('abort',aborted,{once:true});
    if(signal?.aborted){aborted();return;}
    Promise.resolve().then(()=>{if(done || signal?.aborted)throw new Error('CANCELLED');return operation();}).then(value=>finish(null,value),error=>finish(error));
  });
}

// Separate diagnostic database: terminal receipts and episode formats never change.
const phases=['preparation','availability','session_create','preflight','sdk_dispatch','sdk_session_generation','underlying_settled','abort_requested','validation','persist','reconcile','app_terminal'];
const diagnosticStatuses=['started','fulfilled','rejected','requested','complete','cleanup'];
export function assertDiagnostic(x,{historical=false}={}) {
  if(!x || !exactValue(Object.keys(x).sort(),['version','build','requestId','stage','sequence','underlying','origin','budget','preparationMs','events'].sort()) || x.version!==1 || typeof x.build!=='string' || !/^oa-evidence-[a-z0-9-]{1,80}$/.test(x.build) || !validNonce(x.requestId) || !['private','cloud'].includes(x.stage) || !Number.isInteger(x.sequence) || x.sequence<0 || x.sequence>80 || !['not_dispatched','pending','fulfilled','rejected'].includes(x.underlying) || ![null,'on_device','in_cloud'].includes(x.origin) || !(x.preparationMs===null || Number.isFinite(x.preparationMs)&&x.preparationMs>=0) || !Array.isArray(x.events) || x.events.length>80 || x.sequence!==x.events.length)throw Error('AUDIT_STORAGE');
  let previous=-1;for(const e of x.events){if(!e || !exactValue(Object.keys(e).sort(),['phase','status','ms'].sort()) || !phases.includes(e.phase) || !diagnosticStatuses.includes(e.status) || !Number.isFinite(e.ms) || e.ms<previous)throw Error('AUDIT_STORAGE');previous=e.ms;}
  if(x.budget!==null){if(historical && x.build!==BUILD && !Object.hasOwn(x.budget,'mode'))readHistoricalBudget(x.budget);else assertContextBudget(x.budget);}
  return x;
}
export function openDiagnostics(factory=globalThis.indexedDB,{timeoutMs=2500}={}) {
  return new Promise((resolve,reject)=>{
    let ended=false,request;const fail=()=>{ended=true;clearTimeout(timer);reject(Error('AUDIT_STORAGE'));};const timer=setTimeout(fail,timeoutMs);
    try{request=factory.open('outageatlas-p05-evaluation-diagnostics-v1',1);}catch{fail();return;}
    request.onupgradeneeded=()=>request.result.createObjectStore('diagnostics',{keyPath:'requestId'});request.onerror=request.onblocked=fail;
    request.onsuccess=()=>{if(ended){request.result.close();return;}ended=true;clearTimeout(timer);const db=request.result;db.onversionchange=()=>db.close();
      function transaction(value){return new Promise((ok,no)=>{let tx,result,done=false;const finish=error=>{if(done)return;done=true;clearTimeout(deadline);error?no(Error('AUDIT_STORAGE')):ok(result);};const deadline=setTimeout(()=>{try{tx?.abort();}catch{}finish(true);},timeoutMs);
        try{tx=db.transaction('diagnostics',value?'readwrite':'readonly');const store=tx.objectStore('diagnostics');tx.oncomplete=()=>finish(false);tx.onerror=tx.onabort=()=>finish(true);
          if(!value){const r=store.getAll();r.onsuccess=()=>{try{result=r.result.map(x=>assertDiagnostic(x,{historical:true}));}catch{tx.abort();}};}
          else{const r=store.get(value.requestId);r.onsuccess=()=>{try{const prior=r.result&&assertDiagnostic(r.result,{historical:true});if(prior && (prior.build!==value.build || prior.stage!==value.stage))throw Error();if(!prior || prior.sequence<value.sequence){store.put(value);result=value;}else result=prior;}catch{tx.abort();}};}
        }catch{finish(true);}
      });}
      resolve({put:x=>{if(x?.build!==BUILD)throw Error('AUDIT_STORAGE');return transaction(structuredClone(assertDiagnostic(x)));},list:()=>transaction(),close:()=>db.close()});
    };
  });
}
// Public native APIs only. A missing or schema-blind measurement fails closed.
// The temporary measurement session is destroyed; the SDK creates its own session
// during dispatch. SDK 13.3.0 exposes no session-created hook or destroy method.
export function createAdapter({sdk=loadSDK,worker=verifyController,message=workerMessage,saveReceipt=async()=>{throw new Error('AUDIT_STORAGE');},readReceipt=async()=>{throw new Error('AUDIT_STORAGE');},getCurrent,isCurrent=()=>true,isControllerCurrent=c=>!globalThis.navigator?.serviceWorker || navigator.serviceWorker.controller===c,origin=globalThis.location?.origin,timeoutMs=30000,auditTimeoutMs=Math.min(timeoutMs,2500),globals=globalThis,logger=console,preparationTimeoutMs=timeoutMs,preflightTimeoutMs=timeoutMs,saveDiagnostic=async()=>{throw Error('AUDIT_STORAGE');},privateTask=null,executionPermit=()=>false,permitRef=null}) {
  let preparationMs=null,privateAI,privateModel,privateSession,cloudModel,appCheck,cloudConfig,sdkValue,active=null,preparing=null,cloudSerial=0;
  const cancel=()=>{active?.abort.abort(new Error('CANCELLED'));privateSession?.abort(new Error('CANCELLED'));preparing?.abort(new Error('CANCELLED'));};
  const requireWorker=async()=>{const w=await worker();if(!identityMatches(w))throw new Error('WORKER');return w;};
  function deviceModel(s,signal){
    privateAI ??= s.ai.getAI(s.app.initializeApp({apiKey:'local-only-no-cloud-key',projectId:'outageatlas-local',appId:'local-only'},'oa-evidence-private'),{backend:new s.ai.GoogleAIBackend()});
    return s.ai.getGenerativeModel(privateAI,{mode:s.ai.InferenceMode.ONLY_ON_DEVICE,inCloudParams:{model:CLOUD_MODEL,generationConfig:structuredClone(GENERATION_CONFIG)},onDeviceParams:{createOptions:{signal,expectedInputs:[{type:'text',languages:['en']}],expectedOutputs:[{type:'text',languages:['en']}]},promptOptions:contextPromptOptions(signal,privateTask?.schema)}},{baseUrl:origin,timeout:timeoutMs});
  }
  async function preparePrivate(progress) {
    if(!executionPermit(permitRef))throw Error('CONFIG');

    if(preparing || active)throw Error('INFERENCE');
    privateSession?.abort(new Error('CANCELLED'));privateSession=null;privateModel=null;preparationMs=null;
    const controller=new AbortController(),session=new AbortController();preparing=controller;privateSession=session;const end=Date.now()+preparationTimeoutMs,start=performance.now();let closed=false,ready=false;
    const notify=n=>{if(!closed && preparing===controller && !controller.signal.aborted && !session.signal.aborted && Date.now()<end && Number.isFinite(n) && n>=0 && n<=1)progress?.(n);};
    const step=operation=>bounded(operation,{signal:controller.signal,milliseconds:end-Date.now()});
    try{
      const available=await step(()=>globals.LanguageModel?.availability({expectedInputs:[{type:'text',languages:['en']}],expectedOutputs:[{type:'text',languages:['en']}]}));if(available!=='available')throw Error('MODEL_UNAVAILABLE');
      await step(requireWorker);const s=sdkValue??=await step(sdk);const model=deviceModel(s,session.signal);
      await step(()=>model.initializeDeviceModel(notify));if(controller.signal.aborted || session.signal.aborted || Date.now()>=end)throw Error('CANCELLED');privateModel=model;preparationMs=Math.round((performance.now()-start)*10)/10;ready=true;
    }finally{closed=true;controller.abort(Error('CANCELLED'));if(!ready){session.abort(Error('CANCELLED'));if(privateSession===session)privateSession=null;privateModel=null;}if(preparing===controller)preparing=null;}
  }
  function configure(config){if(appCheck || sdkValue && providerSessions.has(sdkValue.check))throw new Error('SESSION_RELOAD');if(active)throw new Error('CONFIG');cloudConfig=validateCloudConfig(config,origin);cloudModel=appCheck=null;cloudSerial++;}
  async function run({stage,ep,scenarioId=null,consent=false,requestId=crypto.randomUUID()}) {
    const occupied=!!active || !!preparing;
    if(!executionPermit(permitRef))throw Error('CONFIG');
    const req={abort:new AbortController(),end:Date.now()+preflightTimeoutMs,context:null,controller:null,events:[],originKind:'unobserved',originType:'undefined',originLength:0,originDigest:null,failureCode:null,closed:false};if(!occupied)active=req;
    let actualOrigin=null,result=null,code='INFERENCE',grantWorker=null,checkWorker=null;
    const start=performance.now(),diagnostic={version:1,build:BUILD,requestId,stage,sequence:0,underlying:'not_dispatched',origin:null,budget:null,preparationMs:stage==='private'?preparationMs:null,events:[]};let diagnosticQueue=Promise.resolve(),diagnosticFailure=false;
    const mark=(phase,status)=>{if(diagnostic.events.length>=80)return;diagnostic.events.push({phase,status,ms:Math.round((performance.now()-start)*10)/10});diagnostic.sequence=diagnostic.events.length;const snapshot=structuredClone(diagnostic);diagnosticQueue=diagnosticQueue.then(()=>bounded(()=>saveDiagnostic(snapshot),{milliseconds:auditTimeoutMs,code:'AUDIT_STORAGE'})).catch(()=>{diagnosticFailure=true;});};
    req.abort.signal.addEventListener('abort',()=>mark('abort_requested',req.closed?'cleanup':'requested'),{once:true});

    const event=state=>{req.state=state;req.events.push({state,at:new Date().toISOString()});};event('started');
    const guard=()=>!req.closed && Date.now()<req.end && !req.abort.signal.aborted && (!req.controller || isControllerCurrent(req.controller)) && (stage!=='private' || !req.context || isCurrent(req.context));
    const ensure=()=>{if(Date.now()>=req.end)throw new Error('INFERENCE');if(req.abort.signal.aborted)throw req.abort.signal.reason;if(req.closed)throw new Error('CANCELLED');if(req.controller && !isControllerCurrent(req.controller))throw new Error('WORKER');if(stage==='private' && req.context && !isCurrent(req.context))throw new Error('STALE');};
    const step=async(operation,state='validating',error='INFERENCE')=>{ensure();event(state);const value=await bounded(operation,{signal:req.abort.signal,milliseconds:req.end-Date.now(),code:error});ensure();return value;};
    const classify=e=>(e?.status===429 || e?.customData?.httpStatus===429 || e?.code==='ai/resource-exhausted')?'QUOTA':stage==='private' && ['ai/api-not-enabled','ai/unsupported'].includes(e?.code)?'MODEL_UNAVAILABLE':rejectionCodes.includes(e?.message)?e.message:'INFERENCE';
    const receipt=(status,value,persistence='stored')=>{
      const state=status==='COMMIT_UNCERTAIN'?'uncertain':status==='VALIDATED'?'persisting':status==='ACCEPTED'?'accepted':status==='ABSTAIN'?'abstained':status==='CANCELLED'?'cancelled':status==='AUDIT_STORAGE'?'storage_error':Date.now()>=req.end?'timeout':'rejected';event(state);
      return assertReceipt({version:3,build:BUILD,requestId,stage,origin:actualOrigin,code:status,context:req.context,scenarioId,catalogId:value?.catalogId??null,requiredEvidenceIds:value?.requiredEvidenceIds??[],at:new Date().toISOString(),lifecycle:{state,controllerBuild:req.controller?BUILD:null,originKind:req.originKind,originType:req.originType,originLength:req.originLength,originDigest:req.originDigest,failureCode:req.failureCode,persistence,events:structuredClone(req.events)}});
    };
    let terminal,intent=null,intentConfirmed=false,commitAttempted=false,committed=false,propagateAbort=null;
    try {
      try {
        if(stage==='private'){try{ep=structuredClone(ep);req.context=createContext(ep);if(!validNonce(req.context.episodeId)||!Number.isInteger(req.context.revision)||req.context.revision<0||req.context.catalogVersion!==CATALOG_VERSION||!Array.isArray(req.context.evidenceIds)||!req.context.evidenceIds.every(validNonce))throw Error();}catch{req.context=null;throw new Error('CONTEXT');}}
        if(occupied)throw new Error('INFERENCE');
        const initial=await step(requireWorker,'preflight');req.controller=initial.controller;
        let model,prompt;
        if(stage==='private'){
          if(!privateModel || !privateSession || privateSession.signal.aborted)throw new Error('MODEL_UNAVAILABLE');prompt=contextEnvelope(privateTask ? await step(()=>privateTask.prompt(ep,requestId),'preflight','CONTEXT') : privatePrompt(ep,requestId),privateTask?.schema);
          mark('preflight','started');
          await step(()=>measurePrivateBudget({native:globals.LanguageModel,prompt,schema:privateTask?.schema,reserve:privateTask?.reserve,signal:req.abort.signal,mark,budget:value=>{diagnostic.budget=value;}}),'preflight','CONTEXT');
          mark('preflight','fulfilled');
          propagateAbort=()=>{if(!privateSession || privateSession.signal.aborted)return;privateSession.abort(req.abort.signal.reason instanceof Error?req.abort.signal.reason:new Error('CANCELLED'));};
          req.abort.signal.addEventListener('abort',propagateAbort,{once:true});if(req.abort.signal.aborted)propagateAbort();model=privateModel;
        }
        else {
          if(!consent || !cloudConfig || !Object.hasOwn(SCENARIOS,scenarioId))throw new Error('CONFIG');
          const s=sdkValue??=await step(sdk,'preflight');
          const configured=await step(()=>message(initial.controller,{type:'app-check-config',requestId,sdkVersion:SDK_VERSION,projectId:cloudConfig.projectId,appId:cloudConfig.appId,apiKey:cloudConfig.apiKey,provider:cloudConfig.provider}),'preflight','APP_CHECK');
          if(!configured.configured)throw new Error('APP_CHECK');checkWorker=initial.controller;
          if(!cloudModel){
            const {apiKey,appId,projectId}=cloudConfig;const app=s.app.initializeApp({apiKey,appId,projectId},`oa-evidence-cloud-${cloudSerial}`);
            appCheck=initializeSessionAppCheck(s,app,cloudConfig,{origin,globals,logger});if(cloudConfig.provider==='debug')delete cloudConfig.debugToken;
            const ai=s.ai.getAI(app,{backend:new s.ai.GoogleAIBackend()});cloudModel=s.ai.getGenerativeModel(ai,{mode:s.ai.InferenceMode.ONLY_IN_CLOUD,inCloudParams:{model:CLOUD_MODEL,generationConfig:structuredClone(GENERATION_CONFIG)}},{timeout:20000});
          }
          const token=await step(()=>s.check.getToken(appCheck,false),'preflight','APP_CHECK');if(!token?.token || token.error)throw new Error('APP_CHECK');
          const armed=await step(()=>message(initial.controller,{type:'consent',requestId,scenarioId,projectId:cloudConfig.projectId}),'preflight');if(!armed.armed)throw new Error('TRANSPORT');grantWorker=initial.controller;model=cloudModel;prompt=cloudPrompt(scenarioId,requestId);
        }
        // Public SDK creates its session inside dispatch; this includes SDK
        // availability, creation and native prompt. No internal cost is subtracted.
        req.end=Date.now()+timeoutMs;mark('sdk_dispatch','started');diagnostic.underlying='pending';mark('sdk_session_generation','started');
        const response=(await step(()=>{
          const underlying=Promise.resolve().then(()=>{ensure();return model.generateContent(prompt,{signal:req.abort.signal});});
          underlying.then(value=>{diagnostic.underlying='fulfilled';const source=value?.response?.inferenceSource;diagnostic.origin=['on_device','in_cloud'].includes(source)?source:null;mark('underlying_settled','fulfilled');},()=>{diagnostic.underlying='rejected';mark('underlying_settled','rejected');});
          return underlying;
        },'generating')).response;
        mark('sdk_session_generation','fulfilled');mark('validation','started');
        const source=response?.inferenceSource;
        req.originType=source===null?'null':typeof source;req.originLength=typeof source==='string'?Math.min(source.length,1000000):0;
        req.originKind=source===null || source===undefined?'absent':['on_device','in_cloud'].includes(source)?'known':'unknown';
        actualOrigin=['on_device','in_cloud'].includes(source)?source:null;
        if(req.originKind==='unknown' && typeof source==='string' && source.length<=2048){const digest=await step(()=>crypto.subtle.digest('SHA-256',new TextEncoder().encode(source)));req.originDigest=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');}
        if(actualOrigin!==(stage==='private'?'on_device':'in_cloud'))throw new Error('ORIGIN');
        const after=await step(requireWorker);if(after.controller!==initial.controller)throw new Error('WORKER');
        const latest=stage==='private'?await step(()=>getCurrent(req.context)):null;
        if(stage==='private' && !isContextCurrent(req.context,latest))throw new Error('STALE');
        if(stage==='cloud'){const delivery=await step(()=>message(initial.controller,{type:'delivery',requestId}));if(!delivery.delivered)throw new Error('TRANSPORT');}
        result=stage==='private' && privateTask ? await step(()=>privateTask.validate(response.text(),req.context,latest,requestId)) : validateRecommendation(response.text(),req.context,latest,requestId,scenarioId);mark('validation','fulfilled');code=result.decision==='ABSTAIN'?'ABSTAIN':'ACCEPTED';
        // The durable intent survives a lost acknowledgement or page close.
        // Only the atomic replacement below is the final confirmation boundary.
        mark('persist','started');intent=receipt('COMMIT_UNCERTAIN',null);
        await step(()=>saveReceipt(intent,{signal:req.abort.signal,guard}),'persisting','AUDIT_STORAGE');intentConfirmed=true;
        const current=stage==='private'?await step(()=>getCurrent(req.context),'finalizing'):null;
        if(stage==='private' && !isContextCurrent(req.context,current))throw new Error('STALE');
        const finalWorker=await step(requireWorker,'finalizing');if(finalWorker.controller!==initial.controller)throw new Error('WORKER');
        ensure();terminal=receipt(code,result);commitAttempted=true;
        // Await the acknowledgement independently of the cancellation signal:
        // the transaction itself aborts before commit, or its durable record wins.
        const acknowledged=await bounded(()=>saveReceipt(terminal,{signal:req.abort.signal,guard}),{milliseconds:req.end-Date.now(),code:'AUDIT_STORAGE'});
        if(!exactValue(assertReceipt(acknowledged),terminal))throw new Error('AUDIT_STORAGE');
        committed=true;terminal=acknowledged;mark('persist','fulfilled');
      }catch(e){
        let resolved=false,uncertain=false;
        if(commitAttempted)req.abort.abort(new Error(classify(e)));
        if(commitAttempted || intent){
          // A read of this same store is queued behind the attempted write. Never
          // compensate a terminal acceptance based on a rejected acknowledgement.
          try {
            mark('reconcile','started');const saved=await bounded(()=>readReceipt(requestId),{milliseconds:auditTimeoutMs,code:'AUDIT_STORAGE'});
            if(!saved || saved.requestId!==requestId || !exactValue(saved.context,req.context) || saved.build!==BUILD)throw new Error('AUDIT_STORAGE');
            assertReceipt(saved);mark('reconcile','fulfilled');
            if(saved.stage!==stage || saved.scenarioId!==scenarioId)throw new Error('AUDIT_STORAGE');
            if(saved.code!=='COMMIT_UNCERTAIN'){
              terminal=saved;committed=true;resolved=true;
              if(!commitAttempted || !['ACCEPTED','ABSTAIN'].includes(saved.code) || saved.catalogId!==result?.catalogId)result=null;
            }else if(e?.message==='AUDIT_CONFLICT'){terminal=saved;result=null;resolved=true;}
          }catch{uncertain=intentConfirmed;}
        }
        if(uncertain){
          // The previously committed intent is already durable. If the final
          // commit actually succeeded, reopen/get will report that terminal;
          // otherwise the intent remains explicitly uncertain after reopening.
          terminal=intent;result=null;
        }else if(!resolved){
          code=classify(e);req.failureCode=code;result=null;req.abort.abort(new Error(code));
          terminal=receipt(code,null);
          const audit=new AbortController();
          try{
            const saved=await bounded(()=>saveReceipt(terminal,{signal:audit.signal,guard:()=>!req.closed}),{signal:audit.signal,milliseconds:auditTimeoutMs,code:'AUDIT_STORAGE'});
            if(!exactValue(assertReceipt(saved),terminal))throw new Error('AUDIT_STORAGE');
          }catch{terminal=receipt('AUDIT_STORAGE',null,'volatile');}
          finally{audit.abort(new Error('CANCELLED'));}
        }
      }
      mark('app_terminal','complete');
      await bounded(()=>diagnosticQueue,{milliseconds:auditTimeoutMs,code:'AUDIT_STORAGE'}).catch(()=>{diagnosticFailure=true;});
      if(committed && (req.controller && !isControllerCurrent(req.controller) || stage==='private' && req.context && !isCurrent(req.context)))result=null;
      return {receipt:terminal,result,committed,diagnostic:structuredClone(diagnostic),diagnosticPersistence:diagnosticFailure?'unconfirmed':'stored'};
    }finally{
      if(propagateAbort)req.abort.signal.removeEventListener('abort',propagateAbort);
      req.closed=true;req.abort.abort(new Error('CANCELLED'));if(active===req)active=null;
      if(stage==='private'){privateModel=null;if(privateSession && !privateSession.signal.aborted)privateSession.abort(new Error('CANCELLED'));privateSession=null;}
      // Cleanup cannot hold the UI open; channel messages already have bounded
      // lifetimes. A revoke is sent even when a prior awaited operation failed.
      const cleanup=[];if(grantWorker)cleanup.push(()=>message(grantWorker,{type:'revoke',requestId}));if(checkWorker)cleanup.push(()=>message(checkWorker,{type:'app-check-revoke'}));
      for(const operation of cleanup)Promise.resolve().then(operation).catch(()=>{});
    }
  }
  return {preparePrivate,configure,cancel,privateReview:(ep,requestId)=>run({stage:'private',ep,requestId}),cloudReview:(scenarioId,consent,requestId)=>run({stage:'cloud',scenarioId,consent,requestId}),preview:cloudPrompt};
}
