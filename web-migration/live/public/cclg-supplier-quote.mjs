// Shared supplier quote math; only explicitly reviewed offers alter purchase packs.
export function matchingOffers(delivery,line,catalogue,date){
 if(!delivery?.source||["Venue provided","Warehouse / Unit","Warehouse","Warehouse-ALC","Unassigned"].includes(delivery.source))return [];
 const suppliers=catalogue.suppliers.filter(s=>s.name===delivery.source);
 if(suppliers.length!==1)return [];
 const masters=new Map(catalogue.masters.map(p=>[p.sku,p]));
 return catalogue.offers.filter(o=>o.available===1&&o.price_basis==="hire"&&o.supplier_id===suppliers[0].id&&o.calculation_code===delivery.id&&o.effective_date<=date&&masters.has(o.master_sku)&&(!line?.sku||masters.get(o.master_sku).productId===String(line.sku)));
}
export function quoteDelivery(delivery,offer){
 if(!Number.isSafeInteger(delivery.qty)||delivery.qty<1||!Number.isSafeInteger(offer.pack_size)||offer.pack_size<1||!Number.isSafeInteger(offer.minimum_quantity)||offer.minimum_quantity<0||offer.available!==1)throw Error("INVALID_SUPPLIER_QUOTE");
 const packs=Math.ceil(Math.max(delivery.qty,offer.minimum_quantity)/offer.pack_size),orderQuantity=packs*offer.pack_size;
 const price=offer.pack_price_pence;
 const total=price==null?null:packs*price;
 if(!Number.isSafeInteger(orderQuantity)||total!=null&&(!Number.isSafeInteger(total)||total<0))throw Error("INVALID_SUPPLIER_QUOTE");
 return {packs,orderQuantity,totalPence:total,packSize:offer.pack_size,minimumQuantity:offer.minimum_quantity};
}
export const cclgDeliveryKey=d=>JSON.stringify([d.id,d.lineKey||"",d.hall,d.source,d.variety||""]);
export function reviewedDelivery(delivery,line,catalogue,date,selection){
 if(!line?.sku||!selection||!Number.isSafeInteger(selection.revision)||!/^\d{4}-\d{2}-\d{2}$/.test(date||""))throw Error("REVIEW_CCLG_SUPPLIER_OFFER");
 const matches=matchingOffers(delivery,line,catalogue,date).filter(o=>o.offer_id===selection.offerId&&o.revision===selection.revision);
 if(matches.length!==1)throw Error("CCLG_SUPPLIER_OFFER_CHANGED");
 const offer=matches[0],q=quoteDelivery(delivery,offer);
 if(q.packs>1000000||q.orderQuantity>1000000)throw Error("INVALID_SUPPLIER_QUOTE");
 return {...delivery,pack:q.packSize,order:q.packs,supplierOffer:{offerId:offer.offer_id,revision:offer.revision,supplierId:offer.supplier_id,masterSku:offer.master_sku,minimumQuantity:q.minimumQuantity}};
}
const el=(tag,text="")=>{const n=document.createElement(tag);n.textContent=String(text??"");return n;};
const money=p=>p==null?"Not set":"£"+(p/100).toFixed(2);
export function mountSupplierQuotes({host,deliveries,order,catalogue,date,selections,allowApply=false}){
 if(!catalogue?.offers)return;
 const table=el("table"),wrap=el("div");wrap.className="grid";wrap.append(table);
 const heading=table.createTHead().insertRow();
 for(const h of ["Item / hall","Supplier","Required","Catalogue offer / variant","Pack","Order packs","Order units",...(catalogue.mayViewPrices?["Cost / pack","Estimated cost"]:[])])heading.append(el("th",h));
 const body=table.createTBody(),summary=el("p");
 const totals=new Map(),eligible=deliveries.filter(d=>d.qty>0&&!["Venue provided","Warehouse / Unit","Warehouse","Warehouse-ALC","Unassigned"].includes(d.source));
 const refresh=()=>{if(catalogue.mayViewPrices){let total=0,complete=0;for(const v of totals.values())if(v!=null){total+=v;complete++;}summary.textContent="Known selected offer costs: "+money(total)+" · "+complete+" / "+eligible.length+" supplier delivery lines priced. Not a saved PO total.";}else summary.textContent="Supplier pack preview only. Prices are restricted.";};
 for(const d of eligible){
  const line=d.lineKey?order.extraLines.find(x=>x.key===d.lineKey):order.lines[d.id],offers=matchingOffers(d,line,catalogue,date);
  const tr=body.insertRow(),key=cclgDeliveryKey(d);
  const td=v=>{const c=tr.insertCell();c.textContent=String(v??"");return c;};
  td(d.name+" · "+d.hall);td(d.source);td(d.qty);
  const picker=el("select");picker.setAttribute("aria-label","Supplier offer for "+d.name+" · "+d.hall);
  picker.add(new Option(offers.length?"Select reviewed supplier offer":"No eligible mapped offer",""));
  for(const o of offers)picker.add(new Option(o.supplier_name+(o.variety?" · "+o.variety:"")+" · "+o.master_sku+" · "+o.pack_size+"/pack",o.offer_id));
  const prior=selections.get(key);picker.value=typeof prior==="string"?prior:prior?.offerId||"";if(prior?.revision&&!offers.some(o=>o.offer_id===prior.offerId&&o.revision===prior.revision)){picker.add(new Option("Saved offer changed — review", "__stale__"));picker.value="__stale__";}picker.disabled=!offers.length&&!prior;tr.insertCell().append(picker);
  const pack=td("—"),packs=td("—"),units=td("—"),rate=catalogue.mayViewPrices?td("—"):null,cost=catalogue.mayViewPrices?td("—"):null;
  const update=()=>{const offer=offers.find(o=>o.offer_id===picker.value);if(!offer){if(picker.value!=="__stale__")selections.delete(key);pack.textContent=packs.textContent=units.textContent="—";if(rate)rate.textContent=cost.textContent="—";totals.set(key,null);refresh();return;}selections.set(key,allowApply?{offerId:offer.offer_id,revision:offer.revision}:offer.offer_id);try{const q=quoteDelivery(d,offer);pack.textContent=q.packSize;packs.textContent=q.packs;units.textContent=q.orderQuantity;if(rate){rate.textContent=money(offer.pack_price_pence);cost.textContent=money(q.totalPence);}totals.set(key,q.totalPence);}catch{pack.textContent="Review";packs.textContent=units.textContent="—";if(rate)rate.textContent=cost.textContent="—";totals.set(key,null);}refresh();};picker.onchange=update;update();
 }
 host.replaceChildren(el("h4","Supplier catalogue · comparative quote"),el("p",allowApply?"Select a reviewed hire offer for each applicable delivery. Finalise uses its pack and minimum order; required pieces remain unchanged. Cost comparison remains separate.":"Advisory only. Supplier offer selection does not change this PO."),wrap,summary);
 if(!eligible.length)host.append(el("p","No external supplier deliveries to compare."));
 refresh();
}
