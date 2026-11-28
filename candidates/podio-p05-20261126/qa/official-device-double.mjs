import vm from 'node:vm';import fs from 'node:fs';import {stripTypeScriptTypes} from 'node:module';
import {SCHEMA_MARKER} from '../context-budget.mjs';
import {RESPONSE_SCHEMA} from '../transport-policy.mjs';
const excerpt=JSON.parse(fs.readFileSync(new URL('../fixtures/firebase-device-official.json',import.meta.url))),ref=JSON.parse(fs.readFileSync(new URL('../fixtures/firebase-ai-reference.json',import.meta.url)));
export const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject};};
export const tick=()=>new Promise(r=>setImmediate(r));
export const budgetNative={availability:async()=>'available',create:async()=>({contextWindow:9216,contextUsage:0,measureContextUsage:async(_,o)=>o?.responseConstraint?1200:700,destroy(){}})};
export function officialDouble(hooks={}){
 const calls={wrappers:[],creates:[],prompts:[],availability:[],measurements:[],destroyed:[]};
 const native={availability:async options=>{calls.availability.push(options);return hooks.availability?hooks.availability(options):'available';},create:async options=>{
  const i=calls.creates.length;calls.creates.push(options);if(hooks.create)await hooks.create(options,i);
  const session={contextWindow:9216,contextUsage:0,async measureContextUsage(messages,o){calls.measurements.push({messages,options:o});if(hooks.measure)return hooks.measure(messages,o); void o?.responseConstraint;void o?.omitResponseConstraintInput;return 1120;},destroy(){calls.destroyed.push(i);},async prompt(messages,o){calls.prompts.push({messages,options:o,index:i});if(hooks.prompt)return hooks.prompt(messages,o,i);const x=JSON.parse(messages[0].content[0].value.split(SCHEMA_MARKER)[0].split('\n').slice(1).join('\n'));return JSON.stringify(x.examples.ABSTAIN);}};return session;}};
 const mode={ONLY_ON_DEVICE:'only_on_device',ONLY_IN_CLOUD:'only_in_cloud'};
 class AIError extends Error{constructor(code,message){super(message);this.code='ai/'+code;}}
 const ctx=vm.createContext({AIError,U:{API_NOT_ENABLED:'api-not-enabled',UNSUPPORTED:'unsupported',ERROR:'error'},b:mode,H:{UNAVAILABLE:'unavailable',AVAILABLE:'available',DOWNLOADABLE:'downloadable',DOWNLOADING:'downloading'},F:{debug(){}},$:[],V:[],InferenceMode:mode,InferenceSource:{IN_CLOUD:'in_cloud',ON_DEVICE:'on_device'},AIErrorCode:{},FinishReason:new Proxy({},{get:(_,k)=>k}),structuredClone,TextEncoder,TransformStream});
 vm.runInContext(excerpt.source+';globalThis.Adapter=ChromeAdapterImpl;',ctx);
 const compile=s=>stripTypeScriptTypes(s.replace(/^import[\s\S]*?from\s*['"][^'"]+['"];\s*/gm,''),{mode:'transform'}).replace(/\bexport\s+/g,'');
 vm.runInContext(compile(ref.sources['../ai/src/requests/hybrid-helpers.ts']),ctx);vm.runInContext(compile(ref.sources['../ai/src/requests/response-helpers.ts']),ctx);
 const sdk={app:{initializeApp:()=>({})},check:{},ai:{GoogleAIBackend:class{},getAI:()=>({}),InferenceMode:mode,getGenerativeModel(ai,p){calls.wrappers.push(p);const adapter=new ctx.Adapter(native,p.mode,p.onDeviceParams);return {initializeDeviceModel:async cb=>{await adapter.downloadIfAvailable(cb);await adapter.downloadPromise;},generateContent:async prompt=>{
 const request={contents:[{role:'user',parts:[{text:prompt}]}]};const r=await ctx.callCloudOrDevice(request,adapter,()=>adapter.generateContent(request),()=>{throw Error('CLOUD_FORBIDDEN')});return {response:ctx.createEnhancedContentResponse(await r.response.json(),r.inferenceSource)};}};}}};return {sdk,native,calls};
}
