// Read-only comparison of the saved Event Sheet against canonical Planning.
// Never infer that a PO is current from matching inputs or a booking label.
const clean=x=>typeof x==='string'?x.trim():'';
const packs=['Full','Table drinks','Reception','No drinks'];
const poStates=['Draft','Ready','Issued','Needs review'];
const whole=n=>Number.isSafeInteger(n)&&n>=0&&n<=100000;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function projectDrinksPO(event){
 // Do not expose internal order snapshots, line quantities, prices or IDs.
 const po=event?.po;
 if(!po||typeof po!=='object'||Array.isArray(po))return {linked:false,status:null};
 return {linked:true,status:poStates.includes(po.status)?po.status:'Unknown'};
}
function sessions(list,hall){
 if(!Array.isArray(list)||list.length>20)return null;
 const out=[];
 for(const row of list){
  if(!row||typeof row!=='object'||!clean(row.name)||!whole(row.pax)||!packs.includes(row.pack))return null;
  out.push({name:clean(row.name),pax:row.pax,hall:clean(row.hall)||hall,pack:row.pack});
 }
 return out;
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function compareDrinksInputs(event,source,info){
 const po=source?.drinksPO;
 const linked=po?.linked===true,poStatus=linked&&poStates.includes(po.status)?po.status:linked?'Unknown':null;
 const result={linked,poStatus,bookingStatus:clean(source?.drinkOrder),supplier:clean(source?.drinkSupplier),state:'unavailable',changes:[]};
 if(!event||!source||!info||typeof info!=='object'||!Array.isArray(source.sessions))return result;
 const a=sessions(source.sessions,clean(event.hall)),b=sessions(info.sessions,clean(info.hall));
 if(!a||!b||!clean(event.date)||!clean(info.date)||!clean(event.venueId)||!clean(info.venueId))return result;
 const changes=[];
 for(const [key,label,av,bv] of [
  ['date','Event date',clean(event.date),clean(info.date)],
  ['venue','Venue',clean(event.venueId),clean(info.venueId)],
  ['hall','Default hall',clean(event.hall),clean(info.hall)],
  ['arrival','Arrival time',clean(source.arrivalTime),clean(info.arrivalTime)],
  ['eventNo','Event number',clean(event.no),clean(info.eventNo)]
 ])if(av!==bv)changes.push({kind:key,label,planning:av,sheet:bv});
 // Compare by position: Planning's existing sync treats session ordering as material.
 // This preserves multiple sessions with the same name rather than collapsing them.
 for(let i=0;i<Math.max(a.length,b.length);i++){
  if(!same(a[i],b[i]))changes.push({kind:'session',label:'Session '+(i+1),planning:a[i]||null,sheet:b[i]||null});
 }
 return {...result,state:changes.length?'differences':'matching',changes};
}
const display=v=>v==null?'Not present':typeof v==='object'?`${v.name} · ${v.pax} guests · ${v.hall||'Hall not set'} · ${v.pack}`:v||'Not set';
export function drinksReconciliationMarkup(event,source,info){
 // Only authorised event editors receive source; read-only roles must not get a misleading panel.
 if(!source?.drinksPO)return '';
 const r=compareDrinksInputs(event,source,info);
 const status=r.linked?r.poStatus:'No linked Drinks PO in Planning';
 const headline=r.state==='differences'?'Saved Event Sheet differs from Weekly Planning. Review the differences before syncing.':r.state==='matching'?'Saved Event Sheet and Planning inputs match. This does not certify the supplier PO is current.':'Save the Event Sheet and check that all session packages and venue details are recorded.';
 const review=r.poStatus==='Needs review'?'The linked Drinks PO is marked Needs review. Open the existing PO and apply the latest Planning details before reissuing.':r.linked?'Use the existing Drinks PO review workflow before issue.':'Create a linked Drinks PO from Weekly Planning when required.';
 return '<section class="ops-work-subpanel" data-drinks-reconciliation><h4>Drinks package &amp; PO reconciliation</h4><p class="ops-work-note"><strong>Planning PO:</strong> '+esc(status)+' · <strong>Order tracking:</strong> '+esc(r.bookingStatus||'Not set')+' · <strong>Supplier:</strong> '+esc(r.supplier||'Not assigned')+'</p><p class="ops-work-note">'+esc(headline)+'</p>'+(r.changes.length?'<div class="ops-work-grid"><table><thead><tr><th>Input</th><th>Weekly Planning</th><th>Saved Event Sheet</th></tr></thead><tbody>'+r.changes.map(c=>'<tr><td>'+esc(c.label)+'</td><td>'+esc(display(c.planning))+'</td><td>'+esc(display(c.sheet))+'</td></tr>').join('')+'</tbody></table></div>':'')+'<p class="ops-work-note">'+esc(review)+' Saving and syncing uses the existing Planning revision checks and flags affected orders for review. This panel never changes quantities, supplier allocation or issue status. Unsaved changes are not shown.</p><a href="/?workspace=planning">Open Weekly Planning</a></section>';
}
