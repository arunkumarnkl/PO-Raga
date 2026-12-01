// Environment-gated collaboration: one event + saved menu revision, no legacy tokens.
// A response is evidence for staff review, never a direct approval or handover.
import {normalizeSavedDraft} from './public/menu-saved-draft.mjs';
import {eventMenuSummary} from './public/menu-event-summary.mjs';
import {DRAFT_KIND} from './menu-approval-lock.mjs';
import {clientCatalogue,normalizeClientSelection,selectionSummary} from './menu-client-selection.mjs';
import {clientDrinksModel} from './drinks-package-api.mjs';
import {normalizePackageRequest} from './public/drinks-package-master.mjs';
import {renderPackagePicker,DRINKS_PICKER_CSS} from './public/drinks-package-ui.mjs';
import {portalEventDetails,normalizePortalRequests,portalRequestLabels} from './client-portal-model.mjs';
const prefix='unified-client-review:';
const idPattern=/^[a-z0-9][a-z0-9-]{0,63}$/i;
const tokenPattern=/^[a-f0-9]{64}$/;
const codePattern=/^[a-f0-9]{32}$/;
const normalizeCode=v=>typeof v==='string'&&v.length<=40?v.trim().toLowerCase().replaceAll('-',''):'';
const randomCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
const codeDisplay=c=>c.match(/.{4}/g).join('-');
async function codeDigest(tokenHash,code){return clientTokenHash('po-raga-client-review-code-v1:'+tokenHash+':'+code);}
function constantDigestEqual(a,b){if(typeof a!=='string'||typeof b!=='string'||!tokenPattern.test(a)||!tokenPattern.test(b))return false;let diff=0;for(let i=0;i<64;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;}
const int=n=>Number.isSafeInteger(n)&&n>0;
const error=(code,status=409)=>json({ok:false,error:code},status);
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY'};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json; charset=utf-8'}});
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
export async function clientTokenHash(token){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('');}
export function reviewExpiry(eventDate,now=Date.now()){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(eventDate||''))throw Error('INVALID_EVENT_DATE');
 const end=Date.parse(eventDate+'T23:59:59Z');
 if(!Number.isFinite(end)||end<=now)throw Error('EVENT_REVIEW_EXPIRED');
 return new Date(Math.min(end,now+7*86400000)).toISOString();
}
// Only saved, unapproved, matching revisions. The joined record contains no
// Planning, finance, supplier or user tables, and the projection is allowlisted.
export function reviewProjection(row){
 if(!row||row.menu_status!=='draft'||row.sheet_status!=='Draft'||row.planner_approved_at||row.client_approved_at||!int(row.sheet_revision)||!int(row.menu_revision))throw Error('CLIENT_REVIEW_STALE');
 const payload=JSON.parse(row.event_json),raw=JSON.parse(row.sheet_payload);
 if(payload.kind!==DRAFT_KIND||payload.draft?.sourceRevision!==row.sheet_revision)throw Error('CLIENT_REVIEW_STALE');
 const saved=normalizeSavedDraft(payload.draft),s=saved.snapshot;
 const summary=eventMenuSummary({ok:true,revision:row.menu_revision,sourceRevision:row.sheet_revision,saved},row.sheet_revision);
 if(summary.state!=='draft'||!summary.count)throw Error('CLIENT_REVIEW_STALE');
 const str=(v,max=180)=>typeof v==='string'?v.slice(0,max):'';
 const info=raw.eventInfo||{};
 return {sheetRevision:row.sheet_revision,menuRevision:row.menu_revision,event:{title:str(s.title),date:str(s.date,30),venue:str(s.venue),eventNo:str(s.planningEventNo,48),sessions:(Array.isArray(info.sessions)?info.sessions:[]).slice(0,20).map(x=>({name:str(x.name,48),guests:Number.isSafeInteger(x.pax)&&x.pax>=0?x.pax:null,hall:str(x.hall,65)}))},menu:summary.meals};
}
// A client may propose counts for existing sessions and dish changes by meal.
// Canonical names and original counts are taken from the reviewed server snapshot.
// These are requests only: no direct write to Planning, Event Sheet or dish master.
export function normalizeClientProposals(input,model){
 if(input===undefined)return {guestCounts:[],menuRequests:[]};
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['guestCounts','menuRequests','selection','drinks','portal'].includes(k)))throw Error('INVALID_CLIENT_PROPOSALS');
 const guests=input.guestCounts??[],menus=input.menuRequests??[];
 if(!Array.isArray(guests)||!Array.isArray(menus)||guests.length>20||menus.length>20)throw Error('INVALID_CLIENT_PROPOSALS');
 const seenGuests=new Set(),seenMeals=new Set();
 const guestCounts=guests.map(x=>{
  if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).some(k=>!['sessionIndex','guests'].includes(k))||!Number.isSafeInteger(x.sessionIndex)||x.sessionIndex<0||seenGuests.has(x.sessionIndex)||!Number.isSafeInteger(x.guests)||x.guests<0||x.guests>100000)throw Error('INVALID_CLIENT_PROPOSALS');
  const session=model.event.sessions[x.sessionIndex];if(!session||session.guests===null||session.guests===x.guests)throw Error('INVALID_CLIENT_PROPOSALS');
  seenGuests.add(x.sessionIndex);return {sessionIndex:x.sessionIndex,name:session.name,hall:session.hall,previous:session.guests,requested:x.guests};
 });
 const menuRequests=menus.map(x=>{
  if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).some(k=>!['mealIndex','request'].includes(k))||!Number.isSafeInteger(x.mealIndex)||x.mealIndex<0||seenMeals.has(x.mealIndex)||typeof x.request!=='string'||!x.request.trim()||x.request.length>400)throw Error('INVALID_CLIENT_PROPOSALS');
  const meal=model.menu[x.mealIndex];if(!meal)throw Error('INVALID_CLIENT_PROPOSALS');
  seenMeals.add(x.mealIndex);return {mealIndex:x.mealIndex,name:meal.name,request:x.request.trim()};
 });
 if(menuRequests.reduce((n,m)=>n+m.request.length,0)>2000)throw Error('INVALID_CLIENT_PROPOSALS');
 const selection=normalizeClientSelection(input.selection,model);
 const drinks=input.drinks===undefined?null:normalizePackageRequest(input.drinks,model.drinks?.packages||[],model.drinks?.sessions||[],model.drinks?.requests||[]);
 if(input.drinks!==undefined&&!model.drinks)throw Error('DRINKS_SELECTION_NOT_ENABLED');
 const portal=normalizePortalRequests(input.portal,model);
 return {guestCounts,menuRequests,...(selection?{selection}:{}),...(drinks?{drinks,drinksRevision:model.drinks.revision,drinksMasterRevision:model.drinks.masterRevision}:{}),...(portal?{portal}:{})};
}
export function clientProposalSummary(p){
 const guests=Array.isArray(p?.guestCounts)?p.guestCounts:[],menus=Array.isArray(p?.menuRequests)?p.menuRequests:[];
 return [...guests.map(x=>`Session ${x.sessionIndex+1}: ${x.name}${x.hall?' / '+x.hall:''}: ${x.previous} → ${x.requested} guests`),...menus.map(x=>`Meal ${x.mealIndex+1}: ${x.name}: ${x.request}`),...selectionSummary(p?.selection),...Object.entries(p?.portal||{}).filter(([key])=>Object.hasOwn(portalRequestLabels,key)).map(([key,value])=>portalRequestLabels[key]+': '+value),...(p?.drinks?[`Drinks request: ${p.drinks.alcohol?.packageId||'No alcohol tier'}; ${p.drinks.soft.map(x=>x.session+': '+x.packageId).join(', ')}; ${p.drinks.special.map(x=>x.session+': '+x.label).join(', ')}. Full choices available for planner review.`]:[])].join(' | ');
}
const CURRENT=`SELECT m.id AS menu_id,m.event_date,m.revision AS menu_revision,m.status AS menu_status,m.event_json,s.revision AS sheet_revision,s.status AS sheet_status,s.payload AS sheet_payload,s.planner_approved_at,s.client_approved_at FROM ms_events m JOIN ops_event_sheet s ON s.event_id=m.planning_event_id WHERE m.id=? AND m.planning_event_id=?`;
const INVITE=`SELECT l.id AS link_id,l.label,l.expires_at,l.revoked_at,l.menu_event_id,m.planning_event_id,m.event_date,m.revision AS menu_revision,m.status AS menu_status,m.event_json,s.revision AS sheet_revision,s.status AS sheet_status,s.payload AS sheet_payload,s.planner_approved_at,s.client_approved_at FROM ms_client_links l JOIN ms_events m ON m.id=l.menu_event_id JOIN ops_event_sheet s ON s.event_id=m.planning_event_id WHERE l.token_hash=? AND l.id LIKE 'unified-client-review:%' AND l.revoked_at IS NULL AND julianday(l.expires_at)>julianday('now')`;
const CURRENT_GUARD=`EXISTS(SELECT 1 FROM ms_events m JOIN ops_event_sheet s ON s.event_id=m.planning_event_id WHERE m.id=? AND m.status='draft' AND m.revision=? AND m.event_json=? AND s.revision=? AND s.payload=? AND s.status='Draft' AND s.planner_approved_at IS NULL AND s.client_approved_at IS NULL)`;
const guardArgs=(r,id)=>[id,r.menu_revision,r.event_json,r.sheet_revision,r.sheet_payload];
async function boundedBody(request){const reader=request.body?.getReader();if(!reader)throw Error('INVALID_CLIENT_REQUEST');const decoder=new TextDecoder('utf-8',{fatal:true});let size=0,raw='';try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>40000){await reader.cancel();throw Error('INVALID_CLIENT_REQUEST');}raw+=decoder.decode(value,{stream:true});if(raw.length>10000){await reader.cancel();throw Error('INVALID_CLIENT_REQUEST');}}raw+=decoder.decode();if(raw.length>10000)throw Error('INVALID_CLIENT_REQUEST');return JSON.parse(raw);}finally{reader.releaseLock();}}
// Called by the existing CSRF and assigned-event protected operations route.
export async function manageClientReview(request,db,eventId,actor){
 if(request.method!=='POST'||!idPattern.test(eventId))return error('INVALID_CLIENT_REQUEST',400);
 let x;try{x=await boundedBody(request);}catch{return error('INVALID_CLIENT_REQUEST',400);}
 const menuId='unified-draft:'+eventId;
 if(x?.action==='revoke'){
  await db.prepare("UPDATE ms_client_links SET revoked_at=CURRENT_TIMESTAMP WHERE menu_event_id=? AND id LIKE 'unified-client-review:%' AND revoked_at IS NULL").bind(menuId).run();return json({ok:true});
 }
 if(x?.action==='receipts'){
  const r=await db.prepare("SELECT d.id,d.status,d.design_json,d.submitted_at FROM ms_design_submissions d WHERE d.menu_event_id=? AND d.id LIKE 'unified-client-review:%' ORDER BY d.submitted_at DESC LIMIT 20").bind(menuId).all();
  return json({ok:true,receipts:(r.results||[]).map(x=>({id:x.id,status:x.status,submittedAt:x.submitted_at,...JSON.parse(x.design_json),proposalSummary:clientProposalSummary(JSON.parse(x.design_json).proposals)}))});
 }
 if(!['create','preview'].includes(x?.action)||!int(x.sheetRevision)||!int(x.menuRevision))return error('INVALID_CLIENT_REQUEST',400);
 const row=await db.prepare(CURRENT).bind(menuId,eventId).first();
 let model,expires;try{model=reviewProjection(row);expires=reviewExpiry(row.event_date);}catch{return error('CLIENT_REVIEW_STALE');}
 if(model.sheetRevision!==x.sheetRevision||model.menuRevision!==x.menuRevision)return error('CLIENT_REVIEW_STALE');
 if(x.sharePortal!==undefined&&typeof x.sharePortal!=='boolean')return error('INVALID_CLIENT_REQUEST',400);
 if(x.sharePortal===true)model.portal=portalEventDetails(JSON.parse(row.sheet_payload));
 let catalogueHash;
 if(x.shareCatalogue!==undefined&&typeof x.shareCatalogue!=='boolean')return error('INVALID_CLIENT_REQUEST',400);
 if(x.shareCatalogue===true){try{const catalogue=await clientCatalogue(db,true);if(!catalogue.length)throw Error('empty');catalogueHash=await clientTokenHash(JSON.stringify(catalogue));if(x.action==='preview')model.catalogue=catalogue;}catch{return error('CLIENT_CATALOGUE_UNAVAILABLE',409);}}
 let drinksHash;
 if(x.shareDrinks!==undefined&&typeof x.shareDrinks!=='boolean')return error('INVALID_CLIENT_REQUEST',400);
 if(x.shareDrinks===true){try{const drinks=await clientDrinksModel(db,eventId,model.event.sessions.map(s=>s.name));if(!drinks)throw Error('disabled');drinksHash=await clientTokenHash(JSON.stringify(drinks));if(x.action==='preview')model.drinks=drinks;}catch{return error('CLIENT_DRINKS_UNAVAILABLE',409);}}
 if(x.action==='preview')return json({ok:true,preview:model,expiresAt:expires});
 const token=random(),hash=await clientTokenHash(token),accessCode=randomCode(),accessCodeHash=await codeDigest(hash,accessCode),id=prefix+crypto.randomUUID();
 const result=await db.prepare(`INSERT INTO ms_client_links(id,menu_event_id,token_hash,label,expires_at,legacy_created_by) SELECT ?,?,?,?,?,? WHERE ${CURRENT_GUARD}`).bind(id,menuId,hash,JSON.stringify({sheetRevision:model.sheetRevision,menuRevision:model.menuRevision,accessCodeHash,...(x.sharePortal===true?{sharePortal:true}:{}),...(catalogueHash?{catalogueHash,cuisineCards:true}:{}),...(drinksHash?{drinksHash}:{})}),expires,actor,...guardArgs(row,menuId)).run();
 if(result.meta?.changes!==1)return error('CLIENT_REVIEW_STALE');
 // The secret is returned once, as a fragment (not transmitted in URL requests).
 return json({ok:true,url:new URL(request.url).origin+'/client-review#'+token,accessCode:codeDisplay(accessCode),expiresAt:expires});
}
export async function clientReviewApi(request,db,origin){
 if(request.method!=='POST'||request.headers.get('Origin')!==origin||!request.headers.get('Content-Type')?.startsWith('application/json'))return error('INVALID_CLIENT_REQUEST',403);
 const token=request.headers.get('Authorization')?.replace(/^Bearer /,'')||'';
 if(!tokenPattern.test(token))return error('CLIENT_REVIEW_UNAVAILABLE',404);
 let x;try{x=await boundedBody(request);}catch{return error('INVALID_CLIENT_REQUEST',400);}
 // Require both independently shared secrets on every read and response.
 // The access code is 128 random bits, not a guessable short PIN; store only a bound digest.
 const code=normalizeCode(x?.accessCode);if(!codePattern.test(code))return error('CLIENT_REVIEW_UNAVAILABLE',404);
 const hash=await clientTokenHash(token),row=await db.prepare(INVITE).bind(hash).first();
 let model;try{const label=JSON.parse(row?.label||'{}');if(!constantDigestEqual(label.accessCodeHash,await codeDigest(hash,code)))throw Error('unavailable');model=reviewProjection(row);if(label.sheetRevision!==model.sheetRevision||label.menuRevision!==model.menuRevision)throw Error('stale');reviewExpiry(row.event_date);if(label.sharePortal===true)model.portal=portalEventDetails(JSON.parse(row.sheet_payload));if(label.catalogueHash){const catalogue=await clientCatalogue(db,label.cuisineCards===true);if(!catalogue.length||!constantDigestEqual(label.catalogueHash,await clientTokenHash(JSON.stringify(catalogue))))throw Error('catalogue changed');model.catalogue=catalogue;}if(label.drinksHash){const drinks=await clientDrinksModel(db,row.planning_event_id,model.event.sessions.map(s=>s.name));if(!drinks||!constantDigestEqual(label.drinksHash,await clientTokenHash(JSON.stringify(drinks))))throw Error('drinks changed');model.drinks=drinks;}}catch{return error('CLIENT_REVIEW_UNAVAILABLE',404);}
 const receiptId=row.link_id;
 const prior=await db.prepare('SELECT status,submitted_at FROM ms_design_submissions WHERE id=?').bind(receiptId).first();
 if(x?.action==='view')return json({ok:true,...model,submitted:!!prior,expiresAt:row.expires_at});
 if(x?.action!=='respond'||!['accept','changes'].includes(x.decision)||x.sheetRevision!==model.sheetRevision||x.menuRevision!==model.menuRevision||x.reviewed!==true||typeof x.note!=='string'||x.note.length>2000||Object.keys(x).some(k=>!['action','decision','sheetRevision','menuRevision','reviewed','note','accessCode','proposals'].includes(k)))return error('INVALID_CLIENT_REQUEST',400);
 let proposals;try{proposals=normalizeClientProposals(x.proposals,model);}catch{return error('INVALID_CLIENT_PROPOSALS',400);}
 const hasProposals=proposals.guestCounts.length>0||proposals.menuRequests.length>0||!!proposals.selection||!!proposals.drinks||!!proposals.portal;
 if(x.decision==='accept'&&hasProposals||x.decision==='changes'&&!x.note.trim()&&!hasProposals)return error('INVALID_CLIENT_REQUEST',400);
 if(prior)return error('CLIENT_RESPONSE_ALREADY_RECORDED');
 const evidence={sheetRevision:model.sheetRevision,menuRevision:model.menuRevision,decision:x.decision,note:x.note.trim(),reviewed:true,proposals};
 // Atomic compare-and-insert: no response for a changed draft, revoked or expired
 // link, or approved sheet. Unique ID makes repeated submissions impossible.
 const r=await db.prepare(`INSERT OR IGNORE INTO ms_design_submissions(id,menu_event_id,client_link_id,revision,design_json,status) SELECT ?,?,?,?,?,? WHERE ${CURRENT_GUARD} AND EXISTS(SELECT 1 FROM ms_client_links WHERE id=? AND label=? AND revoked_at IS NULL AND julianday(expires_at)>julianday('now'))`).bind(receiptId,row.menu_event_id,row.link_id,model.menuRevision,JSON.stringify(evidence),x.decision==='accept'?'submitted':'changes_requested',...guardArgs(row,row.menu_event_id),row.link_id,row.label).run();
 if(r.meta?.changes!==1)return error('CLIENT_REVIEW_UNAVAILABLE',409);
 return json({ok:true,receipt:receiptId,message:'Response recorded for staff verification. The event is not automatically approved.'});
}
export function clientReviewPage(request){
 if(request.method!=='GET'&&request.method!=='HEAD')return error('METHOD_NOT_ALLOWED',405);
 const nonce=random();
 const html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Ragasaan · Event review</title><style nonce="${nonce}">body{font:15px system-ui;margin:24px auto;max-width:900px;padding:0 16px;color:#111;background:#fff}h1{font-size:22px}h2{font-size:18px;border-bottom:1px solid #ddd;padding:8px 0}article{border-bottom:1px solid #ddd;padding:8px 0}small{display:block}textarea{width:100%;min-height:100px}#access-code{width:100%;max-width:420px;padding:8px;box-sizing:border-box}button{margin:8px 8px 8px 0;padding:8px 14px}label{display:block;margin:12px 0}.selection-panel{border:1px solid #ccc;padding:12px;margin:12px 0;border-radius:6px}.selection-panel select,.selection-panel input:not([type=checkbox]){display:block;width:100%;max-width:100%;box-sizing:border-box;padding:6px;margin:6px 0}.selection-panel label{margin:6px 0}.selection-panel textarea{min-height:60px}.selection-panel ul{padding-left:20px}.decl{color:#9b1212}.may{color:#805500}${DRINKS_PICKER_CSS}</style><h1>Event &amp; Menu Review</h1><p id="status" role="status">Enter the access code received separately from your planner.</p><section id="unlock"><label for="access-code">Access code</label><input id="access-code" type="password" autocomplete="off" spellcheck="false" maxlength="40" ><button id="open-review" type="button">Open review</button></section><main id="content"></main><section id="response" hidden><details><summary>Request changes to guest counts, menu or drinks</summary><p>Only requested changes are sent. Your planner must review them; the saved menu, allergens and event details remain unchanged.</p><div id="proposals"></div></details><label for="note">Comments / requested changes</label><textarea id="note" maxlength="2000"></textarea><label><input type="checkbox" id="reviewed"> I have reviewed the displayed event details, menu and allergen declarations. Empty declarations do not establish allergen-free status.</label><button id="accept">Accept this revision</button><button id="changes">Request changes</button></section><script nonce="${nonce}">
 const $=id=>document.getElementById(id),token=location.hash.slice(1);history.replaceState(null,'',location.pathname);let model,accessCode='',guestInputs=[],menuInputs=[],selectionAdd=[],selectionRemove=[],preferenceInputs=[],collectDrinks=null;
 ${renderPackagePicker.toString()}
 const add=(parent,tag,value,cls)=>{const n=document.createElement(tag);n.textContent=value;if(cls)n.className=cls;parent.append(n);return n;};
 async function api(x){const r=await fetch('/api/client-review',{method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({...x,accessCode})});const d=await r.json();if(!r.ok||!d.ok)throw Error(d.error||'Review unavailable');return d;}
 function renderSelection(parent){selectionAdd=[];selectionRemove=[];preferenceInputs=[];if(!Array.isArray(model.catalogue))return;add(parent,'h2','Choose dishes from the shared catalogue');add(parent,'p','Propose additions or removals. Your planner checks availability, course, dietary requirements and all declarations before applying changes.');const box=add(parent,'section','','selection-panel');const make=(tag,label)=>{const l=add(box,'label',label);const el=document.createElement(tag);l.append(el);return el;};const meal=make('select','Meal'),course=make('select','Course / station'),cuisine=make('select','Cuisine menu'),search=make('input','Search dishes by name or section'),dish=make('select','Matching dishes');search.type='search';const option=(select,value,label)=>{const o=add(select,'option',label);o.value=String(value);};option(cuisine,'','All menus');for(const title of new Set(model.catalogue.map(d=>d.cuisine).filter(Boolean)))option(cuisine,title,title);model.menu.forEach((m,i)=>option(meal,i,m.name));const info=add(box,'p',''),queue=add(box,'ul','');const refreshCourses=()=>{course.replaceChildren();for(const c of new Set((model.menu[Number(meal.value)]?.dishes||[]).map(d=>d.course)))option(course,c,c);};const detail=()=>{const d=model.catalogue.find(x=>x.id===dish.value);if(d&&!model.menu[Number(meal.value)]?.dishes.length){course.replaceChildren();option(course,d.category||'Menu',d.category||'Menu');}if(d?.pending){info.textContent='Recipe and allergen details require planner review.';return;}info.textContent=d?d.name+' · '+d.category+' · '+d.dietary+' | Declared: '+declarations(d.declared)+' | May contain: '+declarations(d.may):'No matching dishes.';};const filter=()=>{dish.replaceChildren();const q=search.value.trim().toLowerCase();const matches=model.catalogue.filter(d=>(!cuisine.value||d.cuisine===cuisine.value)&&[d.name,d.category,d.subcategory].join(' ').toLowerCase().includes(q));for(const d of matches.slice(0,80))option(dish,d.id,d.name+' · '+d.category);detail();if(matches.length>80)info.textContent+=' — refine search to see more results.';};const renderQueue=()=>{queue.replaceChildren();for(const [i,x] of selectionAdd.entries()){const d=model.catalogue.find(v=>v.id===x.dishId);const li=add(queue,'li',model.menu[x.mealIndex].name+' / '+x.course+': '+d.name);const b=add(li,'button','Undo');b.type='button';b.onclick=()=>{selectionAdd.splice(i,1);renderQueue();};}};const btn=add(box,'button','Add selected dish to request');btn.type='button';btn.onclick=()=>{const d=model.catalogue.find(x=>x.id===dish.value);if(!model.menu[Number(meal.value)]||!d||!course.value)return;const x={mealIndex:Number(meal.value),course:course.value,dishId:d.id,dishRevision:d.revision};if(selectionAdd.some(y=>JSON.stringify(y)===JSON.stringify(x)))return;if(selectionAdd.length>=40){$('status').textContent='Limit: 40 combined dish changes.';return;}selectionAdd.push(x);renderQueue();};meal.onchange=()=>{refreshCourses();detail();};cuisine.onchange=filter;search.oninput=filter;dish.onchange=detail;refreshCourses();filter();add(parent,'h2','Remove existing dishes (optional)');model.menu.forEach((m,mi)=>{const section=add(parent,'section','','selection-panel');add(section,'strong',m.name);m.dishes.forEach((d,di)=>{const l=add(section,'label','');const c=document.createElement('input');c.type='checkbox';l.append(c,document.createTextNode(' Remove '+d.name+' · '+d.course));selectionRemove.push({mealIndex:mi,dishIndex:di,input:c});});});add(parent,'h2','Event and design preferences (optional)');for(const [key,label,max] of [['bride','Bride name',90],['groom','Groom name',90],['welcome','Welcome message — Table Menu Card only',300],['dietaryNotes','Dietary requirements / allergy concerns (planner verification required)',400],['designNotes','Design or logo preferences (request only)',400]]){const l=add(parent,'label',label);const t=document.createElement('textarea');t.maxLength=max;l.append(t);preferenceInputs.push({key,input:t});}}
 function collectSelection(){if(!Array.isArray(model.catalogue))return undefined;const remove=selectionRemove.filter(x=>x.input.checked).map(({mealIndex,dishIndex})=>({mealIndex,dishIndex}));if(remove.length+selectionAdd.length>40)throw Error('Limit: 40 combined dish changes.');const preferences={};for(const {key,input} of preferenceInputs)if(input.value.trim())preferences[key]=input.value.trim();if(!selectionAdd.length&&!remove.length&&!Object.keys(preferences).length)return undefined;return {add:selectionAdd,remove,preferences};}
 function renderProposals(){const c=$('proposals');c.replaceChildren();guestInputs=[];menuInputs=[];add(c,'h2','Guest counts');model.event.sessions.forEach((s,i)=>{if(s.guests===null)return;const label=add(c,'label',[s.name,s.hall,'Current: '+s.guests+' guests'].filter(Boolean).join(' · '));const input=document.createElement('input');input.type='number';input.min='0';input.max='100000';input.step='1';input.value=String(s.guests);label.append(input);guestInputs.push({i,original:s.guests,input});});add(c,'h2','Menu changes');model.menu.forEach((m,i)=>{const label=add(c,'label',m.name+' · '+m.service);const input=document.createElement('textarea');input.maxLength=400;input.placeholder='Dishes to add, remove or replace (request only)';label.append(input);menuInputs.push({i,input});});renderSelection(c);collectDrinks=null;if(model.drinks){const section=add(c,'section','','selection-panel');const enable=add(section,'label','Request / upgrade drinks package ');const cb=document.createElement('input');cb.type='checkbox';enable.append(cb);const picker=add(section,'div','');picker.hidden=true;const collect=renderPackagePicker(picker,model.drinks,model.drinks.initial||{});cb.onchange=()=>picker.hidden=!cb.checked;collectDrinks=()=>cb.checked?collect():undefined;}}
 function collectProposals(){const guestCounts=[],menuRequests=[];for(const {i,original,input} of guestInputs){if(input.value===' '||input.value===''||!input.checkValidity()||!Number.isSafeInteger(Number(input.value)))throw Error('Enter a valid guest count.');const guests=Number(input.value);if(guests!==original)guestCounts.push({sessionIndex:i,guests});}for(const {i,input} of menuInputs){if(input.value.trim())menuRequests.push({mealIndex:i,request:input.value.trim()});}if(menuRequests.reduce((n,m)=>n+m.request.length,0)>2000)throw Error('Please keep menu requests within 2,000 characters in total.');const selection=collectSelection(),drinks=collectDrinks?.();return {guestCounts,menuRequests,...(selection?{selection}:{}),...(drinks?{drinks}:{})};}
 function declarations(a){return a.length?a.join(', '):'No entries recorded — verify with catering team';}
 async function load(){if($('open-review').disabled)return;accessCode=$('access-code').value.trim();$('open-review').disabled=true;try{model=await api({action:'view'});$('access-code').value='';$('unlock').hidden=true;const c=$('content');c.replaceChildren();add(c,'h2',[model.event.title,model.event.venue,model.event.date].filter(Boolean).join(' · '));add(c,'p','Event '+model.event.eventNo+' · Event Sheet revision '+model.sheetRevision+' · Menu revision '+model.menuRevision);for(const s of model.event.sessions)add(c,'p',[s.name,s.guests===null?'':s.guests+' guests',s.hall].filter(Boolean).join(' · '));for(const m of model.menu){add(c,'h2',[m.name,m.service,m.time].filter(Boolean).join(' · '));for(const d of m.dishes){const a=add(c,'article','');add(a,'strong',d.name);add(a,'small',[d.course,d.service,d.time,d.dietary].filter(Boolean).join(' · '));add(a,'small','Declared: '+declarations(d.declared),'decl');add(a,'small','May contain: '+declarations(d.may),'may');}add(c,'p','Meal declared: '+declarations(m.declared)+' | May contain: '+declarations(m.may));}$('status').textContent=model.submitted?'Response already recorded.':'Review the saved revision. Acceptance requires staff verification before release.';renderProposals();$('response').hidden=model.submitted;}catch(e){accessCode='';$('status').textContent='Review unavailable. Check the separate access code or ask your planner for a new link.';$('open-review').disabled=false;}}
 async function submit(decision){if(!$('reviewed').checked){$('status').textContent='Please confirm you reviewed the displayed revision.';return;}let proposals;try{proposals=collectProposals();}catch(e){$('status').textContent=e.message;return;}const changed=proposals.guestCounts.length||proposals.menuRequests.length||!!proposals.selection||!!proposals.drinks;if(decision==='accept'&&changed){$('status').textContent='You have proposed changes. Use Request changes instead.';return;}if(decision==='changes'&&!$('note').value.trim()&&!changed){$('status').textContent='Please describe the requested changes.';return;}$('accept').disabled=$('changes').disabled=true;try{const d=await api({action:'respond',decision,reviewed:true,sheetRevision:model.sheetRevision,menuRevision:model.menuRevision,note:$('note').value,proposals});$('status').textContent=d.message;$('response').hidden=true;accessCode='';}catch(e){$('status').textContent='Response not recorded: '+e.message;$('accept').disabled=$('changes').disabled=false;}}
 $('accept').onclick=()=>submit('accept');$('changes').onclick=()=>submit('changes');$('open-review').onclick=load;$('access-code').addEventListener('keydown',e=>{if(e.key==='Enter')load();});
 </script></html>`;
 return new Response(request.method==='HEAD'?null:html,{headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':`default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`}});
}
