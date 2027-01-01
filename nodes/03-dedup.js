// Deterministic, batch-local deduplication. Mock failure mode is not business data.
const batch=$input.first().json;
const seen=new Map();
for(const row of batch.rows) {
  if(row.status!=='validated') continue;
  const e=row.event;
  const signature=JSON.stringify([e.kind,e.amount_minor,e.currency,e.approval_hint]);
  if(seen.has(e.event_id)) {
    row.status=seen.get(e.event_id)===signature?'duplicate':'conflict';
    row.errors=[row.status==='duplicate'?'idempotency:exact_business_replay':'idempotency:changed_business_payload'];
  } else {
    seen.set(e.event_id,signature); row.status='unique';
  }
}
return [{json:batch}];
