import {currentObservations,deriveSuggestion,CATALOG} from './core.mjs';
import {observationChanges} from './review-delta.mjs';
import {rulesContrastForCi01Fixture} from './runtime-golden.mjs';
// References are recorded context, not proof of causal dependence. Every older revision is stale.
export function decisionImpact(episode,{includeRules=false}={}) {
 const correction=episode.observations.findLast(o=>o.version>1);if(!correction)return null;
 const previous=episode.observations.find(o=>o.id===correction.id&&o.version===correction.version-1);
 const visible=episode.decisions.filter(d=>includeRules||d.origin==='manual');
 const stale=visible.filter(d=>d.revision<episode.revision);
 const affected=stale.filter(d=>d.revision<correction.episodeRevision&&d.evidenceIds.includes(correction.id));
 const latest=currentObservations(episode).find(o=>o.id===correction.id);
 return {revision:episode.revision,previous,correction,latest,changes:observationChanges(previous,correction),affected,otherStale:stale.filter(d=>!affected.includes(d)),next:includeRules?deriveSuggestion(episode):null,latestCorrection:latest.version===correction.version};
}
/** Read-only contrast between rules, authentic CI01-A catalog id, and prompt-example bias. No superiority claim. */
export function authenticUtilityContrast(){
  const c=rulesContrastForCi01Fixture();
  const title=id=>CATALOG.find(p=>p.id===id)?.title??id;
  return {...c,rulesTitle:title(c.rulesCatalogId),modelTitle:title(c.modelCatalogId),disclaimer:'Recorded benchmark vs deterministic rules on a DNS-timeout fixture. Not a product recommendation.'};
}
