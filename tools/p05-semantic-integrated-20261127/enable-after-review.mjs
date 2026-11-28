import fs from'node:fs';import path from'node:path';import{fileURLToPath}from'node:url';import{BUILD}from'./legacy/core.mjs';import{integrity,manifestHash}from'./freeze.mjs';
// Principal tool only after an independent decision and fresh group-specific user consent. Never invoked by a page or test.
const[group,expected,workRef,userRef]=process.argv.slice(2),nonce=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(x);
if(!['diagnostic','generalization'].includes(group)||!integrity()||expected!==manifestHash()||!nonce(workRef)||!nonce(userRef)||workRef===userRef)throw Error('APPROVAL_INCOMPLETE');
const directory=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../verification/podio/p05/semantic-integrated-20261127/state');fs.mkdirSync(directory,{recursive:true});
if(fs.readdirSync(directory).some(f=>f.endsWith('-claim.json')&&((group==='diagnostic'&&f.startsWith('DIAG_'))||(group==='generalization'&&f.startsWith('GEN_')))))throw Error('SINGLE_USE');
const file=path.join(directory,group+'-approval.json'),fd=fs.openSync(file,'wx');try{fs.writeFileSync(fd,JSON.stringify({group,build:BUILD,manifestHash:expected,workApproved:true,userAuthorized:true,workRef,userRef,at:new Date().toISOString()},null,2));fs.fsyncSync(fd);}finally{fs.closeSync(fd);}console.log('Approval recorded for '+group+' only. No model operation or reservation.');
