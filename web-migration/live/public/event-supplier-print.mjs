import {renderCCLGPrintDocument,isWarehouseBlueRoute,unitRoute,venueRoute} from './cclg-engine.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const SUPPLIER_PO_KINDS=['Drinks','CCLG','Linen','Furniture','Ice'];
export function externalSupplier(source){
 const key=String(source??'').toLowerCase().replace(/[^a-z]/g,'');
 return !!key&&!isWarehouseBlueRoute(source)&&!['unit','ragaunit','warehouse','warehouseunit','warehousealc','ragasaanunit','venue','venueprovided','supplier','suppliers','notassigned','notrequired','unknown'].includes(key)&&source!==unitRoute&&source!==venueRoute;
}
const wrap=(title,body)=>'<!doctype html><html lang="en"><meta charset="utf-8"><title>'+esc(title)+'</title><link rel="stylesheet" href="/event-document-print.css"><style>body{font:12px Arial,sans-serif}</style><body>'+body+'</body></html>';
export function equipmentSupplierDocuments(event,venue){
 const docs=[];
 for(const kind of SUPPLIER_PO_KINDS.slice(1)){
  const order=event[kind.toLowerCase()];if(!order)continue;
  const lines=(order.deliveries||[]).filter(x=>externalSupplier(x.source)&&Number(x.order)>0);
  for(const source of [...new Set(lines.map(x=>x.source))]){
   const title=kind+' PO — '+source;
   const body=renderCCLGPrintDocument({kind,event,venue,order:{...order,deliveries:lines},source});
   docs.push({id:'po:'+kind+':'+source,title,kind:'supplier',supplierKind:kind,markup:wrap(title,(!order.finalised?'<p class="supplier-draft">SAVED DRAFT — review before issuing to supplier.</p>':'')+body),seating:false,word:false});
  }
 }
 return docs;
}
export function drinksSupplierDocument(order,info,source,data){
 if(!info.supplierSources?.includes(source)||info.blueZoneSources?.includes(source)||data.revision!==order.revision||info.revision!==order.revision)throw Error('Saved Drinks PO or supplier routing changed.');
 const vendorId=info.defaultVendorIds?.[source],supplier=info.vendors?.find(v=>String(v.id)===String(vendorId))?.name;
 if(!vendorId||!supplier||!externalSupplier(supplier))throw Error('Confirm the actual Drinks PO supplier in the saved order first.');
 if(!Array.isArray(data.items)||!data.items.length)throw Error('No saved supplier quantities.');
 const title='Drinks PO — '+supplier,locations=data.locations?.length?data.locations:[];
 const heads=['Item Name',...(locations.length?locations:['Qty']),'Remarks'];
 const body=[];let category=null;
 for(const item of data.items){
  if(category!==item.category){category=item.category;body.push('<tr class="po-doc-category"><th colspan="'+heads.length+'">'+esc(category)+'</th></tr>');}
  const quantities=locations.length?item.locationQuantities:[item.quantity];
  if(!Array.isArray(quantities)||quantities.length!==heads.length-2)throw Error('Saved supplier hall quantities are incomplete.');
  body.push('<tr><td>'+esc(item.item)+'</td>'+quantities.map(q=>'<td class="po-doc-num">'+(q?esc(q)+(item.unit?' '+esc(item.unit):''):'')+'</td>').join('')+'<td></td></tr>');
 }
 const fields={expectedRevision:order.revision,source,vendorId:String(vendorId),eventNumber:info.eventNumber||'',deliveryDate:info.deliveryDate||info.eventDate,deliveryTime:info.deliveryTime||'',deliveryAddress:info.deliveryAddress||'',deliveryContact:info.deliveryContact||''};
 const ready=!!fields.deliveryDate&&/^([01]\d|2[0-3]):[0-5]\d$/.test(fields.deliveryTime)&&fields.deliveryAddress.trim().length>=8&&fields.deliveryContact.trim().length>=2;
 const markup=wrap(title,'<section class="po-document"><div class="po-doc-brand"><strong>RAGASAAN</strong><span>PURCHASE ORDER · DRINKS</span></div><h1>'+esc(data.poNumber)+'</h1><h2>'+esc(data.venue)+'</h2><p>'+esc(data.eventName)+' · '+esc(data.eventDate)+'</p><p>'+esc(fields.deliveryAddress||'Delivery address to confirm')+'</p><div class="po-doc-destination"><strong>Supplier:</strong> '+esc(supplier)+'</div><p><strong>Delivery:</strong> '+esc([fields.deliveryDate,fields.deliveryTime].filter(Boolean).join(' '))+'<br><strong>Contact:</strong> '+esc(fields.deliveryContact||'To confirm')+'</p><p>Saved revision '+esc(order.revision)+' — '+(ready?'review before issue':'delivery details incomplete; review in Drinks PO before issue')+'.</p><table class="po-doc-lines"><thead><tr>'+heads.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+body.join('')+'</tbody></table></section>');
 return {id:'po:Drinks:'+source,title,kind:'supplier',supplierKind:'Drinks',markup,seating:false,word:ready?{path:'/api/po/orders/'+encodeURIComponent(order.id)+'/docx',fields}:false};
}
export async function readSupplierDocuments(call,id){
 const context=await call('/api/planning/event/'+encodeURIComponent(id));
 if(context.event?.id!==id)throw Error('Event selection changed.');
 const docs=equipmentSupplierDocuments(context.event,context.venue||{}),notes=[];
 const order=context.order;
 if(order?.stale)notes.push('Drinks PO — Planning inputs changed. Apply latest details before printing.');
 else if(order?.id&&order.status==='Draft'){
  try{
   const path='/api/po/orders/'+encodeURIComponent(order.id);
   const info=await call(path+'/export-options');
   for(const source of info.supplierSources||[]){
    try{const preview=await call(path+'/preview?source='+encodeURIComponent(source));docs.push(drinksSupplierDocument(order,info,source,preview));}
    catch(e){notes.push('Drinks PO · '+(info.sourceLabels?.[source]||source)+' — '+e.message);}
   }
  }catch(e){notes.push('Drinks PO — '+e.message);}
 }
 return {docs:docs.sort((a,b)=>SUPPLIER_PO_KINDS.indexOf(a.supplierKind)-SUPPLIER_PO_KINDS.indexOf(b.supplierKind)||a.title.localeCompare(b.title)),notes};
}
