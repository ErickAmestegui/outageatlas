import { BUILD, CATALOG, CATALOG_VERSION, OUTCOMES, MAX_BYTES, createEpisode, currentObservations, normalizeInput, recordObservation, deriveSuggestion, availability, selectManual, searchCatalog, exportEpisode, importEpisode } from './core.mjs';
import { observationChanges } from './review-delta.mjs';
import { openStore } from './store.mjs';
import { createAdapter, openAudit, verifyController, prepareRuntime, identityMatches, exportReceipt, openDiagnostics } from './ai.mjs';
import { RUNTIME_BUILD, SCENARIOS, cloudBody, REQUIRED, UI_VERSION, FILTER_VERSION, loopbackOrigin } from './transport-policy.mjs';

import {REAL_INFERENCE_ENABLED,RUNTIME_MODE} from './execution-gate.mjs';
import {prepareShell,initPresentation,renderImpact,showObservedPhase,renderBenchmarkReview,renderUtilityContrast} from './presentation.mjs';
import {fetchGoldenTerminal} from './runtime-golden.mjs';
const UI_REVIEW_ONLY = !REAL_INFERENCE_ENABLED;
const $ = id => document.getElementById(id);
// Scope guard: this copy has no AI authorization. Capture phase blocks original handlers.
const DISABLED_AI_ACTIONS=['prepare-model','private-review','send-cloud','start-closure'];
for(const id of DISABLED_AI_ACTIONS) $(id).addEventListener('click',e=>{if(UI_REVIEW_ONLY){e.preventDefault();e.stopImmediatePropagation();}},true);


