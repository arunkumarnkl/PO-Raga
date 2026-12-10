// Existing manual accessory records stay separate from PO source demand until reviewed.
export async function mountLegacyUnitPrep({host,week,call,active}){
 const doc=host.ownerDocument,el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=String(text);return n;};
 host.textContent="Checking previously saved manual equipment quantities…";
 const data=await call("/api/ops/yellow/week?week="+encodeURIComponent(week));if(!active())return;
 const moved=new Set(["Warehouse CCLG & service equipment","Glassware"]);
 const rows=(data.rows||[]).filter(r=>r.source==="Kitchen"&&moved.has(r.category)&&(data.events||[]).some(e=>r.events?.[e.id]?.qty!=null));
 host.replaceChildren(el("h3","Transferred manual records · review separately"));
 if(!rows.length){host.append(el("p","No previously saved manual CCLG or glassware quantities for this week."));return;}
 host.append(el("p","Existing manual records shown without adding them to PO quantities. Check for matching PO demand. For now, use the legacy Yellow editor to amend these records. These rows are not included in the Blue print until reconciled."));
 const wrap=el("div");wrap.className="ops-work-grid";const table=el("table"),h=table.createTHead().insertRow(),b=table.createTBody();
 for(const text of ["Item","Unit",...(data.events||[]).map(e=>[e.no,e.date,e.venue].filter(Boolean).join(" · "))])h.append(el("th",text));
 for(const r of rows){const tr=b.insertRow();tr.insertCell().textContent=r.name;tr.insertCell().textContent=r.unit;(data.events||[]).forEach((e,i)=>{const td=tr.insertCell();td.className="unit-legacy-col-"+i%6;td.textContent=r.events?.[e.id]?.qty??"";});}
 wrap.append(table);host.append(wrap);
}
