// Presentation only. Delegates every durable action to the existing P05 application.
export const EXPERIENCE_VERSION = 'oa-p05-product-experience/1';
export const DEMO_PREFIX = 'Synthetic · Probe report review';
export function nextUserAction(state) {
  if (!state.ready) return {kind:'waiting',label:'Opening your local workspace',target:null};
  if (state.editing) return {kind:'correction',label:'Review the correction before saving',target:'review-observation'};
  if (state.observations===0) return {kind:'capture',label:'Add your first report',target:'capture-title'};
  if (state.corrected) return {kind:'impact',label:'Inspect what changed',target:'decision-impact'};
  return {kind:'review',label:state.manual?'Choose a check in the manual':'Review the next safe check',target:state.manual?'manual':'decision-title'};
}
export function guidedStage(state,{active=false,title='',loaded=false}={}) {
  if (!active) return 'idle';
  if (state.title!==title) return 'create';
  if (!state.ready) return 'waiting';
  if (state.editing) return 'compare';
  if (state.corrected&&state.revision>=2) return 'impact';
  if (state.observations>0) return 'correct';
  return loaded?'confirm':'load';
}
export function capabilityText({offline=false,shellPrepared=false}={}) {
  if (offline) return shellPrepared?'Browser reports offline · saved evidence and the prepared manual remain local':'Browser reports offline · this page is open; reopening has not been prepared';
  return shellPrepared?'Application prepared for local reopening':'Prepare this application once for local reopening';
}
export function readVisibleState(doc) {
  const text=id=>doc.getElementById(id)?.textContent?.trim()??'';
  const count=id=>Number.parseInt(text(id),10)||0;
  return {title:text('case-title'),revision:Number.parseInt(text('revision').replace(/\D/g,''),10)||0,
    observations:count('stat-observations'),versions:count('stat-versions'),
    ready:!!doc.getElementById('new-episode')&&!doc.getElementById('new-episode').disabled,
    editing:!!doc.getElementById('cancel-edit')&&!doc.getElementById('cancel-edit').hidden,
    corrected:!!doc.getElementById('correction-summary')&&!doc.getElementById('correction-summary').hidden,
    manual:doc.getElementById('view-mode')?.value==='manual',
    shellPrepared:/prepared|cached/i.test(text('offline-capability'))&&!/not prepared/i.test(text('offline-capability')),
    offline:doc.defaultView?.navigator?.onLine===false};
}
function node(doc,tag,text,className) { const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;if(className)n.className=className;return n; }
export function mountProductExperience({document:doc=globalThis.document,semanticTarget=null}={}) {
  if (!doc?.getElementById('workspace')||!doc.getElementById('case-title')||!doc.getElementById('new-episode')) return {mounted:false,reason:'HOST_NOT_READY'};
  if (doc.getElementById('product-experience')) return {mounted:false,reason:'ALREADY_MOUNTED'};
  const win=doc.defaultView,$=id=>doc.getElementById(id),controller=new win.AbortController(),signal=controller.signal;
  let tour={active:false,title:'',loaded:false,previousMode:'manual'},lastTour='',lastState='',tourNumber=0;
  const motion=(n,dx=5)=>{if(win.matchMedia('(prefers-reduced-motion: reduce)').matches||!n.animate)return;const a=n.animate([{opacity:.65,transform:'translateY('+dx+'px)'},{opacity:1,transform:'translateY(0)'}],{duration:200,easing:'cubic-bezier(.2,0,0,1)'});a.finished?.catch(()=>{});};
  const button=(label,id,fn,primary=false)=>{const b=node(doc,'button',label,primary?'primary':'');b.type='button';if(id)b.id=id;b.addEventListener('click',fn,{signal});return b;};
  function go(id){const n=$(id);if(!n)return false;win.dispatchEvent(new win.CustomEvent('oa:navigate',{detail:id}));const detail=n.closest('details');if(detail)detail.open=true;if(n.matches('h1,h2,h3,section,article'))n.tabIndex=-1;n.focus({preventScroll:true});n.scrollIntoView({block:'nearest',behavior:win.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});return true;}
  function delegate(id){const n=$(id);if(!n||n.disabled)return false;n.click();return true;}
  const root=node(doc,'section',undefined,'p05-product-experience');root.id='product-experience';root.setAttribute('aria-labelledby','product-value');
  const intro=node(doc,'div',undefined,'p05-product-intro');intro.append(node(doc,'h2','Keep the evidence. Make the next decision accountable.'));intro.firstChild.id='product-value';
  intro.append(node(doc,'p','Bring technical reports together, inspect what disagrees, and see which earlier choices a correction leaves behind.'));
  const start=node(doc,'div',undefined,'p05-product-actions');
  const create=button('New incident','product-new',()=>{endTour(false);delegate('new-episode');},true);
  const add=button('Add a report','product-add',()=>{if($('capture-drawer'))$('capture-drawer').open=true;go('capture-title');});
  const explore=button('Explore a sample incident','product-explore',startTour);
  start.append(create,add,explore);intro.append(start);
  const board=node(doc,'div',undefined,'p05-workboard');
  const current=node(doc,'div',undefined,'p05-current-case'),currentLabel=node(doc,'p','Your next step','p05-muted'),nextHeading=node(doc,'h3'),nextDetail=node(doc,'p',undefined,'p05-muted');
  const next=button('Add your first report','product-next',()=>{const action=nextUserAction(readVisibleState(doc));if(action.target==='review-observation')reviewDraft();else{if(action.target==='capture-title'&&$('capture-drawer'))$('capture-drawer').open=true;go(action.target);}},true);
  current.append(currentLabel,nextHeading,nextDetail,next);
  const saved=node(doc,'div',undefined,'p05-saved-cases'),savedTitle=node(doc,'h3','Saved incidents'),savedList=node(doc,'ul');savedList.id='product-saved-list';savedList.setAttribute('aria-label','Open a saved incident');
  saved.append(savedTitle,savedList);
  const tools=node(doc,'div',undefined,'p05-work-tools');
  tools.append(button('Export incident','product-export',()=>delegate('export')),button('Prepare offline workspace','product-prepare',()=>{const p=$('preparation');if(p)p.open=true;delegate('prepare-runtime');}),button('Decision impact','product-impact',()=>go('decision-impact')),button('Open assistance','product-assistance',()=>{delegate('open-assistance');go(semanticTarget&&$(semanticTarget)?semanticTarget:'runtime-title');}));
  const modes=node(doc,'p','Manual and rules work without model execution. Assistance does not change saved evidence.','p05-muted');
  const capability=node(doc,'p',undefined,'p05-capability');capability.id='product-capability';capability.setAttribute('role','status');
  board.append(current,saved);root.append(intro,board,tools,modes,capability);
  const guide=node(doc,'section',undefined,'p05-guided-incident');guide.id='product-guided-incident';guide.hidden=true;guide.setAttribute('aria-labelledby','product-guide-title');root.append(guide);
  const anchor=doc.querySelector('.casebar');if(anchor)anchor.after(root);else $('workspace').prepend(root);
  doc.body.classList.add('p05-experience-active');
  function setField(id,value){const n=$(id);n.value=value;n.dispatchEvent(new win.Event('input',{bubbles:true}));n.dispatchEvent(new win.Event('change',{bubbles:true}));}
  function startTour(){if(!$('new-episode')||$('new-episode').disabled)return;tour={active:true,title:DEMO_PREFIX+' '+win.crypto.randomUUID().slice(0,6),loaded:false,previousMode:$('view-mode').value};lastTour='';renderTour(readVisibleState(doc));go('product-guide-title');}
  function endTour(restore=true){if(restore&&tour.active&&$('view-mode')&&$('view-mode').value!==tour.previousMode){$('view-mode').value=tour.previousMode;$('view-mode').dispatchEvent(new win.Event('change',{bubbles:true}));}tour.active=false;lastTour='';guide.hidden=true;}
  function createSample(){if(!delegate('new-episode'))return;$('episode-title').value=tour.title;go('episode-title');}
  function loadSample(){if(!delegate('example-service'))return;if($('view-mode').value!=='rules'){$('view-mode').value='rules';$('view-mode').dispatchEvent(new win.Event('change',{bubbles:true}));}tour.loaded=true;$('source-fields').open=true;renderTour(readVisibleState(doc));go('authorized');}
  function reviewDraft(){if(!$('authorized').checked){$('source-fields').open=true;go('authorized');return;}delegate('review-observation');}
  function correctSample(){const s=readVisibleState(doc);if(s.title!==tour.title||s.observations!==1)return;const edit=$('evidence-list')?.querySelector('button');if(!edit)return;edit.click();if($('cancel-edit').hidden)return;setField('outcome','tool_error');setField('source','Synthetic correction from the probe operator');setField('note','Synthetic correction: the monitoring tool failed before receiving a response. The earlier 503 was generated by the tool, so the destination result remains unknown.');setField('hypothesis','');$('source-fields').open=true;renderTour(readVisibleState(doc));go('authorized');}
  function renderTour(state){const stage=guidedStage(state,tour),key=stage+'|'+tour.title;if(key===lastTour)return;lastTour=key;guide.hidden=stage==='idle';if(guide.hidden)return;guide.replaceChildren();guide.dataset.stage=stage;
    const head=node(doc,'div',undefined,'p05-guide-heading'),title=node(doc,'h3');title.id='product-guide-title';title.tabIndex=-1;const exit=button('Leave guide','product-guide-exit',()=>{endTour();explore.focus();});head.append(title,exit);
    const scope=node(doc,'p','Synthetic incident · deterministic rules · no AI inference','p05-guide-scope'),body=node(doc,'p'),actions=node(doc,'div',undefined,'p05-product-actions');
    const stages={
      create:['Explore the consequence of a correction','Create a separate example incident. Your existing investigations stay saved. This guide never runs a model.',()=>actions.append(button('Create the sample incident','product-guide-create',createSample,true))],
      waiting:['Waiting for the local save','The guide follows the application’s actual saved revision. It cannot advance or confirm evidence on your behalf.',()=>{}],
      load:['Begin with an HTTP 503 report','Load a clearly labelled report with its source and observation time. It remains an unrecorded draft until you review and confirm it.',()=>actions.append(button('Load sample report','product-guide-load',loadSample,true))],
      confirm:['Review the source before saving','Review the report and its time, acknowledge your recording authority, then confirm it in the existing observation dialog.',()=>actions.append(button('Review sample report','product-guide-review',reviewDraft,true))],
      correct:['A report can be corrected without rewriting the past','The sample operator now explains that the tool generated the status before receiving a destination response. Review this proposed correction; the destination remains unknown.',()=>actions.append(button('Prepare the correction','product-guide-correct',correctSample,true),button('Inspect the original report','product-guide-original',()=>go('evidence-title')))],
      compare:['Compare before you commit','Check the original report against the draft. Your explicit confirmation records a new version; nothing in this guide confirms the correction for you.',()=>actions.append(button('Review the correction','product-guide-compare',reviewDraft,true))],
      impact:['The evidence changed. Earlier authority did not survive.','Inspect the preserved report, obsolete rule-linked choice and new supported check. The change is traced to recorded evidence; it does not establish a root cause.',()=>actions.append(button('Inspect Decision Impact','product-guide-impact',()=>{go('decision-impact');},true),button('Open the original source trail','product-guide-trail',()=>{if($('history'))$('history').open=true;go('history');}))]
    };
    const [heading,description,build]=stages[stage]??stages.waiting;title.textContent=heading;body.textContent=description;build();guide.append(head,scope,body,actions);motion(guide);
  }
  function update(){const s=readVisibleState(doc),action=nextUserAction(s),key=JSON.stringify(s);if(key!==lastState){lastState=key;nextHeading.textContent=s.ready?(s.observations?'Evidence stays editable':'Start from a report'):'Opening local storage';nextDetail.textContent=s.observations?s.observations+' current report'+(s.observations===1?'':'s')+', '+s.versions+' preserved version'+(s.versions===1?'':'s')+'. Root cause unresolved.':'Record a result with its source and time. A report is evidence about a measurement, not proof of its cause.';next.textContent=action.label;next.disabled=!s.ready;create.disabled=!s.ready;add.disabled=!s.ready;explore.disabled=!s.ready;$('product-export').disabled=!!$('export')?.disabled;capability.textContent=capabilityText(s);root.dataset.manual=String(s.manual);}
    const picker=$('episode-picker'),options=picker?[...picker.options]:[],signature=JSON.stringify(options.map(o=>[o.value,o.textContent,o.selected]));if(savedList.dataset.signature!==signature){savedList.dataset.signature=signature;savedList.replaceChildren();for(const option of options.filter(o=>o.value)){const li=node(doc,'li'),b=button(option.textContent,'',()=>{if(picker.disabled)return;picker.value=option.value;picker.dispatchEvent(new win.Event('change',{bubbles:true}));});if(option.selected)b.setAttribute('aria-current','true');b.disabled=picker.disabled;li.append(b);savedList.append(li);}if(!savedList.children.length)savedList.append(node(doc,'li','Your saved incidents will appear here.','p05-muted'));}for(const b of savedList.querySelectorAll('button'))b.disabled=!!picker?.disabled;
    renderTour(s);
  }
  const observer=new win.MutationObserver(()=>queueMicrotask(update));for(const id of ['case-title','revision','stat-observations','stat-versions','episode-picker','cancel-edit','correction-summary','capture-fields','offline-capability','new-episode','export']){const n=$(id);if(n)observer.observe(n,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','hidden']});}
  doc.addEventListener('change',event=>{if(event.target===$('view-mode')&&event.target.value==='manual'&&tour.active&&tour.loaded)endTour(false);update();},{signal});win.addEventListener('online',update,{signal});win.addEventListener('offline',update,{signal});
  $('help')?.addEventListener('click',()=>{root.scrollIntoView({block:'start'});$('product-value').tabIndex=-1;$('product-value').focus();},{signal});
  update();
  return {mounted:true,version:EXPERIENCE_VERSION,refresh:update,destroy(){endTour();observer.disconnect();controller.abort();root.remove();doc.body.classList.remove('p05-experience-active');}};
}
// Presentation routing and visualization only. No data writes, inference or cloud APIs.
export function mountAtlasDesign(doc=globalThis.document){
  if(!doc?.getElementById('product-experience')||doc.body.dataset.atlasDesign)return;
  doc.body.dataset.atlasDesign='workingp05design-20261127';
  const win=doc.defaultView,$=id=>doc.getElementById(id),el=(tag,text,cls)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
  const svg=(paths,cls='')=>{const n=doc.createElementNS('http://www.w3.org/2000/svg','svg');n.setAttribute('viewBox','0 0 24 24');n.setAttribute('aria-hidden','true');if(cls)n.setAttribute('class',cls);for(const d of paths){const p=doc.createElementNS(n.namespaceURI,'path');p.setAttribute('d',d);n.append(p);}return n;};
  const glyph={overview:['M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'],evidence:['M5 4v16M5 7h14M5 17h14M10 12h9'],impact:['M4 6h5l6 12h5M4 18h5l6-12h5M17 3l3 3-3 3M17 15l3 3-3 3'],manual:['M12 5v15M12 5C9 3 5 3 2 4v15c3-1 7-1 10 1 3-2 7-2 10-1V4c-3-1-7-1-10 1'],assistance:['M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z']};
  const logo=svg(['M4 20 12 3l8 17M7 14h10M12 14v6M4 20h4M16 20h4'],'oa-logo');logo.setAttribute('viewBox','0 0 24 24');logo.setAttribute('fill','none');logo.setAttribute('stroke','currentColor');logo.setAttribute('stroke-width','1.8');logo.setAttribute('stroke-linecap','round');logo.setAttribute('stroke-linejoin','round');
  const rail=doc.querySelector('.product-rail'),brand=rail.querySelector('.rail-brand');brand.replaceChildren(logo);const word=el('strong','OutageAtlas');word.append(el('small','Incident workspace'));brand.append(word);brand.href='#product-experience';
  const nav=rail.querySelector('nav');nav.replaceChildren();const navMap=[['overview','Overview','product-experience'],['evidence','Evidence','evidence-title'],['impact','Decision Impact','decision-impact'],['manual','Field manual','manual'],['assistance','AI & privacy','runtime-title']];
  for(const[key,title,id]of navMap){const a=el('a',undefined,'oa-nav');a.href='#'+id;a.dataset.view=key;a.append(svg(glyph[key]),doc.createTextNode(title));nav.append(a);}const railLabel=el('p','Workspace','oa-rail-section');nav.before(railLabel);
  const note=rail.querySelector('.rail-note');note.querySelector('strong').textContent='Private by default';note.querySelector('p').textContent='Reports stay on this device. Nothing is uploaded when your connection returns.';note.querySelector('a').textContent='Offline & privacy';note.querySelector('a').href='#preparation';
  const bottom=el('div',undefined,'oa-rail-bottom');bottom.append(el('span','OA','oa-avatar'),el('span','Your local workspace'));rail.append(bottom);
  const crumb=doc.querySelector('.workspace-breadcrumb');crumb.replaceChildren(el('span','Workspace'),el('span','/'),el('strong','Overview'));const currentCrumb=crumb.lastChild;
  const local=el('span','On this device','oa-local-pill');doc.querySelector('.top-tools').before(local);
  const root=$('product-experience'),intro=root.querySelector('.p05-product-intro'),actions=intro.querySelector('.p05-product-actions');
  const top=el('div',undefined,'oa-overview-top'),welcome=el('div');welcome.append(el('h1','Your incident workspace'),el('p','Clear evidence. A better next decision.'));const topActions=el('div',undefined,'p05-product-actions');topActions.append($('product-new'));top.append(welcome,topActions);
  const kicker=el('div',undefined,'oa-hero-kicker');kicker.append(svg(glyph.impact),doc.createTextNode('From evidence to action'));intro.prepend(kicker);
  // Preserve the product-value id and all delegated workflow controls.
  $('product-value').textContent='Make sense of an outage. Keep every decision traceable.';
  intro.querySelector(':scope > p').textContent='Bring reports together, understand what disagrees, and see how a corrected source changes your next technical check.';
  $('product-add').textContent='Add a report';$('product-explore').textContent='Explore a sample incident';
  const privacy=el('div',undefined,'oa-hero-note');privacy.append(svg(['M12 3 4 6v5c0 5 8 10 8 10s8-5 8-10V6zM9 12l2 2 4-4']),doc.createTextNode('Local first. Your evidence stays yours.'));intro.append(privacy);
  function specimen(){const s=el('div',undefined,'oa-specimen'),head=el('div',undefined,'oa-specimen-head');head.append(el('strong','Decision Impact, in practice'),el('span','Synthetic preview','oa-sample-tag'));s.append(head);const flow=el('ol',undefined,'oa-signal-path');const data=[['Reported evidence','“The service returned HTTP 503.”','A report from the monitoring tool.'],['Source correction','The tool failed before a response.','The destination result is still unknown.'],['A different next check','Validate the tool before the service.','A correction changes the basis for a choice.']];for(const[row,index]of data.map((x,i)=>[x,i])){const li=el('li'),point=el('span',String(index+1),'oa-path-point'),content=el('div',undefined,'oa-path-content'+(index===2?' oa-changed':''));content.append(el('span',row[0]),el('strong',row[1]),el('p',row[2]));li.append(point,content);flow.append(li);}s.append(flow,el('p','Illustration using deterministic rules. No AI analysis has run. Try the sample to review and confirm each change.','oa-specimen-foot'));return s;}
  const hero=el('div',undefined,'oa-hero');hero.append(intro,specimen());root.prepend(top,hero);
  // Keep the guided controls visible across the real application's views.
  const guide=$('product-guided-incident');root.after(guide);const tools=root.querySelector('.p05-work-tools');guide.after(tools);
  const desk=doc.querySelector('.desk'),casebar=doc.querySelector('.casebar'),viewrow=doc.querySelector('.view-row'),summary=$('work-summary');
  const connectivity=el('details',undefined,'oa-connectivity-details');connectivity.append(el('summary','Local storage & connection details'));const foot=doc.querySelector('main>footer');foot.before(connectivity);for(const id of ['offline-capability','connection-state'])if($(id))connectivity.append($(id));
  const runtime=$('runtime-title').closest('section'),advanced=el('details',undefined,'oa-advanced-tools');advanced.append(el('summary','Advanced · preparation, history & diagnostics'));runtime.append(advanced);for(const id of ['runtime-mode-banner','runtime-status','preparation','historical-evidence','operator-checklist','runtime-receipts-panel'])if($(id))advanced.append($(id));
  const impact=$('decision-impact'),head=impact.querySelector('.panel-head'),impactHeading=el('div',undefined,'oa-impact-heading');impactHeading.append(svg(glyph.impact,'oa-impact-emblem'),$('impact-title'));head.prepend(impactHeading);
  const timeline=el('nav',undefined,'oa-timeline-controls');timeline.setAttribute('aria-label','Evidence timeline view');const current=el('button','Current reports'),history=el('button','Version history');current.type=history.type='button';current.setAttribute('aria-pressed','true');history.setAttribute('aria-pressed','false');timeline.append(current,history);$('evidence-title').closest('.panel-head').after(timeline);timeline.style; // no inline styles required by CSP
  const primaryNodes=[casebar,viewrow,summary],panels=[...desk.children],titles={overview:'Overview',evidence:'Evidence',impact:'Decision Impact',manual:'Field manual',assistance:'AI & privacy'};let view='';
  const panelView=n=>n.classList.contains('capture')||n.classList.contains('ledger')||n.classList.contains('decision')?'evidence':n.id==='decision-impact'?'impact':n.id==='manual'?'manual':'assistance';
  function motion(n){if(win.matchMedia('(prefers-reduced-motion: reduce)').matches||!n?.animate)return;const a=n.animate([{opacity:.55,transform:'translateY(6px)'},{opacity:1,transform:'translateY(0)'}],{duration:210,easing:'cubic-bezier(.2,0,0,1)'});a.finished.catch(()=>{});}
  function route(next,{scroll=false}={}){if(!titles[next])return;const changed=view!==next;view=next;doc.body.dataset.atlasView=next;root.classList.toggle('oa-view-hidden',next!=='overview');for(const n of primaryNodes)n?.classList.toggle('oa-view-hidden',next==='overview');desk.classList.toggle('oa-view-hidden',next==='overview');for(const n of panels)n.classList.toggle('oa-view-hidden',panelView(n)!==next);for(const a of nav.querySelectorAll('a')){if(a.dataset.view===next)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');}currentCrumb.textContent=titles[next];if(changed){motion(next==='overview'?root:panels.find(n=>panelView(n)===next));if(scroll)win.scrollTo({top:0,behavior:'instant'});}}
  function routeTarget(id){const n=$(id);if(!n)return;let next=null;if(['workspace','product-experience','product-value'].includes(id))next='overview';else if(id.startsWith('product-guide'))return;else if(id==='history'||n.closest('.capture,.ledger,.decision')||['capture-title','authorized','source','target','review-observation'].includes(id))next='evidence';else if(n.closest('#decision-impact'))next='impact';else if(n.closest('#manual'))next='manual';else if(n.closest('.runtime'))next='assistance';if(next)route(next);for(let parent=n.parentElement;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true;const item=n.closest('.evidence-item');if(item){for(const x of doc.querySelectorAll('.evidence-item'))x.dataset.selected=String(x===item);}return n;}
  win.addEventListener('oa:navigate',e=>routeTarget(e.detail));
  doc.addEventListener('click',e=>{const a=e.target.closest('a[href^="#"]');if(!a)return;const id=decodeURIComponent(a.hash.slice(1));if(!$(id))return;routeTarget(id);if(a.closest('.product-rail')){e.preventDefault();route(a.dataset.view??(id==='preparation'?'assistance':'overview'),{scroll:true});const target=id==='evidence-title'?casebar:$(id);if(target){target.tabIndex=-1;target.focus({preventScroll:true});}}},true);
  current.onclick=()=>{current.setAttribute('aria-pressed','true');history.setAttribute('aria-pressed','false');$('history').open=false;$('evidence-title').tabIndex=-1;$('evidence-title').focus({preventScroll:true});motion($('evidence-list'));};
  history.onclick=()=>{current.setAttribute('aria-pressed','false');history.setAttribute('aria-pressed','true');$('history').open=true;$('history').scrollIntoView({block:'nearest',behavior:win.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});$('history').querySelector('summary').focus({preventScroll:true});};
  $('new-form').addEventListener('submit',()=>route('evidence'));
  $('episode-picker').addEventListener('change',()=>route('evidence'));
  $('product-saved-list').addEventListener('click',e=>{if(e.target.closest('button'))route('evidence',{scroll:true});});
  // Source/time stay visible. UUIDs and recording diagnostics are advanced details.
  function refineEvidence(){for(const item of $('evidence-list').children){if(item.dataset.atlasCard)continue;item.dataset.atlasCard='true';const meta=item.querySelector('.evidence-meta');if(meta){const text=meta.textContent,observed=text.split('\n')[0];const t=el('span',observed,'oa-observed-time');const d=el('details',undefined,'oa-evidence-details');d.append(el('summary','Recording details'),meta);item.querySelector('p')?.after(t);item.append(d);}}}
  function refineImpact(){const box=$('impact-content');if(!box.children.length||box.querySelector('.impact-flow')||box.querySelector('.oa-impact-empty'))return;const h=box.querySelector('h3'),p=box.querySelector('p');if(!h||!p)return;const wrap=el('div',undefined,'oa-impact-empty'),copy=el('div');copy.append(h,p);const b=el('button','Explore the synthetic example','primary');b.type='button';b.onclick=()=>{$('product-explore').click();route('overview');guide.scrollIntoView({block:'nearest'});};copy.append(b);wrap.append(copy,specimen());box.append(wrap);}
  let queued=false;const observer=new win.MutationObserver(()=>{if(queued)return;queued=true;queueMicrotask(()=>{queued=false;refineEvidence();refineImpact();const stage=guide.dataset.stage;if(guide.dataset.atlasStage!==stage){guide.dataset.atlasStage=stage;if(!guide.hidden){const progress=el('div',undefined,'oa-guide-progress'),steps=['create','load','confirm','correct','compare','impact'],at=steps.indexOf(stage);progress.setAttribute('aria-label','Sample step '+(at+1)+' of 6');for(let i=0;i<6;i++){const s=el('span');s.dataset.complete=String(i<=at);progress.append(s);}guide.prepend(progress);}}});});
  for(const n of[$('evidence-list'),$('impact-content'),guide])observer.observe(n,{childList:true,subtree:true});
  refineEvidence();refineImpact();route('overview');if(win.location.hash)routeTarget(win.location.hash.slice(1));
  win.addEventListener('hashchange',()=>routeTarget(win.location.hash.slice(1)));
  doc.title='OutageAtlas · Incident workspace';doc.documentElement.dataset.design='workingp05design-20261127';
  return{navigate:route,destroy(){observer.disconnect();}};
}
