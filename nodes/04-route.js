// Approval decisions are simulated holds, never authorization or payments.
const batch=$input.first().json;
const threshold=500000; // Fictional IDR policy, boundary included.
for(const row of batch.rows) {
  row.route=null;
  if(row.status!=='unique') continue;
  const e=row.event;
  if(e.approval_hint || e.amount_minor>threshold) {
    row.status='approval_pending';
    row.route='manual_review';
  } else {
    row.status='ready';
    row.route=e.kind==='order'?'mock_order_record':'mock_intake_record';
  }
}
return [{json:batch}];
