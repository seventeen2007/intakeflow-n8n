import fs from 'node:fs';
const fixtures=JSON.parse(fs.readFileSync(new URL('./fixtures/events.json',import.meta.url),'utf8'));
const dir=new URL('./nodes/',import.meta.url);
const stages=[
 ['Synthetic batch','01-000000000001',`return [{json:{mode:"mock-only",events:${JSON.stringify(fixtures)}}}];`],
 ['Validate schema','02-000000000002',fs.readFileSync(new URL('02-validate.js',dir),'utf8')],
 ['Idempotency','03-000000000003',fs.readFileSync(new URL('03-dedup.js',dir),'utf8')],
 ['Route or hold','04-000000000004',fs.readFileSync(new URL('04-route.js',dir),'utf8')],
 ['Mock retry adapter','05-000000000005',fs.readFileSync(new URL('05-retry.js',dir),'utf8')],
 ['Redacted audit','06-000000000006',fs.readFileSync(new URL('06-audit.js',dir),'utf8')]
];
const nodes=[{parameters:{},id:'c018a200-0000-4000-8000-000000000000',name:'Manual trigger',type:'n8n-nodes-base.manualTrigger',typeVersion:1,position:[0,0]}];
for(const [name,suffix,jsCode] of stages){
 const number=Number(suffix.slice(0,2));
 nodes.push({parameters:{mode:'runOnceForAllItems',language:'javaScript',jsCode},
   id:'c018a200-0000-4000-80'+suffix,name,type:'n8n-nodes-base.code',typeVersion:2,position:[number*240,0]});
}
const connections={};
for(let i=0;i<nodes.length-1;i++) connections[nodes[i].name]={main:[[{node:nodes[i+1].name,type:'main',index:0}]]};
const workflow={name:'IntakeFlow — synthetic order UAT',nodes,connections,active:false,settings:{executionOrder:'v1',saveManualExecutions:false,saveDataSuccessExecution:'none',saveDataErrorExecution:'none',saveExecutionProgress:false},pinData:{},tags:[]};
fs.writeFileSync(new URL('./intakeflow.workflow.json',import.meta.url),JSON.stringify(workflow,null,2)+'\n');