const element = (tag,text,className) => { const node = document.createElement(tag); if(text !== undefined) node.textContent = text; if(className) node.className = className; return node; };
let repository, episode, editingId = null, draft = null, selectedProcedure = 'PEDIR_DATOS', busy = false, dirty = false, storageReady = false;
let adapter, auditStore, runtimeReady = false, modelReady = false, aiBusy = false, cloudConfigured = false, cloudPreview = null, shownReview = null;
const runtimeReceipts = [], transportReceipts = [];
let historicalTerminal=null;
let reviewSequence = 0;
let modelPreparing = false, preparationCancelRequested = false;
let freshnessPending = false, remoteDraftConflict = false, refreshTicket = 0, receiptTicket = 0;
let changeChannel, diagnosticStore;
let reviewCancelEpoch = 0;
let closureActive = false, closureCloudAttempted = false;
const localTime = iso => { const d = iso ? new Date(iso) : new Date(); return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,19); };
const displayTime = iso => `${new Date(iso).toLocaleString('en-GB')} (${Intl.DateTimeFormat().resolvedOptions().timeZone})`;
const shortId = id => id.slice(0,8);
function report(message) { $('error').textContent = message; $('error').hidden = false; for(const id of ['review','new']) { const box = $(`${id}-error`); box.textContent = message; box.hidden = !$(`${id}-dialog`).open; } }
function clearError() { for(const id of ['error','review-error','new-error']) { $(id).hidden = true; $(id).textContent = ''; } }
function controls() {
  const disabled = busy || freshnessPending || !repository || !episode || !storageReady;
  $('capture-fields').disabled = disabled;
  for (const id of ['episode-picker','new-episode','export','import','example-dns','example-service']) $(id).disabled = disabled;
  $('confirm-observation').disabled = busy || freshnessPending || remoteDraftConflict;
  $('new-form').querySelector('button[type=submit]').disabled = busy;
  for (const b of document.querySelectorAll('[data-manual-select]')) b.disabled = disabled || !availability(episode,b.dataset.manualSelect).allowed;
}
async function action(fn) { if(busy) return; busy = true; clearError(); controls(); try { await fn(); } catch(e) { report(e instanceof Error ? e.message : 'This action failed. Your saved episode was not replaced.'); } finally { busy = false; controls(); } }
function discardDraft() { return !dirty || window.confirm('Leave this unrecorded draft? Your saved evidence will remain unchanged.'); }
function configureFamily() {
  const family = $('family').value;
  const protocol = $('protocol').value;
  $('protocol').replaceChildren(...(family === 'dns' ? ['dns'] : ['tcp','http','https']).map(v => { const o = element('option',v.toUpperCase()); o.value = v; return o; }));
  if ([...$('protocol').options].some(o => o.value === protocol)) $('protocol').value = protocol;
  else $('protocol').value = family === 'dns' ? 'dns' : 'https';
  $('outcome').replaceChildren(...Object.entries(OUTCOMES[family]).map(([key,label]) => { const o = element('option',label); o.value = key; return o; }));
  $('query-wrap').hidden = family !== 'dns'; $('query-type').disabled = family !== 'dns';
  $('port-wrap').hidden = family === 'dns'; $('port').required = family !== 'dns'; $('port').disabled = family === 'dns';
  configureOutcome();
}
function configureOutcome() { const show = $('family').value === 'service' && $('outcome').value === 'http_response'; $('http-wrap').hidden = !show; $('http-status').required = show; $('http-status').disabled = !show; }
function resetDraft() { remoteDraftConflict = false; $('capture-drawer').open = !episode?.observations.length; $('capture-drawer').querySelector('summary').textContent='Record a new observation'; $('observation-form').reset(); $('source-fields').open=false; editingId = null; draft = null; dirty = false; configureFamily(); $('observed-at').value = ''; $('capture-title').textContent = 'Record an observation'; $('review-observation').textContent = 'Review observation'; $('cancel-edit').hidden = true; controls(); runtimeControls(); }
function fillDraft(input, editId = null) {
  $('capture-drawer').open=true; $('capture-drawer').querySelector('summary').textContent=editId ? 'Correct the selected observation' : 'Review an unrecorded draft';
  $('family').value = input.family; configureFamily();
  for (const [id,key] of [['target','target'],['source','source'],['context','context'],['note','note'],['hypothesis','hypothesis'],['protocol','protocol'],['query-type','queryType'],['port','port'],['outcome','outcome'],['http-status','httpStatus']]) $(id).value = input[key] ?? '';
  $('observed-at').value = localTime(input.observedAt); $('comparison').checked = input.comparisonAvailable; $('owner').checked = input.ownerAvailable; $('authorized').checked = false; configureOutcome();
  $('source-fields').open=!!editId; editingId = editId; dirty = true; $('cancel-edit').hidden = !editId; $('capture-title').textContent = editId ? `Correct observation ${shortId(editId)}` : 'Record an observation'; $('review-observation').textContent = editId ? 'Review correction' : 'Review observation'; $('target').focus();
}
function readDraft() {
  const family = $('family').value;
  const observed = new Date($('observed-at').value); if(!Number.isFinite(observed.getTime())) throw new Error('Enter a valid observation time.');
  return normalizeInput({ family, outcome:$('outcome').value, target:$('target').value, protocol:$('protocol').value, port:family === 'dns' ? null : Number($('port').value), queryType:family === 'dns' ? $('query-type').value : null, httpStatus:$('outcome').value === 'http_response' ? Number($('http-status').value) : null, context:$('context').value, source:$('source').value, observedAt:observed.toISOString(), note:$('note').value, hypothesis:$('hypothesis').value, comparisonAvailable:$('comparison').checked, ownerAvailable:$('owner').checked, authorized:$('authorized').checked });
}
function pair(dl,key,value) { dl.append(element('dt',key),element('dd',value)); }
function renderReview() {
  const dl = $('review-fields'); dl.replaceChildren();
  const box=$('review-delta');box.replaceChildren();box.hidden=!editingId;
  $('review-title').textContent=editingId?'Review the correction before saving':'Confirm the observation';
  $('confirm-observation').textContent=editingId?'Confirm correction':'Confirm & record';
  if(editingId){const previous=currentObservations(episode).find(o=>o.id===editingId),changes=observationChanges(previous,draft);box.append(element('h3','Preserved version and proposed correction'),element('p',changes.length+' field change'+(changes.length===1?'':'s')+'. Nothing has been saved yet.'));
    if(changes.length){const table=element('table');const caption=element('caption','Changes to evidence v'+previous.version+'; old decisions cannot authorize the corrected revision.');const head=element('thead'),row=element('tr');for(const text of ['Field','Before · preserved','After · unrecorded draft']){const th=element('th',text);th.scope='col';row.append(th);}head.append(row);const body=element('tbody');for(const change of changes){const tr=element('tr'),th=element('th',change.label);th.scope='row';tr.dataset.field=change.field;tr.append(th,element('td',change.before),element('td',change.after));body.append(tr);}table.append(caption,head,body);box.append(table);}
    else box.append(element('p','No field values changed. Confirming creates another preserved version.'));
  }
  pair(dl,'Record type',editingId ? 'Correction; the prior version will be preserved.' : 'New confirmed observation');
  pair(dl,'Target',`${draft.target} / ${draft.protocol.toUpperCase()}${draft.port ? `:${draft.port}` : ` / ${draft.queryType}`}`);
  pair(dl,'Observed result',`${OUTCOMES[draft.family][draft.outcome]}${draft.httpStatus ? ` ${draft.httpStatus}` : ''}`);
  pair(dl,'Source',draft.source); pair(dl,'Context',draft.context); pair(dl,'Observed at',displayTime(draft.observedAt)); pair(dl,'Evidence note',draft.note || 'No note.'); pair(dl,'Hypothesis',draft.hypothesis || 'No hypothesis supplied.'); pair(dl,'Comparison / owner',`${draft.comparisonAvailable ? 'Approved comparison available' : 'No comparison recorded'}; ${draft.ownerAvailable ? 'owner evidence available' : 'no owner evidence recorded'}.`);
}
function renderEvidence() {
  const obs = currentObservations(episode); $('evidence-empty').hidden = obs.length > 0; $('evidence-list').replaceChildren();
  for(const o of obs) {
    const li = element('li',undefined,'evidence-item'); li.id = 'evidence-'+o.id; const tags = element('div'); tags.append(element('span','Observation','badge'),element('span',`${o.family === 'dns' ? 'DNS' : 'Service'} · v${o.version}`,'badge')); if(o.outcome === 'tool_error') tags.append(element('span','Tool failed; no destination measurement','badge warning'));
    li.append(tags,element('h3',`${OUTCOMES[o.family][o.outcome]}${o.httpStatus ? ` · ${o.httpStatus}` : ''}`),element('p',`${o.target} / ${o.protocol.toUpperCase()}${o.port ? `:${o.port}` : ` / ${o.queryType}`}`),element('p',`Source: ${o.source}\nContext: ${o.context}`),element('p',`Observed: ${displayTime(o.observedAt)}\nRecorded: ${displayTime(o.recordedAt)}\nID ${o.id} · episode revision ${o.episodeRevision}`,'evidence-meta'));
    if(o.note) { const prior=episode.observations.findLast(x=>x.id===o.id && x.version===o.version-1); if(prior && prior.note===o.note && (prior.outcome!==o.outcome || prior.httpStatus!==o.httpStatus)) li.append(element('p','Retained note from the prior version. Review it against the corrected result.','inherited-note')); li.append(element('p',o.note,'evidence-note'));const sourceLink=element('a','Inspect recorded note and source');sourceLink.href='#source-note-'+o.id+'-v'+o.version;li.append(sourceLink); }
    if(o.hypothesis) li.append(element('p',`Operator hypothesis (unconfirmed): ${o.hypothesis}`,'operator-hypothesis'));
    const edit = element('button','Correct this observation'); edit.type = 'button'; edit.addEventListener('click',() => { if(discardDraft()) fillDraft(o,o.id); }); li.append(edit); $('evidence-list').append(li);
  }
  const latest = episode.observations.at(-1), previous = latest && episode.observations.findLast(o => o.id === latest.id && o.version === latest.version-1);
  const change = $('correction-summary'); change.replaceChildren(); change.hidden = !previous;
  if(previous) {
    change.append(element('p',`Correction recorded · revision ${latest.episodeRevision}`,'origin-tag'),element('h3','The evidence changed. The history did not.'));
    const grid = element('div',undefined,'change-grid change-connector');
    for(const [label,o] of [['Before · preserved',previous],['Now · current evidence',latest]]) {
      const card = element('div'); card.append(element('span',label,'quiet'),element('strong',OUTCOMES[o.family][o.outcome]+(o.httpStatus ? ` ${o.httpStatus}` : '')),element('span',`Evidence v${o.version} · ${shortId(o.id)}`,'quiet')); grid.append(card);
    }
    const comparison=element('details'),comparisonLabel=element('summary','Compare the retained report versions');comparison.append(comparisonLabel,grid);change.append(comparison,element('p','Earlier choices are preserved. They cannot authorize this revision.','quiet'));const impactLink=element('a','Inspect decision impact');impactLink.href='#decision-impact';change.append(impactLink);
    const links=element('div',undefined,'correction-links'),before=element('a','Inspect preserved version'),trail=element('a','Open obsolete decision trail');
    before.href=`#trail-${previous.id}-v${previous.version}`;const oldChoice=episode.decisions.findLastIndex(d=>d.revision<episode.revision && (d.origin==='manual'||$('view-mode').value!=='manual'));trail.href=oldChoice>=0?'#decision-trail-'+oldChoice:'#history';links.append(before,trail);change.append(links);

    if($('view-mode').value === 'rules') { const next=deriveSuggestion(episode), p=CATALOG.find(p=>p.id===next.catalogId);const a=element('a',`Review current procedure: ${p.title}`);a.href='#manual';a.addEventListener('click',()=>showProcedure(p.id,true));const oldDecision=episode.decisions.findLast(d=>d.origin==='rules' && d.revision===previous.episodeRevision); const oldProcedure=CATALOG.find(p=>p.id===oldDecision?.catalogId); const bridge=element('div',undefined,'decision-bridge'); bridge.append(element('span','Why the next check changed','origin-tag'),element('p',`${oldProcedure?.title ?? 'Earlier check'} → ${p.title}`),element('p',next.reason,'quiet')); comparison.append(bridge,a); }
  }
  $('work-summary').textContent = `${obs.length} confirmed observation${obs.length === 1 ? '' : 's'} · ${episode.observations.length} preserved evidence version${episode.observations.length === 1 ? '' : 's'} · revision ${episode.revision}. Root cause unresolved.`;
  const shownDecisions=episode.decisions.filter(d=>d.origin === 'manual' || $('view-mode').value !== 'manual');
  $('history-count').textContent = `(${episode.observations.length} evidence versions, ${shownDecisions.length} ${$('view-mode').value === 'manual' ? 'manual ' : ''}decisions)`; $('history-list').replaceChildren();
  for(const o of episode.observations) {
    const current=obs.find(x=>x.id===o.id),stale=current?.version!==o.version;
    const li=element('li',undefined,stale?'obsolete':'');li.id=`trail-${o.id}-v${o.version}`;li.dataset.entry='evidence';li.dataset.current=String(!stale);
    const detail=element('details'),summary=element('summary',`Evidence r${o.episodeRevision} · v${o.version} · ${OUTCOMES[o.family][o.outcome]}${o.httpStatus ? ` ${o.httpStatus}` : ''} · ${stale?'Preserved version':'Current version'}`);
    detail.append(summary,element('p',`${o.target} / ${o.protocol.toUpperCase()} · source: ${o.source}\nContext: ${o.context}\nObserved ${displayTime(o.observedAt)}\nRecorded ${displayTime(o.recordedAt)}\n${o.note || 'No note.'}\nOperator hypothesis (unconfirmed): ${o.hypothesis || 'none'}`));
    const quote=element('blockquote',o.note||'No evidence note supplied.','source-quote');quote.id='source-note-'+o.id+'-v'+o.version;detail.append(quote);const link=element('a','Return to current observation');link.href='#evidence-'+o.id;detail.append(link);li.append(detail);$('history-list').append(li);
  }
  for(const [i,d] of episode.decisions.entries()) {
    if(d.origin==='rules' && $('view-mode').value==='manual')continue;
    const stale=d.revision!==episode.revision,li=element('li',undefined,stale?'obsolete':'');li.id=`decision-trail-${i}`;li.dataset.entry='decision';li.dataset.current=String(!stale);
    const detail=element('details'),summary=element('summary',`${stale?'Obsolete for current evidence':'Current revision'} · ${d.origin==='manual'?'Chosen by person':'Derived by rules'} · ${d.catalogId} · r${d.revision}`);
    detail.append(summary,element('p',`${displayTime(d.createdAt)}\n${d.reason}`));
    const links=element('p','Part of this decision’s recorded context: ');
    for(const id of d.evidenceIds){const v=episode.observations.findLast(o=>o.id===id && o.episodeRevision<=d.revision);if(!v)continue;const a=element('a',`${shortId(id)} v${v.version}`);a.href=`#trail-${id}-v${v.version}`;links.append(a,document.createTextNode(' '));}
    detail.append(links);if(stale)detail.append(element('p',`Evidence is now at revision ${episode.revision}. This choice cannot authorize the current revision.`));
    const btn=element('button','Read archived choice in manual');btn.type='button';btn.addEventListener('click',()=>showProcedure(d.catalogId,true));detail.append(btn);li.append(detail);$('history-list').append(li);
  }
  applyHistoryFilter();
}
function applyHistoryFilter(){const filter=$('history-filter').value,items=[...$('history-list').children];let shown=0;for(const li of items){const visible=filter==='all'||filter==='evidence'&&li.dataset.entry==='evidence'||filter==='obsolete'&&li.dataset.entry==='decision'&&li.dataset.current==='false'||filter==='current'&&li.dataset.current==='true';li.hidden=!visible;if(visible)shown++;}$('history-matches').textContent=shown+' of '+items.length+' entries shown. Earlier versions remain preserved.';}
$('history-filter').addEventListener('change',applyHistoryFilter);
function showProcedure(id, focus = false) { selectedProcedure = id; $('manual-search').value = ''; $('manual-family').value = 'all'; renderManual(); if(focus) $('procedure-detail').focus(); }
function renderSuggestion() {
  const manualView = $('view-mode').value === 'manual'; $('rules-guidance').hidden = manualView; $('manual-intro').hidden = !manualView; $('guidance-origin').dataset.origin = manualView ? 'manual' : 'rules'; $('guidance-origin').textContent = manualView ? '▤ Manual procedure' : '⇢ Rules · derived from this revision';
  $('assistance-workspace').hidden = manualView; $('manual-isolation').hidden = !manualView;
  if(manualView) { $('suggestion').replaceChildren();$('uncertainty').textContent='';$('hypotheses').textContent='';const chosen=episode.decisions.findLast(d=>d.origin==='manual'&&d.revision===episode.revision);$('manual-choice').textContent=chosen?chosen.catalogId+' · chosen by you for this revision.':'No manual procedure selected for this revision.';return; }
  const s = deriveSuggestion(episode); const procedure = CATALOG.find(p => p.id === s.catalogId); const box = $('suggestion'); box.replaceChildren(element('p',procedure.id,'procedure-id'),element('h3',procedure.title),element('p',s.reason));
  const button = element('button','Read this procedure'); button.type = 'button'; button.addEventListener('click',() => showProcedure(s.catalogId,true)); box.append(button);
  const context=element('div',undefined,'check-context');context.append(element('h4','Why this check'),element('p',`Rules applied to revision ${episode.revision}. ${s.reason}`));
  const refs=element('p','Recorded context: ');
  for(const o of currentObservations(episode)){const a=element('a',`${OUTCOMES[o.family][o.outcome]} · v${o.version}`);a.href='#evidence-'+o.id;refs.append(a,document.createTextNode(' '));}
  if(!currentObservations(episode).length)refs.append(document.createTextNode('No confirmed observations.'));
  context.append(refs,element('h4','Evidence still needed'),element('p',(REQUIRED[s.catalogId]??[]).join(', ')||'No check selected','procedure-id'));box.append(context);
  $('uncertainty').textContent = s.uncertainty; $('hypotheses').textContent = s.hypotheses;
  const manual = episode.decisions.findLast(d => d.origin === 'manual' && d.revision === episode.revision);
  $('manual-choice').textContent = manual ? `${manual.catalogId} · selected for revision ${manual.revision}. This is your choice, not a rules or model recommendation.` : 'No manual procedure selected for this revision.';
}
function renderManual() {
  const matches = searchCatalog($('manual-search').value,$('manual-family').value); $('manual-count').textContent = `${matches.length} procedure${matches.length === 1 ? '' : 's'} found. Catalogue ${CATALOG_VERSION}.`;
  if(!matches.some(p => p.id === selectedProcedure)) selectedProcedure = matches[0]?.id ?? null;
  const list = $('procedure-list'); list.replaceChildren();
  for(const p of matches) { const b = element('button'); b.type = 'button'; b.setAttribute('aria-current',String(p.id === selectedProcedure)); b.append(element('span',p.id,'procedure-id'),document.createTextNode(p.title)); b.addEventListener('click',() => { selectedProcedure = p.id; renderManual(); $('procedure-detail').focus(); }); list.append(b); }
  const detail = $('procedure-detail'); detail.replaceChildren();
  const p = CATALOG.find(p => p.id === selectedProcedure);
  if(!p) { detail.append(element('h3','No matching procedure'),element('p','Try a shorter symptom, procedure ID or a different family. Your evidence has not changed.')); return; }
  detail.append(element('p',p.id,'procedure-id'),element('h3',p.title),element('p',p.goal),element('h4','Prerequisites'),element('p',p.prerequisite));
  const available = episode ? availability(episode,p.id) : {allowed:false,reason:'Open an investigation first.'};
  detail.append(element('p',available.allowed ? 'Available for the recorded evidence. Any new check remains manual.' : `Not ready: ${available.reason}`,available.allowed ? 'quiet' : 'notice error'),element('h4','Read-only procedure'));
  const steps = element('ol'); p.steps.forEach(s => steps.append(element('li',s))); detail.append(steps,element('h4','What the result can distinguish'));
  const results = element('ul'); p.outcomes.forEach(s => results.append(element('li',s))); detail.append(results);
  const choose = element('button','Choose manually for this revision'); choose.type = 'button'; choose.dataset.manualSelect = p.id; choose.disabled = !episode || busy || !available.allowed;
  choose.addEventListener('click',() => action(async () => { const next = selectManual(episode,p.id); await repository.save(next,episode); episode = next; render(); await refreshEpisodes(); $('status').textContent = `Saved manual choice ${p.id} for revision ${episode.revision}. No check was executed.`; })); detail.append(choose,element('p',`${p.source}\n${p.review}`,'source-note'));
}
function renderOverview() {
  const obs=currentObservations(episode), manual=$('view-mode').value==='manual';
  document.body.classList.toggle('has-evidence',obs.length>0);
  $('stat-observations').textContent=String(obs.length);
  $('stat-versions').textContent=String(episode.observations.length);
  $('stat-decisions').textContent=String(episode.decisions.filter(d=>!manual || d.origin==='manual').length);
  $('stat-decisions-label').textContent=manual?'Manual choices':'Recorded decisions';
}
function render() {
  $('case-title').textContent = episode.title; $('case-meta').textContent = `Episode ${episode.id} · ${episode.importedFrom ? `Imported copy of ${episode.importedFrom.episodeId} · ` : ''}Confirmed manual evidence; no network measurements are made here.`;
  $('revision').textContent = `Revision ${episode.revision}`; renderOverview(); renderHistoricalEvidence(); renderEvidence(); renderImpact(episode); renderSuggestion(); renderManual(); controls(); invalidateReview(); showReceipts();
}
async function refreshEpisodes(current=()=>true) { const list = await repository.list(); if(!current())return; $('episode-picker').replaceChildren(...list.map(ep => { const o = element('option',`${ep.title} · r${ep.revision} · ${shortId(ep.id)}`); o.value = ep.id; return o; })); $('episode-picker').value = episode.id; }
async function commitObservation() {
  if(remoteDraftConflict || freshnessPending) throw Error("The saved evidence changed. Discard the outdated draft before recording a new observation.");
  const next = recordObservation(episode,draft,editingId); await repository.save(next,episode); episode = next; $('review-dialog').close(); resetDraft(); render(); animateSavedRevision(); await refreshEpisodes(); $('status').textContent = `Saved revision ${episode.revision}. Earlier decisions are retained and marked obsolete.`; $('evidence-title').tabIndex = -1; $('evidence-title').focus();
}
$('family').addEventListener('change',configureFamily); $('outcome').addEventListener('change',configureOutcome);
$('observation-form').addEventListener('input',() => { dirty = true; }); $('observation-form').addEventListener('change',() => { dirty = true; });
$('observation-form').addEventListener('submit',e => { e.preventDefault(); clearError(); try { draft = readDraft(); renderReview(); $('review-dialog').showModal(); $('back-to-draft').focus(); } catch(e) { report(e.message); } });
$('confirm-observation').addEventListener('click',() => action(commitObservation)); $('back-to-draft').addEventListener('click',() => {$('review-dialog').close();$('outcome').focus();}); $('cancel-edit').addEventListener('click',() => { if(discardDraft()) resetDraft(); });
$('new-episode').addEventListener('click',() => { if(!discardDraft()) return; $('episode-title').value = ''; $('new-dialog').showModal(); $('episode-title').focus(); }); $('cancel-new').addEventListener('click',() => $('new-dialog').close());
$('new-form').addEventListener('submit',e => { e.preventDefault(); action(async () => { const next = createEpisode($('episode-title').value); await repository.save(next); episode = next; $('new-dialog').close(); resetDraft(); render(); await refreshEpisodes(); $('status').textContent = 'New investigation saved. Other episodes remain unchanged.'; $('target').focus(); }); });
$('episode-picker').addEventListener('change',() => { const id = $('episode-picker').value; if(!discardDraft()) { $('episode-picker').value = episode.id; return; } action(async () => { const next = await repository.get(id); if(!next) throw new Error('The saved investigation is unavailable. Reload before continuing.'); await repository.select(id); episode = next; resetDraft(); render(); $('status').textContent = `Recovered saved episode, revision ${episode.revision}.`; }); });
$('export').addEventListener('click',() => { clearError(); try { const raw = exportEpisode(episode); const url = URL.createObjectURL(new Blob([raw],{type:'application/json'})); const a = element('a'); a.href = url; a.download = `outageatlas-${episode.id}-r${episode.revision}.json`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url),1000); $('status').textContent = 'Export created. It may contain sensitive text; review before sharing.'; } catch(e) { report(e.message); } });
$('import').addEventListener('click',() => { if(discardDraft()) { $('import-file').value = ''; $('import-file').click(); } });
$('import-file').addEventListener('change',() => action(async () => { const file = $('import-file').files[0]; if(!file) return; if(file.size > MAX_BYTES) throw new Error('Choose a JSON export no larger than 1 MiB.'); const next = importEpisode(await file.text()); await repository.save(next); episode = next; resetDraft(); render(); await refreshEpisodes(); $('status').textContent = 'Imported as a separate investigation. The original episode was not overwritten.'; }));
$('manual-search').addEventListener('input',renderManual); $('manual-family').addEventListener('change',renderManual); document.querySelectorAll('[data-procedure]').forEach(b => b.addEventListener('click',() => showProcedure(b.dataset.procedure,true)));
function resetManualSelection(){selectedProcedure=episode?.decisions.findLast(d=>d.origin==='manual'&&d.revision===episode.revision)?.catalogId??'PEDIR_DATOS';}
function renderHistoricalEvidence(){renderBenchmarkReview(historicalTerminal);renderUtilityContrast();$('operator-checklist').hidden=true;}
$('view-mode').addEventListener('change',() => { if($('view-mode').value === 'manual') { resetManualSelection(); $('ai-result').dataset.state='manual'; reviewSequence++; reviewCancelEpoch++; adapter?.cancel(); shownReview=null; } if(episode) render(); });
for(const [id,family] of [['example-dns','dns'],['example-service','service']]) $(id).addEventListener('click',() => { if(!discardDraft()) return; fillDraft({ family,outcome:family === 'dns' ? 'timeout' : 'http_response',target:family === 'dns' ? 'records.lab.test' : 'https://status.lab.test/health',protocol:family === 'dns' ? 'dns' : 'https',port:family === 'dns' ? null : 443,queryType:family === 'dns' ? 'A' : null,httpStatus:family === 'dns' ? null : 503,context:'Synthetic development lab, client A',source:'Synthetic operator record; not a network measurement',observedAt:'2026-11-24T12:00:00.000Z',note:family === 'dns' ? 'Synthetic DNS timeout. No cause established.' : 'Synthetic HTTP 503. A responder was observed; backend state is unknown.',comparisonAvailable:family === 'dns',ownerAvailable:false }); });
window.addEventListener('beforeunload',e => { if(dirty || busy) { e.preventDefault(); e.returnValue = ''; } });
$('build').textContent = BUILD; resetDraft(); renderManual();
try {
  repository = await openStore();
  const saveEpisode = repository.save.bind(repository);
  repository.save = async (...args) => { const saved = await saveEpisode(...args); announceChange('episode',saved.id); return saved; };
  const selected = await repository.selected(); const list = await repository.list(); episode = list.find(ep => ep.id === selected) ?? list[0];
  if(!episode) { episode = createEpisode('Untitled investigation'); await repository.save(episode); }
  await refreshEpisodes(); storageReady = true; render(); $('status').textContent = `Local storage ready. Recovered revision ${episode.revision}. Offline reopening requires explicit browser preparation.`;
} catch(e) { report(e.message); $('status').textContent = 'Storage is not ready. Recording is disabled; no success has been claimed.'; controls(); }

