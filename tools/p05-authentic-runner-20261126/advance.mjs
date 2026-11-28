// Shared fail-closed reservation barrier. Does not adjudicate or interpret output.
export function reservationBlock(state,id){
 if(state.stop)return 'STOPPED';
 const index=state.steps.findIndex(s=>s.id===id);if(index<0)return 'ORDER';
 const prior=state.steps.slice(0,index);if(prior.some(s=>!s.terminal))return 'ORDER';
 if(prior.some(s=>s.adjudicationCurrent!==true))return 'ADJUDICATION_REQUIRED';
 return null;
}
