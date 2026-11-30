import {mountSupplierQuotes} from "./cclg-supplier-quote.mjs";
const el=(tag,text="")=>{const n=document.createElement(tag);n.textContent=String(text??"");return n;};
const btn=label=>{const n=el("button",label);n.type="button";return n;};
const money=p=>p==null?"Not set":"£"+(p/100).toFixed(2);
export function mountCclgCostQuote({host,eventId,call,active}){
 const endpoint="/api/ops/cclg-cost-quote/"+encodeURIComponent(eventId),open=btn("Review saved CCLG supplier costs"),panel=el("div");panel.hidden=true;host.replaceChildren(el("h3","CCLG supplier cost estimates"),open,panel);
 let busy=false,epoch=0;
 async function load(){
  const ticket=++epoch;panel.replaceChildren(el("p","Loading saved CCLG order…"));
  try{
   const d=await call(endpoint);if(!active()||ticket!==epoch||panel.hidden)return;
   panel.replaceChildren();const status=el("p");status.setAttribute("role","status");
   if(d.order){
    const view=el("div"),selections=new Map();mountSupplierQuotes({host:view,deliveries:d.order.deliveries,order:d.order,catalogue:d.catalogue,date:d.date,selections});
    panel.append(view);
    if(d.editable){
     const save=btn("Save independent cost estimate");save.onclick=async()=>{
      if(busy||!active())return;
      const chosen=[...selections.entries()].map(([key,offerId])=>{const supplier=JSON.parse(key)[3],ids=d.catalogue.suppliers.filter(s=>s.name===supplier),o=d.catalogue.offers.find(r=>r.offer_id===offerId&&ids.length===1&&r.supplier_id===ids[0].id);return {key,offerId,revision:o?.revision};});
      if(!chosen.length){status.textContent="Select at least one offer.";return;}
      if(!window.confirm("Save a historical supplier cost estimate? The operational PO and its ordered quantities will remain unchanged."))return;
      busy=true;save.disabled=true;
      try{await call(endpoint,"POST",{basis:d.basis,expectedRevision:d.history[0]?.revision||0,selections:chosen});if(active())await load();}
      catch(e){if(active())status.textContent=e.message;}
      finally{busy=false;save.disabled=false;}
     };panel.append(save,status);
    }
   }else panel.append(el("p","Save a CCLG PO before recording a cost estimate."));
   for(const h of d.history){
    const details=el("details");details.append(el("summary","Estimate "+h.revision+" · "+money(h.quote.knownCostPence)+(h.quote.complete?"":" · incomplete")+(h.stale?" · earlier order revision":"")));
    for(const r of h.quote.rows)details.append(el("p",r.delivery.source+" · "+r.delivery.name+" · "+r.delivery.hall+" · "+r.supplierItem+" / "+(r.variety||"Standard")+" · "+r.packs+" packs × "+r.packSize+" · "+money(r.packPricePence)+" per pack · "+money(r.totalPence)));
    panel.append(details);
   }
   panel.append(el("p","Estimates are immutable commercial snapshots, not invoices, actual costs or ledger postings. No change to supplier PO documents."));
  }catch(e){if(active()&&ticket===epoch)panel.replaceChildren(el("p",e.message));}
 }
 open.onclick=()=>{if(busy||!active())return;panel.hidden=!panel.hidden;if(!panel.hidden)void load();else epoch++;};
}
