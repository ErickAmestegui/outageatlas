import {mountProductExperience,mountAtlasDesign} from './experience.mjs';
const start=()=>{const result=mountProductExperience({semanticTarget:'evidence-intelligence'});if(result.mounted)mountAtlasDesign();};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
