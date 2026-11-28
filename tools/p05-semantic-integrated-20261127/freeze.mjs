import fs from'node:fs';import path from'node:path';import{createHash}from'node:crypto';import{fileURLToPath}from'node:url';
const dir=path.dirname(fileURLToPath(import.meta.url)),sha=b=>createHash('sha256').update(b).digest('hex');
export const manifestHash=()=>{try{return sha(fs.readFileSync(path.join(dir,'source-manifest.json')));}catch{return null;}};
export const integrity=()=>{try{const m=JSON.parse(fs.readFileSync(path.join(dir,'source-manifest.json')));return Object.entries(m.files).every(([f,h])=>sha(fs.readFileSync(path.join(dir,f)))===h);}catch{return false;}};
