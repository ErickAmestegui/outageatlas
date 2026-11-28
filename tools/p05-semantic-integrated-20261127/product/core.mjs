export const SCHEMA_VERSION = 1;
export const CATALOG_VERSION = 'oa-manual-f52-en-1';
export const BUILD = 'oa-evidence-p05-semantic-integrated-20261127-1';
export const MAX_BYTES = 1024 * 1024;
const LIMIT = 300;
const deepFreeze = x => { Object.values(x).forEach(v => { if (v && typeof v === 'object') deepFreeze(v); }); return Object.freeze(x); };
export const OUTCOMES = deepFreeze({
  dns: { timeout: 'DNS timeout', negative: 'NXDOMAIN / negative answer', no_data: 'NOERROR without requested data', servfail: 'SERVFAIL response', resolved: 'DNS answer received', tool_error: 'Tool error / permission denied', unknown: 'Incomplete / unclassified' },
  service: { tcp_timeout: 'TCP timeout', tcp_refused: 'TCP connection refused', tcp_connected: 'TCP connection established', tls_error: 'TLS error', http_response: 'HTTP response received', tool_error: 'Tool error / permission denied', unknown: 'Incomplete / unclassified' }
});
const source = 'F52_Experimento/02_Manual_fuerte.md · read-only catalogue; English adaptation, M004';
const p = (id, family, title, goal, prerequisite, steps, outcomes) => ({ id, family, title, goal, prerequisite, steps, outcomes, source, version: CATALOG_VERSION, review: 'Adapted from F52; independent domain review pending' });
export const CATALOG = deepFreeze([
  p('PEDIR_DATOS', 'shared', 'Define the missing evidence', 'Make the next observation interpretable.', 'None. Use when scope or evidence is incomplete.', ['Identify the intended operation and exact hostname, protocol and port where applicable.', 'Ask for the observation time, source, client/interface and the exact result. Keep unknown fields unknown.'], ['A scoped observation can be recorded.', 'Missing details remain unknown; abstain from a cause.']),
  p('HERRAMIENTA_VALIDAR', 'shared', 'Validate the tool result', 'Separate a measurement from a failed attempt.', 'An explicitly recorded tool error.', ['Ask whether the approved read-only tool actually ran and whether output was complete.', 'Record the permission, parser or execution error separately. Obtain an approved alternative observation if available.'], ['Interpretable output becomes new evidence.', 'No result is available; destination status stays unknown.']),
  p('ALINEAR', 'shared', 'Align the observations', 'Separate conflicting contexts and times.', 'At least two current observations.', ['Compare target, operation, source, interface and observation time without discarding either report.', 'Ask for one comparable observation that could separate the open hypotheses. Do not merge different targets into one incident claim.'], ['Comparable observations support a bounded comparison.', 'Different contexts or times leave the cause unresolved.']),
  p('DNS_COMPARAR', 'dns', 'Compare a DNS observation', 'Distinguish a context-specific answer from a wider resolution symptom.', 'DNS timeout/SERVFAIL, exact name and type, plus an approved comparison context.', ['Keep the exact hostname and query type. Ask the authorized operator for a result from the approved comparison context.', 'Record resolver/context, time, answer or failure as another observation. Change only one comparison variable.'], ['Different answers narrow the context, not the root cause.', 'A second timeout still does not identify the responsible component.']),
  p('DNS_TIPO', 'dns', 'Check the requested DNS type', 'Separate name existence from absence of the requested record.', 'Negative/no-data DNS answer with exact name and query type.', ['Read the recorded response code and requested type for the exact name.', 'Ask for approved evidence of name/type expectations. Keep an alias and its destination distinct.'], ['NXDOMAIN and NOERROR without data remain distinct.', 'An answer does not prove the application is reachable.']),
  p('DNS_CONTEXTO', 'dns', 'Review the resolution context', 'Bound an answer to its client and resolution view.', 'A scoped DNS observation.', ['Ask the authorized operator to identify suffix, VPN/view and resolution source using approved read-only records.', 'Record differences without changing resolver settings or approved files.'], ['Context explains which comparison is meaningful.', 'Unexamined views remain unknown.']),
  p('DNS_CONFIRMAR', 'dns', 'Confirm the DNS expectation', 'Compare the answer with an approved owner source.', 'A scoped DNS observation and owner evidence available.', ['Consult approved owner inventory or authoritative evidence for that exact name and type.', 'Record source, time and TTL if supplied; preserve the original resolver observation.'], ['An expectation is documented for that scope.', 'No owner evidence means the expected answer is still unknown.']),
  p('TCP_PUERTO', 'service', 'Check the documented service endpoint', 'Distinguish TCP establishment, refusal and timeout.', 'Scoped service evidence with documented protocol and port.', ['Ask for an approved read-only result for the documented hostname and port from the same context.', 'Keep protocol, family/interface and observation time. Do not scan or substitute a direct-IP URL.'], ['Established, refused and timed out are distinct observations.', 'A timeout alone does not identify a firewall, host or service cause.']),
  p('TLS_METADATOS', 'service', 'Review visible TLS metadata', 'Separate transport availability from a TLS identity or time issue.', 'A recorded TLS error for HTTPS, or established TCP for HTTPS.', ['Read the exact visible TLS error, expected hostname, clock and certificate metadata if available.', 'Preserve hostname and certificate validation. Do not bypass TLS validation.'], ['A specific TLS symptom can be documented.', 'Unverified certificate or clock information remains unknown.']),
  p('HTTP_ESTADO', 'service', 'Interpret the HTTP response', 'Separate an observed response from an assumed service failure.', 'A recorded HTTP status for an HTTP(S) target.', ['Read the status, route and request context already observed with an approved read-only operation.', 'Ask whether a known intermediary responded. Never include authentication secrets in the record.'], ['An HTTP response is evidence of a responder for that request.', 'An error status does not prove that the backend is stopped.']),
  p('SERVICIO_ESTADO', 'service', 'Ask the service owner', 'Compare the symptom with authorized owner evidence.', 'Scoped service evidence and owner evidence available.', ['Ask the responsible owner for permitted read-only listener, service or maintenance evidence.', 'Record the supplied evidence and scope without applying changes or collecting credentials.'], ['Owner evidence narrows hypotheses.', 'Without access, leave the service state unknown.']),
  p('CONTROL_SERVICIO', 'service', 'Compare the intended operation', 'Check availability of the operation that actually matters.', 'Scoped service evidence and an approved comparison context.', ['Keep hostname, protocol and port. Ask for the approved functional read-only control in a comparable context.', 'Do not treat ping failure, CORS or an unrelated port as proof that this operation fails.'], ['A successful operation bounds a false alarm to the tested scope.', 'A failed or incomparable control leaves other hypotheses open.']),
  p('DOCUMENTAR', 'shared', 'Document the bounded finding', 'Keep facts and hypotheses separate.', 'At least one confirmed observation.', ['List observation IDs, times and scope. State what is still unknown.', 'Keep hypotheses conditional; do not declare a root cause from a single symptom.'], ['A traceable handoff is available.', 'The case may remain unresolved.']),
  p('ESCALAR', 'shared', 'Prepare an authorized handoff', 'Stop before privileged or disruptive investigation.', 'At least one confirmed observation.', ['Record known facts, open hypotheses and the next evidence needed.', 'Share only permitted evidence with the responsible owner; never credentials or private records by default.'], ['A responsible person can continue safely.', 'Escalation is not a confirmed diagnosis.'])
]);
export function fail(message) { throw new Error(message); }
function exact(x, keys, where) {
  if (!x || typeof x !== 'object' || Array.isArray(x) || Object.keys(x).length !== keys.length || !keys.every(k => Object.hasOwn(x, k))) fail(`${where}: unexpected or missing fields.`);
}
function text(x, max, where, empty = false) { if (typeof x !== 'string' || x.length > max || (!empty && !x.trim()) || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(x)) fail(`${where}: invalid text (limit ${max}).`); }
const idRE = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
function id(x) { if (typeof x !== 'string' || !idRE.test(x)) fail('Invalid ID.'); }
function time(x) { if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x) || !Number.isFinite(Date.parse(x)) || new Date(x).toISOString() !== x) fail('Invalid timestamp.'); }
export const newId = () => globalThis.crypto.randomUUID();
const now = () => new Date().toISOString();
export function createEpisode(title = 'Untitled investigation', at = now()) { text(title, 120, 'Title'); time(at); return { schemaVersion: SCHEMA_VERSION, catalogVersion: CATALOG_VERSION, id: newId(), title: title.trim(), createdAt: at, updatedAt: at, revision: 0, importedFrom: null, observations: [], decisions: [] }; }
const inputKeys = ['family','outcome','target','protocol','port','queryType','httpStatus','context','source','observedAt','note','hypothesis','comparisonAvailable','ownerAvailable','authorized'];
function checkInput(x) {
  exact(x, inputKeys, 'Observation');
  if (!Object.hasOwn(OUTCOMES, x.family) || !Object.hasOwn(OUTCOMES[x.family], x.outcome)) fail('Choose a supported family and result.');
  for (const [k,max] of [['target',200],['context',200],['source',200],['note',2000],['hypothesis',1000]]) text(x[k], max, k, ['note','hypothesis'].includes(k));
  time(x.observedAt);
  for (const k of ['comparisonAvailable','ownerAvailable']) if (typeof x[k] !== 'boolean') fail(`${k}: expected a boolean.`);
  if (x.authorized !== true) fail('Confirm that this target and read-only scope are authorized.');
  if (x.family === 'dns') {
    if (x.protocol !== 'dns' || x.port !== null || x.httpStatus !== null || !['A','AAAA','CNAME','MX','TXT','OTHER'].includes(x.queryType)) fail('DNS requires a query type and no service fields.');
  } else {
    if (!['tcp','http','https'].includes(x.protocol) || !Number.isInteger(x.port) || x.port < 1 || x.port > 65535 || x.queryType !== null) fail('Service requires a protocol and a port from 1 to 65535.');
    if (x.outcome === 'http_response') {
      if (!['http','https'].includes(x.protocol) || !Number.isInteger(x.httpStatus) || x.httpStatus < 100 || x.httpStatus > 599) fail('HTTP response requires HTTP(S) and a status from 100 to 599.');
    } else if (x.httpStatus !== null) fail('Only an HTTP response can have an HTTP status.');
    if (x.outcome === 'tls_error' && x.protocol !== 'https') fail('A TLS error requires HTTPS in this catalogue.');
  }
  return x;
}
export function normalizeInput(value) { const x = structuredClone(value); for (const k of ['target','context','source','note']) if (typeof x[k] === 'string') x[k] = x[k].trim(); return checkInput(x); }
export function currentObservations(ep, revision = ep.revision) { const m = new Map(); ep.observations.filter(o => o.episodeRevision <= revision).forEach(o => m.set(o.id,o)); return [...m.values()]; }
export function availability(ep, catalogId) {
  const proc = CATALOG.find(p => p.id === catalogId); if (!proc) return { allowed: false, reason: 'Unknown catalogue ID.' };
  const obs = currentObservations(ep); const dns = obs.filter(o => o.family === 'dns' && !['tool_error','unknown'].includes(o.outcome)); const svc = obs.filter(o => o.family === 'service' && !['tool_error','unknown'].includes(o.outcome));
  const ok = ({ PEDIR_DATOS: true, HERRAMIENTA_VALIDAR: obs.some(o => o.outcome === 'tool_error'), ALINEAR: obs.length >= 2, DNS_COMPARAR: dns.some(o => ['timeout','servfail'].includes(o.outcome) && o.comparisonAvailable), DNS_TIPO: dns.some(o => ['negative','no_data'].includes(o.outcome)), DNS_CONTEXTO: dns.length > 0, DNS_CONFIRMAR: dns.some(o => o.ownerAvailable), TCP_PUERTO: svc.length > 0, TLS_METADATOS: svc.some(o => o.protocol === 'https' && ['tls_error','tcp_connected'].includes(o.outcome)), HTTP_ESTADO: svc.some(o => o.outcome === 'http_response'), SERVICIO_ESTADO: svc.some(o => o.ownerAvailable), CONTROL_SERVICIO: svc.some(o => o.comparisonAvailable), DOCUMENTAR: obs.length > 0, ESCALAR: obs.length > 0 })[catalogId];
  return { allowed: !!ok, reason: ok ? 'Recorded prerequisites met. The operator must still obtain any new evidence.' : proc.prerequisite };
}
export function deriveSuggestion(ep) {
  const obs = currentObservations(ep); const last = ep.observations.filter(o => o.episodeRevision <= ep.revision).at(-1); let catalogId = 'PEDIR_DATOS'; let reason = 'Define scope and obtain a confirmed observation first.';
  if (last) {
    if (last.outcome === 'tool_error') { catalogId = 'HERRAMIENTA_VALIDAR'; reason = 'A tool error is not a measurement of destination availability.'; }
    else if (last.outcome === 'unknown') reason = 'The recorded result is incomplete; do not infer a cause.';
    else if (obs.length > 1) { catalogId = 'ALINEAR'; reason = 'Align the current observations before combining their conclusions.'; }
    else if (last.family === 'dns') {
      catalogId = ['negative','no_data'].includes(last.outcome) ? 'DNS_TIPO' : ['timeout','servfail'].includes(last.outcome) && last.comparisonAvailable ? 'DNS_COMPARAR' : 'DNS_CONTEXTO';
      reason = last.outcome === 'resolved' ? 'A DNS answer does not establish application availability.' : 'A single DNS result leaves the cause open; distinguish answer, type and context.';
    } else {
      catalogId = last.outcome === 'http_response' ? 'HTTP_ESTADO' : last.outcome === 'tls_error' ? 'TLS_METADATOS' : 'TCP_PUERTO';
      reason = 'Limit this finding to the recorded endpoint, context and time.';
    }
  }
  return { catalogId, reason, evidenceIds: obs.map(o => o.id), uncertainty: 'Root cause is not established. No automatic diagnosis or repair.', hypotheses: last?.outcome === 'tool_error' ? 'The measurement may be unavailable. Destination state is unknown.' : last?.family === 'dns' ? 'Name/type expectation, resolution context or path may differ. These are possibilities, not observed facts.' : last?.family === 'service' ? 'Endpoint, transport, TLS, application or an intermediary may explain the symptom. None is confirmed.' : 'There is not enough evidence to form a bounded hypothesis.' };
}
const manualReason = 'Chosen by the operator from the shared manual; not a model or rules recommendation.';
export function recordObservation(ep, value, editId = null, at = now()) {
  assertEpisode(ep); const input = normalizeInput(value); time(at);
  if (at < ep.updatedAt) fail('The recording clock precedes the saved revision. Check the device clock.');
  if (Date.parse(input.observedAt) > Date.parse(at) + 300000) fail('Observation time is more than five minutes in the future.');
  if (ep.observations.length >= LIMIT) fail('This episode reached 300 revisions. Export it and start a separate episode.');
  const prior = editId ? currentObservations(ep).find(o => o.id === editId) : null;
  if (editId && !prior) fail('The observation to correct no longer exists.');
  const next = structuredClone(ep); next.revision++; next.updatedAt = at;
  next.observations.push({ ...input, id: prior?.id ?? newId(), version: (prior?.version ?? 0) + 1, episodeRevision: next.revision, recordedAt: at, confirmed: true });
  const s = deriveSuggestion(next);
  next.decisions.push({ id: newId(), revision: next.revision, catalogId: s.catalogId, origin: 'rules', evidenceIds: s.evidenceIds, reason: s.reason, createdAt: at });
  assertEpisode(next); return next;
}
export function selectManual(ep, catalogId, at = now()) {
  assertEpisode(ep); time(at); if (at < ep.updatedAt) fail('The recording clock precedes the saved revision.');
  if (!availability(ep,catalogId).allowed) fail('Procedure prerequisites are not satisfied.');
  if (ep.decisions.length >= 600) fail('Decision limit reached. Export this episode before continuing.');
  const next = structuredClone(ep); next.updatedAt = at; next.decisions.push({ id: newId(), revision: ep.revision, catalogId, origin: 'manual', evidenceIds: currentObservations(ep).map(o => o.id), reason: manualReason, createdAt: at }); return assertEpisode(next);
}
export function createContext(ep) { return { episodeId: ep.id, revision: ep.revision, catalogVersion: ep.catalogVersion, evidenceIds: currentObservations(ep).map(o => o.id) }; }
export function isContextCurrent(context, ep) { return !!context && !!ep && context.episodeId === ep.id && context.revision === ep.revision && context.catalogVersion === CATALOG_VERSION && Array.isArray(context.evidenceIds) && JSON.stringify(context.evidenceIds) === JSON.stringify(currentObservations(ep).map(o => o.id)); }
export function searchCatalog(query = '', family = 'all') { const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean); return CATALOG.filter(p => (family === 'all' || p.family === family || p.family === 'shared') && terms.every(t => [p.id,p.title,p.goal,p.prerequisite,...p.steps,...p.outcomes].join(' ').toLowerCase().includes(t))); }
export function assertEpisode(ep) {
  exact(ep,['schemaVersion','catalogVersion','id','title','createdAt','updatedAt','revision','importedFrom','observations','decisions'],'Episode');
  if (ep.schemaVersion !== SCHEMA_VERSION || ep.catalogVersion !== CATALOG_VERSION) fail('Unsupported episode or catalogue version.');
  id(ep.id); text(ep.title,120,'Title'); time(ep.createdAt); time(ep.updatedAt); if (ep.updatedAt < ep.createdAt) fail('Episode times are inconsistent.');
  if (ep.importedFrom !== null) { exact(ep.importedFrom,['episodeId','importedAt'],'Import provenance'); id(ep.importedFrom.episodeId); time(ep.importedFrom.importedAt); if (ep.importedFrom.episodeId === ep.id) fail('Imported copy must have a separate ID.'); }
  if (!Array.isArray(ep.observations) || ep.observations.length > LIMIT || !Number.isInteger(ep.revision) || ep.revision !== ep.observations.length || !Array.isArray(ep.decisions) || ep.decisions.length > 900) fail('Invalid revision or record count.');
  const versions = new Map(); let previous = ep.createdAt;
  ep.observations.forEach((o,i) => {
    exact(o,[...inputKeys,'id','version','episodeRevision','recordedAt','confirmed'],'Evidence');
    checkInput(Object.fromEntries(inputKeys.map(k => [k,o[k]]))); id(o.id); time(o.recordedAt);
    if (o.confirmed !== true || o.episodeRevision !== i+1 || o.version !== (versions.get(o.id) ?? 0)+1 || o.recordedAt < previous || o.recordedAt > ep.updatedAt || Date.parse(o.observedAt) > Date.parse(o.recordedAt)+300000) fail('Evidence history is inconsistent.');
    versions.set(o.id,o.version); previous = o.recordedAt;
  });
  const decisionIds = new Set(); const receipts = new Set(); let previousRevision = 0; previous = ep.createdAt;
  ep.decisions.forEach(d => {
    exact(d,['id','revision','catalogId','origin','evidenceIds','reason','createdAt'],'Decision'); id(d.id); time(d.createdAt); text(d.reason,600,'Decision reason');
    if (decisionIds.has(d.id) || !Number.isInteger(d.revision) || d.revision < 0 || d.revision > ep.revision || !['manual','rules'].includes(d.origin) || !Array.isArray(d.evidenceIds) || new Set(d.evidenceIds).size !== d.evidenceIds.length || d.createdAt < previous || d.createdAt > ep.updatedAt) fail('Decision history is inconsistent.');
    if (d.revision < previousRevision || (d.revision < ep.revision && d.createdAt > ep.observations[d.revision].recordedAt)) fail('Decision revision order or chronology is invalid.');
    const snapshot = { ...ep, revision: d.revision, observations: ep.observations.slice(0,d.revision) }; const current = currentObservations(snapshot);
    if ((d.revision > 0 && d.createdAt < snapshot.observations.at(-1).recordedAt) || JSON.stringify(d.evidenceIds) !== JSON.stringify(current.map(o => o.id)) || !availability(snapshot,d.catalogId).allowed) fail('Decision references or prerequisites are invalid.');
    if (d.origin === 'rules') {
      if (d.revision === 0 || receipts.has(d.revision) || d.revision !== receipts.size+1) fail('Expected exactly one ordered rules receipt per evidence revision.');
      const s = deriveSuggestion(snapshot); if (s.catalogId !== d.catalogId || s.reason !== d.reason) fail('Rules receipt does not match its evidence revision.'); receipts.add(d.revision);
    } else if (d.reason !== manualReason || (d.revision > 0 && !receipts.has(d.revision))) fail('Manual provenance or preceding rules receipt is invalid.');
    decisionIds.add(d.id); previous = d.createdAt; previousRevision = d.revision;
  });
  if (receipts.size !== ep.revision) fail('Missing rules receipt for an evidence revision.');
  return ep;
}
export function assertContinuation(previous, next) {
  assertEpisode(previous); assertEpisode(next);
  for (const key of ['schemaVersion','catalogVersion','id','title','createdAt','importedFrom']) if (JSON.stringify(previous[key]) !== JSON.stringify(next[key])) fail('Episode identity cannot change during a continuation. Import as a separate episode.');
  if (next.revision < previous.revision || next.updatedAt < previous.updatedAt || previous.observations.some((o,i) => JSON.stringify(o) !== JSON.stringify(next.observations[i])) || previous.decisions.some((d,i) => JSON.stringify(d) !== JSON.stringify(next.decisions[i]))) fail('A saved revision or history cannot be removed or rewritten.');
  return next;
}
// Reject duplicate (including escaped) keys and excessive nesting before parsing an import.
function checkJSON(raw) {
  const tokens = raw.match(/"(?:[^"\\]|\\.)*"|[{}\[\]:]/g) ?? []; const stack = [];
  for (let i=0;i<tokens.length;i++) { const t = tokens[i]; if (t === '{') stack.push(new Set()); else if(t === '[') stack.push(null); else if(t === '}' || t === ']') stack.pop(); else if(t.startsWith('"') && tokens[i+1] === ':') { const key = JSON.parse(t); const set = stack.at(-1); if (!set || set.has(key) || ['__proto__','constructor','prototype'].includes(key)) fail('Import contains duplicate or unsafe keys.'); set.add(key); } if (stack.length > 24) fail('Import nesting is too deep.'); }
}
export function exportEpisode(ep, at = now()) { assertEpisode(ep); time(at); const raw = JSON.stringify({ format:'outageatlas-evidence', version:1, exportedAt:at, episode:ep },null,2); if (new TextEncoder().encode(raw).length > MAX_BYTES) fail('Export exceeds the 1 MiB limit.'); return raw; }
export function importEpisode(raw, at = now()) {
  if (typeof raw !== 'string' || new TextEncoder().encode(raw).length > MAX_BYTES) fail('Choose a JSON export no larger than 1 MiB.');
  let parsed; try { parsed = JSON.parse(raw); } catch { fail('Import is not valid JSON.'); } checkJSON(raw);
  exact(parsed,['format','version','exportedAt','episode'],'Export'); if (parsed.format !== 'outageatlas-evidence' || parsed.version !== 1) fail('Unsupported export format or version.'); time(parsed.exportedAt); time(at); assertEpisode(parsed.episode);
  const ep = structuredClone(parsed.episode); ep.importedFrom = { episodeId:ep.id, importedAt:at }; ep.id = newId(); ep.title = `${ep.title.slice(0,104)} (imported copy)`; return assertEpisode(ep);
}
