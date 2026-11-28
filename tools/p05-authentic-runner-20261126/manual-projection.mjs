import{createHash}from'node:crypto';
import{ORDER,PLAN_ID}from'./protocol.mjs';
const string=x=>typeof x==='string'?x:null,integer=x=>Number.isSafeInteger(x)&&x>=0?x:null;
export const manualId=id=>createHash('sha256').update('manual-view:'+PLAN_ID+':'+id).digest('hex').slice(0,32);
export const stepForManualId=id=>ORDER.slice(0,4).find(x=>manualId(x)===id)??null;
// Every value crosses an explicit typed allowlist. Never copy a workspace or episode.
export function projectManualPackets(packets){return packets.map((p,i)=>({id:manualId(ORDER[i]),
 sources:p.workspace.sources.map(s=>({id:string(s.id),revision:integer(s.revision),text:string(s.text),hash:string(s.hash),provenance:string(s.provenance)})),
 observations:p.workspace.observations.map(o=>({id:string(o.id),sourceId:string(o.sourceId),sourceRevision:integer(o.sourceRevision),kind:string(o.kind),quote:string(o.quote),start:integer(o.start),end:integer(o.end),scope:{target:string(o.scope?.target),vantage:string(o.scope?.vantage),tool:string(o.scope?.tool),at:string(o.scope?.at)}}))}));}
export function projectManualState(state){return{steps:state.steps.slice(0,4).map(s=>({id:manualId(s.id),manual:s.manual?{status:s.manual.status,classification:s.manual.classification}:null,claim:!!s.claim}))};}
