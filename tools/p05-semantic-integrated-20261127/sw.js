async function permitTransport(kind,requestId){try{const response=await fetch(new URL('./runner/transport',self.registration.scope),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({kind,requestId}),cache:'no-store',redirect:'error'});return response.ok;}catch{return false;}}
import { RUNTIME_BUILD as BUILD, UI_VERSION, FILTER_VERSION, TRANSPORT_VERSION, SDK_ROOT, SCENARIOS, allowedCloudRequest, cloudEndpoint, isSDK, validNonce, SDK_VERSION, appCheckConfig, appCheckEndpoint, appCheckBody, loopbackOrigin } from './legacy/transport-policy.mjs';
const SHELL = `outageatlas-evidence-shell-${BUILD}`;
const SDK = 'outageatlas-evidence-sdk-13.3.0';
const FILES = ["./","./index.html","./app.mjs","./client.mjs","./styles.css","./reference-task.mjs","./legacy/advance.mjs","./legacy/ai.mjs","./legacy/app.mjs","./legacy/client-run.mjs","./legacy/context-budget.mjs","./legacy/core.mjs","./legacy/enable-after-approval.mjs","./legacy/evaluation.mjs","./legacy/freeze.mjs","./legacy/lab-contract.mjs","./legacy/lab-dev-inputs.mjs","./legacy/lab-dev-workspace.mjs","./legacy/lab-rules.mjs","./legacy/ledger.mjs","./legacy/manual-net.mjs","./legacy/manual-projection.mjs","./legacy/manual.mjs","./legacy/protocol.mjs","./legacy/semantic.mjs","./legacy/server.mjs","./legacy/store.mjs","./legacy/tour.mjs","./legacy/transport-policy.mjs"];
const grants = new Map();
const exchanges = new Map();
const identity = {build:BUILD,ui:UI_VERSION,filter:FILTER_VERSION,contract:TRANSPORT_VERSION};
const sdkHeaders = ['content-type','x-goog-api-client','x-goog-api-key','x-firebase-appid','x-firebase-appcheck'];
const browserHeader = name => ['accept','accept-language','accept-encoding','user-agent','origin','referer','cache-control','pragma','priority','content-length'].includes(name) || name.startsWith('sec-fetch-') || name.startsWith('sec-ch-');
const grantKey = (client,request) => `${client}:${request}`;
const asset = (url,scope) => FILES.some(f => new URL(f,scope).href === url.href);
async function primeSDK() {
  const cache = await caches.open(SDK), queue = ['firebase-app.js','firebase-ai.js','firebase-app-check.js'].map(x => SDK_ROOT+x), seen = new Set();
  while(queue.length) {
    const url = queue.shift(); if(seen.has(url)) continue; seen.add(url);
    let response = await cache.match(url);
    if(!response) { response = await fetch(url,{cache:'reload',redirect:'error',credentials:'omit'}); if(!response.ok || response.type !== 'cors') throw new Error('SDK'); await cache.put(url,response.clone()); }
    const source = await response.text();
    // Pin the complete imported Firebase graph, not just the three entry points.
    for(const match of source.matchAll(/(?:from\s*|import\s*)["']([^"']+)["']/g)) { const child = new URL(match[1],url).href; if(!isSDK(child)) throw new Error('SDK_IMPORT'); queue.push(child); }
  }
  return seen.size;
}
self.addEventListener('install',event => event.waitUntil((async () => {
  const cache = await caches.open(SHELL);
  for(const file of FILES) {
    try {
    const url = new URL(file,self.registration.scope), response = await fetch(new Request(url,{cache:'reload',redirect:'error'}));
    if(!response.ok) throw new Error('SHELL');
    if(['./','./index.html','./legacy/core.mjs','./legacy/transport-policy.mjs'].includes(file) && !(await response.clone().text()).includes(BUILD)) throw new Error('BUILD');
    await cache.put(url,response);
    } catch { throw new Error('SHELL_PREPARATION'); }
  }
  // Explicit activation; installed or waiting is never proof of control.
})()));
self.addEventListener('activate',event => event.waitUntil(self.clients.claim()));
self.addEventListener('message',event => {
  const data = event.data, port = event.ports?.[0], client = event.source;
  if(data?.type === 'activate') { event.waitUntil(self.skipWaiting()); return; }
  if(!data || !port || !client?.id) return;
  const reply = values => port.postMessage({id:data.id,...identity,...values});
  if(data.type === 'identity') reply({});
  else if(data.type === 'prime-sdk') event.waitUntil(primeSDK().then(count => reply({ready:true,modules:count})).catch(() => reply({ready:false})));
  else if(data.type === 'app-check-config') {
    try {
      const config = appCheckConfig({projectId:data.projectId,appId:data.appId,apiKey:data.apiKey,provider:data.provider,sdkVersion:data.sdkVersion});
      if(config.provider === 'debug' && !loopbackOrigin(new URL(self.registration.scope).origin)) throw new Error();
      exchanges.set(client.id,{config,endpoint:appCheckEndpoint(config),expires:Date.now()+45000,used:false,requestId:data.requestId}); reply({configured:true});
    } catch { reply({configured:false}); }
  } else if(data.type === 'app-check-revoke') { exchanges.delete(client.id); reply({revoked:true}); }
  else if(data.type === 'consent') {
    try {
      if(!validNonce(data.requestId) || !Object.hasOwn(SCENARIOS,data.scenarioId)) throw new Error();
      const endpoint = cloudEndpoint(data.projectId);
      // Limit one outstanding, one-use grant per controlled document.
      for(const key of grants.keys()) if(key.startsWith(client.id+':')) grants.delete(key);
      grants.set(grantKey(client.id,data.requestId),{endpoint,scenarioId:data.scenarioId,expires:Date.now()+45000,used:false,delivered:false}); reply({armed:true});
    } catch { reply({armed:false}); }
  } else if(data.type === 'delivery') reply({delivered:grants.get(grantKey(client.id,data.requestId))?.delivered === true});
  else if(data.type === 'revoke') { grants.delete(grantKey(client.id,data.requestId)); reply({revoked:true}); }
});
async function audit(event,values) {
  if(!event.clientId) return;
  const client = await self.clients.get(event.clientId); client?.postMessage({type:'oa_product_transport',...identity,...values});
}
self.addEventListener('fetch',event => {
  const request = event.request, url = new URL(request.url), scope = new URL(self.registration.scope);
  if(url.origin === 'https://firebasevertexai.googleapis.com') {
    event.respondWith((async () => {
      let checked = null;
      if(request.method === 'POST' && request.headers.get('content-type') === 'application/json' && request.headers.get('x-firebase-appcheck')?.trim() && [...request.headers.keys()].every(k => sdkHeaders.includes(k) || browserHeader(k))) {
        try { checked = allowedCloudRequest(await request.clone().text()); } catch { /* closed */ }
      }
      const grant = checked && grants.get(grantKey(event.clientId,checked.requestId));
      if(!grant || grant.used || grant.expires < Date.now() || grant.endpoint !== url.href || grant.scenarioId !== checked.scenarioId) {
        await audit(event,{result:'blocked'}); return Response.error();
      }
      grant.used = true;
      if(!await permitTransport('cloud',checked.requestId))return Response.error();
      await audit(event,{result:'attempted',requestId:checked.requestId,scenarioId:checked.scenarioId,appCheckPresent:true});
      try {
        const headers = new Headers(); for(const key of sdkHeaders) if(request.headers.has(key)) headers.set(key,request.headers.get(key));
        const response = await fetch(new Request(request,{body:checked.body,headers,credentials:'omit',referrer:request.referrer,referrerPolicy:request.referrerPolicy}),{redirect:'error'});
        grant.delivered = response.ok;
        await audit(event,{result:'http_response',requestId:checked.requestId,scenarioId:checked.scenarioId,status:response.status}); return response;
      } catch { await audit(event,{result:'network_failure',requestId:checked.requestId,scenarioId:checked.scenarioId}); return Response.error(); }
    })()); return;
  }
  if(url.origin === scope.origin && url.pathname.startsWith('/runner/') && !url.search) { event.respondWith(fetch(request,{cache:'no-store',redirect:'error'})); return; }
  if(url.origin===scope.origin&&(/^\/integrated\/(state|case|precheck|manual|begin|finish|failure|adjudicate|links|applyLinks|correct)$/.test(url.pathname))){event.respondWith(fetch(request,{cache:'no-store',redirect:'error'}));return;}
  if(url.origin === scope.origin) {
    const shellURL = new URL(url); shellURL.hash = '';
    if(request.method !== 'GET' || !asset(shellURL,scope)) { event.respondWith(Response.error()); return; }
    event.respondWith((async () => {
      const response = await (await caches.open(SHELL)).match(shellURL.href);
      if(!response) return Response.error();
      const headers = new Headers(response.headers); headers.set('X-OutageAtlas-Build',BUILD);
      return new Response(response.body,{status:response.status,headers});
    })()); return;
  }
  if(request.method === 'GET' && isSDK(url.href)) {
    event.respondWith((async () => {
      const cache = await caches.open(SDK), cached = await cache.match(url.href); if(cached) return cached;
      const response = await fetch(request,{redirect:'error'});
      if(response.ok && response.type === 'cors') await cache.put(url.href,response.clone()); return response;
    })()); return;
  }
  // Only a confirmed 13.3.0 app / provider can exchange, once, for this client.
  if(url.origin === 'https://content-firebaseappcheck.googleapis.com') {
    event.respondWith((async () => {
      const grant = exchanges.get(event.clientId);
      const names = ['content-type','x-firebase-client'];
      if(!grant || grant.used || grant.expires < Date.now() || url.href !== grant.endpoint || request.method !== 'POST' || request.headers.get('content-type') !== 'application/json' || ![...request.headers.keys()].every(k => names.includes(k) || browserHeader(k))) return Response.error();
      let body; try { body = appCheckBody(await request.clone().text(),grant.config); } catch { return Response.error(); }
      if(!body) return Response.error();
      grant.used = true;
      if(!await permitTransport('appcheck',grant.requestId))return Response.error();
      try {
        const headers = new Headers(); for(const key of names) if(request.headers.has(key)) headers.set(key,request.headers.get(key));
        return await fetch(new Request(request,{body,headers,credentials:'omit',referrerPolicy:'no-referrer'}),{redirect:'error'});
      } catch { return Response.error(); }
      // No exchange body, URL, headers or token enters an audit event.
    })()); return;
  }
  if(request.method === 'GET' && ['https://www.google.com','https://www.gstatic.com'].includes(url.origin) && url.pathname.startsWith('/recaptcha/') && exchanges.get(event.clientId)?.config.provider === 'recaptcha' && exchanges.get(event.clientId).expires >= Date.now()) return;
  event.respondWith(Response.error());
});
