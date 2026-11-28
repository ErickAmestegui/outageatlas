import{createWorkingProductServer}from'./product-server.mjs';import{createEvaluationServer,createManualComparisonServer}from'../p05-authentic-runner-20261126/server.mjs';import{integrity}from'./freeze.mjs';
if(!integrity())throw Error('SOURCE_INTEGRITY');
for(const[port,server]of[[8126,createWorkingProductServer()],[8127,createEvaluationServer()],[8128,createManualComparisonServer()]]){server.on('error',e=>{console.error(e.code);process.exitCode=1;});server.listen(port,'127.0.0.1',()=>console.log('P05 controlled workspace http://127.0.0.1:'+port+'/; no model operation at startup'));}
