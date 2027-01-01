import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {workflow,validateGraph,run,stage} from '../run-contract.mjs';
const expected=JSON.parse(fs.readFileSync(new URL('../fixtures/expectations.json',import.meta.url),'utf8'));
const make=(id='EV-100', changes={})=>({event_id:id,kind:'order',amount_minor:123,currency:'IDR',approval_hint:false,mock:'ok',...changes});
const report=()=>run();
test('workflow graph is manual, unpublished and credential-free',()=>assert.doesNotThrow(()=>validateGraph()));
test('source files match embedded node code',()=>{
 const names=['02-validate.js','03-dedup.js','04-route.js','05-retry.js','06-audit.js'];
 for(let i=0;i<names.length;i++)assert.equal(workflow.nodes[i+2].parameters.jsCode,fs.readFileSync(new URL('../nodes/'+names[i],import.meta.url),'utf8'));
});
test('all 18 fixture cases match manually specified outcomes',()=>{
 const r=report();assert.equal(r.total,expected.total);
 assert.deepEqual(r.counts,expected.counts);assert.equal(r.total_attempts,expected.total_attempts);
 assert.deepEqual(r.audit.map(x=>x.status),expected.statuses);
});
test('same business payload duplicate even with changed mock outcome',()=>assert.deepEqual(run([make(),make('EV-100',{mock:'permanent'})]).audit.map(r=>r.status),['mock_success','duplicate']));
test('changed currency rejected before dedup',()=>assert.equal(run([make(),make('EV-100',{currency:'USD'})]).audit[1].status,'invalid'));
test('conflict does not replace original fingerprint',()=>assert.deepEqual(run([make(),make('EV-100',{amount_minor:2}),make()]).audit.map(r=>r.status),['mock_success','conflict','duplicate']));
test('invalid identity not reserved; corrected record valid',()=>assert.deepEqual(run([make('EV-100',{amount_minor:'2'}),make()]).audit.map(r=>r.status),['invalid','mock_success']));
test('logical retry success schedule',()=>assert.deepEqual(run([make('EV-100',{mock:'transient2'})]).audit[0].attempts.map(a=>[a.logical_offset_seconds,a.outcome]),[[0,'transient_failure'],[30,'transient_failure'],[150,'success']]));
test('dead-letter on exhausted attempts with bounded retry',()=>{
 const r=run([make('EV-100',{mock:'always_transient'})]);
 assert.equal(r.dead_letter_queue.length,1);assert.equal(r.dead_letter_queue[0].attempts.length,3);
 assert.deepEqual(r.dead_letter_queue[0].errors,['adapter:retry_exhausted']);
});
test('permanent failure does not retry',()=>assert.equal(run([make('EV-100',{mock:'permanent'})]).dead_letter_queue[0].attempts.length,1));
test('zero order amount rejected',()=>assert.equal(run([make('EV-100',{amount_minor:0})]).audit[0].status,'invalid'));
test('zero intake is valid',()=>assert.equal(run([make('EV-100',{kind:'intake',amount_minor:0})]).audit[0].status,'mock_success'));
test('nonzero intake rejected',()=>assert.equal(run([make('EV-100',{kind:'intake'})]).audit[0].status,'invalid'));
test('boundary routes deterministically',()=>assert.deepEqual(run([make('EV-100',{amount_minor:500000}),make('EV-101',{amount_minor:500001})]).audit.map(x=>x.status),['mock_success','approval_pending']));
test('boolean true approval hint holds and does not invoke mock',()=>{
 const r=run([make('EV-100',{approval_hint:true,mock:'always_transient'})]);
 assert.equal(r.audit[0].status,'approval_pending');assert.equal(r.total_attempts,0);
});
test('boolean false is valid and routes',()=>assert.equal(run([make()]).audit[0].status,'mock_success'));
test('boolean or decimal amounts invalid',()=>assert.deepEqual(run([make('EV-100',{amount_minor:true}),make('EV-101',{amount_minor:0.99})]).audit.map(x=>x.status),['invalid','invalid']));
test('string approval hint invalid',()=>assert.equal(run([make('EV-100',{approval_hint:'false'})]).audit[0].status,'invalid'));
test('blank or external-looking id redacted',()=>{
 const x=run([make('private@example.invalid')]).audit[0];
 assert.equal(x.event_id,null);assert.ok(!JSON.stringify(x).includes('private@example.invalid'));
});
test('unknown fields redacted at validation',()=>{
 const x=stage(2,[{json:{mode:'mock-only',events:[make('EV-100',{extra:'SYNTHETIC-SECRET'})]}}]);
 assert.ok(!JSON.stringify(x).includes('SYNTHETIC-SECRET'));
 assert.equal(x[0].json.rows[0].event,null);
});
test('final report does not expose raw values or unknown fields',()=>{
 const r=JSON.stringify(report());for(const x of ['"amount_minor":','"approval_hint":','"currency":','SYNTHETIC-PRIVATE-CANARY'])assert.ok(!r.includes(x));
});
test('missing field and unsupported adapter fail closed',()=>{
 const e=make();delete e.mock;
 assert.equal(run([e]).audit[0].status,'invalid');
 assert.equal(run([make('EV-100',{mock:'real'})]).audit[0].status,'invalid');
});
test('empty batch reports zero counts',()=>{const r=run([]);assert.equal(r.total,0);assert.equal(r.total_attempts,0);});
test('non-mock envelope rejected before processing',()=>assert.throws(()=>stage(2,[{json:{mode:'live',events:[make()]}}]),/non-mock/));
test('oversize batch rejected',()=>assert.throws(()=>run(Array(201).fill(make())),/maximum 200/));
test('multiple envelopes rejected',()=>assert.throws(()=>stage(2,[{json:{}},{json:{}}]),/one batch/));
test('repeat failed row in same batch is suppressed',()=>assert.deepEqual(run([make('EV-100',{mock:'permanent'}),make()]).audit.map(r=>r.status),['dead_letter','duplicate']));
test('graph cannot gain an extra outbound node or publish flag',()=>{
 const w=structuredClone(workflow);w.active=true;assert.throws(()=>validateGraph(w));
 const g=structuredClone(workflow);g.nodes[1].credentials={x:{}};assert.throws(()=>validateGraph(g));
});
test('byte reproducibility of local serialized report',()=>assert.equal(JSON.stringify(report()),JSON.stringify(report())));
