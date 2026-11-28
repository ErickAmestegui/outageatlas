import {BUILD,CATALOG,OUTCOMES} from './core.mjs';
import {verifyController} from './ai.mjs';
import {decisionImpact,authenticUtilityContrast} from './decision-impact.mjs';
import {lifecycleSteps,runtimeBannerText} from './runtime-golden.mjs';
import {RUNTIME_MODE} from './execution-gate.mjs';
const $=id=>document.getElementById(id),e=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x;};
const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const motions=new WeakMap();
function animate(node,keyframes,duration=220){motions.get(node)?.cancel();if(reduce()||!node.animate)return;const a=node.animate(keyframes,{duration,easing:'cubic-bezier(.2,0,0,1)'});motions.set(node,a);a.finished.catch(()=>{});}
// Shell-only preparation. No import of Firebase CDN and no native model access.
export async function prepareShell(service=navigator.serviceWorker){
 if(!service)throw Error('WORKER');const r=await service.register('./sw.js',{type:'module',updateViaCache:'none'});await r.update();
 const end=Date.now()+12000;while(Date.now()<end){if(r.waiting)r.waiting.postMessage({type:'activate'});if(service.controller){try{return await verifyController(service);}catch{}}
 await new Promise(ok=>setTimeout(ok,100));}throw Error('WORKER');
}
export function renderImpact(episode){const box=$('impact-content');if(!box)return;box.replaceChildren();const includeRules=$('view-mode').value!=='manual',data=decisionImpact(episode,{includeRules});
 if(!data){box.append(e('h3','A correction makes the difference visible.'),e('p','When a confirmed report changes, inspect its preserved version, linked choices and the current next check.','quiet'));return;}
 const label=o=>OUTCOMES[o.family][o.outcome]+(o.httpStatus?' '+o.httpStatus:'');
 const scope=e('p',includeRules?'Rules and manual choices · revision '+data.revision:'Manual comparison · rule-selected guidance is hidden','origin-tag');
 const flow=e('ol',undefined,'impact-flow');
 const before=e('li'),after=e('li');before.append(e('span','Preserved · v'+data.previous.version,'quiet'),e('h3',label(data.previous)),e('p',data.previous.source,'quiet'));after.append(e('span','Corrected · v'+data.correction.version,'quiet'),e('h3',label(data.correction)),e('p',data.correction.source,'quiet'));flow.append(before,after);
 const fields=e('details'),summary=e('summary',data.changes.length+' changed fields');fields.append(summary);
 const list=e('dl',undefined,'changed-fields');for(const x of data.changes){list.append(e('dt',x.label),e('dd',x.before+' → '+x.after));}fields.append(list);
 const decisions=e('section',undefined,'impact-decisions');decisions.append(e('h3','Choices with this observation in their recorded context'),e('p','These are context links, not causal claims. Every choice from an older revision is obsolete, including choices not shown in this filtered list.','quiet'));
 const toggle=e('label',undefined,'check'),check=e('input');check.type='checkbox';check.checked=true;toggle.append(check,document.createTextNode('Show only choices linked to this correction'));const ul=e('ul');
 function draw(){ul.replaceChildren();const ds=check.checked?data.affected:[...data.affected,...data.otherStale];for(const d of ds){const li=e('li');li.append(e('span','Obsolete · '+(d.origin==='rules'?'Rules':'Manual')+' · r'+d.revision,'badge warning'),e('strong',CATALOG.find(x=>x.id===d.catalogId)?.title??d.catalogId));const link=e('a','Inspect recorded context');link.href='#decision-trail-'+episode.decisions.indexOf(d);li.append(link);ul.append(li);}if(!ds.length)ul.append(e('li','No visible choice references this correction. Earlier revisions still cannot authorize a current action.'));}
 check.addEventListener('change',draw);draw();decisions.append(toggle,ul);
 box.append(scope,flow,fields,decisions);
 if(data.next){const current=e('section',undefined,'impact-next');current.append(e('span','Current check · derived by rules','origin-tag'),e('h3',CATALOG.find(x=>x.id===data.next.catalogId)?.title??data.next.catalogId),e('p',data.next.reason),e('p','This explains the current procedure; a root cause remains unresolved.','quiet'));const link=e('a','Review current check');link.href='#decision-title';current.append(link);box.append(current);}else box.append(e('p','Open the manual to choose a check independently. No rule-selected procedure is disclosed.','quiet'));
 const original=e('a','Inspect preserved evidence');original.href='#trail-'+data.previous.id+'-v'+data.previous.version;box.append(original);box.dataset.revision=String(data.revision);
}
export function showObservedPhase(d){const event=d.events?.at(-1);if(!event)return;const labels={availability:'Checking model availability',session_create:'Creating local session',preflight:'Checking complete context budget',sdk_dispatch:'Request dispatched to Firebase',sdk_session_generation:'Local operation pending',underlying_settled:'Underlying operation settled',abort_requested:'Cancellation requested',validation:'Validating response',persist:'Persisting receipt',reconcile:'Reconciling durable outcome',app_terminal:'Application terminal recorded'};const node=$('processing-phase');if(node)node.textContent=(event.phase==='abort_requested'&&event.status==='cleanup'?'Request resources released':labels[event.phase]??event.phase)+' · '+event.status+' · '+Math.round(event.ms)+' ms since request creation';}
export function renderLifecycleRail(receipt,{animateSteps=true}={}){const rail=$('lifecycle-rail');if(!rail)return;rail.replaceChildren();const steps=lifecycleSteps(receipt);if(!steps.length){rail.append(e('p','No lifecycle events on record.','quiet'));return;}
 const wrap=e('ol',undefined,'lifecycle-steps');let idx=0;for(const s of steps){const li=e('li',undefined,'lifecycle-step');li.dataset.state=s.state;li.append(e('span',s.state,'badge'),e('time',s.at.slice(11,19)+' UTC','quiet'));wrap.append(li);if(animateSteps&&!reduce())setTimeout(()=>animate(li,[{opacity:0,transform:'translateX(-6px)'},{opacity:1,transform:'translateX(0)'}],160),idx++*45);}rail.append(wrap);}
