// Local evidence scan + navigation to Firebase AI Logic assistance. No laboratory APIs.
const $ = id => document.getElementById(id);
const node = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};

function scanEvidenceFromDom() {
  const items = [...($('evidence-list')?.children ?? [])];
  const rows = items.map(li => ({
    title: li.querySelector('h3')?.textContent?.trim() ?? '',
    meta: li.querySelector('.evidence-meta')?.textContent?.trim() ?? '',
    note: li.querySelector('.evidence-note')?.textContent?.trim() ?? '',
    warning: li.querySelector('.badge.warning')?.textContent?.trim() ?? '',
  }));
  const notes = [];
  if (!rows.length) notes.push('No confirmed observations yet. Record a report with source and time before comparing.');
  const toolErrors = rows.filter(r => /tool/i.test(r.warning + r.title));
  const httpSignals = rows.filter(r => /HTTP|503|502|504/i.test(r.title));
  if (toolErrors.length && httpSignals.length) {
    notes.push(
      'Possible scope mismatch: at least one tool failure coexists with an HTTP status report. A status from a failed tool may not measure the destination.'
    );
  }
  const hypotheses = rows.map(r => r.note).filter(n => /correct|unknown|failed/i.test(n));
  if (hypotheses.length) notes.push('Correction notes present — inspect Decision Impact before choosing the next check.');
  if (!notes.length && rows.length) notes.push('Reports are internally consistent at headline level. Root cause remains unresolved; use the manual for the next permitted check.');
  return { count: rows.length, rows, notes };
}

const panel = node('section');
panel.id = 'evidence-intelligence';
panel.className = 'evidence-intelligence-panel';
panel.setAttribute('aria-labelledby', 'intelligence-heading');
const title = node('h2', 'Evidence intelligence');
title.id = 'intelligence-heading';
panel.append(
  title,
  node(
    'p',
    'Quick local scan of your saved reports. Cloud catalog review uses Firebase AI Logic with App Check when you open assistance.'
  )
);

const label = node('p', 'On-device scan · no upload');
label.id = 'intelligence-capability';
const actions = node('div');
actions.className = 'intelligence-actions';
const scanBtn = node('button', 'Scan report consistency');
scanBtn.type = 'button';
const cloudBtn = node('button', 'Open cloud assistance');
cloudBtn.type = 'button';
const explain = node(
  'p',
  'Scanning reads the visible evidence list only. Model review stays optional and never overwrites your ledger.'
);
const detail = node('div');
detail.hidden = true;
const live = node('p', 'Ready.');
live.setAttribute('role', 'status');
live.setAttribute('aria-live', 'polite');
actions.append(scanBtn, cloudBtn);
panel.append(label, actions, explain, live, detail);
const host = $('runtime-title')?.closest('section') ?? $('workspace');
host?.prepend(panel);

function manual() {
  return $('view-mode')?.value === 'manual';
}
function isolate() {
  const blocked = manual();
  panel.hidden = blocked;
  if (blocked) {
    detail.replaceChildren();
    detail.hidden = true;
    live.textContent = 'Manual comparison hides assistance tools.';
  }
}
$('view-mode')?.addEventListener('change', isolate);
$('open-assistance')?.addEventListener('click', () => queueMicrotask(isolate));
const container = $('assistance-workspace');
if (container) new MutationObserver(isolate).observe(container, { attributes: true, attributeFilter: ['hidden'] });
isolate();

scanBtn.addEventListener('click', () => {
  if (manual()) return;
  const result = scanEvidenceFromDom();
  detail.replaceChildren();
  detail.hidden = false;
  detail.append(node('h3', `${result.count} report${result.count === 1 ? '' : 's'} in this revision`));
  const ul = node('ul');
  for (const note of result.notes) {
    const li = node('li', note);
    ul.append(li);
  }
  detail.append(ul);
  if (result.rows.length) {
    const list = node('ol');
    for (const row of result.rows) {
      const li = node('li');
      li.append(node('strong', row.title), node('p', row.meta, 'quiet'));
      list.append(li);
    }
    detail.append(list);
  }
  live.textContent = 'Local scan complete. No model request was sent.';
});

cloudBtn.addEventListener('click', () => {
  if (manual()) return;
  $('open-assistance')?.click();
  const prep = $('preparation');
  if (prep) prep.open = true;
  $('runtime-title')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  live.textContent = 'Assistance workspace opened. Confirm each cloud review explicitly.';
});