// Reproducible isolated native n8n smoke test; requires existing n8n CLI.
// Uses a temporary local profile and does not start a user-facing server.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
const cli=process.env.N8N_BIN||'n8n';
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'intakeflow-smoke-'));
const env={PATH:process.env.PATH||'/usr/bin:/bin',HOME:profile,TMPDIR:os.tmpdir(),LANG:'C.UTF-8',
 N8N_USER_FOLDER:profile,N8N_DIAGNOSTICS_ENABLED:'false',
 N8N_VERSION_NOTIFICATIONS_ENABLED:'false',N8N_TEMPLATES_ENABLED:'false',
 N8N_PERSONALIZATION_ENABLED:'false',N8N_ENFORCE_SETTINGS_FILE_PERMISSIONS:'true',
 N8N_PORT:'17980',N8N_LISTEN_ADDRESS:'127.0.0.1',N8N_RUNNERS_BROKER_PORT:'17981',N8N_RUNNERS_BROKER_LISTEN_ADDRESS:'127.0.0.1',
 N8N_RUNNERS_ENABLED:'true',N8N_RUNNERS_MODE:'internal',N8N_LOG_LEVEL:'info',
 N8N_BLOCK_ENV_ACCESS_IN_NODE:'true'};
function cmd(...args){
 const out=spawnSync(cli,args,{env,encoding:'utf8',timeout:120000,maxBuffer:16*1024*1024});
 if(out.error||out.status!==0)throw Error('n8n command failed: '+args[0]+'; '+(out.error?.message||'exit '+out.status+' signal '+(out.signal||'none'))+'\n'+out.stderr.slice(-1500)+'\n'+out.stdout.slice(-1500));
 return out.stdout;
}
function locateReport(value,found){
 if(!value||typeof value!=='object')return;
 if(value.mode==='mock-only' && value.total===18 && Array.isArray(value.audit) && value.counts)found.push(value);
 for(const child of Object.values(value))locateReport(child,found);
}
function extractReport(out){
 const candidates=[];
 // The CLI raw output is JSON. Some releases prepend log messages.
 for(let i=0;i<out.length;i++){
  if(!'[{' .includes(out[i]))continue;
  const stack=[];let quote=false,escaped=false;
  for(let j=i;j<out.length;j++){
   const c=out[j];
   if(quote){if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c==='"')quote=false;continue;}
   if(c==='"'){quote=true;continue;}
   if(c==='{'||c==='[')stack.push(c);
   else if(c==='}'||c===']'){
    const top=stack.pop();if((c==='}'&&top!=='{')||(c===']'&&top!=='['))break;
    if(!stack.length){
     try{const v=JSON.parse(out.slice(i,j+1));locateReport(v,candidates);i=j;}catch{}
     break;
    }
   }
  }
 }
 if(!candidates.length)throw Error('Native execution output did not contain final report; do not claim success');
 return candidates;
}
try{
 const version=cmd('--version').trim();
 cmd('import:workflow','--input='+path.join(root,'intakeflow.workflow.json'));
 const exp=path.join(profile,'exported.json');
 cmd('export:workflow','--all','--output='+exp);
 const raw=JSON.parse(fs.readFileSync(exp,'utf8'));
 const workflows=Array.isArray(raw)?raw:raw.workflows;
 assert.equal(workflows.length,1,'isolated import must have one workflow');
 const w=workflows[0];
 assert.equal(w.name,'IntakeFlow — synthetic order UAT');
 assert.ok(w.id);assert.notEqual(w.active,true,'must stay inactive');
 assert.equal(w.nodes.length,7);
 const out=cmd('execute','--id='+w.id,'--rawOutput');
 if(process.env.N8N_SMOKE_DEBUG_OUTPUT) fs.writeFileSync(process.env.N8N_SMOKE_DEBUG_OUTPUT,out,{flag:'wx'});
 const reports=extractReport(out);
 const expected=JSON.parse(fs.readFileSync(path.join(root,'fixtures/report.json'),'utf8'));
 const report=reports.find(r=>{try{assert.deepEqual(r,expected);return true}catch{return false}});
 assert.ok(report,'native n8n report differs from contract evidence');
 console.log(JSON.stringify({runtime:version,imported:true,active:w.active===true,
   graph_nodes:w.nodes.length,executed:true,report_matches_exactly:true,total:report.total,
   counts:report.counts,total_attempts:report.total_attempts},null,2));
}finally{
 fs.rmSync(profile,{recursive:true,force:true});
}
