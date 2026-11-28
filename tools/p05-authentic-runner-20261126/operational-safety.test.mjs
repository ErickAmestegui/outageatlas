import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as client from './client-run.mjs';
import {cloudBody,cloudEndpoint,appCheckEndpoint,SDK_VERSION} from './transport-policy.mjs';
function workerFixture({allow=false}={}) {
 const callbacks={},calls=[],scope='http://127.0.0.1:9901/';
 const source=fs.readFileSync(new URL('./sw.js',import.meta.url),'utf8').replace(/^import .*from.*;$/m,'');
 const env={URL,Request,Response,Headers,JSON,Date,Map,console,SDK_VERSION,
 BUILD:'test',RUNTIME_BUILD:'test',UI_VERSION:1,FILTER_VERSION:1,TRANSPORT_VERSION:'test',SDK_ROOT:'https://www.gstatic.com/firebasejs/13.3.0/',
 SCENARIOS:{DNS_TIMEOUT:{}},allowedCloudRequest:raw=>{const body=JSON.parse(raw);return {requestId:'nonce',scenarioId:'DNS_TIMEOUT',body:JSON.stringify(body)};},
 cloudEndpoint:()=> 'https://firebasevertexai.googleapis.com/generate',isSDK:()=>false,validNonce:()=>true,
 appCheckConfig:x=>x,appCheckEndpoint:()=> 'https://content-firebaseappcheck.googleapis.com/exchange',appCheckBody:raw=>raw,loopbackOrigin:()=>true,
 fetch:async(request,options)=>{const url=String(request.url??request);calls.push({url,body:options?.body});return new Response('{}',{status:url.includes('/runner/transport')?(allow?201:403):200});},
 self:{registration:{scope},clients:{get:async()=>({postMessage(){}}),claim:async()=>{}},skipWaiting:async()=>{},addEventListener:(name,fn)=>callbacks[name]=fn}};
 vm.runInNewContext(source,env);const message=async data=>{let waiting;callbacks.message({data:{...data,id:'rpc'},source:{id:'document'},ports:[{postMessage(){}}],waitUntil:p=>waiting=p});await waiting;};
 const request=async(url,headers,body)=>{let response;callbacks.fetch({clientId:'document',request:new Request(url,{method:'POST',headers,body}),respondWith:p=>response=p});return await response;};
 return {calls,message,request};
}
for(const kind of ['cloud','appcheck'])test('worker '+kind+' must obtain its durable one-use permit before external transport',async()=>{
 const w=workerFixture({allow:false});
 if(kind==='cloud')await w.message({type:'consent',requestId:'nonce',scenarioId:'DNS_TIMEOUT',projectId:'synthetic'});
 else await w.message({type:'app-check-config',requestId:'nonce',sdkVersion:SDK_VERSION,provider:'debug',projectId:'synthetic',appId:'app',apiKey:'inert'});
 const url=kind==='cloud'?'https://firebasevertexai.googleapis.com/generate':'https://content-firebaseappcheck.googleapis.com/exchange';
 await w.request(url,{'content-type':'application/json',...(kind==='cloud'?{'x-firebase-appcheck':'INERT_TEST_VALUE'}:{})},'{}');
 assert.equal(w.calls.filter(c=>c.url===url).length,0,'permit denial must prevent external fetch');
 assert.equal(w.calls.filter(c=>c.url.endsWith('/runner/transport')).length,1);assert.equal(JSON.parse(w.calls.find(c=>c.url.endsWith('/runner/transport')).body).requestId,'nonce');
});
for(const kind of ['cloud','appcheck'])test('worker '+kind+' has no retry after one permitted fetch',async()=>{
 const w=workerFixture({allow:true});
 if(kind==='cloud')await w.message({type:'consent',requestId:'nonce',scenarioId:'DNS_TIMEOUT',projectId:'synthetic'});else await w.message({type:'app-check-config',requestId:'nonce',sdkVersion:SDK_VERSION,provider:'debug',projectId:'synthetic',appId:'app',apiKey:'inert'});
 const url=kind==='cloud'?'https://firebasevertexai.googleapis.com/generate':'https://content-firebaseappcheck.googleapis.com/exchange',headers={'content-type':'application/json',...(kind==='cloud'?{'x-firebase-appcheck':'INERT_TEST_VALUE'}:{})};
 await w.request(url,headers,'{}');await w.request(url,headers,'{}');assert.equal(w.calls.filter(c=>c.url===url).length,1);assert.equal(w.calls.filter(c=>c.url.endsWith('/runner/transport')).length,1);
});
test('evaluation outbox opening is finite on blocked IndexedDB',async()=>{
 assert.equal(typeof client.openOutbox,'function');
 let factory={open(){const r={};queueMicrotask(()=>r.onblocked?.());return r;}};
 await assert.rejects(()=>client.openOutbox(factory,{timeoutMs:8}),/AUDIT_STORAGE/);
});
test('evaluation outbox does not accept an unwritten transaction and aborts after deadline',async()=>{
 assert.equal(typeof client.openOutbox,'function');let aborted=0;
 const factory={open(){const r={result:{transaction(){return {objectStore:()=>({put(){}}),abort(){aborted++;}};},close(){}}};queueMicrotask(()=>r.onsuccess?.());return r;}};
 const box=await client.openOutbox(factory,{timeoutMs:8});await assert.rejects(()=>box.put({requestId:crypto.randomUUID()}),/AUDIT_STORAGE/);assert.equal(aborted,1);box.close();
});
