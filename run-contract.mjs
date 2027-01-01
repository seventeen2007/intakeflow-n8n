// Executes the actual bundled n8n JavaScript node bodies in sequence with the
// narrow documented $input API. This is not n8n execution or a security sandbox.
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
const workflow=JSON.parse(fs.readFileSync(new URL('./intakeflow.workflow.json',import.meta.url),'utf8'));
export {workflow};
export function validateGraph(w=workflow){
 if(w.active!==false || w.nodes.length!==7 || w.nodes[0].type!=='n8n-nodes-base.manualTrigger') throw Error('Unsafe graph');
 const names=new Set(), ids=new Set();
 for(let i=0;i<w.nodes.length;i++){
  const n=w.nodes[i];
  if(names.has(n.name)||ids.has(n.id)||n.credentials)throw Error('Duplicate or credential-bearing node');
  names.add(n.name);ids.add(n.id);
  if(i>0&&(n.type!=='n8n-nodes-base.code'||n.typeVersion!==2||typeof n.parameters.jsCode!=='string')) throw Error('Unexpected node');
  if(i+1<w.nodes.length){
   const c=w.connections[n.name]?.main;
   if(JSON.stringify(c)!==JSON.stringify([[{node:w.nodes[i+1].name,type:'main',index:0}]])) throw Error('Unexpected connection');
  }else if(w.connections[n.name])throw Error('Extra sink connection');
 }
 if(Object.keys(w.connections).length!==6)throw Error('Unexpected edge count');
}
export function stage(index,items,w=workflow){
 const n=w.nodes[index];
 const $input={all:()=>structuredClone(items),first:()=>structuredClone(items[0])};
 const result=new Function('$input',n.parameters.jsCode)($input);
 if(!Array.isArray(result)||result.length!==1||!result[0].json) throw Error('Invalid node output');
 return result;
}
export function run(events,w=workflow){
 validateGraph(w);
 let items=events===undefined?stage(1,[{json:{}}],w):[{json:{mode:'mock-only',events}}];
 for(let i=2;i<w.nodes.length;i++)items=stage(i,items,w);
 return items[0].json;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const events=process.argv[2]?JSON.parse(fs.readFileSync(process.argv[2],'utf8')):undefined;
 process.stdout.write(JSON.stringify(run(events),null,2)+'\n');
}
