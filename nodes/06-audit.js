// Strict allowlist summary; never forward raw payload or arbitrary input.
const batch=$input.first().json;
const states=['invalid','duplicate','conflict','approval_pending','mock_success','dead_letter'];
const counts=Object.fromEntries(states.map(s=>[s,0]));
let totalAttempts=0;
const rows=batch.rows.map(row=>{
  if(!states.includes(row.status)) throw new Error('Unexpected unfinished row');
  counts[row.status]++;
  totalAttempts+=row.attempts.length;
  return {row:row.row,event_id:row.event_id,status:row.status,route:row.route,
          errors:row.errors.map(e=>String(e)),attempts:row.attempts.map(a=>({
            attempt:a.attempt,logical_offset_seconds:a.logical_offset_seconds,outcome:a.outcome}))};
});
return [{json:{mode:'mock-only',total:rows.length,counts,total_attempts:totalAttempts,
  approval_queue:rows.filter(r=>r.status==='approval_pending').map(r=>({row:r.row,event_id:r.event_id,route:r.route})),
  dead_letter_queue:rows.filter(r=>r.status==='dead_letter').map(r=>({row:r.row,event_id:r.event_id,errors:r.errors,attempts:r.attempts})),
  audit:rows}}];
