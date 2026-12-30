import {installTableLayouts} from "./public/table-layouts.mjs";
import {installViewDensity} from "./public/view-density.mjs";
import {compactFields} from "./compact-fields.mjs";
import {eventSearch} from './public/event-search.mjs';
// Client windows call the invitation page over a private channel. No invitation
// credentials in the calendar URL, storage, server logs or payment redirect.
export const openTasting=String.raw`
function openTasting(call){
 const w=window.open('/tasting','_blank');
 if(!w)throw Error('Allow a new tab for your tasting calendar.');
 function ready(e){
  if(e.source!==w||e.origin!==location.origin||e.data!=='tasting-ready')return;
  removeEventListener('message',ready);
  const channel=new MessageChannel();
  channel.port1.onmessage=async({data,ports})=>{
   try{ports[0].postMessage(await call(data))}catch(e){ports[0].postMessage({error:e.message})}
  };
  w.postMessage('tasting-connect',location.origin,[channel.port2]);
 }
 addEventListener('message',ready);
 setTimeout(()=>removeEventListener('message',ready),30000);
}`;
export function tastingPage(embedded=false){
 const nonce=crypto.randomUUID();
 return new Response(String.raw`<!DOCTYPE html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Food tastings · Ragasaan</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f7f5ef;color:#203d36;font:14px/1.5 system-ui,sans-serif}
header{background:#153c35;color:#fcf8ef;padding:24px 4%;border-bottom:3px solid #c7a15c}
header small,.label{color:#e6c482;font-weight:600;font-size:11px;letter-spacing:.2em;text-transform:uppercase}
h1,h2,h3{font:normal 36px/1.2 Georgia,serif;margin:6px 0}h2{font-size:26px}h3{font-size:21px}
main,#alert{width:94%;max-width:1580px;margin:auto}main{padding-bottom:60px}
.flex,header{display:flex;align-items:center;gap:9px;flex-wrap:wrap}.push{margin-left:auto}
button,input,select,textarea,a{font:inherit;border:1px solid #c5b287;border-radius:7px;background:#fffefa;padding:9px 13px;color:inherit;max-width:100%}
a,button{cursor:pointer;font-weight:550;text-decoration:none}button:hover,a:hover{border-color:#967233;background:#f6e9ce;color:#203d36}
.primary{background:#174b40;color:white;border-color:#174b40}.gold{background:#ebd29e;color:#283d36}button:disabled{opacity:.5;cursor:default}
.bar{margin:20px 0}.muted,small{font-size:12px;color:#65746c}.label{color:#876526}
.grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:1px;border:1px solid #c8af7b;background:#e1d8c7;border-radius:12px;overflow:hidden}
.day{background:#fffefa;padding:10px;min-height:390px;overflow-wrap:anywhere}.day h3{margin:2px 0 9px}.day button{width:100%;text-align:left;padding:8px}
.slot{margin:10px 0;border-radius:7px;background:#f3f2ec;padding:8px;font-size:12px;color:#697069;border-left:3px solid #cecaba}
.slot strong{font:normal 19px Georgia;display:block}.open{background:#e1f0e7;color:#164f3e;border-color:#438269}.full{background:#eee8f7;color:#50436b;border-color:#8c78ad}
.warn,.pending{background:#fff0d9;color:#90481f;font-size:12px;border-radius:5px;padding:5px 7px}
.day .booking{font-size:12px;margin-top:5px;border:0;border-left:3px solid #bb963f;background:#fcf3db;color:#543e1b}
.legend{margin:15px 0;color:#607069;font-size:13px}.legend span{padding:4px 9px;border-radius:4px}
.panel,article,dialog{background:#fffefa;border:1px solid #cdb47c;border-radius:12px;padding:22px;margin:14px 0}
dialog{margin:auto;width:min(570px,96%);color:inherit;max-height:92vh}dialog::backdrop{background:#092d2880}
label{display:block;font-weight:550;margin:12px 0}label input,label select,textarea{display:block;width:100%;margin-top:5px;font-weight:400}
.flex label{flex:1;min-width:105px}.panel select{min-width:min(330px,100%)}.danger,#error,#alert{color:#a33223}
#alert:not(:empty),#error:not(:empty){padding:12px;background:#ffede4;position:sticky;top:0;z-index:1}
pre{white-space:pre-wrap;font:inherit;overflow-wrap:anywhere}.list{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(420px,100%),1fr));gap:15px}
article{margin:0;overflow-wrap:anywhere}hr{border:none;border-top:1px solid #dfd2af;margin:16px 0}form{margin:0}.today{box-shadow:inset 0 4px #b08c43}
@media(max-width:960px){.grid{grid-template-columns:repeat(3,minmax(0,1fr))}.day{min-height:120px}}
@media(max-width:600px){.grid{grid-template-columns:1fr}.day{min-height:0}.push{margin-left:0}h1{font-size:30px}.bar h2{width:100%}}
@page{size:A4;margin:18mm}
@media print{header,button,.bar,.panel,.legend,.grid,dialog,#alert,.noPrint{display:none!important}main{width:100%;padding:0}.list{display:block!important}article{break-before:page;border:0;padding:0}article:first-child{break-before:auto}h3{font-size:26pt}.label,h3{break-after:avoid}body{background:white;font-size:12pt}}
[hidden]{display:none!important}article .summary{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 12px;align-items:baseline;margin:10px 0 18px;border-block:1px solid #c9a565;padding:9px 0;font-size:13px}
.summary>*:nth-child(even){text-align:right}.summary strong{font:600 17px Georgia}.summary span{font-size:12px}
.menuBoxes{border-collapse:collapse;table-layout:fixed;width:100%;margin:8px 0 18px}
.menuBoxes td{border:1px solid #b88f42;width:50%;padding:9px 12px;vertical-align:top;overflow-wrap:anywhere;background:#fffdf7}
.menuBoxes small{display:block;color:#815918;text-transform:uppercase;font-size:10px;font-weight:600;letter-spacing:.08em;margin-bottom:3px}
.menuBoxes tr{break-inside:avoid}.menuBoxes td:only-child{width:auto}
.list{grid-template-columns:1fr}article footer{display:flex;justify-content:space-between;align-items:center;border-top:1px solid #d1b67b;padding-top:10px;font-size:12px}
@media(max-width:680px){article .summary{grid-template-columns:1fr}.summary>*:nth-child(even){text-align:left}.menuBoxes td{padding:7px}article{padding:12px}}
@media print{.menuBoxes td{font-size:11pt}.summary,.menuBoxes tr{break-inside:avoid}.summary{break-after:avoid}.menuBoxes small{font-size:8pt}}
.cuisineKey{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin:12px 0}
.cuisineChip{display:inline-flex;align-items:center;gap:6px;border-radius:5px;padding:5px 9px;color:white;background:var(--ink);font-weight:600;font-size:12px;overflow-wrap:anywhere;print-color-adjust:exact}
.day{border-top:5px solid var(--ink,#e7dece);background:linear-gradient(var(--wash,#fffefa),#fffefa 250px)}
.day .cuisineChip{display:flex;justify-content:center;margin-bottom:8px;min-height:29px}
.day .unset{color:#67756e;background:#f1eee7}
.day .booking{border-left-color:var(--ink);background:var(--wash);color:var(--ink)}
.day button{font-size:13px}.day .slot button{margin-top:6px}
.day.today{box-shadow:none}.today h3:after{content:'Today';font:12px system-ui;margin-left:6px}
.cuisineKey .label{margin-right:6px}
#cuisine{border-left:6px solid var(--ink,#c5b287)}
.monthGrid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;text-align:center;margin:10px 0}
.monthGrid button{padding:7px 0;font-variant-numeric:tabular-nums}
.monthGrid button[aria-pressed=true]{background:#174b40;color:white;border-color:#174b40}
.monthGrid button:disabled{border-color:transparent;background:#f1eee7}
.monthGrid button.busy{box-shadow:inset 0 -4px #cf813f}
.modes{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px}.modes select{padding:7px 2px}
.exception{border-top:1px solid #d2ba87;margin:12px 0;padding-top:12px;overflow-wrap:anywhere}
#selectedDays{max-height:80px;overflow:auto}
header{padding-block:14px}h1{font-size:31px}.bar{margin:13px 0}.bar h2{font-size:23px}.bar button,.bar input,#actions>*{padding:7px 11px;font-size:13px}
.switch{display:inline-flex;padding:3px;border:1px solid #d2c5a8;border-radius:9px;background:#ece8dc}.switch button{color:#495a53;border:0;background:transparent;padding:7px 14px}.switch [aria-pressed=true]{background:#174b40;color:white}.switch button:hover{box-shadow:inset 0 0 0 1px #ad914f}
.legend{margin:10px 0}.legend .reservedKey{background:#f7e7c5;color:#664715}
.schedule,.monthBoard{overflow:auto;border:1px solid #c7ac74;border-radius:12px;background:#fffefa;box-shadow:0 5px 16px #624a1609}
.schedule{max-height:80vh}.schedule table{border-spacing:0;width:100%;table-layout:fixed;font-size:12px}
.schedule th,.schedule td{padding:4px;vertical-align:middle;border-right:1px solid #e3d9c4;border-bottom:1px solid #e3d9c4;overflow-wrap:anywhere}
.schedule tr>*:last-child{border-right:0}.schedule tbody tr:last-child>*{border-bottom:0}
.schedule thead th{vertical-align:middle;padding:0;position:sticky;top:0;z-index:2;background:#f5f1e6;font-size:14px}
.schedule thead th:has(>small){padding-block:9px}.schedule thead th:has(.dateHead){height:1px}.schedule .dateHead{height:100%}
.schedule th small{display:block;font-weight:400}.schedule tr>th:first-child{position:sticky;left:0;width:66px;background:#f5f1e6;color:#344e43;white-space:nowrap;font-size:13px;vertical-align:middle;z-index:1}
.schedule thead tr>th:first-child{z-index:3;font-size:11px;letter-spacing:.03em;text-transform:uppercase}
.schedule .tick>*{height:30px;background:#fcfaf5}.schedule .tick th:first-child{color:#746f61;font-weight:400}.schedule .start>*{height:58px}.schedule .start .off{background:repeating-linear-gradient(135deg,#f9f7f2,#f9f7f2 6px,#f4f1e9 6px,#f4f1e9 7px)}
.dateHead{display:flex;align-items:center;flex-direction:column;gap:4px;padding:6px;background:var(--wash,#f5f1e6);border-top:4px solid var(--ink,#d8cdb6)}
.dateHead.wide{flex-direction:row;flex-wrap:wrap;padding:9px 14px;border-radius:10px;margin-bottom:8px;gap:12px}
.dateHead .dateLink,.dateHead .manage{border:0;background:transparent;padding:2px 5px}.dateHead .dateLink{font:600 15px Georgia,serif}.dateHead .manage{font-size:12px;color:#46584e;margin-top:auto}.dateHead button:hover{text-decoration:underline}.dateHead .current{background:#174b40;color:white}
.dateHead .warn,.monthDate .warn{font-size:11px;padding:2px 5px}.dateHead .cuisineChip,.monthDate .cuisineChip{padding:3px 8px;max-width:100%}
.session,.reserved,.vacant{display:block;width:100%;padding:6px 7px;border-radius:6px;line-height:1.35;text-align:left;font-size:12px}
.session{background:#f1f0ec;color:#65685f;text-align:center}.session.open,.vacant{background:#e3f1e8;color:#205d47}.session.full{background:#eee8f7;color:#50436b}
.session .ask{display:block;width:100%;padding:2px;background:transparent;border:0;font-weight:700}.session .ask:hover{background:#18533f;color:white}.reserved{background:#faeacb;border:0;border-left:3px solid #ba8c39;color:#5d431d;margin-top:3px;font-weight:600}.vacant{text-align:center}
.monthBoard{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:1px;background:#ddd3bf}.monthBoard>strong{background:#f2ede0;text-align:center;padding:8px}
.monthDate{min-height:104px;display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;text-align:left;padding:7px 10px;border-radius:0;border:0;background:#fffefa;overflow-wrap:anywhere}.monthDate.outside{background:#f4f1eb;color:#857e71}.monthDate.picked{outline:2px solid #b39553;outline-offset:-2px}
.monthDate small,.monthDate b{display:block;font-size:11px}.monthDate .cuisineChip{display:block;margin:5px 0}.monthDate .warn{float:right}.dateNum{font:600 17px Georgia}.dateNum .warn{font:600 11px system-ui}
@media(max-width:760px){.monthDate{padding:4px;min-height:82px}.monthDate .cuisineChip,.monthDate small,.monthDate b,.monthDate .warn{padding:1px;font-size:9px;float:none}.monthDate .warn{display:block}.monthBoard>strong{padding:4px;font-size:11px}.bar{gap:5px}.bar h2{font-size:19px}.schedule .start>*{height:52px}}
@media screen{
 .list article{cursor:pointer;position:relative}.list article:hover,.list article:focus-within{border-color:#947130;box-shadow:0 3px 14px #705b251a}
 .reserved:hover{background:#f5d693;box-shadow:inset 0 0 0 1px #b49657}
 .bookingDetails article{border:0;padding:0;background:none}.bookingDetails .summary{grid-template-columns:1fr;gap:4px}
 .bookingDetails .summary>*:nth-child(even){text-align:left}.bookingDetails .summary strong{font-size:21px}
 .bookingDetails footer{padding:9px 0;font-size:14px}.detailActions{padding-top:12px;border-top:1px solid #dccdab}
 .changeFields{padding:8px 12px;background:#f7f1e2;border-radius:8px}.changeFields label{margin:3px 0}.changeFields select{padding-inline:6px}
 .changeFields label:first-child{flex:1.5}.changeFields .cuisineChip{margin-top:7px}
 dialog .flex button{font-size:13px}
}
.filters{gap:8px;margin:8px 0;padding:9px 12px;background:#eee9db;border:1px solid #dbceaf;border-radius:9px;font-size:13px}
.filters label{display:flex;align-items:center;gap:8px;margin:0;flex:0 1 auto;min-width:0;white-space:nowrap}
.filters select,.filters input,.filters button{width:auto;margin:0;padding:6px 9px;font-size:13px;min-width:0}
.filters select{max-width:230px}.filters .filterPerson{margin-right:auto}.filters .filterPerson select{min-width:135px}
@media(max-width:700px){.filters .filterPerson{width:100%}.filters label{flex:1 1 140px}.filters input,.filters select{flex:1}}
.accessRoles{display:flex;gap:5px;flex-wrap:wrap}.accessRoles button,#policy .flex button{padding:6px 9px;font-size:12px}.accessRoles [aria-pressed=true]{background:#174b40;color:#fff}
.accessRows{border:1px solid #d4bd8b;border-radius:9px;overflow:hidden;margin:13px 0}.accessRows label{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0;padding:9px 12px;border-bottom:1px solid #eee3cc;cursor:pointer;font-size:13px}.accessRows label:last-child{border-bottom:0}.accessRows label:has(:disabled){background:#f4f2ed;color:#73766f;cursor:default}.accessRows input{accent-color:#174b40;width:18px;height:18px;margin:0;flex-shrink:0}
@media print{.list.noExport{display:none!important}}
.printHeading{display:none}
@page tastingCalendar{size:A4 landscape;margin:9mm}
@media print{
 body.printingCalendar{page:tastingCalendar;background:white;print-color-adjust:exact;-webkit-print-color-adjust:exact}
 .printingCalendar .list{display:none!important}.printingCalendar .calendarPrint,.printingCalendar .printHeading{display:block!important}
 .printingCalendar .printHeading{font-size:15pt;margin-bottom:8px}
 .printingCalendar .calendarPrint button{display:block!important}
 .printingCalendar .schedule,.printingCalendar .monthBoard{max-height:none;overflow:visible;box-shadow:none}
 .printingCalendar .schedule table{min-width:0!important;width:100%;font-size:9pt}
 .printingCalendar .schedule th,.printingCalendar .schedule td{position:static!important;padding:2px}
 .printingCalendar .schedule tr{break-inside:avoid}
 .printingCalendar .schedule .tick>*{height:20px}.printingCalendar .schedule .start>*{height:40px}
 .printingCalendar .session,.printingCalendar .reserved,.printingCalendar .vacant{padding:3px;font-size:8pt}
 .printingCalendar .monthDate{min-height:86px;font-size:8pt;padding:3px}.printingCalendar .dateHead{gap:2px;padding:3px}
 .printingCalendar .dateHead .dateLink{font-size:10pt}.printingCalendar .monthBoard .cuisineChip{margin:2px 0}
}

.eventSearch select[hidden],.eventSearch .eventResults[hidden]{display:none!important}
.eventSearch input.eventQuery{box-sizing:border-box;width:100%!important;max-width:100%!important;min-width:0;padding-right:28px!important;background-image:linear-gradient(45deg,transparent 50%,#165348 50%),linear-gradient(135deg,#165348 50%,transparent 50%)!important;background-position:right 15px center,right 10px center!important;background-size:5px 5px!important;background-repeat:no-repeat!important;text-overflow:ellipsis}
.eventSearch .eventResults{width:100%;min-width:0;overflow:auto;background:white}
.eventSearch .eventResults button.eventChoice,#workspace #takeaway-page .eventSearch .eventResults button.eventChoice{white-space:nowrap!important;min-width:100%!important;width:max-content!important;max-width:none!important;box-sizing:border-box}
.eventSearch{min-width:0;width:100%;max-width:min(100%,400px);flex:1 1 330px;position:relative}
.eventSearch :is(input,select,label){display:block;max-width:100%;width:100%;min-width:0}
.eventSearch .eventQuery{margin:0 0 4px}
.eventSearch .eventCount:empty,.eventSearch .eventResults[hidden]{display:none!important}
.eventSearch .eventResults{max-height:195px;overflow:auto;overscroll-behavior:contain}
.eventSearch .eventResults .eventChoice,#workspace #takeaway-page .eventSearch .eventResults button.eventChoice{display:block;width:max-content!important;max-width:none!important;text-align:left!important;padding:7px!important;margin:0!important;border:1px solid #d6c69b!important;border-radius:3px!important;background:white!important;color:#154336!important;font-size:13px;overflow-wrap:anywhere;white-space:nowrap!important;height:auto!important}
.eventSearch .eventChoice small{display:block;font-weight:400}
.eventSearch .eventResults button.eventChoice:is(:hover,.picked),#workspace #takeaway-page .eventSearch .eventResults button.eventChoice:is(:hover,.picked){background:#fff1cc!important}
${compactFields}</style>
<header><div><small>R A G A S A A N　 /　 Dining</small><h1>Food tastings</h1></div><div class="push flex" id="actions"></div></header>
<div role="alert" id="alert"></div><main>Loading calendar…</main>
<dialog><div class="flex"><h2 id="title"></h2><button id="close" class="push" aria-label="Close">×</button></div><div id="error" role="alert"></div><form></form></dialog>
<script nonce="`+nonce+String.raw`">
'use strict';
// Bundled functions serialized below may contain esbuild name annotations.
function __name(fn){return fn}
const attachEventSearch=(${eventSearch.toString()});
const $=s=>document.querySelector(s),main=$('main'),modal=$('dialog'),form=$('form');
const client=location.pathname==='/tasting',hours=['13:00','15:00','17:00','19:00'],names=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
if(!client)(${installViewDensity.toString()})(document.querySelector('header'));if(!client)(${installTableLayouts.toString()})();
let data,week,key=new URLSearchParams(location.search).get('key')||'',port,csrf,list=false,working=false;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const add=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10);
const monday=d=>add(d,1-(new Date(d).getUTCDay()||7));
const date=d=>d?new Date(d.slice(0,10)).toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'}):'To confirm';
const time=s=>Number(s.slice(-5,-3))-12+' pm',money=n=>'£'+(n/100).toFixed(2);
const button=(action,text,value='',cls='')=>'<button type="button" class="'+cls+'" data-act="'+action+'" data-val="'+esc(value)+'">'+esc(text)+'</button>';
const opts=(items,current)=>items.map(v=>'<option '+(v===current?'selected':'')+'>'+esc(v)+'</option>').join('');
function error(e){$(modal.open?'#error':'#alert').textContent=e.message||String(e)}
async function api(op,fields={}){
 const payload={op,rev:data?.rev,key,...fields};
 if(client){
  const ch=new MessageChannel();
  const reply=await new Promise((resolve,reject)=>{
   const timeout=setTimeout(()=>reject(Error('Reopen the calendar from your invitation.')),15000);
   ch.port1.onmessage=e=>{clearTimeout(timeout);resolve(e.data)};
   port.postMessage(payload,[ch.port2]);
  });
  if(reply.error)throw Error(reply.error);return reply;
 }
 if(!csrf)csrf=(await (await fetch('/api/auth/me')).json()).csrf;
 const r=await fetch(location.pathname==='/api/tastings/kitchen'?location.pathname:'/api/tastings',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:JSON.stringify(payload)});
 if(r.ok&&op==='word')return r.blob();
 const body=await r.json();if(!r.ok||body.error)throw Error(body.error||'Sign in again');return body;
}
const current=()=>data.sources.find(e=>e.key===key),booking=()=>data.rows.find(b=>b.key===key);
async function refresh(focus=false){
 const initial=!cursor;
 try{data=await api('read')}catch(e){
  data=null;key='';main.innerHTML='';$('#actions').innerHTML=button('refresh','Refresh','','gold');
  if(modal.open)modal.close();
  throw e;
 }
 key=data.selected||'';if(initial)go(week||data.now.slice(0,10));
 if(focus||initial&&client&&!booking()&&!data.slots.some(s=>s.slot>=week&&s.slot<add(week,7))){
  const slot=booking()?.slot||data.slots.filter(available).map(s=>s.slot).sort()[0];
  if(slot)go(slot.slice(0,10));
 }
 render();
}
const state=b=>(b.doneAt?'Done · ':b.slot<=data.now?'Awaiting outcome · ':'')+(b.refunded?'Reimbursed':b.paid?'Deposit paid':b.fee||b.pending?'Pending deposit':'Reserved');
function menuBoxes(menu){
 const items=(menu||'').split(/\r?\n/).map(v=>v.trim()).filter(Boolean);
 if(!items.length)return '<p>Awaiting selection</p>';
 const cells=items.map(v=>{
  const parts=v.split(' · '),dish=parts.pop();
  return '<td>'+(parts.length?'<small>'+esc(parts.join(' · '))+'</small>':'')+esc(dish)+'</td>';
 });
 let rows='';
 for(let i=0;i<cells.length;i+=2)rows+='<tr>'+cells[i]+(cells[i+1]||'<td></td>')+'</tr>';
 return '<table class="menuBoxes" aria-label="Chosen menu"><tbody>'+rows+'</tbody></table>';
}
function cuisineStyle(name){
 const colours=new Map([['gujrati',29],['gujarati',29],['punjabi',347],['multicuisine',266],['afghan',212],['muslim',181],['veg',103]]);
 const key=name.toLowerCase();
 const hue=colours.get(key)??Array.from(key).reduce((h,c)=>(h*31+c.codePointAt(0))%360,0);
 return '--ink:hsl('+hue+',57%,30%);--wash:hsl('+hue+',65%,94%)';
}
function chip(name){
 return '<span class="cuisineChip" style="'+cuisineStyle(name)+'">'+esc(name)+'</span>';
}
function available(s){
 return s.enabled&&s.cuisine&&s.state==='Open'&&s.free.length&&(!current()?.date||s.slot.slice(0,10)<=current().date);
}
function card(b,detail=false){
 const cuisine=b.cuisine;
 return '<article'+(detail?'':' data-act="details" data-val="'+esc(b.id)+'"')+'><div class="label">Ragasaan　 /　 '+esc(b.type)+' tasting '+chip(cuisine)+'</div>'+
 '<div class="summary"><strong>'+esc(b.title)+'</strong><div>'+date(b.date)+' · '+esc(b.venue||'Venue to confirm')+'</div>'+
 '<span>Tasting　'+date(b.slot)+' · '+time(b.slot)+' · Table '+b.table+' · '+b.guests+' guests</span>'+(client?'':'<span>Planner / Sales　'+esc(b.team||'Unassigned')+'</span>')+'</div>'+
 '<div class="label">Chosen menu</div>'+menuBoxes(b.menu)+'<div class="label">Additional dishes & notes</div><pre>'+esc(b.notes||'—')+'</pre><footer>'+state(b)+(detail?'':button('details',b.editable?'Manage booking':'View booking',b.id))+'</footer></article>';
}
let view='Week',cursor,person='',period=null;
const teamNames=b=>(b.team||'Unassigned').split(' · ').map(n=>n.trim()).filter(Boolean);
const matches=b=>!person||teamNames(b).includes(person);
function filterControls(){
 if(client)return '';
 const people=[...new Set(data.rows.concat(data.sources.filter(t=>data.reviews.some(r=>r.key===t.key))).flatMap(teamNames))].sort((a,b)=>a.localeCompare(b));
 if(person&&!people.includes(person))people.push(person);
 return '<div class="filters flex noPrint"><label class="filterPerson">Sales / Planner<select id="person"><option value="">All names</option>'+opts(people,person)+'</select></label>'+
  '<label>Tasting from<input type="date" aria-label="Tasting from" id="fromDate" value="'+(period?.from||'')+'"></label>'+
  '<label>To<input type="date" aria-label="Tasting to" id="toDate" value="'+(period?.to||'')+'"></label>'+
  button('applyDates','Show bookings','','primary')+button('clearFilters','Reset filters')+'</div>';
}
function go(d){cursor=d;week=monday(d)}
const monthStart=d=>d.slice(0,7)+'-01';
const shiftMonth=(d,n)=>{
 const a=new Date(monthStart(d));a.setUTCMonth(a.getUTCMonth()+n);
 return a.toISOString().slice(0,10);
};
function range(){
 if(list&&period)return [period.from,add(period.to,1),date(period.from)+(period.to===period.from?'':' – '+date(period.to))];
 const mode=list?'Week':view;
 if(mode==='Day')return [cursor,add(cursor,1),names[(new Date(cursor).getUTCDay()+6)%7]+', '+date(cursor)];
 if(mode==='Month')return [monthStart(cursor),shiftMonth(cursor,1),new Date(cursor).toLocaleDateString('en-GB',{timeZone:'UTC',month:'long',year:'numeric'})];
 return [week,add(week,7),date(week)+' – '+date(add(week,6))];
}
function eventFlag(d){
 const n=data.busy[d];
 return !client&&n?'<span class="warn" title="Check kitchen availability">◆ '+n+' event'+(n===1?'':'s')+'</span>':'';
}
function dayHeading(d,wide=false){
 const daySlots=data.slots.filter(s=>s.slot.startsWith(d)),s=daySlots[0];
 const manage=data.rights.days&&d>=data.now.slice(0,10)?button('day',s?'Edit day':'+ Open day',d,'manage'):'';
 return '<div class="dateHead '+(wide?'wide':'')+'" style="'+(s?.cuisine?cuisineStyle(s.cuisine):'')+'">'+
 (wide?'':button('focusDay',names[(new Date(d).getUTCDay()+6)%7].slice(0,3)+' '+date(d).split(' ').slice(0,2).join(' '),d,'dateLink'+(d===data.now.slice(0,10)?' current':'')))+
 (s?.cuisine?chip(s.cuisine):'<small>Closed to clients</small>')+(s&&!s.enabled?'<small>Closed</small>':'')+eventFlag(d)+manage+'</div>';
}
function reservation(b,wide){
 const label=(wide?'':'T'+b.table+' · ')+b.title+' · '+b.guests+(wide?' guests':'');
 return button('details',label,b.id,'reserved');
}
function sessionCell(s,rows,wide){
 if(!s)return '<td class="off"></td>';
 const free=s.state==='Open',label=free?s.free.length+' table'+(s.free.length===1?'':'s')+' free':({Waiting:'Earlier tables first',Cutoff:'Cutoff passed'})[s.state]||s.state;
 const request=available(s)&&data.canBook&&(current()?(booking()?current().rights.change:current().rights.request):data.sources.some(v=>v.rights.request||v.rights.change))&&!pending()&&!booking()?.doneAt&&booking()?.slot!==s.slot;
 return '<td><div class="session '+s.state.toLowerCase()+'">'+(request?button('book',booking()?'Request move':'+ Request',s.slot,'ask'):'')+
 '<span>'+label+'</span></div>'+(wide?'':rows.map(b=>reservation(b,false)).join(''))+'</td>';
}
function timeline(){
 const wide=view==='Day',dates=wide?[cursor]:names.map((_,i)=>add(week,i));
 const seats=data.config.tables.slice();
 if(wide)for(const b of data.rows.filter(b=>b.slot.startsWith(cursor)))while(seats.length<b.table)seats.push(null);
 const cols=wide?seats.length+1:7;
 const heads=wide?'<th scope="col">Session</th>'+seats.map((n,i)=>'<th scope="col">Table '+(i+1)+'<small>'+(n?n+' seats':'Archived')+'</small></th>').join(''):
 dates.map(d=>'<th scope="col">'+dayHeading(d)+'</th>').join('');
 let body='';
 for(let h=13;h<=22;h++){
  const hh=h+':00',start=hours.includes(hh);
  body+='<tr class="'+(start?'start':'tick')+'"><th scope="row">'+(h-12)+' pm</th>';
  for(const d of dates){
   const id=d+'T'+hh,s=data.slots.find(x=>x.slot===id),rows=data.rows.filter(b=>matches(b)&&b.slot===id).sort((a,b)=>a.table-b.table);
   const dow=new Date(d).getUTCDay()||7;
   const cutoff=dow>=6&&data.now>=add(d,data.config.weekday-dow)+'T'+data.config.time;
   const eligible=start&&!cutoff&&!client&&data.staff&&id>data.now&&(!s||!['Full','Past','Cutoff'].includes(s.state))&&data.sources.some(t=>(t.eventId||t.key.startsWith("s:"))&&t.rights.request);
   if(eligible){
    const full=!s&&data.rows.filter(b=>b.slot===id).length>=seats.length;
    body+='<td>'+(full?'<span class="session full">Full</span>':button('addTasting','+ Add tasting',id,'session ask')+'<small>'+(s?.state==='Open'?'Open to clients':'Private request')+'</small>')+(wide?'':rows.map(b=>reservation(b,false)).join(''))+'</td>';
   }else if(!s&&rows.length&&!wide)body+='<td>'+rows.map(b=>reservation(b,false)).join('')+'</td>';
   else body+=sessionCell(s,rows,wide);
   if(wide)body+=seats.map((size,i)=>{
    const b=rows.find(x=>x.table===i+1);
    const text=b?reservation(b,true):eligible&&size&&(!s||s.free.some(x=>x.table===i+1))&&!data.rows.some(x=>x.slot===id&&x.table===i+1)?button('addTasting','+ Add tasting',id,'session ask'):!s||!size?'':!s.free.some(x=>x.table===i+1)?'<div class="reserved">Reserved</div>':s.state==='Open'?'<span class="vacant">Available</span>':'';
    return '<td>'+text+'</td>';
   }).join('');
  }
  body+='</tr>';
 }
 return (wide?dayHeading(cursor,true):'')+'<div class="schedule" tabindex="0"><table aria-label="'+view+' tasting timeline" style="min-width:'+(66+cols*116)+'px"><thead><tr><th scope="col">London</th>'+heads+'</tr></thead><tbody>'+body+'</tbody></table></div>';
}
function monthView(){
 const [first,end]=range(),start=monday(first),last=add(monday(add(end,-1)),7);
 let html=names.map(n=>'<strong>'+n.slice(0,3)+'</strong>').join('');
 for(let d=start;d<last;d=add(d,1)){
  const slots=data.slots.filter(s=>s.slot.startsWith(d)),tag=slots[0]?.cuisine,open=slots.filter(s=>s.state==='Open');
  const count=data.rows.filter(b=>matches(b)&&b.slot.startsWith(d)).length;
  const label=open.length?open.map(s=>time(s.slot)).join(' · '):slots.length?'No open slots':'';
  html+='<button class="monthDate '+(d<first||d>=end?'outside ':'')+(d===cursor?'picked ':'')+(d===data.now.slice(0,10)?'today':'')+'" data-act="focusDay" data-val="'+d+'" title="'+date(d)+'" style="'+(tag?cuisineStyle(tag):'')+'"><span class="dateNum">'+Number(d.slice(-2))+eventFlag(d)+'</span>'+(tag?chip(tag):'')+'<small>'+label+'</small>'+(count?'<b>'+count+' booked</b>':'')+'</button>';
 }
 return '<div class="monthBoard">'+html+'</div>';
}
const pending=()=>data.reviews.some(r=>r.key===key&&r.status==='Pending');
function requestDetails(r){
 return date(r.slot)+' · '+(r.imported?esc(r.manualTime||'Time to confirm')+' · Guests to confirm':time(r.slot)+' · '+r.guests+' guests');
}
function importFields(r){
 if(!r.imported)return '';
 const slots=data.slots.filter(s=>s.slot.slice(0,10)===r.slot.slice(0,10)&&s.state==='Open');
 return '<p>Imported from event sheet</p><pre>'+esc(r.legacyNotes)+'</pre>'+
 (slots.length?'<label>Confirm session<select id="slot-'+r.id+'"><option value="">Select time</option>'+slots.map(s=>'<option value="'+s.slot+'" '+(s.slot===r.slot?'selected':'')+'>'+time(s.slot)+'</option>').join('')+'</select></label>':'<p class="warn">No open sessions. Check the date, cutoff and capacity.</p>')+
 '<label>Guests<input type="number" min="1" id="guests-'+r.id+'"></label><label>Requested cuisine<input maxlength="100" id="choice-'+r.id+'" placeholder="Use day’s cuisine"></label>';
}
function requestStatus(){
 return data.reviews.filter(r=>{
  if(!r.editable)return false;
  const linked=data.rows.find(b=>b.id===r.id)||data.sources.find(t=>t.key===r.key)||r;
  const inRange=slot=>slot&&slot>=period.from&&slot.slice(0,10)<=period.to;
  return matches(linked)&&(!period||inRange(r.slot)||inRange(linked.slot));
 }).map(r=>'<div class="panel flex noPrint"><strong>'+esc(r.title)+'</strong>'+chip(r.requestedCuisine)+
  '<span>'+requestDetails(r)+'</span><b>'+(r.status==='Pending'?'Awaiting Operations':'Declined')+'</b>'+
  (r.reason?'<span>'+esc(r.reason)+'</span>':'')+(r.change?'<small>Current reservation retained</small>':'')+
  (r.withdraw?button('withdraw',r.status==='Pending'?'Withdraw request':'Dismiss',r.key):'')+'</div>').join('');
}
function approvals(){
 const items=data.reviews.filter(r=>r.status==='Pending');
 dialog('Tasting approvals',items.map(r=>'<article><strong>'+esc(r.title)+'</strong> · '+esc(r.venue)+' · '+esc(r.team)+
  '<p>'+(r.change?'Change requested':'New request')+' · '+requestDetails(r)+'</p>'+importFields(r)+
  '<div class="flex">Day '+chip(r.daily||'No session')+' Requested '+chip(r.requestedCuisine)+'</div>'+menuBoxes(r.menu)+
  '<pre>'+esc(r.notes)+'</pre><label>Reason if declining<input maxlength="300" id="reason-'+esc(r.id)+'"></label><div class="flex">'+
  button('acceptTasting','Approve',r.id,'primary')+button('rejectTasting','Decline',r.id,'danger')+'</div></article>').join('')||'<p>No pending requests.</p>');
}
function showTastingCards(){
 const cards=data.tastingCards||[];
 dialog('Tasting menu cards',cards.map(c=>'<details open><summary>'+esc(c.title)+'</summary>'+(c.suggested?'<p>Suggested Express selection</p>':'')+
  c.dishes.map((r,i)=>(i===0||c.dishes[i-1].section!==r.section?'<h3>'+esc(r.section)+'</h3>':'')+
   '<p>'+(r.photo?'<img src="/tasting-photo/'+Number(r.photo)+'" alt="" loading="lazy" style="width:120px;max-width:100%;display:block;border-radius:6px">':'')+esc(r.name)+' · '+esc(r.dishId?(r.allergens||[]).join(', ')||'Allergens unconfirmed':'Dish link pending')+'</p>').join('')+'</details>').join(''),null);
}
function render(){
 const c=data.config,b=booking(),t=current();
 const [from,to,heading]=range(),shown=data.rows.filter(v=>matches(v)&&v.slot>=from&&v.slot<to),guests=shown.reduce((n,b)=>n+b.guests,0);
 const tabs=['Day','Week','Month'].map(v=>'<button data-act="view" data-val="'+v+'" aria-pressed="'+(!list&&v===view)+'">'+v+'</button>').join('');
 $('h1').textContent=data.kitchenView?'Kitchen · Tasting calendar':'Food tastings';
 $('#actions').innerHTML=button('refresh','Refresh','','gold')+(data.kitchenView?'<span>View only</span>':'')+(data.operations?button('approvals','Tasting approvals ('+data.reviews.filter(r=>r.status==='Pending').length+')','','gold'):'')+(data.rights.days?button('multi','+ Open multiple dates','','gold'):'')+(data.rights.settings?button('settings','Settings','','gold'):'')+(data.accessPolicy?button('access','Access levels','','gold'):'')+((data.rights.exception||data.director||data.requests.length)?button('exceptions',data.director?'Director approvals ('+data.requests.filter(r=>r.canDecide).length+')':'Exceptions ('+data.requests.length+')','','gold'):'')+(client||location.pathname==='/api/tastings/kitchen'?'':'<a class="gold" href="/">Home</a>');
 const event=client?'<strong>'+esc(t.title)+'</strong>':'<select aria-label="Event or proposal" id="event"><option value="">Select event or proposal</option>'+data.sources.map(r=>'<option value="'+esc(r.key)+'" '+(r===t?'selected':'')+'>'+esc(r.title)+(r.exception?' · Director approved':'')+' · '+date(r.date)+'</option>').join('')+'</select>';
 main.innerHTML=requestStatus()+(data.canBook?'<div class="panel flex">'+event+(t?'<span>'+(t.confirmed?'Full':'Express')+' · '+(data.fee?money(data.fee)+' deposit':'No deposit')+'</span>'+(b?button('details',date(b.slot)+' · '+time(b.slot)+' · '+state(b),b.id,'primary'):pending()?'':(t.charge?button('fee','Set deposit'):'')+(!client&&!t.exception&&t.rights.remind?button('remind',data.mail?'Send reminder':'Draft reminder'):'')+(!t.rights.request?'<small>Booking requests disabled</small>':data.slots.some(available)?button('book','Request tasting','','primary'):(data.staff&&!t.exception?button('book','Add tasting','','primary'):'<span class="muted">No open tasting dates for this event</span>'))):'')+'</div>':data.staff?'<div class="panel flex">No eligible events assigned. '+(data.rights.exception?button('request','Request Director approval'):'')+'</div>':'')+
 '<div class="bar flex"><div class="switch" role="group" aria-label="Calendar view">'+tabs+'</div>'+
 '<button data-act="prev" aria-label="Previous '+(list?(period?'period':'week'):view.toLowerCase())+'">‹</button>'+button('today','Today')+'<button data-act="next" aria-label="Next '+(list?(period?'period':'week'):view.toLowerCase())+'">›</button>'+'<h2>'+heading+'</h2><input aria-label="Choose date" type="date" id="week" value="'+cursor+'">'+
 '<div class="push flex">'+(!client?button('list',list?'Back to calendar':'Weekly kitchen list')+(data.kitchenView&&data.rights.print?button(list?'print':'printCalendar',list?'Print list':'Print calendar','','primary'):'')+(data.rights.export&&(list||view==='Week')?button('print','Print')+button('word','Word','','primary'):''):'')+'</div></div>'+
 filterControls()+
 '<div class="legend flex">'+(view==='Month'&&!list?'<span>Open times shown · Select a date for table availability</span>':list?'':'<span class="open">Available</span><span class="reservedKey">Booked</span><span class="full">Full</span>')+(!client?'<span class="warn">◆ Event booked</span><b>'+shown.length+' reservation'+(shown.length===1?'':'s')+'　·　'+guests+' guest'+(guests===1?'':'s')+'</b>':'')+'<span class="push">Weekend cutoff · '+names[c.weekday-1]+' '+c.time+' London time</span></div>'+
 (list?'':'<div class="noPrint calendarPrint"><h2 class="printHeading">Food tastings · '+heading+(person?' · '+esc(person):'')+'</h2>'+(view==='Month'?monthView():timeline())+'</div>')+
 '<div class="list'+(data.rights.export||data.rights.print?'':' noExport')+'" '+(list?'':'style="display:none"')+'>'+shown.sort((a,b)=>a.slot.localeCompare(b.slot)||a.table-b.table).map(b=>card(b)).join('')+'</div>';
 if(t&&!client&&data.tastingCards?.length){
  const cardButton=document.createElement('div');cardButton.className='panel flex';
  cardButton.innerHTML=button('tastingCards','View tasting menu cards');
  if(!client&&data.staff&&t.rights.request)cardButton.innerHTML+=button('invite',t.bookingEnabled?'Disable client booking':'Enable client booking','','primary');
  if(client&&!t.bookingEnabled)cardButton.textContent='Your coordinator or sales team has not enabled tasting booking yet.';
  main.prepend(cardButton);
 }
 if(client&&t&&!t.bookingEnabled){
  const notice=document.createElement('p');notice.className='panel';notice.textContent='Your coordinator or sales team has not enabled tasting booking yet.';main.prepend(notice);
 }
 if(client&&t&&t.bookingEnabled&&data.tastingCards?.length){
  const cards=document.createElement('div');cards.className='panel';cards.innerHTML=button('tastingCards','View tasting menu cards');main.prepend(cards);
 }
 if(!client&&$('#event'))attachEventSearch($('#event'),data.sources);
 if(list&&!$('.list').children.length)$('.list').textContent='No matching bookings for these dates.';
}
function dialog(title,html,submit,label='Save'){
 $('#error').textContent='';$('#title').textContent=title;form.innerHTML=html+(submit?'<hr><button class="primary">'+label+'</button>':'');
 form.onsubmit=e=>{e.preventDefault();if(submit)run(()=>submit(Object.fromEntries(new FormData(form))))};
 if(!modal.open)modal.showModal();
 modal.scrollTop=0;
}
async function save(op,fields={}){
 await api(op,fields);modal.close();await refresh();
 if(op==='remind')$('#alert').textContent='Reminder sent.';
 if(op==='book')$('#alert').textContent='Request sent to Operations for approval.';
 if(op==='checkout'||op==='verify'){if(booking()?.fee&&!booking().paid)edit(booking().slot)}
}
function multiDates(){
 const picked=new Set(),today=data.now.slice(0,10),cfg=data.config;
 let month=(week<today?today:week).slice(0,7)+'-01';
 dialog('Open multiple dates','<div class="flex"><button type="button" id="prevMonth" aria-label="Previous month">‹</button><strong id="monthName"></strong><button type="button" id="nextMonth" aria-label="Next month">›</button><button type="button" class="push" id="clearDays">Clear</button></div>'+
 '<div class="monthGrid" id="dates"></div><small>Choose dates across months. Grey dates are unavailable. An amber line flags an event.</small><p id="selectedDays"></p>'+
 '<label>Daily cuisine for all selected dates<select name="cuisine" required><option value="">Choose cuisine</option>'+opts(cfg.tags)+'</select></label>'+
 '<div class="modes">'+hours.map((h,i)=>'<label>'+time(h)+'<select name="m'+i+'">'+opts(['Open','Auto','Closed'],'Closed')+'</select></label>').join('')+'</div>'+
 '<small>Sessions start closed. Choose Auto to open after earlier tables fill. Edit existing sessions individually.</small>',async v=>{
  const dates=[...picked].sort();
  if(!dates.length)throw Error('Select at least one date.');
  await api('openDays',{dates,cuisine:v.cuisine,modes:hours.map((_,i)=>v['m'+i])});
  modal.close();period=null;go(dates[0]);list=false;await refresh();
  $('#alert').textContent='Opened '+dates.length+' tasting date'+(dates.length===1?'':'s')+' · '+v.cuisine;
 },'Open selected dates');
 const draw=()=>{
  $('#monthName').textContent=new Date(month).toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'});
  $('#prevMonth').disabled=month.slice(0,7)<=today.slice(0,7);
  let cells=names.map(n=>'<small>'+n.slice(0,3)+'</small>').join('')+'<span></span>'.repeat((new Date(month).getUTCDay()+6)%7);
  for(let d=month;d.slice(0,7)===month.slice(0,7);d=add(d,1)){
   const slots=data.slots.filter(s=>s.slot.startsWith(d));
   const dayNo=new Date(d).getUTCDay()||7;
   const cutoff=dayNo>=6&&add(d,cfg.weekday-dayNo)+'T'+cfg.time<=data.now;
   const blocked=d+'T19:00'<=data.now||cutoff||slots.some(s=>s.enabled&&s.mode!=='Closed')||data.rows.some(b=>b.slot.startsWith(d));
   cells+='<button type="button" data-date="'+d+'" aria-label="'+date(d)+(data.busy[d]?' · event booked':'')+'" class="'+(data.busy[d]?'busy':'')+'" aria-pressed="'+picked.has(d)+'" '+(blocked?'disabled':'')+'>'+Number(d.slice(8))+'</button>';
  }
  $('#dates').innerHTML=cells;
  $('#selectedDays').textContent=picked.size?[...picked].sort().map(d=>date(d)+(data.busy[d]?' · Check kitchen':'')).join('  /  '):'No dates selected';
  const submit=form.querySelector('button:not([type])');
  submit.disabled=!picked.size;submit.textContent='Open selected dates ('+picked.size+')';
 };
 $('#dates').onclick=e=>{
  const d=e.target.dataset.date;if(!d||e.target.disabled)return;
  if(picked.has(d))picked.delete(d);else picked.add(d);draw();
 };
 $('#prevMonth').onclick=()=>{month=add(month,-1).slice(0,7)+'-01';draw()};
 $('#nextMonth').onclick=()=>{month=add(month,32).slice(0,7)+'-01';draw()};
 $('#clearDays').onclick=()=>{picked.clear();draw()};draw();
}
function exceptions(){
 const rows=data.requests.map(r=>'<section class="exception"><strong>'+esc(r.title)+'</strong> · '+esc(r.status)+'<br>'+esc(r.requester)+' · '+date(r.date)+' · '+esc(r.venue)+'<p>'+esc(r.reason)+'</p>'+
 (r.canDecide?button('approve','Approve once',r.key,'primary')+' '+button('decline','Decline',r.key):'')+'</section>').join('');
 dialog('Tasting exceptions',(data.rights.exception?button('request','Request Director approval','','primary'):'')+(rows||'<p>No requests yet.</p>'));
}
function requestException(){
 dialog('Request Director approval','<p>For a client without an eligible enquiry or booking. Approval allows one Express tasting and does not hold a table.</p>'+
 '<label>Client or event name<input required name="title" maxlength="120"></label><label>Event date if known<input type="date" name="date" min="'+data.now.slice(0,10)+'"></label><label>Venue if known<input name="venue" maxlength="120"></label><label>Reason for exception<textarea name="reason" required maxlength="500"></textarea></label>',
 async v=>{await api('requestException',v);await refresh();exceptions()},'Submit request');
}
function sessions(d){
 const slots=data.slots.filter(s=>s.slot.startsWith(d)),c=data.config;
 const prior=slots[0]?.cuisine||'',count=data.rows.filter(b=>b.slot.startsWith(d)).length;
 const tags=prior&&!c.tags.includes(prior)?[prior,...c.tags]:c.tags;
 dialog('Tasting day','<label>Date<input type="date" required id="date" min="'+data.now.slice(0,10)+'" value="'+d+'"></label>'+(data.busy[d]?'<p class="warn">Event booked · Check kitchen availability</p>':'')+
 '<label>Cuisine for the whole day<select name="cuisine" required id="cuisine"><option value="">Choose cuisine</option>'+opts(tags,prior)+'</select></label>'+
 '<label>Booking requests<select name="enabled"><option value="yes">Open this date</option><option value="no" '+(slots[0]?.enabled!==true?'selected':'')+'>Close this date</option></select></label>'+
 '<div id="sessionModes">'+hours.map((h,i)=>'<div class="flex"><strong>'+time(h)+'</strong><label><select aria-label="'+time(h)+' availability" name="m'+i+'">'+opts(['Auto','Open','Closed'],slots[i]?.mode||'Closed')+'</select></label></div>').join('')+
 '<small>Sessions start closed. Choose Auto to open after earlier tables fill. Open releases the session immediately.</small></div><p>Closing a date keeps existing reservations.</p>'+
 '<label hidden id="changeConfirm"><input style="display:inline;width:auto" type="checkbox" name="apply"> Change the day label and keep approved cuisine choices for '+count+' bookings</label>',
 v=>{period=null;go(d);return save('day',{date:d,enabled:v.enabled==='yes',cuisine:v.cuisine,applyToBookings:!!v.apply,slots:hours.map((_,i)=>({mode:v['m'+i]}))})},'Save tasting day');
 const paint=()=>{
  const select=$('#cuisine'),changed=count>0&&select.value!==prior;
  select.style.cssText=select.value?cuisineStyle(select.value):'';
  $('#sessionModes').hidden=form.elements.enabled.value==='no';
  $('#changeConfirm').hidden=!changed;
  form.elements.apply.checked=false;form.elements.apply.required=changed;
 };
 $('#cuisine').onchange=form.elements.enabled.onchange=paint;paint();
 $('#date').onchange=e=>{if(e.target.value)sessions(e.target.value)};
}
function accessSettings(){
 const limits=data.limits,roles=Object.keys(limits);
 const draft=JSON.parse(JSON.stringify(data.accessPolicy));
 const labels={print:'Print calendar and kitchen list',view:'View calendar and booking details',days:'Open and close dates or sessions',settings:'Configure tables, cuisines and cutoff',export:'Print and download Word lists',request:'Request and withdraw new tastings',change:'Edit, move and withdraw changes',cancel:'Cancel bookings',remind:'Send or draft reminders',exception:'Request Director exceptions',decideException:'Decide exceptions for unlinked events',approve:'Approve or decline tasting requests',deposit:'Set deposits and record payments or refunds',online:'Create checkout links and verify payment',outcome:'Record menu selections and mark done'};
 const scope={Director:'All bookings and Director exceptions.',Admin:'All bookings and Operations approvals.',Operations:'All bookings and Operations approvals.',Kitchen:'Read-only calendar and tasting menus. No booking or schedule changes.',Sales:'Only events owned by the Sales user and approved exceptions.',Planner:'Assigned events and approved exceptions. Only the assigned planner can mark a tasting done.',Client:'Only the event linked to the client invitation.'};
 let selected='Kitchen';
 dialog('Tasting access','<p>Choose a role. Changes apply to everyone with that role when you save.</p><div id="policy"></div><small>Directors and app admins retain access to these settings. Every new booking or change still needs Operations approval.</small>',async()=>{
  await save('access',{policy:draft});
  $('#alert').textContent='Tasting access saved.';
 },'Save access');
 const panel=$('#policy');
 function draw(){
  const on=draft[selected],locked=['Director','Admin'].includes(selected);
  panel.innerHTML='<div class="accessRoles">'+roles.map(role=>'<button type="button" aria-pressed="'+(role===selected)+'" data-role="'+role+'">'+role+(JSON.stringify(draft[role])!==JSON.stringify(data.accessPolicy[role])?' •':'')+'</button>').join('')+'</div>'+
   '<p>'+scope[selected]+'</p><div class="flex"><b>'+(!on.length?'No access':on.length===1?'View only':on.length===limits[selected].length?'Role defaults':'Custom access')+'</b><div class="push flex">'+
   (locked?'':'<button type="button" data-preset="off">No access</button>')+'<button type="button" data-preset="read">View only</button><button type="button" data-preset="reset">Restore defaults</button></div></div>'+
   '<div class="accessRows">'+limits[selected].map(k=>'<label><span>'+labels[k]+'</span><input type="checkbox" data-right="'+k+'" '+(on.includes(k)?'checked':'')+' '+((k==='view'?locked:!on.includes('view'))?'disabled':'')+'></label>').join('')+'</div>';
 }
 panel.onclick=e=>{
  const {role,preset}=e.target.dataset;
  if(role)selected=role;
  else if(preset)draft[selected]=preset==='off'?[]:preset==='read'?['view']:[...limits[selected]];
  else return;
  draw();
 };
 panel.onchange=e=>{
  const k=e.target.dataset.right;
  if(!k)return;
  const items=new Set(draft[selected]);
  if(e.target.checked)items.add(k);else items.delete(k);
  draft[selected]=items.has('view')?limits[selected].filter(v=>items.has(v)):[];
  draw();panel.querySelector('[data-right="'+k+'"]').focus();
 };
 draw();
}
function settings(){
 const c=data.config;
 dialog('Calendar settings','<label>Seats per table, in table order<input name="tables" value="'+c.tables.join(', ')+'"></label><label>Weekend cutoff<select name="weekday">'+opts(names.slice(0,5),names[c.weekday-1])+'</select></label><label>London time<input required name="time" type="time" value="'+c.time+'"></label><label>Daily cuisines, comma separated<textarea name="tags">'+esc(c.tags.join(', '))+'</textarea></label>',
 async v=>{
 const fresh=await api('read');
 if(fresh.rev!==data.rev&&JSON.stringify(fresh.config)!==JSON.stringify(c)&&!confirm('Calendar settings changed. Replace the newer settings with your entries?'))return;
 return save('settings',{rev:fresh.rev,tables:v.tables.split(',').map(Number),weekday:names.indexOf(v.weekday)+1,time:v.time,tags:v.tags.split(',').map(s=>s.trim()).filter(Boolean)})});
}
const feeField=()=>'<label>Deposit (£) · 0 to waive<input name="amount" type="number" step=".01" min="0" max="10000" required value="'+data.fee/100+'"></label>';
function paymentControls(b,t){
 return b?.fee?'<hr><strong>'+money(b.fee)+' · '+state(b)+'</strong><div class="flex">'+
 (!b.paid?(!t.rights.online?'':b.url?'<a href="'+esc(b.url)+'" target="_blank" rel="noopener">Pay deposit</a>'+button('verify','Check payment'):data.payments?button('checkout',data.payments==='test'?'Create test checkout':'Create payment link'):'<p>Contact Sales to pay your deposit.</p>')+(t.charge&&!b.online?button('receipt','Record payment'):''):t.charge&&!b.refunded?button('refund',t.confirmed?'Record reimbursement':'Record cancellation refund'):'')+'</div>':'';
}
async function bookingDetails(id){
 const before=data.rows.find(b=>b.id===id);
 if(!before)throw Error('Refresh the calendar to see the latest booking.');
 if(before.editable)key=before.key;
 await refresh();
 const b=data.rows.find(x=>x.id===id);
 if(!b)throw Error('This booking is no longer available.');
 const canEdit=b.editable&&booking()?.id===id;
 const review=data.reviews.find(r=>r.id===id&&r.status==='Pending');
 const session=data.slots.find(s=>s.slot===b.slot);
 const closed=client&&(b.slot<=data.now||session?.state==='Cutoff');
 let controls='';
 if(data.kitchenView)controls='<small>Kitchen · View only</small>';
 else if(!canEdit)controls='<small>View only · Changes can be requested by the assigned planner, the responsible sales team or the linked client.</small>';
 else if(review)controls=review.withdraw?button('withdrawChange','Withdraw changes',b.key):'';
 else if(!b.doneAt&&!closed){
  controls=(current().rights.change&&b.slot>data.now?button('modify','Edit details',b.id,'primary'):'')+
   (current().rights.change?button('move','Move date / time',b.id):'')+(current().rights.cancel?button('cancel','Cancel booking','','danger'):'');
 }else if(closed&&!b.doneAt)controls='<small>Changes are closed. Please contact your planner.</small>';
 if(canEdit&&b.canUpdate)controls+=button('outcome',b.doneAt?'Edit selections':'Record outcome',b.key,'primary');
 dialog('Booking details','<div class="bookingDetails">'+card(b,true)+
  (review?'<p class="warn">Change awaiting Operations · '+requestDetails(review)+' · '+esc(review.requestedCuisine)+'</p>':'')+
  decisionFields(b,true)+'<div class="flex detailActions">'+(controls||'<small>View only</small>')+'</div>'+
  (canEdit?paymentControls(b,current()):'')+'</div>');
}
function addTasting(slot){
 const candidates=data.sources.filter(r=>(r.eventId||r.key.startsWith("s:"))&&r.rights.request&&(!r.date||r.date>=slot.slice(0,10))&&!data.rows.some(b=>b.key===r.key)&&!data.reviews.some(b=>b.key===r.key&&b.status==='Pending')).sort((a,b)=>(a.date||'').localeCompare(b.date||''));
 const heading='<label>Tasting date<input name="tasteDate" type="date" required min="'+data.now.slice(0,10)+'" value="'+slot.slice(0,10)+'"></label><label>Time<select name="tasteTime">'+hours.map(h=>'<option value="'+h+'" '+(slot.endsWith(h)?'selected':'')+'>'+time(h)+'</option>').join('')+'</select></label><p>This request does not release tables to other clients. Operations confirms capacity before booking.</p>';
 if(!candidates.length)return dialog('Add tasting',heading+'<p>No eligible events. Check assignments, event dates and pending tastings.</p>');
 let ready='',serial=0;
 dialog('Add tasting',heading+'<label>Event date · Venue · Reference<select required name="source"><option value="">Choose existing event</option>'+candidates.map(r=>'<option value="'+esc(r.key)+'">'+date(r.date)+' · '+esc(r.venue)+' · '+esc(r.reference||r.key)+' · '+esc(r.title)+'</option>').join('')+'</select></label><div id="linkedTasting"></div>',v=>{
  if(!ready||ready!==v.source)throw Error('Choose an event and wait for its menu.');
  return save('book',{key:ready,slot:v.tasteDate+'T'+v.tasteTime,privateRequest:true,guests:Number(v.guests),requestedCuisine:v.cuisine,notes:v.dishes});
 },'Submit for approval');
 const picker=form.elements.source,box=$('#linkedTasting'),submit=form.querySelector('button.primary');
 attachEventSearch(picker,candidates);
 submit.disabled=true;
 picker.onchange=async()=>{
  const n=++serial,k=picker.value;ready='';submit.disabled=true;$('#error').textContent='';
  box.textContent=k?'Loading menu…':'';if(!k)return;
  try{
   const details=await api('read',{key:k});
   if(n!==serial||!box.isConnected)return;
   if(details.rev!==data.rev)throw Error('Calendar changed. Refresh before booking.');
   const r=details.sources.find(t=>t.key===k);
   if(!r||!r.rights.request)throw Error('Event no longer available.');
   box.innerHTML='<h3>Selected menu</h3>'+(r.menu?menuBoxes(r.menu):'<p>No saved menu. Enter the client’s preferred cuisine and dishes below.</p>')+
   '<div class="flex"><label>Preferred cuisine<input required maxlength="100" list="tasteTags" name="cuisine" value="'+esc(r.cuisine||'')+'"></label><datalist id="tasteTags">'+opts(data.config.tags)+'</datalist><label>Guests<input type="number" min="1" max="'+Math.max(...data.config.tables)+'" name="guests" required value="2"></label></div>'+
   '<label>Client-requested dishes<textarea name="dishes" rows="4" maxlength="3000" '+(r.menu?'':'required')+' placeholder="One dish per line"></textarea></label>'+(details.fee?'<p>Deposit · '+money(details.fee)+'</p>':'');
   ready=k;submit.disabled=false;
  }catch(e){if(n===serial)box.textContent=e.message}
 };
}
function edit(slot,moving=false){
 const t=current(),b=booking();
 if(!t){
  dialog('Choose an event','<label>Event or proposal'+$('#event').outerHTML.replace('id="event"','name="event" required')+'</label>',async v=>{key=v.event;await refresh();edit(slot)},'Continue');return;
 }
 if(!(b?t.rights.change:t.rights.request))return dialog('View only','<p>Your access level does not allow this request.</p>');
 const choices=data.slots.filter(s=>available(s)||s.slot===b?.slot).sort((a,b)=>a.slot.localeCompare(b.slot));
 const payment=paymentControls(b,t);
 if(b?.doneAt)return dialog('Tasting complete','<h3>'+esc(t.title)+'</h3>'+decisionFields(b,true)+(b.canUpdate?button('outcome','Edit selections',b.key):'')+payment);
 if(pending())return dialog('Awaiting Operations','<p>Withdraw the pending request to make changes.</p>'+payment);
 if(b?.canUpdate&&!slot&&!moving)return outcome(b,payment);
 const selectedSlot=slot||b?.slot;
 const dates=[...new Set(choices.map(s=>s.slot.slice(0,10)))];
 const schedulePicker=b?'<div class="changeFields"><small>Booked · '+date(b.slot)+' · '+time(b.slot)+' · Table '+b.table+'</small>'+
  '<div class="flex"><label>Tasting date<select id="moveDate" required>'+dates.map(d=>'<option value="'+d+'" '+(d===selectedSlot.slice(0,10)?'selected':'')+'>'+date(d)+'</option>').join('')+'</select></label>'+
  '<label>Time slot<select required name="slot"></select></label></div><small id="moveHelp"></small></div>':'';
 dialog(b?(moving?'Move tasting':'Edit booking'):'Request a tasting','<h3>'+esc(t.title)+'</h3><p>'+esc(t.venue)+' · '+date(t.date)+' · '+(t.confirmed?'Full':'Express')+'</p>'+
 (schedulePicker||'<label>Session<select required name="slot"><option value="">Select date and time</option>'+choices.map(s=>'<option value="'+s.slot+'" '+(s.slot===(slot||b?.slot)?'selected':'')+'>'+date(s.slot)+' · '+time(s.slot)+' · '+esc(s.cuisine)+(s.slot===b?.slot?' · Current booking':'')+'</option>').join('')+'</select></label>')+
 (!choices.length?'<p>No open sessions. Contact the team.</p>':'')+
 '<div class="flex"><label>Guests<input type="number" name="guests" required min="1" max="'+Math.max(...data.config.tables)+'" value="'+(b?.guests||2)+'"></label><div id="chosenCuisine"></div></div>'+
 '<label>Tasting menu card<select name="cardId" id="tastingCard"><option value="">Use event menu</option></select></label>'+
 '<label>Requested cuisine<input name="requestedCuisine" maxlength="100" list="suggestions" value="'+esc(b?.cuisine||'')+'" placeholder="Leave blank for the day’s cuisine"></label>'+
 '<datalist id="suggestions">'+opts(data.config.tags)+'</datalist><p>Any cuisine is welcome. Operations reviews every request. '+(b?'Your current booking stays in place until approval.':'Tables are allocated on approval.')+'</p>'+
 '<details open><summary>Menu from proposal / event sheet</summary>'+menuBoxes(t.menu)+'</details><label>Additional dishes & tasting notes<textarea rows="3" maxlength="3000" name="notes">'+esc(b?.notes)+'</textarea></label>'+
 (!b&&t.charge?feeField():!b&&data.fee?'<p class="pending">Deposit due on reservation · '+money(data.fee)+'</p>':payment)+
 (b?button('details','Back to booking',b.id):''),v=>{
   if(moving&&v.slot===b.slot)throw Error('Choose a different date or time.');
   if(!b){period=null;go(v.slot.slice(0,10))}
   return save('book',{...v,guests:Number(v.guests),amount:v.amount==null?null:Math.round(100*Number(v.amount))});
  },b?(moving?'Request move':'Request changes'):'Submit request');
 const showCuisine=()=>{
  const selected=choices.find(s=>s.slot===form.elements.slot.value);
  $('#chosenCuisine').innerHTML=selected?chip(selected.cuisine):'';
  const picker=$('#tastingCard');
  if(picker){
   const tag=(selected?.cuisine||'').toLowerCase().replace(/[^a-z0-9]/g,'');
   const previous=picker.value||b?.cardId||'';
   const permitted=c=>['multicuisine','spltastings','specialtasting','specialtastings','special'].includes(tag)||
    (['express','expresstasting'].includes(tag)&&c.id==='tasting-express')||
    (tag==='punjabi'&&c.id==='tasting-punjabi')||
    (['gujrati','gujarati'].includes(tag)&&c.id==='tasting-gujrati');
   picker.replaceChildren(new Option('Use event menu',''));
   for(const c of (data.tastingCards||[]).filter(permitted))picker.append(new Option(c.title,c.id,false,c.id===previous));
  }
 };
 if(b){
  const fillTimes=preferred=>{
   const options=choices.filter(s=>s.slot.slice(0,10)===$('#moveDate').value);
   const match=options.find(s=>s.slot.slice(11)===preferred);
   form.elements.slot.innerHTML=(match?'':'<option value="">Choose time</option>')+options.map(s=>'<option value="'+s.slot+'" '+(s===match?'selected':'')+'>'+time(s.slot)+(s.slot===b.slot?' · Current':'')+'</option>').join('');
   $('#moveHelp').textContent='Only open sessions and your current booking are shown.';
   showCuisine();
  };
  $('#moveDate').onchange=()=>fillTimes(form.elements.slot.value.slice(11));
  fillTimes(selectedSlot.slice(11));
 }
 form.elements.slot.onchange=showCuisine;showCuisine();
}
function decisionFields(b,readonly=false){
 return [['selected','Selected dishes'],['changes','Agreed changes'],['pending','Still to decide']].map(([k,label])=>{
  const value=esc(b.decisions?.[k]||'');
  return readonly?(value?'<b>'+label+'</b><pre>'+value+'</pre>':''):'<label>'+label+'<textarea name="'+k+'" maxlength="'+(k==='selected'?2000:1500)+'" rows="2">'+value+'</textarea></label>';
 }).join('');
}
function outcome(b,payment=''){
 dialog('Tasting outcome & menu selections','<h3>'+esc(b.title)+'</h3><p>'+date(b.slot)+' · '+time(b.slot)+' · '+esc(b.cuisine)+'</p>'+
 menuBoxes(b.menu)+decisionFields(b)+
 (b.doneAt?'':'<label><input style="width:auto" type="checkbox" name="done"> Mark done · Attendance confirmed</label>')+payment,
 v=>save('outcome',{key:b.key,id:b.id,selected:v.selected,changes:v.changes,pending:v.pending,done:!!v.done}),'Save outcome');
}
async function action(a,v){
 if(a==='outcome')return outcome(data.rows.find(b=>b.key===v));

 if(a==='invite')return save('invite',{enabled:!current().bookingEnabled});
 if(a==='tastingCards')return showTastingCards();
 if(a==='invite')return save('invite',{enabled:!current().bookingEnabled});
 if(a==='tastingCards')return showTastingCards();
 if(a==='approvals')return approvals();
 if(a==='withdraw'){await api('withdrawTasting',{key:v});return refresh()}
 if(a==='acceptTasting'||a==='rejectTasting'){
  await api('decideTasting',{id:v,decision:a==='acceptTasting'?'Approved':'Declined',reason:$('#reason-'+v).value,slot:$('#slot-'+v)?.value,guests:Number($('#guests-'+v)?.value),requestedCuisine:$('#choice-'+v)?.value});
  await refresh();return approvals();
 }
 if(a==='multi')return multiDates();
 if(a==='exceptions')return exceptions();
 if(a==='request')return requestException();
 if(a==='approve'||a==='decline'){
  if(!confirm((a==='approve'?'Approve one Express tasting for ':'Decline the request for ')+data.requests.find(r=>r.key===v).title+'?'))return;
  await api('decideException',{request:v,decision:a==='approve'?'Approved':'Declined'});await refresh();return exceptions();
 }
 if(a==='access')return accessSettings();
 if(a==='settings')return settings();
 if(a==='day')return sessions(v);
 if(a==='details')return bookingDetails(v);
 if(a==='modify'||a==='move'){
  const b=booking();
  if(!b?.editable||b.id!==v)throw Error('Reopen the booking to continue.');
  return edit(b.slot,a==='move');
 }
 if(a==='withdrawChange')return save('withdrawTasting',{key:v});
 if(a==='addTasting')return addTasting(v);
 if(a==='book'&&!client&&data.staff&&!booking()&&!current()?.exception)return addTasting(v||add(data.now.slice(0,10),1)+'T13:00');
 if(a==='book')return edit(v);
 if(a==='refresh')return refresh();
 if(a==='fee')return dialog('Sales deposit',feeField(),v=>save('fee',{amount:Math.round(Number(v.amount)*100)}));
 if(a==='cancel'){if(confirm('Cancel this reservation and release the table?'))await save(a);return}
 if(a==='checkout'||a==='verify')return save(a);
 if(a==='receipt'||a==='refund')return dialog(a==='receipt'?'Record verified payment':'Record verified refund','<p>Enter the reference after completing the transaction. This action only records it.</p><label>Transaction reference<input name="ref" required minlength="3"></label>',v=>save(a,{...v,cancelRefund:a==='refund'&&!current().confirmed}));
 if(a==='remind'){
  const e=current();
  return dialog('Booking reminder','<label>Client email<input name="email" type="email" required value="'+esc(e.email)+'" '+(e.email?'readonly':'')+'></label><p>Please open your latest Ragasaan proposal or client portal invitation and choose Food tasting to reserve a table for '+esc(e.title)+'. If you need a new invitation, please reply to your planner.</p>',v=>{
   if(data.mail)return save(a,v);
   location.href='mailto:'+encodeURIComponent(v.email)+'?subject=Book%20your%20Ragasaan%20food%20tasting&body='+encodeURIComponent(form.querySelector('p').textContent);
  },data.mail?'Send reminder':'Open email draft');
 }
 if(a==='applyDates'){
  const f=$('#fromDate'),t=$('#toDate');
  if(!f.reportValidity()||!t.reportValidity())return;
  const from=f.value||t.value,to=t.value||f.value;
  if(from>to)throw Error('Choose an end date on or after the start date.');
  period=from?{from,to}:null;
  if(from)go(from);
  list=true;render();return;
 }
 if(a==='clearFilters'){person='';period=null;render();return}
 if(a==='word'){
  const [from,end]=range(),to=add(end,-1),link=document.createElement('a');link.href=URL.createObjectURL(await api('word',{from,to,person}));link.download='Tastings-'+from+'-'+to+'.docx';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);return;
 }
 if(a==='printCalendar'&&data.rights.print){
  document.body.classList.add('printingCalendar');
  try{print()}finally{document.body.classList.remove('printingCalendar')}
  return;
 }
 if(a==='print'){if(!data.rights.export&&!data.rights.print)return;if(!$('.list article'))throw Error('No matching bookings for these dates');list=true;render();print();return}
 if(['view','list','today','focusDay'].includes(a))period=null;
 if(a==='list')list=!list;
 if(a==='view'){list=false;view=v}
 if(a==='focusDay'){go(v);view='Day';list=false}
 if(a==='today')go(data.now.slice(0,10));
 if(a==='prev'||a==='next'){
  const direction=a==='prev'?-1:1;
  if(list&&period){
   const days=1+(Date.parse(period.to)-Date.parse(period.from))/86400000;
   period={from:add(period.from,days*direction),to:add(period.to,days*direction)};go(period.from);
  }else go(list||view==='Week'?add(cursor,7*direction):view==='Day'?add(cursor,direction):shiftMonth(cursor,direction));
 }
 render();
}
async function run(fn){
 if(working)return;working=true;$('#alert').textContent='';$('#error').textContent='';
 try{await fn()}catch(e){error(e)}finally{working=false}
}
$('#close').onclick=()=>modal.close();
document.onclick=e=>{const b=e.target.closest('[data-act]');if(b)run(()=>action(b.dataset.act,b.dataset.val))};
main.onchange=e=>{
 if(e.target.id==='person'){
  const from=$('#fromDate').value,to=$('#toDate').value;
  person=e.target.value;render();$('#fromDate').value=from;$('#toDate').value=to;
 }
 if(e.target.id==='event'){period=null;key=e.target.value;run(()=>refresh(true))}
 if(e.target.id==='week'&&e.target.value){period=null;go(e.target.value);render()}
};
addEventListener('focus',()=>{
 if(!working&&modal.open&&form.querySelector('[data-act="verify"]')&&booking()?.online&&!booking()?.paid)
  run(()=>save('verify'));
});
if(client){
 if(!opener)error(Error('Open Food tasting from your current invitation.'));
 else{
  addEventListener('message',e=>{
   if(port||e.origin!==location.origin||e.source!==opener||e.data!=='tasting-connect')return;
   port=e.ports[0];run(()=>refresh(true));
  });
  opener.postMessage('tasting-ready',location.origin);
 }
}else run(()=>refresh(!!key));
</script></html>`,{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; script-src 'nonce-"+nonce+"'; connect-src 'self'; frame-ancestors '"+(embedded?'self':'none')+"'; base-uri 'none'; form-action 'none'"}});
}
