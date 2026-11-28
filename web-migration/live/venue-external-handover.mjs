// Minimal venue projection. Internal preview only, not an external access grant.
const list=v=>Array.isArray(v)?v:[];
const pick=(v,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(v||{},k)&&(typeof v[k]==="string"||Number.isSafeInteger(v[k]))).map(k=>[k,v[k]]));
const released=s=>list(s?.units).length?s.units.filter(u=>u.status==="Complete"&&u.value).map(u=>u.value):s?.status==="Complete"&&s.value?[s.value]:[];
export function venueExternalPreview(progress){
 if(!progress?.final||!Number.isSafeInteger(progress.revision)||progress.revision<1||progress.handoverNotice?.revision!==progress.revision)return null;
 const sections=list(progress.sections).filter(s=>list(s.departments).includes("Venue"));
 const section=id=>{const matches=sections.filter(s=>s.id===id);return matches.length===1?matches[0]:null;};
 const info=released(section("information"));
 if(info.length!==1)return null;
 const event=pick(info[0],["date","no","venue","type","arrival"]);
 if(!event.date||!event.no||!event.venue)return null;
 const sessionSection=section("sessions");
 if(!sessionSection||sessionSection.status!=="Complete"||list(sessionSection.units).some(u=>u.status!=="Complete"||!u.value))return null;
 const sessions=released(sessionSection).flatMap(v=>list(v.sessions)).map(v=>pick(v,["name","pax","hall","style"]));
 if(!sessions.length||sessions.some(s=>typeof s.name!=="string"||!s.name.trim()||!Number.isSafeInteger(s.pax)||s.pax<0)||new Set(sessions.map(s=>s.name)).size!==sessions.length)return null;
 const itinerary=released(section("itinerary")).flatMap(v=>list(v.rows)).map(v=>pick(v,["session","hall","activity","start","end","endDay"]));
 const setup=released(section("setup")).flatMap(v=>list(v.rows)).map(v=>pick(v,["session","hall","activity","tables","layout"]));
 return {revision:progress.revision,event,sessions,itinerary,setup,previewOnly:true};
}
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
function table(title,rows,columns){
 if(!rows.length)return "";
 return "<section><h2>"+esc(title)+"</h2><table><thead><tr>"+columns.map(([,label])=>"<th>"+esc(label)+"</th>").join("")+"</tr></thead><tbody>"+rows.map(row=>"<tr>"+columns.map(([k])=>"<td>"+esc(k==="endDay"?(row[k]===1?"Next day":""):row[k])+"</td>").join("")+"</tr>").join("")+"</tbody></table></section>";
}
export function venueExternalPreviewDocument(progress){
 const p=venueExternalPreview(progress);if(!p)return null;
 const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>External venue handover preview</title><style>body{font:14px system-ui,sans-serif;margin:24px auto;padding:0 18px;max-width:1000px;color:#171717}h1{font-size:22px}h2{font-size:17px}table{width:100%;border-collapse:collapse}th,td{text-align:left;border-bottom:1px solid #bbb;padding:6px;overflow-wrap:anywhere}section{overflow-x:auto}header{border-bottom:2px solid #222}</style><header><h1>External venue handover — internal preview</h1><p>Not shared. Review all activity and layout text before external disclosure. Only released information is included. This is not the Venue Mis-en-place Sheet.</p><p>'+esc(p.event.no)+' · '+esc(p.event.date)+' · '+esc(p.event.venue)+' · Revision '+esc(p.revision)+'</p><p>'+esc(p.event.type)+' · Arrival: '+esc(p.event.arrival)+'</p></header>'+table("Meal sessions",p.sessions,[["name","Meal"],["pax","Guests"],["hall","Hall"],["style","Service"]])+table("Itinerary",p.itinerary,[["session","Meal"],["hall","Hall"],["activity","Activity"],["start","Start"],["end","Finish"],["endDay","Day"]])+table("Hall setup",p.setup,[["session","Meal"],["hall","Hall"],["activity","Activity"],["tables","Tables"],["layout","Layout"]])+'</html>';
 return new Response(html,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"}});
}
