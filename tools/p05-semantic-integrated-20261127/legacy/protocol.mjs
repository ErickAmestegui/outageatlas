export const PLAN_ID='P05-WORK-FOUR-LOCAL-ONE-CLOUD-20261126';
export const ORDER=['LOCAL_07','LOCAL_04','LOCAL_02','LOCAL_10','CLOUD_DNS'];
export const CASE_IDS=['DEV-EI-P05-07','DEV-EI-P05-04','DEV-EI-P05-02','DEV-EI-P05-10'];
export const LIMITS=Object.freeze({local:4,cloud:1,appCheckExchange:1,dispatchMs:90000,preparationMs:30000,preflightMs:30000,localReserve:2048,cloudReserve:512,additionalUSD:0});
export const CAPABILITIES=Object.freeze({expectedInputs:[{type:'text',languages:['en']}],expectedOutputs:[{type:'text',languages:['en']}]});
export const STOP_CODES=['MODEL_UNAVAILABLE','CONTEXT','CANCELLED','STALE','WORKER','BUILD','ORIGIN','SDK','INFERENCE','AUDIT_STORAGE','COMMIT_UNCERTAIN','AUDIT_CONFLICT','INVALID_RESPONSE','APP_CHECK','QUOTA','TRANSPORT','CONFIG','SESSION_RELOAD'];
export const stopFor=record=>!record || STOP_CODES.includes(record.receipt?.code) || record.semantic?.rejected===true || record.receipt?.lifecycle?.persistence!=='stored';
export const noAuthority=Object.freeze({workApproved:false,userAuthorized:false});