// Optional runtime never owns or changes the manual episode schema. Its receipts
// use a separate database; M004 exports remain compatible in either direction.
// Notifications contain only a kind and random ID, never evidence or model text.
function announceChange(kind,id) {
  const change={kind,id};
  try { changeChannel?.postMessage(change); } catch {}
  try { localStorage.setItem('oa-evidence-change',JSON.stringify({...change,nonce:crypto.randomUUID()})); } catch {}
}
async function refreshAuditReceipts() {
  if(!auditStore) return;
  const ticket=++receiptTicket;
  try { const rows=await auditStore.list(); if(ticket!==receiptTicket)return;
    const volatile=runtimeReceipts.filter(r=>r.lifecycle?.persistence==='volatile'&&!rows.some(x=>x.requestId===r.requestId));
    runtimeReceipts.splice(0,runtimeReceipts.length,...rows,...volatile); showReceipts();
  } catch { $('status').textContent='Audit refresh unavailable. Previously stored outcomes remain historical.'; }
}
async function refreshSavedEpisode() {
  if(!repository || !episode) return;
  const ticket=++refreshTicket,id=episode.id;
  const current=()=>ticket===refreshTicket && episode?.id===id;
  freshnessPending=true; runtimeControls(); controls();
  try {
    const saved=await repository.get(id);
    if(!current())return false;
    if(!saved)throw Error('The saved investigation is unavailable.');
    if(JSON.stringify(saved)!==JSON.stringify(episode)) {
      const revised=saved.revision!==episode.revision;
      if(revised && (dirty || draft || editingId))remoteDraftConflict=true;
      episode=saved;
      // The adapter still returns a terminal STALE result; keep its UI completion active.
      render(); await refreshEpisodes(current);
      if(!current())return false;
      if(remoteDraftConflict) { $('cancel-edit').hidden=false; $('cancel-edit').textContent='Discard outdated draft'; }
      $('status').textContent=remoteDraftConflict?'Evidence changed in another tab. Your unrecorded draft is preserved; discard it before saving.':'Saved evidence refreshed from another tab.';
    }
    if(!current())return false;
    freshnessPending=false; controls(); runtimeControls(); showReceipts(); return true;
  } catch {
    if(!current())return false;
    if(current()) { freshnessPending=true; shownReview=null; $('ai-result').dataset.state='rejected'; $('ai-result').replaceChildren(element('h3','Saved evidence could not be verified'),element('p','Reopen the saved investigation before using a recommendation.')); controls(); runtimeControls(); }
    throw Error('Saved evidence could not be verified.');
  }
}
function receiveChange(change) {
  if(!change || !['episode','receipt'].includes(change.kind) || typeof change.id!=='string' || !/^[0-9a-f-]{36}$/.test(change.id))return;
  if(change.kind==='receipt') { void refreshAuditReceipts(); return; }
  if(episode?.id!==change.id)return;
  freshnessPending=true; invalidateReview(); runtimeControls();
  void refreshSavedEpisode().catch(()=>{});
}
try { changeChannel=new BroadcastChannel('oa-evidence-changes-v1'); changeChannel.onmessage=e=>receiveChange(e.data); } catch {}
window.addEventListener('storage',e=>{if(e.key==='oa-evidence-change')try{receiveChange(JSON.parse(e.newValue));}catch{}});
const refreshOnReturn=()=>{void refreshSavedEpisode().catch(()=>{});void refreshAuditReceipts();};
window.addEventListener('focus',refreshOnReturn);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refreshOnReturn();});
function runtimeControls() {
  $('prepare-model').disabled = !runtimeReady || aiBusy;
  $('cancel-preparation').disabled = !modelPreparing || !aiBusy || preparationCancelRequested;
  $('private-review').disabled = !runtimeReady || !modelReady || aiBusy || freshnessPending || remoteDraftConflict || !storageReady;
  $('prepare-runtime').disabled = aiBusy; $('cache-sdk').disabled=aiBusy;
  $('send-cloud').disabled = !runtimeReady || aiBusy || !cloudConfigured || !$('cloud-consent').checked || !cloudPreview || (closureActive && closureCloudAttempted);
  if(UI_REVIEW_ONLY) for(const id of DISABLED_AI_ACTIONS) $(id).disabled=true;
}
function setRuntime(text) { $('runtime-status').textContent = text; runtimeControls(); }
function invalidateReview() {
  if(shownReview?.result && shownReview.receipt.stage === 'private') {
    const c = shownReview.receipt.context;
    if(freshnessPending || !c || !episode || c.episodeId !== episode.id || c.revision !== episode.revision) {
      $('ai-result').classList.add('obsolete'); $('ai-result').dataset.state='rejected';
      $('ai-result').replaceChildren(element('h3','Previous review is obsolete'),element('p',`Evidence changed to revision ${episode.revision}. The previous action cannot authorize this revision. Use the manual or request a new review.`));
      shownReview = null;
    }
  }
}
function showReceipts() {
  if($('historical-receipts'))$('historical-receipts').replaceChildren(...($('view-mode').value==='manual'?[]:runtimeReceipts.filter(r=>r.build!==BUILD).map(r=>element('li','Historical local audit · '+r.build+' · '+r.at+' · '+r.code+' · not current-build authority'))));
  if($('runtime-receipts-panel'))$('runtime-receipts-panel').hidden=$('view-mode').value==='manual';
  // IndexedDB getAll follows the UUID key, not event chronology. Reopening must
  // preserve the same visible ordering and grouped summary as the live session.
  runtimeReceipts.sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)||a.requestId.localeCompare(b.requestId));
  renderClosure();
  $('ai-receipts').replaceChildren(...runtimeReceipts.filter(r=>$('view-mode').value!=='manual'&&r.build===BUILD).slice(-30).reverse().map(r => {
    const stale=r.stage==='private' && ['ACCEPTED','ABSTAIN'].includes(r.code) && (!episode || r.context?.episodeId!==episode.id || r.context?.revision!==episode.revision);
    const status=r.code==='COMMIT_UNCERTAIN'?'COMMIT_UNCERTAIN: durable intent; outcome not reconciled':stale?'STALE: durable result for an earlier revision':r.code;
    return element('li',`${r.stage} · ${status} · origin ${r.origin ?? 'not verified'} · ${r.build}\n${r.context ? `Episode ${r.context.episodeId}, revision ${r.context.revision}` : `Synthetic ${r.scenarioId}`} · request ${r.requestId}${r.lifecycle?.persistence==='volatile'?' · volatile diagnostic':''}`);
  }));
}
function showReview(review) {
  if(review.result && (review.receipt.build!==BUILD || $('view-mode').value==='manual'))review={...review,result:null};
  if(review.result && review.receipt.stage === 'private' && (freshnessPending || remoteDraftConflict || !episode || review.receipt.context.episodeId !== episode.id || review.receipt.context.revision !== episode.revision)) { review = {...review,result:null}; }
  shownReview = review;
  const {receipt:r,result:x} = review, box = $('ai-result'); box.classList.remove('obsolete'); box.dataset.origin = r.origin ?? ''; box.dataset.state = !x && ['ACCEPTED','ABSTAIN'].includes(r.code) ? 'rejected' : r.lifecycle?.state ?? (r.code === 'ABSTAIN' ? 'abstained' : x ? 'accepted' : 'rejected'); box.replaceChildren();
  if(review.diagnosticPersistence==='unconfirmed')box.append(element('p','Timing diagnostics could not be confirmed in storage.','notice'));
  const unavailable=r.stage==='private' && r.context && (!episode || r.context.episodeId!==episode.id || r.context.revision!==episode.revision)?'STALE: recorded for an earlier revision':'Stored outcome; no recommendation for the current display or controller';
  if(!x || !['ACCEPTED','ABSTAIN'].includes(r.code)) {
    box.append(element('h3',r.code==='COMMIT_UNCERTAIN'?'Commit outcome uncertain':['ACCEPTED','ABSTAIN'].includes(r.code)?'Stored result is not current':'No model recommendation accepted'),element('p',`${!x && ['ACCEPTED','ABSTAIN'].includes(r.code) ? unavailable : r.code} · origin ${r.origin ?? 'not verified'} · ${r.lifecycle?.persistence === 'volatile' ? 'Volatile diagnostic only: audit storage did not confirm this terminal state; an earlier audit record may remain.' : r.code==='COMMIT_UNCERTAIN'?'A durable intent exists. Storage must reconcile the final outcome before any recommendation is used. Reopening retains this uncertainty.':'Audit receipt stored.'} Your evidence is unchanged. Continue with the shared manual.`)); return;
  }
  const procedure = CATALOG.find(p => p.id === x.catalogId);
  box.append(element('p',`${r.stage === 'private' ? `Private episode revision ${r.context.revision}` : 'Separate synthetic counterfactual'} · ${r.origin} · ${r.build}`,'origin-tag'),element('h3',x.decision === 'ABSTAIN' ? 'Model abstained' : procedure.title));
  box.append(element('p',`Evidence → decision: ${x.evidenceIds.join(', ') || 'none'} → ${x.catalogId}.\nStill required: ${x.requiredEvidenceIds.join(', ') || 'No check selected'}.\nRoot cause remains unresolved. This is a proposed read-only check, not a diagnosis or completed operation.`));
  if(r.stage === 'private') { const links = element('p','Supporting observations: '); for(const id of x.evidenceIds) { const a = element('a',shortId(id)); a.href = '#evidence-'+id; links.append(a,document.createTextNode(' ')); } box.append(links); }
  if(r.stage === 'cloud') box.append(element('p',`Open hypotheses: ${x.hypothesisIds.join(' versus ')}. Neither is confirmed. This result does not apply to your private episode.`));
  if(procedure) { const b = element('button','Read the proposed procedure'); b.type = 'button'; b.onclick = () => action(async () => { await refreshSavedEpisode(); if(shownReview?.result && !freshnessPending)showProcedure(procedure.id,true); }); box.append(b); }
}
function rememberReceipt(receipt) {
  receiptTicket++;
  const i=runtimeReceipts.findIndex(r=>r.requestId===receipt.requestId);
  if(i<0)runtimeReceipts.push(structuredClone(receipt));else runtimeReceipts[i]=structuredClone(receipt);
  showReceipts();
}
async function inferenceAction(fn) {
  if(UI_REVIEW_ONLY) return;
  if(aiBusy || !adapter) return;
  const sequence=++reviewSequence;
  aiBusy=true;shownReview=null;runtimeControls();
  $('ai-result').dataset.state='waiting';$('ai-result').dataset.origin='';
  $('ai-result').replaceChildren(element('h3','Review in progress'),element('p','No response has been validated yet. Your evidence and the manual remain available. You can cancel this review.'));
  try {
    const review=await fn(); await refreshSavedEpisode(); rememberReceipt(review.receipt);
    if(sequence===reviewSequence)showReview(review);
  }catch {
    if(sequence===reviewSequence){$('ai-result').dataset.state='error';$('ai-result').replaceChildren(element('h3','Review unavailable'),element('p','No recommendation can be used here. Receipt persistence could not be confirmed. Keep your saved evidence and return to the manual.'));}
  }finally{aiBusy=false;invalidateReview();runtimeControls();}
}
function displayScenario() {
  const s = SCENARIOS[$('cloud-scenario').value];
  $('cloud-hypotheses').replaceChildren(...s.hypotheses.map((id,index) => {
    const article = element('article',undefined,'hypothesis-card');
    const titles = {RESOLUTION_CONTEXT_DIFFERS:'Different resolution context',RESOLUTION_PATH_UNAVAILABLE:'Resolution path unavailable',INTERMEDIARY_RESPONDED:'An intermediary responded',APPLICATION_RESPONDED:'The application responded'};
    const check=CATALOG.find(p=>p.id===s.checks[index]);
    article.append(element('p',`◇ Synthetic alternative ${index+1}`,'origin-tag'),element('h3',titles[id]),element('p','Unresolved · not an observed fact','quiet'),element('h4','What to check'),element('p',check.title),element('h4','Why it separates alternatives'),element('p',check.goal),element('p',`Required evidence: ${s.required[check.id].join(', ')}`,'field-help'),element('p',id,'procedure-id'));
    const b=element('button','Read comparison procedure');b.type='button';b.addEventListener('click',()=>showProcedure(check.id,true));article.append(b);return article;
  }));
  const checks=element('p',`Permitted next checks: ${s.checks.map(id=>CATALOG.find(p=>p.id===id).title).join(' / ')}. Scenario evidence: ${s.evidenceIds.join(', ')}.`,'hypothesis-evidence');$('cloud-hypotheses').append(checks);
  cloudPreview = null; $('cloud-consent').checked = false; runtimeControls();
}
$('cloud-scenario').addEventListener('change',displayScenario);
$('preview-cloud').addEventListener('click',() => {
  const scenarioId = $('cloud-scenario').value, requestId = crypto.randomUUID();
  cloudPreview = {scenarioId,requestId}; $('cloud-consent').checked = false;
  $('cloud-payload').textContent = JSON.stringify(cloudBody(scenarioId,requestId),null,2); $('cloud-dialog').showModal(); $('close-cloud').focus(); runtimeControls();
});
$('cloud-consent').addEventListener('change',runtimeControls);
$('close-cloud').addEventListener('click',() => { cloudPreview = null; $('cloud-consent').checked = false; $('cloud-dialog').close(); runtimeControls(); });
$('cloud-dialog').addEventListener('cancel',() => { cloudPreview = null; $('cloud-consent').checked = false; });
$('send-cloud').addEventListener('click',() => {
  if(!cloudPreview || !$('cloud-consent').checked || !cloudConfigured || !runtimeReady) return;
  if(closureActive && closureCloudAttempted) return;
  if(closureActive) closureCloudAttempted = true;
  const action = cloudPreview; cloudPreview = null; $('cloud-consent').checked = false; $('cloud-dialog').close();
  inferenceAction(() => adapter.cloudReview(action.scenarioId,true,action.requestId));
});
function providerFields() {
  const debug = $('config-provider').value === 'debug';
  $('recaptcha-fields').hidden = debug; $('config-site').disabled = debug; $('config-site').required = !debug;
  $('debug-fields').hidden = !debug; $('config-debug').disabled = !debug; $('config-debug').required = debug;
  $('config-debug').value = ''; $('config-site').value = '';
}
$('config-provider').querySelector('option[value=debug]').disabled = !loopbackOrigin(location.origin);
$('config-provider').addEventListener('change',providerFields);
$('cloud-config').addEventListener('submit',e => {
  e.preventDefault();
  try {
    if(!adapter) throw new Error();
    const provider = $('config-provider').value;
    adapter.configure({provider,projectId:$('config-project').value,appId:$('config-app').value,apiKey:$('config-key').value,sparkConfirmed:$('spark-confirm').checked,...(provider === 'debug' ? {debugToken:$('config-debug').value} : {siteKey:$('config-site').value})});
    cloudConfigured = true;
    $('cloud-config-state').textContent = 'Operator-confirmed eligibility, held in memory. App Check and quota are not verified by this form. Preview and consent are required for each action.';
  } catch(e) {
    cloudConfigured = false;
    $('cloud-config-state').textContent = e.message === 'SESSION_RELOAD' ? 'App Check session already initialized. Open a fresh page to switch provider or app. Do not clear storage.' : 'Configuration not accepted. Confirm existing free-tier limits and enter the authorized configuration locally. Never share it in chat.';
  } finally { $('cloud-config').reset(); providerFields(); }
  runtimeControls();
});
function closureSummary() {
  const local = runtimeReceipts.findLast(r => r.stage === 'private' && r.origin === 'on_device' && ['ACCEPTED','ABSTAIN'].includes(r.code) && r.context?.episodeId === episode?.id && r.context.revision === episode?.revision && r.build === BUILD);
  const cloud = runtimeReceipts.findLast(r => r.stage === 'cloud' && r.origin === 'in_cloud' && ['ACCEPTED','ABSTAIN'].includes(r.code) && r.build === BUILD);
  return {build:BUILD,controllerVerified:runtimeReady,modelInitialized:modelReady,privateReceipt:local?.requestId ?? null,cloudReceipt:cloud?.requestId ?? null,oneCloudAttemptUsed:closureCloudAttempted,wan:'Operator observation required',modelIdentity:'Not accredited'};
}
function renderClosure() {
  const c = closureSummary(); $('closure-status').replaceChildren(...[
    `Controller: ${c.controllerVerified ? BUILD : 'not verified'}. Installation alone does not count.`,
    `Fresh private receipt for this revision: ${c.privateReceipt ?? 'pending'}. Record WAN and time separately.`,
    `Synthetic cloud receipt: ${c.cloudReceipt ?? 'pending'}. ${c.oneCloudAttemptUsed ? 'Attempt used; no automatic retry.' : 'One explicit attempt after operator checks.'}`,
    'Private canary exclusion: inspect actual transport without saving tokens; not proved by preview alone.',
    'Nano 4 identity, real model-absent negative and 5.2 benefit remain separate.'
  ].map(text => element('li',text)));
}
$('start-closure').addEventListener('click',() => { closureActive = true; $('start-closure').textContent = 'Grouped checklist active · one cloud attempt'; renderClosure(); runtimeControls(); });
$('operator-checklist').addEventListener('toggle',renderClosure);
$('prepare-runtime').addEventListener('click',async()=>{
 if(aiBusy)return;aiBusy=true;setRuntime('Preparing the application shell. No model or Firebase service is started.');
 try{await prepareShell();runtimeReady=true;setRuntime('Application ready to reopen offline. Evidence, manual and corrections are cached. Firebase modules and the device model have separate preparation.');$('offline-capability').textContent='Prepared for offline reopening · shell controlled and cached';}
 catch{runtimeReady=false;setRuntime('Application preparation failed. Your saved evidence is intact; keep the server available and try preparing again.');}
 finally{aiBusy=false;runtimeControls();}
});
$('cache-sdk').addEventListener('click',async()=>{if(aiBusy)return;aiBusy=true;setRuntime('Caching pinned Firebase modules. No model session or generation is started.');try{await prepareRuntime();runtimeReady=true;setRuntime('Application and Firebase 13.3.0 modules cached. Model preparation and generation require separate authorization.');}catch{setRuntime('Firebase caching unavailable. Application and local manual remain independent.');}finally{aiBusy=false;runtimeControls();}});
$('prepare-model').addEventListener('click',async () => {
  if(aiBusy || !adapter) return; modelPreparing = true; preparationCancelRequested = false; aiBusy = true; runtimeControls(); $('model-status').textContent = 'Preparing the real on-device model. Browser-managed weights are separate from the interface cache.'; $('preparation-progress').textContent=$('model-status').textContent;
  try { await adapter.preparePrivate(n => { $('model-status').textContent = `Preparing on-device model: ${Math.round(n*100)}%.`; $('preparation-progress').textContent=$('model-status').textContent; }); modelReady = true; $('model-status').textContent = 'Device-model initialization completed. Real on_device origin will still be required for every response.'; }
  catch { modelReady = false; $('model-status').textContent = preparationCancelRequested ? 'Model preparation cancelled. The manual remains available.' : 'On-device model unavailable. No cloud fallback. Continue with the manual; verify the grouped operator prerequisites before retrying.'; }
  finally { modelPreparing = false; preparationCancelRequested = false; aiBusy = false; $('preparation-progress').textContent=$('model-status').textContent; runtimeControls(); }
});
$('cancel-preparation').addEventListener('click',() => { if(!modelPreparing || !aiBusy || preparationCancelRequested)return; preparationCancelRequested = true; adapter?.cancel(); $('preparation-progress').textContent = 'Cancelling model preparation. The manual remains available.'; runtimeControls(); });
$('private-review').addEventListener('click',() => { if(runtimeReady && modelReady && episode) inferenceAction(async () => { const cancelEpoch=reviewCancelEpoch; const verified=await refreshSavedEpisode(); if(cancelEpoch!==reviewCancelEpoch)throw Error('CANCELLED'); if(!verified || freshnessPending || remoteDraftConflict)throw Error('STALE'); return adapter.privateReview(episode); }); });
$('cancel-ai').addEventListener('click',() => { if(!aiBusy)return; reviewCancelEpoch++; $('ai-result').dataset.state='cancelling'; adapter?.cancel(); shownReview = null; $('ai-result').replaceChildren(element('h3','Cancellation requested'),element('p','Confirming the durable outcome. A completed commit cannot be relabelled as cancelled. Your evidence and the manual remain available.')); });
$('return-manual').addEventListener('click',() => { $('ai-result').dataset.state='manual'; reviewSequence++; adapter?.cancel(); $('view-mode').value = 'manual'; resetManualSelection(); if(episode) render(); $('ai-result').replaceChildren(element('h3','Manual comparison selected'),element('p','Use your evidence and the shared catalogue. Any pending cancellation is resolved by its durable receipt; no model action is selected.')); shownReview = null; });
$('open-assistance').addEventListener('click',()=>{$('view-mode').value='rules';if(episode)render();$('runtime-title').tabIndex=-1;$('runtime-title').focus();});
$('export-receipts').addEventListener('click',async () => {
  let diagnostics=[];try { diagnosticStore ??= await openDiagnostics(); diagnostics=await diagnosticStore.list(); } catch { report('Diagnostic export unavailable. Stored receipts remain independent.'); return; }
  const raw = JSON.stringify({format:'outageatlas-runtime-receipts',version:1,build:BUILD,modelIdentity:'not accredited',diagnostics,receipts:runtimeReceipts.filter(r=>r.build===BUILD).map(exportReceipt),historicalReceipts:runtimeReceipts.filter(r=>r.build!==BUILD).map(exportReceipt),transport:transportReceipts,operatorChecklist:closureSummary()},null,2);
  const url = URL.createObjectURL(new Blob([raw],{type:'application/json'})), a = element('a'); a.href = url; a.download = 'outageatlas-runtime-receipts.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url),1000);
});
if(navigator.serviceWorker) {
  navigator.serviceWorker.addEventListener('controllerchange',() => { runtimeReady = modelReady = false; reviewSequence++; reviewCancelEpoch++; $('ai-result').dataset.state='rejected'; adapter?.cancel(); shownReview = null; $('ai-result').replaceChildren(element('h3','Controller changed'),element('p','Previous responses cannot authorize this document. Reload safely or prepare explicitly.')); setRuntime('Controller changed. Inference is blocked until explicit preparation or reload verifies the build.'); });
  navigator.serviceWorker.addEventListener('message',event => {
    const x = event.data;
    if(event.source !== navigator.serviceWorker.controller || x?.type !== 'oa_product_transport' || !identityMatches(x)) return;
    // Copy only enums/IDs; never stringify an arbitrary worker message.
    if(!['blocked','attempted','http_response','network_failure'].includes(x.result)) return;
    transportReceipts.push({build:x.build,filter:x.filter,result:x.result,requestId:typeof x.requestId === 'string' ? x.requestId : null,scenarioId:Object.hasOwn(SCENARIOS,x.scenarioId) ? x.scenarioId : null,status:Number.isInteger(x.status) ? x.status : null});
  });
}
try {
  auditStore = await openAudit(); runtimeReceipts.push(...await auditStore.list());
  const putReceipt = auditStore.put.bind(auditStore);
  auditStore.put = async (...args) => { const stored=await putReceipt(...args); rememberReceipt(stored); announceChange('receipt',stored.requestId); return stored; };
  adapter = createAdapter({saveDiagnostic:async value => { showObservedPhase(value); diagnosticStore ??= await openDiagnostics(); return diagnosticStore.put(value); },saveReceipt:(receipt,options) => auditStore.put(receipt,options),readReceipt:id=>auditStore.get(id),
    getCurrent:async ctx => episode?.id === ctx.episodeId ? repository.get(ctx.episodeId) : null,
    isCurrent:ctx => !freshnessPending && !remoteDraftConflict && !!episode && episode.id === ctx.episodeId && episode.revision === ctx.revision && episode.catalogVersion === ctx.catalogVersion});
  showReceipts();
  try { await verifyController(); runtimeReady = true; setRuntime(`Verified controller ${BUILD}. Application prepared; no remote check or model initialization was needed.`); $('offline-capability').textContent='Prepared for offline reopening · controller verified'; } catch { setRuntime('Not prepared or build mismatch. Manual and rules are available. Prepare online once; reopening a correct prepared build needs no remote check.'); }
} catch { setRuntime('Runtime audit storage unavailable. Inference is disabled; the manual episode remains independent.'); }
function animateSavedRevision() {
  const newest=episode.observations.at(-1);
  for(const node of [$('revision'),$('correction-summary'),newest && $('evidence-'+newest.id)].filter(Boolean)){node.classList.remove('revision-arrived');void node.offsetWidth;node.classList.add('revision-arrived');}
  if($('revision-announcement')) $('revision-announcement').textContent=`Revision ${episode.revision} saved. ${newest?.version>1?'Correction recorded; previous versions and decisions preserved.':'Observation confirmed.'} Root cause unresolved.`;
}
function updateConnection(){
  $('connection-state').textContent=navigator.onLine?'Browser reports online · Internet reachability unknown · workspace local':'Browser reports offline · prepared shell and saved evidence remain local. No requests are queued.';
  $('connection-state').dataset.offline=String(!navigator.onLine);
}
window.addEventListener('online',updateConnection);window.addEventListener('offline',updateConnection);updateConnection();
if(typeof document?.addEventListener === 'function') {
  function revealSection(id){
    let node=$(id);if(!node)return;const item=node.closest('#history-list > li');if(item?.hidden){$('history-filter').value='all';applyHistoryFilter();}if(id==='correction-summary' && node.hidden)node=$('history');
    for(let ancestor=node;ancestor;ancestor=ancestor.parentElement)if(ancestor.tagName==='DETAILS')ancestor.open=true;
    if(id==='capture-title'){$('capture-drawer').open=true;node=$('capture-fields').disabled?node:$('target');}
    if(id==='manual')node=$('manual-search');
    if(id==='preparation'){$('preparation').open=true;node=$('preparation');}
    if(!node.matches('input,button,select,textarea,summary,a'))node.tabIndex=-1;
    node.focus({preventScroll:true});node.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    for(const a of document.querySelectorAll('.product-rail nav a,.investigation-flow a')){if(a.hash==='#'+id)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');}
  }
  document.addEventListener('click',event=>{const link=event.target.closest('a[href^="#"]');if(!link)return;const id=link.hash.slice(1);if(!$(id))return;event.preventDefault();if(location.hash!==link.hash)history.pushState(null,'',link.hash);revealSection(id);});
  window.addEventListener('hashchange',()=>revealSection(location.hash.slice(1)));if(location.hash)revealSection(location.hash.slice(1));
}

displayScenario(); runtimeControls();

initPresentation();
renderHistoricalEvidence();
if (UI_REVIEW_ONLY) {
 fetchGoldenTerminal().then(terminal=>{historicalTerminal=terminal;renderHistoricalEvidence();}).catch(()=>{if($('view-mode').value!=='manual')$('historical-content').textContent='Historical CI01 evidence could not be loaded. Your investigation is unaffected.';});
}

async function bootstrapLoopbackCloud() {
  if (!loopbackOrigin(location.origin) || !adapter) return;
  try {
    const res = await fetch('/operator/local-config', { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    if (!data.ok || !data.fieldGuard?.pass) return;
    adapter.configure({
      provider: data.provider ?? 'debug',
      projectId: data.projectId,
      appId: data.appId,
      apiKey: data.apiKey,
      sparkConfirmed: true,
      debugToken: data.debugToken,
    });
    cloudConfigured = true;
    const setup = $('cloud-config')?.closest('details');
    if (setup) setup.hidden = true;
    $('cloud-config-state').textContent =
      'Loopback cloud session ready in memory only. Each synthetic review still needs preview and confirmation.';
    runtimeControls();
  } catch {
    /* manual path remains */
  }
}
void bootstrapLoopbackCloud();
