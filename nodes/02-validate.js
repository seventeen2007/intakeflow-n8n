// Run Once For All Items. One batch, exactly one envelope.
// Input records are synthetic only; discard raw fields after validation.
const batches = $input.all();
if (batches.length !== 1) throw new Error('Expected one batch envelope');
const source = batches[0].json;
if (!source || source.mode !== 'mock-only' || !Array.isArray(source.events) || source.events.length > 200) {
  throw new Error('Invalid or non-mock batch; maximum 200 events');
}
const keys = ['event_id','kind','amount_minor','currency','approval_hint','mock'];
const rows = source.events.map((event,index)=>{
  const row={row:index+1,event_id:null,status:'invalid',errors:[],event:null};
  if (!event || typeof event!=='object' || Array.isArray(event)) {
    row.errors.push('event:not_object'); return row;
  }
  if (typeof event.event_id==='string' && /^EV-[0-9]{3,8}$/.test(event.event_id)) row.event_id=event.event_id;
  else row.errors.push('event_id:synthetic_id_required');
  if (Object.keys(event).some(k=>!keys.includes(k))) row.errors.push('schema:unknown_fields');
  if (keys.some(k=>!Object.prototype.hasOwnProperty.call(event,k))) row.errors.push('schema:missing_fields');
  if (!['order','intake'].includes(event.kind)) row.errors.push('kind:unsupported');
  if (!Number.isSafeInteger(event.amount_minor) || event.amount_minor<0 || event.amount_minor>1000000000) row.errors.push('amount_minor:integer_range');
  else if (event.kind==='order' && event.amount_minor===0) row.errors.push('amount_minor:order_requires_positive');
  else if (event.kind==='intake' && event.amount_minor!==0) row.errors.push('amount_minor:intake_requires_zero');
  if (event.currency!=='IDR') row.errors.push('currency:IDR_required');
  if (typeof event.approval_hint!=='boolean') row.errors.push('approval_hint:boolean_required');
  if (!['ok','transient1','transient2','always_transient','permanent'].includes(event.mock)) row.errors.push('mock:unsupported');
  if (!row.errors.length) {
    row.status='validated';
    row.event={event_id:event.event_id,kind:event.kind,amount_minor:event.amount_minor,currency:event.currency,approval_hint:event.approval_hint,mock:event.mock};
  }
  return row;
});
return [{json:{mode:'mock-only',rows}}];