export function renderBenchmarkReview(terminal){
 const box=$('historical-content'),panel=$('historical-evidence');if(!box||!panel)return;
 const manual=$('view-mode').value==='manual';panel.hidden=manual;box.replaceChildren();$('lifecycle-rail').replaceChildren();
 if(manual||!terminal)return;
 const r=terminal.receipt;box.dataset.state='historical';box.dataset.origin=r.origin;
 box.append(e('p','Historical CI01-A · separate DNS development trial','origin-tag'),e('h3','Stored on-device acceptance · not a current recommendation'),e('p',r.build+' · '+r.at+' · Chrome '+terminal.chrome),e('p','Procedure '+r.catalogId+' · request '+r.requestId+' · '+terminal.elapsedMs/1000+'s total. '+terminal.utility+'. Usefulness remains under review.'),e('p','The receipt was accepted and stored by CI01-A. This build has not performed an inference. Opening this panel does not replay generation.','quiet'));
 renderLifecycleRail(r,{animateSteps:false});
}
export function renderUtilityContrast(){const box=$('impact-content-extra');if(!box)return;box.replaceChildren();if($('view-mode').value==='manual')return;const c=authenticUtilityContrast();box.replaceChildren(
 e('h3','Rules vs authentic CI01-A catalog (DNS timeout fixture)'),
 e('p',c.disclaimer.replace('Recorded benchmark','Historical development trial'),'quiet'),
 e('dl',undefined,'utility-contrast'),
 ...( [ ['Rules suggestion',c.rulesTitle+' · '+c.rulesCatalogId], ['Authentic model output',c.modelTitle+' · '+c.modelCatalogId], ['Utility band',c.utility], ['Matches prompt example first check',c.agreesWithPromptExample?'Yes':'No'] ].flatMap(([k,v])=>[e('dt',k),e('dd',String(v))]) ));
 animate(box,[{opacity:.75},{opacity:1}],200);}
export function setRuntimeBanner(){const n=$('runtime-mode-banner');if(n)n.textContent=runtimeBannerText();}
export function initPresentation(){
 $('continue-source').addEventListener('click',()=>{$('source-fields').open=true;$('source').focus();});
 $('observation-form').addEventListener('invalid',event=>{const detail=event.target.closest('details');if(detail)detail.open=true;},true);
 const media=matchMedia('(prefers-color-scheme: dark)'),motion=matchMedia('(prefers-reduced-motion: reduce)'),select=$('theme');let chosen='system';try{chosen=localStorage.getItem('oa-p05-theme')??'system';}catch{}if(!['system','light','dark'].includes(chosen))chosen='system';select.value=chosen;
 const apply=()=>{document.documentElement.dataset.theme=select.value==='system'?(media.matches?'dark':'light'):select.value;};apply(); select.addEventListener('change',()=>{apply();try{localStorage.setItem('oa-p05-theme',select.value);}catch{}});media.addEventListener('change',()=>{if(select.value==='system')apply();});motion.addEventListener('change',()=>{if(motion.matches)for(const a of document.getAnimations())a.cancel();});
 try{$('onboarding').hidden=localStorage.getItem('oa-p05-guide')==='dismissed';}catch{}
 $('guide-dismiss').addEventListener('click',()=>{$('onboarding').hidden=true;try{localStorage.setItem('oa-p05-guide','dismissed');}catch{}$('help').focus();});
 setRuntimeBanner();$('help').addEventListener('click',()=>{$('onboarding').hidden=false;$('guide-title').tabIndex=-1;$('guide-title').focus();$('onboarding').scrollIntoView({block:'nearest'});});$('guide-example').addEventListener('click',()=>{$('example-service').click();$('capture-drawer').open=true;$('capture-title').scrollIntoView({block:'start'});$('target').focus();});
 const observer=new MutationObserver(mutations=>{for(const m of mutations){if(m.type==='childList'&&m.addedNodes.length&&['evidence-list','impact-content','correction-summary'].includes(m.target.id)){animate(m.target,[{opacity:.5,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],280);}}});for(const id of ['evidence-list','impact-content','correction-summary'])observer.observe($(id),{childList:true});
 document.addEventListener('click',ev=>{const link=ev.target.closest('a[href^="#"]');if(link){const n=document.querySelector(link.hash);if(n)animate(n,[{opacity:.65},{opacity:1}]);}});
 const connection=()=>{document.body.dataset.connection=navigator.onLine?'online':'offline';animate($('connection-state'),[{opacity:.6},{opacity:1}],180);};window.addEventListener('online',connection);window.addEventListener('offline',connection);connection();
}
