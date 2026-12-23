import {lockedSummary} from './menu-approval-lock.mjs';
import {approvedPrintReview} from './menu-approved-print-review.mjs';
import {eventMenuSummary,menuCourseGroups,menuAllergenLegend} from './public/menu-event-summary.mjs';
const encoder=new TextEncoder();
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c])).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'');
const decl=a=>a.length?a.join(', '):'No entries recorded — verify';
// Current menus are working copies. Retain explicit review guidance and the approved handover text.
const summaryLegend=m=>m.current?'Declared allergens first · MC = may contain. Blank MC or a dash means no entries recorded. Verify before service.':menuAllergenLegend;
const mayTotal=(m,values)=>m.current&&!values.length?'-':decl(values);
const warning='Empty declarations are not confirmation that a dish is allergen-free. Verify ingredients, recipes and cross-contact risks before service.';
const title='Event Menu & Allergen Summary — approved handover';
const documentTitle=m=>m.current?'Event Menu & Allergen Summary — current menu':title;
import {getEventLogo} from './menu-logo-storage.mjs';
import {artworkBucket} from './menu-ai-artwork.mjs';
import {serverMenuOriginAllowed,productionPrintEnabled,eventArtworkStorageEnabled} from './public/menu-staging-origin.mjs';
const err=(error,status)=>new Response(JSON.stringify({ok:false,error}),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
export function approvedExportModel(sheet,sheetRevision,menuRevision){
 if(!sheet||sheet.status!=='Final'||!sheet.planner_approved_at||!sheet.client_approved_at||String(sheet.revision)!==sheetRevision)throw Error('FINAL_EVENT_REVISION_REQUIRED');
 const result=lockedSummary(JSON.parse(sheet.payload),sheet);
 if(!result||result.approvalStatus!=='Final'||String(result.revision)!==menuRevision)throw Error('APPROVED_MENU_REVISION_REQUIRED');
 const summary=eventMenuSummary(result,sheet.revision);
 if(summary.state!=='draft'||!summary.count)throw Error('APPROVED_MENU_REVISION_REQUIRED');
 const {title:event,date,venue,planningEventNo}=result.saved.snapshot;
 return {...summary,event,date,venue,eventNo:planningEventNo,approvedSourceRevision:result.approvedSourceRevision};
}
const metadata=m=>[m.eventNo&&'Event No: '+m.eventNo,m.date&&'Date: '+m.date,m.venue&&'Venue: '+m.venue,m.event&&'Event: '+m.event].filter(Boolean);
const stamp=m=>'Event Sheet revision '+m.sourceRevision+' · Menu revision '+m.revision+(m.current?' · Current menu — not a handover approval':' · Reviewed source revision '+m.approvedSourceRevision);
const dishAllergenHtml=d=>'<div class="allergen-line"><span class="declared" title="Declared allergens">'+esc(decl(d.declared))+'</span>'+(d.may.length?' · <span class="may" title="May contain">MC: '+esc(decl(d.may))+'</span>':'')+'</div>';
export function approvedSummaryHtml(m){
 const meals=m.meals.map(meal=>`<section><h2>${esc([meal.name,meal.service,meal.time].filter(Boolean).join(' · '))}</h2>${menuCourseGroups(meal).map(group=>`<h3 class="course">${m.current?'<span>'+esc(group.heading)+'</span>':esc(group.heading)}</h3>${group.dishes.map(d=>`<article><h3>${esc(d.name)}</h3><small>${esc(d.dietary)}</small>${dishAllergenHtml(d)}</article>`).join('')}`).join('')}<article class="total"><strong>Meal-wise consolidated declarations</strong><div class="declared">Declared: ${esc(decl(meal.declared))}</div><div class="may">May contain: ${esc(mayTotal(m,meal.may))}</div></article></section>`).join('');
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(documentTitle(m))}</title><style>@page{size:A4 portrait;margin:10mm}*{box-sizing:border-box}body{font:11px/1.35 Arial,sans-serif;color:#111;background:#fff;margin:12px auto;max-width:190mm}header{border-bottom:1px solid #333;margin-bottom:8px;padding-bottom:6px}h1{font-size:16px;margin:0 0 4px}h2{font-size:12px;margin:0 0 5px;border-bottom:1px solid #666;padding-bottom:3px;break-after:avoid}h3{font-size:11px;margin:0}.course{background:#e9dec4;padding:3px 5px;margin-top:5px;break-after:avoid}small{font-size:10px}p{margin:4px 0}.meta{display:grid;grid-template-columns:1fr 1fr;gap:2px 8px;overflow-wrap:anywhere}.columns{columns:2;column-gap:7mm;column-rule:1px solid #ddd}section{margin:0 0 10px}article{break-inside:avoid;padding:3px 0;border-bottom:1px solid #ddd;overflow-wrap:anywhere}.declared{color:#a00000}.may{color:#805500}.total{border:1px solid #888;padding:4px;margin-top:4px}aside{border:1px solid #333;padding:6px;margin-bottom:8px} ${m.current?'.columns h2{border:1px solid #997638;background:#f6edda;color:#473212;padding:4px 6px}.columns .course{text-align:center;background:none}.columns .course span{background:#e9dec4;padding:2px 5px}.columns article h3{font-size:13px}':''} @media print{body{margin:0;max-width:none;print-color-adjust:exact;-webkit-print-color-adjust:exact}.screen{display:none}header{break-inside:avoid} } @media screen and (max-width:600px){.columns{columns:1}body{padding:8px}}</style></head><body><p class="screen">Use your browser’s Print command (Ctrl+P) to print or save as PDF. This summary is not a service label or table menu card.</p><header><h1>${esc(documentTitle(m))}</h1><div class="meta">${metadata(m).map(v=>`<span>${esc(v)}</span>`).join('')}</div><p>${esc(stamp(m))}</p></header><aside>${m.current?'':esc(warning)+'<br>'}${esc(summaryLegend(m))}</aside><main class="columns">${meals}</main></body></html>`;
}
// Minimal OPC ZIP (stored entries). No Node-only dependency, network request or external package.
const crc32=bytes=>{let n=0xffffffff;for(const b of bytes){n^=b;for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);}return (n^0xffffffff)>>>0;};
const concat=parts=>{const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let offset=0;for(const p of parts){out.set(p,offset);offset+=p.length;}return out;};
function zip(files){
 const local=[],central=[];let offset=0;
 for(const [name,xml] of Object.entries(files)){
  const n=encoder.encode(name),data=encoder.encode(xml),crc=crc32(data),a=new Uint8Array(30),b=new Uint8Array(46),v=new DataView(a.buffer),w=new DataView(b.buffer);
  v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(12,33,true);v.setUint32(14,crc,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);v.setUint16(26,n.length,true);
  w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(14,33,true);w.setUint32(16,crc,true);w.setUint32(20,data.length,true);w.setUint32(24,data.length,true);w.setUint16(28,n.length,true);w.setUint32(42,offset,true);
  local.push(a,n,data);central.push(b,n);offset+=a.length+n.length+data.length;
 }
 const c=concat(central),end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,Object.keys(files).length,true);e.setUint16(10,Object.keys(files).length,true);e.setUint32(12,c.length,true);e.setUint32(16,offset,true);return concat([...local,c,end]);
}
const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const w='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
function p(value,{bold=false,color='111111',size=20,keep=false,before=0,after=40,heading=''}={}){
 const meal=heading==='meal',course=heading==='course';
 const frame=meal?'<w:pBdr>'+['top','left','bottom','right'].map(side=>'<w:'+side+' w:val="single" w:sz="6" w:space="2" w:color="997638"/>').join('')+'</w:pBdr><w:shd w:val="clear" w:fill="F6EDDA"/>':'';
 return `<w:p><w:pPr>${keep?'<w:keepNext/>':''}<w:keepLines/>${frame}<w:spacing w:before="${before}" w:after="${after}"/>${course?'<w:jc w:val="center"/>':''}</w:pPr><w:r><w:rPr>${bold?'<w:b/>':''}<w:color w:val="${color}"/><w:sz w:val="${size}"/>${course?'<w:shd w:val="clear" w:fill="E9DEC4"/>':''}</w:rPr><w:t xml:space="preserve">${esc(value)}</w:t></w:r></w:p>`;
}
function dishAllergenParagraph(d){
 const run=(value,color)=>`<w:r><w:rPr><w:color w:val="${color}"/><w:sz w:val="20"/></w:rPr><w:t xml:space="preserve">${esc(value)}</w:t></w:r>`;
 return '<w:p><w:pPr><w:keepLines/><w:spacing w:after="80"/></w:pPr>'+run(decl(d.declared),'A00000')+(d.may.length?run(' · ','111111')+run('MC: '+decl(d.may),'805500'):'')+'</w:p>';
}
export function approvedSummaryDocx(m){
 const declLine=(label,values,opts={})=>p(label+': '+decl(values),opts);
 const doc=[p(documentTitle(m),{bold:true,size:28,keep:true}),...metadata(m).map(x=>p(x,{keep:true})),p(stamp(m),{keep:true}),...(m.current?[]:[p(warning,{bold:true,after:40})]),p(summaryLegend(m),{after:100})];
 for(const meal of m.meals){doc.push(p([meal.name,meal.service,meal.time].filter(Boolean).join(' · '),{bold:true,size:24,keep:true,before:140,heading:m.current?'meal':''}));for(const group of menuCourseGroups(meal)){doc.push(p(group.heading,{bold:true,color:'513D20',size:20,keep:true,before:60,heading:m.current?'course':''}));for(const d of group.dishes){doc.push(p(d.name,{bold:true,size:m.current?24:20,keep:true}),p(d.dietary,{size:18,keep:true}),dishAllergenParagraph(d));}}doc.push(p('Meal-wise consolidated declarations',{bold:true,keep:true}),declLine('Declared',meal.declared,{color:'A00000',keep:true}),p('May contain: '+mayTotal(m,meal.may),{color:'805500'}));}
 return zip({'[Content_Types].xml':xml+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>', '_rels/.rels':xml+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>', 'word/document.xml':xml+`<w:document xmlns:w="${w}"><w:body>${doc.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="567" w:right="567" w:bottom="567" w:left="567"/><w:cols w:num="2" w:space="400"/></w:sectPr></w:body></w:document>`});
}
// Called only after the existing operations-route authentication gate. A valid
// event assignment and exact approved revisions are required on EVERY export.
export async function hydrateApprovedPrint(review,eventId,bucket){
 const logoImages={},artworkImages={};
 for(const d of Object.values(review.savedDraft.designs||{})){
  if(d.coupleLogoRef&&!Object.hasOwn(logoImages,d.coupleLogoRef)){if(!bucket)throw Error('APPROVED_IMAGE_UNAVAILABLE');const image=await getEventLogo(bucket,eventId,d.coupleLogoRef);if(!image)throw Error('APPROVED_IMAGE_UNAVAILABLE');logoImages[d.coupleLogoRef]=image;}
  if(d.aiBorderRef&&!Object.hasOwn(artworkImages,d.aiBorderRef)){if(!bucket)throw Error('APPROVED_IMAGE_UNAVAILABLE');const image=await getEventLogo(artworkBucket(bucket),eventId,d.aiBorderRef);if(!image)throw Error('APPROVED_IMAGE_UNAVAILABLE');artworkImages[d.aiBorderRef]=image;}
 }
 return {...review,logoImages,artworkImages};
}
export async function menuExportResponse(request,db,session,access,kitchen,eventId,format,eventContext,env){
 const u=new URL(request.url);
 if(!serverMenuOriginAllowed(u.origin,env)||request.method!=='GET')return err('LOCAL_MENU_EXPORT_ONLY',403);
 if(!['OPM','GM','Planner'].includes(access.role)&&!(kitchen&&!access.role))return err('ROLE_FORBIDDEN',403);
 if(!await eventContext(db,session,access,eventId,kitchen))return err('EVENT_NOT_FOUND',404);
 const sheet=await db.prepare('SELECT revision,status,payload,planner_approved_at,client_approved_at FROM ops_event_sheet WHERE event_id=?').bind(eventId).first();
 let m;try{m=approvedExportModel(sheet,u.searchParams.get('sheetRevision'),u.searchParams.get('menuRevision'));}catch{return err('APPROVED_MENU_REVISION_REQUIRED',409);}
 const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"};
 if(format==='print-review'){
  let review;try{review=approvedPrintReview(sheet,m);}catch{return err('APPROVED_MENU_REVISION_REQUIRED',409);}
  try{review=await hydrateApprovedPrint(review,eventId,eventArtworkStorageEnabled(u.origin,env)?env.EVENT_LOGOS:null);}catch{return err('APPROVED_IMAGE_UNAVAILABLE',409);}
  return new Response(JSON.stringify({...review,productionPrintReady:productionPrintEnabled(u.origin,env)}),{headers:{...headers,'Content-Type':'application/json; charset=utf-8'}});
 }
 if(format==='html')return new Response(approvedSummaryHtml(m),{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
 if(format==='docx')return new Response(approvedSummaryDocx(m),{headers:{...headers,'Content-Type':'application/vnd.openxmlformats-officedocument.wordprocessingml.document','Content-Disposition':`attachment; filename="Menu-Allergen-Summary-${eventId}-r${m.revision}.docx"`}});
 return err('INVALID_MENU_EXPORT_FORMAT',404);
}
