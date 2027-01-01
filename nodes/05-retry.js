// In-memory mock adapter: no network, waiting, clock, contacts or payments.
const batch=$input.first().json;
const times=[0,30,150]; // logical offsets; not actual waits
for(const row of batch.rows) {
  row.attempts=[];
  if(row.status!=='ready') continue;
  const mode=row.event.mock;
  for(let i=0;i<times.length;i++){
    const attempt=i+1;
    const outcome=mode==='permanent'?'permanent_failure':
      mode==='always_transient' || (mode==='transient1' && i===0) || (mode==='transient2' && i<2)?'transient_failure':'success';
    row.attempts.push({attempt,logical_offset_seconds:times[i],outcome});
    if(outcome==='success'){row.status='mock_success';break;}
    if(outcome==='permanent_failure'){row.status='dead_letter';row.errors=['adapter:permanent_failure'];break;}
    if(i===times.length-1){row.status='dead_letter';row.errors=['adapter:retry_exhausted'];}
  }
}
return [{json:batch}];
