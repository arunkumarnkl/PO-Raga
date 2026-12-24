// Environment-gated collaboration: one event + saved menu revision, no legacy tokens.
// A response is evidence for staff review, never a direct approval or handover.
import {normalizeSavedDraft} from './public/menu-saved-draft.mjs';
import {eventMenuSummary,menuCourseGroups,menuAllergenLegend} from './public/menu-event-summary.mjs';
import {DRAFT_KIND,lockedSummary,menuMaterialBasis} from './menu-approval-lock.mjs';
import {clientCatalogue,normalizeClientSelection,selectionSummary} from './menu-client-selection.mjs';
import {clientDrinksModel} from './drinks-package-api.mjs';
import {readClientIceCharge} from './ice-charge-policy.mjs';
import {buildClientPaymentScope,readClientPaymentSummary} from './client-payment-summary.mjs';
import {commercialReceiptEvidence} from './drinks-commercial-client.mjs';
import {serviceReceiptEvidence} from './drinks-alcohol-service-policy.mjs';
import {mixerReceiptEvidence} from './drinks-mixer-commercial.mjs';
import {normalizePackageRequest} from './public/drinks-package-master.mjs';
import {renderPackagePicker,DRINKS_PICKER_CSS} from './public/drinks-package-ui.mjs';
import {effectivePackageGroup,isTableJuiceGroup,packageDisplayName,choiceDefaultForSession} from './public/drinks-package-master.mjs';
import {portalEventDetails,normalizePortalRequests,portalRequestLabels,normalizePortalPermissions,projectPortalPermissions,portalCanRequest,eventPortalSettings,updateEventPortalSettings,normalizePortalBranding,updateEventPortalBranding,portalAcceptanceSections,normalizePortalAcceptance,revisedPortalInvitation,portalSectionProgress} from './client-portal-model.mjs';
import {getEventLogo,logoKey,putEventLogo} from './menu-logo-storage.mjs';
import {clientMenuPreview,normalizeClientMenuLogo,applyClientMenuLogo} from './client-menu-design.mjs';
import {artworkBucket as menuArtworkBucket} from './menu-ai-artwork.mjs';
import {loadCompanyLogo,parseCompanyLogo} from './company-logo.mjs';
import {clientProfileChanges,applyClientProfileChanges} from './client-profile-apply.mjs';
import {applyClientFoodSelection} from './client-food-apply.mjs';
import {clientGuestPlan} from './client-guest-apply.mjs';
import {normalizeClientDietary,applyClientDietary,dietaryRequestSummary} from './client-seating.mjs';
const prefix='unified-client-review:';
const idPattern=/^[a-z0-9][a-z0-9-]{0,63}$/i;
const tokenPattern=/^[a-f0-9]{64}$/;
const codePattern=/^(?:[0-9]{6}|[a-f0-9]{32})$/;
const normalizeCode=v=>typeof v==='string'&&v.length<=40?v.trim().toLowerCase().replaceAll('-',''):'';
function randomCode(){
 // Reject the partial range to give every six-digit code equal probability.
 const word=new Uint32Array(1);
 do{crypto.getRandomValues(word);}while(word[0]>=4294000000);
 return String(word[0]%1000000).padStart(6,'0');
}
// Bind short codes to the full private URL secret, which is never stored in D1.
const pinDigest=(token,code)=>clientTokenHash('po-raga-client-review-pin-v2:'+token+':'+code);
async function allowReview(db,row,token,hash,code){
 if(!row)return false;
 const label=JSON.parse(row.label);
 if(code.length===32)return constantDigestEqual(label.accessCodeHash,await codeDigest(hash,code));
 const now=Date.now(), windowMs=15*60*1000;
 if(label.pinFailures>=5 && label.pinUntil>now)return false;
 if(constantDigestEqual(label.accessCodeHash,await pinDigest(token,code)))return true;
 // Increment against the current row so concurrent failures count across all endpoints.
 await db.prepare(`UPDATE ms_client_links SET label=json_set(label,
 '$.pinFailures',CASE WHEN json_extract(label,'$.pinUntil')>? THEN coalesce(json_extract(label,'$.pinFailures'),0)+1 ELSE 1 END,
 '$.pinUntil',CASE WHEN json_extract(label,'$.pinUntil')>? THEN json_extract(label,'$.pinUntil') ELSE ? END)
 WHERE id=? AND token_hash=? AND revoked_at IS NULL AND julianday(expires_at)>julianday('now')
 AND (coalesce(json_extract(label,'$.pinFailures'),0)<5 OR json_extract(label,'$.pinUntil')<=?)`)
 .bind(now,now,now+windowMs,row.link_id,hash,now).run();
 return false;
}
async function codeDigest(tokenHash,code){return clientTokenHash('po-raga-client-review-code-v1:'+tokenHash+':'+code);}
function constantDigestEqual(a,b){if(typeof a!=='string'||typeof b!=='string'||!tokenPattern.test(a)||!tokenPattern.test(b))return false;let diff=0;for(let i=0;i<64;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;}
const int=n=>Number.isSafeInteger(n)&&n>0;
const error=(code,status=409)=>json({ok:false,error:code},status);
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY'};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json; charset=utf-8'}});
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
const drinksHashInput=drinks=>JSON.stringify(drinks.commercialQuote?{...drinks,commercialQuote:{...drinks.commercialQuote,planningRevision:undefined}}:drinks);
export async function clientTokenHash(token){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('');}
export function reviewExpiry(eventDate,now=Date.now()){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(eventDate||''))throw Error('INVALID_EVENT_DATE');
 const end=Date.parse(eventDate+'T23:59:59Z');
 if(!Number.isFinite(end)||end<=now)throw Error('EVENT_REVIEW_EXPIRED');
 return new Date(Math.min(end,now+7*86400000)).toISOString();
}
// Only saved, unapproved, matching revisions. The joined record contains no
// Planning, finance, supplier or user tables, and the projection is allowlisted.
export function reviewProjection(row,{revisionReview=false}={}){
 if(!row||row.menu_status!=='draft'||!int(row.sheet_revision)||!int(row.menu_revision))throw Error('CLIENT_REVIEW_STALE');
 if(revisionReview?row.sheet_status!=='Final'||!row.planner_approved_at||!row.client_approved_at:row.sheet_status!=='Draft'||row.planner_approved_at||row.client_approved_at)throw Error('CLIENT_REVIEW_STALE');
 const payload=JSON.parse(row.event_json),raw=JSON.parse(row.sheet_payload);
 if(payload.kind!==DRAFT_KIND||payload.draft?.sourceRevision!==row.sheet_revision)throw Error('CLIENT_REVIEW_STALE');
 const saved=normalizeSavedDraft(payload.draft),s=saved.snapshot;
 if(revisionReview){
  const pin=lockedSummary(raw,{revision:row.sheet_revision,status:row.sheet_status,planner_approved_at:row.planner_approved_at,client_approved_at:row.client_approved_at});
  if(!pin||menuMaterialBasis(pin.saved)===menuMaterialBasis(saved))throw Error('CLIENT_REVIEW_STALE');
 }
 const summary=eventMenuSummary({ok:true,revision:row.menu_revision,sourceRevision:row.sheet_revision,saved},row.sheet_revision);
 if(summary.state!=='draft'||!summary.count)throw Error('CLIENT_REVIEW_STALE');
 const str=(v,max=180)=>typeof v==='string'?v.slice(0,max):'';
 const info=raw.eventInfo||{};
 if(revisionReview)return {revisionReview:true,sheetRevision:row.sheet_revision,menuRevision:row.menu_revision,event:{title:str(s.title),date:str(s.date,30),venue:str(s.venue),sessions:[]},menu:summary.meals,permissions:normalizePortalPermissions({contact:'hidden',guests:'hidden',itinerary:'hidden',food:'view',drinks:'hidden',hallSetup:'hidden',floorPlan:'hidden',dietary:'hidden',personalisation:'hidden',extras:'hidden'})};
 return {sheetRevision:row.sheet_revision,menuRevision:row.menu_revision,event:{title:str(s.title),date:str(s.date,30),venue:str(s.venue),eventNo:str(s.planningEventNo,48),sessions:(Array.isArray(info.sessions)?info.sessions:[]).slice(0,20).map(x=>({name:str(x.name,48),guests:Number.isSafeInteger(x.pax)&&x.pax>=0?x.pax:null,hall:str(x.hall,65)}))},menu:summary.meals};
}
// A client may propose counts for existing sessions and dish changes by meal.
// Canonical names and original counts are taken from the reviewed server snapshot.
// These are requests only: no direct write to Planning, Event Sheet or dish master.
export function normalizeClientProposals(input,model){
 if(input===undefined)return {guestCounts:[],menuRequests:[]};
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['guestCounts','menuRequests','selection','drinks','portal','dietaryChanges','menuLogo'].includes(k)))throw Error('INVALID_CLIENT_PROPOSALS');
 const guests=input.guestCounts??[],menus=input.menuRequests??[];
 if(!Array.isArray(guests)||!Array.isArray(menus)||guests.length>20||menus.length>20)throw Error('INVALID_CLIENT_PROPOSALS');
 if(guests.length&&!portalCanRequest(model,'guests')||menus.length&&!portalCanRequest(model,'food')||input.selection!==undefined&&!portalCanRequest(model,'food')||input.drinks!==undefined&&!portalCanRequest(model,'drinks'))throw Error('PORTAL_SECTION_FORBIDDEN');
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
 if(selection?.preferences&&Object.keys(selection.preferences).some(k=>!portalCanRequest(model,k==='dietaryNotes'?'dietary':'personalisation')))throw Error('PORTAL_SECTION_FORBIDDEN');
 const drinks=input.drinks===undefined?null:normalizePackageRequest(input.drinks,model.drinks?.packages||[],model.drinks?.sessions||[],model.drinks?.requests||[]);
 if(input.drinks!==undefined&&!model.drinks)throw Error('DRINKS_SELECTION_NOT_ENABLED');
 const portal=normalizePortalRequests(input.portal,model),dietaryChanges=normalizeClientDietary(input.dietaryChanges,model),menuLogo=normalizeClientMenuLogo(input.menuLogo,model);
 return {guestCounts,menuRequests,...(selection?{selection}:{}),...(drinks?{drinks,drinksRevision:model.drinks.revision,drinksMasterRevision:model.drinks.masterRevision}:{}),...(portal?{portal}:{}),...(dietaryChanges.length?{dietaryChanges}:{}),...(menuLogo?{menuLogo}:{})};
}
export function clientProposalSummary(p){
 const guests=Array.isArray(p?.guestCounts)?p.guestCounts:[],menus=Array.isArray(p?.menuRequests)?p.menuRequests:[];
 return [...guests.map(x=>`Session ${x.sessionIndex+1}: ${x.name}${x.hall?' / '+x.hall:''}: ${x.previous} → ${x.requested} guests`),...menus.map(x=>`Meal ${x.mealIndex+1}: ${x.name}: ${x.request}`),...selectionSummary(p?.selection),...dietaryRequestSummary(p?.dietaryChanges),...(p?.menuLogo?[p.menuLogo.ref?'Replace Bride & Groom logo':'Remove Bride & Groom logo']:[]),...Object.entries(p?.portal||{}).filter(([key])=>Object.hasOwn(portalRequestLabels,key)).map(([key,value])=>portalRequestLabels[key]+': '+value),...(p?.drinks?[`Drinks request: ${p.drinks.alcohol?.packageId||'No alcohol tier'}; ${p.drinks.soft.map(x=>x.session+': '+x.packageId).join(', ')}; ${p.drinks.special.map(x=>x.session+': '+x.label).join(', ')}. Full choices available for planner review.`]:[])].join(' | ');
}
const CURRENT=`SELECT m.id AS menu_id,m.event_date,m.revision AS menu_revision,m.status AS menu_status,m.event_json,s.revision AS sheet_revision,s.status AS sheet_status,s.payload AS sheet_payload,s.planner_approved_at,s.client_approved_at FROM ms_events m JOIN ops_event_sheet s ON s.event_id=m.planning_event_id WHERE m.id=? AND m.planning_event_id=?`;
const INVITE=`SELECT l.id AS link_id,l.label,l.expires_at,l.revoked_at,l.menu_event_id,m.planning_event_id,m.event_date,m.revision AS menu_revision,m.status AS menu_status,m.event_json,s.revision AS sheet_revision,s.status AS sheet_status,s.payload AS sheet_payload,s.planner_approved_at,s.client_approved_at FROM ms_client_links l JOIN ms_events m ON m.id=l.menu_event_id JOIN ops_event_sheet s ON s.event_id=m.planning_event_id WHERE l.token_hash=? AND l.id LIKE 'unified-client-review:%' AND l.revoked_at IS NULL AND julianday(l.expires_at)>julianday('now')`;
const CURRENT_GUARD=`EXISTS(SELECT 1 FROM ms_events m JOIN ops_event_sheet s ON s.event_id=m.planning_event_id WHERE m.id=? AND m.status='draft' AND m.revision=? AND m.event_json=? AND s.revision=? AND s.payload=? AND s.status='Draft' AND s.planner_approved_at IS NULL AND s.client_approved_at IS NULL)`;
const REVISION_GUARD=CURRENT_GUARD.replace("s.status='Draft' AND s.planner_approved_at IS NULL AND s.client_approved_at IS NULL","s.status='Final' AND s.planner_approved_at IS NOT NULL AND s.client_approved_at IS NOT NULL");
const guardArgs=(r,id)=>[id,r.menu_revision,r.event_json,r.sheet_revision,r.sheet_payload];
async function boundedBody(request,max=10000){const reader=request.body?.getReader();if(!reader)throw Error('INVALID_CLIENT_REQUEST');const decoder=new TextDecoder('utf-8',{fatal:true});let size=0,raw='';try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max*4){await reader.cancel();throw Error('INVALID_CLIENT_REQUEST');}raw+=decoder.decode(value,{stream:true});if(raw.length>max){await reader.cancel();throw Error('INVALID_CLIENT_REQUEST');}}raw+=decoder.decode();if(raw.length>max)throw Error('INVALID_CLIENT_REQUEST');return JSON.parse(raw);}finally{reader.releaseLock();}}
// Called by the existing CSRF and assigned-event protected operations route.
// Verify an online acceptance against the saved Draft, not a client-supplied reference.
export async function verifyPortalAcceptance(db,eventId,receiptId,sheetRevision,menuRevision,event){
 if(typeof receiptId!=='string'||!receiptId.startsWith(prefix)||!int(sheetRevision)||!int(menuRevision))throw Error('CLIENT_PORTAL_ACCEPTANCE_STALE');
 const menuId='unified-draft:'+eventId;
 const receipt=await db.prepare("SELECT d.id,d.design_json,l.id AS link_id,l.label FROM ms_design_submissions d JOIN ms_client_links l ON l.id=d.client_link_id AND l.menu_event_id=d.menu_event_id WHERE d.id=? AND d.menu_event_id=? AND d.status='submitted' AND l.revoked_at IS NULL AND julianday(l.expires_at)>julianday('now')").bind(receiptId,menuId).first();
 if(!receipt)throw Error('CLIENT_PORTAL_ACCEPTANCE_STALE');
 const label=JSON.parse(receipt.label),evidence=JSON.parse(receipt.design_json),row=await db.prepare(CURRENT).bind(menuId,eventId).first(),model=reviewProjection(row);
 if(label.sharePortal!==true||label.revisionReview||label.sheetRevision!==sheetRevision||label.menuRevision!==menuRevision||model.sheetRevision!==sheetRevision||model.menuRevision!==menuRevision||evidence.sheetRevision!==sheetRevision||evidence.menuRevision!==menuRevision||evidence.decision!=='accept'||evidence.reviewed!==true)throw Error('CLIENT_PORTAL_ACCEPTANCE_STALE');
 const settings=eventPortalSettings(event);
 if(JSON.stringify(normalizePortalPermissions(label.permissions))!==JSON.stringify(settings.permissions)||JSON.stringify(normalizePortalBranding(label.branding))!==JSON.stringify(normalizePortalBranding(settings.branding)))throw Error('CLIENT_PORTAL_ACCEPTANCE_STALE');
 model.portal=portalEventDetails(JSON.parse(row.sheet_payload));
 if(label.catalogueHash){const catalogue=await clientCatalogue(db,label.cuisineCards===true);if(!catalogue.length||!constantDigestEqual(label.catalogueHash,await clientTokenHash(JSON.stringify(catalogue))))throw Error('CLIENT_PORTAL_ACCEPTANCE_STALE');model.catalogue=catalogue;}
 if(label.drinksHash){const drinks=await clientDrinksModel(db,eventId,model.event.sessions.map(s=>s.name),{receiptId,accepted:evidence.commercialAcceptance,approved:event?.approvedDrinksPackages});if(!drinks||!constantDigestEqual(label.drinksHash,await clientTokenHash(drinksHashInput(drinks))))throw Error('CLIENT_PORTAL_ACCEPTANCE_STALE');model.drinks=drinks;}
 if(label.iceHash&&label.permissions?.extras!=='hidden'){const ice=await readClientIceCharge(db,eventId);if(!constantDigestEqual(label.iceHash,await clientTokenHash(JSON.stringify(ice))))throw Error('CLIENT_PORTAL_ACCEPTANCE_STALE');if(ice)model.iceCharge=ice;}
 const projected=projectPortalPermissions(model,label.permissions);
 if(label.sectionReviewRequired===true)normalizePortalAcceptance(evidence.acceptedSections,projected);
 return {evidence:'Online Client Portal acceptance · '+receipt.id,guard:{sql:" AND EXISTS(SELECT 1 FROM ms_design_submissions d JOIN ms_client_links l ON l.id=d.client_link_id AND l.menu_event_id=d.menu_event_id WHERE d.id=? AND d.menu_event_id=? AND d.design_json=? AND d.status='submitted' AND l.id=? AND l.label=? AND l.revoked_at IS NULL AND julianday(l.expires_at)>julianday('now'))",args:[receipt.id,menuId,receipt.design_json,receipt.link_id,receipt.label]}};
}
export async function manageClientReview(request,db,eventId,actor,{canEditPlanning=false,authorizedPlanningRevision,artworkBucket=null}={}){
 if(request.method!=='POST'||!idPattern.test(eventId))return error('INVALID_CLIENT_REQUEST',400);
 let x;try{x=await boundedBody(request);}catch{return error('INVALID_CLIENT_REQUEST',400);}
 const menuId='unified-draft:'+eventId;
 if(['save-permissions','save-branding'].includes(x?.action)){
  if(!canEditPlanning)return error('ROLE_FORBIDDEN',403);
  if(!Number.isSafeInteger(x.expectedRevision)||x.expectedRevision<0||!(x.action==='save-branding'?x.branding:x.permissions))return error('INVALID_PORTAL_SETTINGS',400);
  const row=await db.prepare("SELECT payload,revision FROM weekly_planning_state WHERE singleton=1").first();
  if(!row||row.revision!==authorizedPlanningRevision)return error('PLANNING_REVISION_CONFLICT');
  const data=JSON.parse(row.payload),event=data.events.find(e=>e.id===eventId);
  if(!event)return error('EVENT_NOT_FOUND',404);
  let updated;try{if(x.action==='save-branding'){const brand=normalizePortalBranding(x.branding);if(brand.coverRef&&(!artworkBucket||!await artworkBucket.head(logoKey('portal-cover:'+eventId,brand.coverRef))))throw Error('PORTAL_COVER_UNAVAILABLE');updated=updateEventPortalBranding(event,x.expectedRevision,brand);}else updated=updateEventPortalSettings(event,x.expectedRevision,x.permissions);}catch(e){return error(e.message);}
  if(!updated.changed)return json({ok:true,settings:updated.settings,planningRevision:row.revision});
  const payload=JSON.stringify({...data,events:data.events.map(e=>e.id===eventId?updated.event:e)});
  const write=db.prepare("UPDATE weekly_planning_state SET payload=?,revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE singleton=1 AND revision=? AND payload=?").bind(payload,actor,row.revision,row.payload);
  const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),eventId,"client-portal",eventId,x.action==="save-branding"?"branding-saved":"permissions-saved",JSON.stringify(updated.settings),actor);
  const results=await db.batch([write,audit]);
  if(!results[0]?.meta?.changes)return error('PORTAL_SETTINGS_CONFLICT');
  return json({ok:true,settings:updated.settings,planningRevision:row.revision+1});
 }
 if(x?.action==='revoke'){
  await db.prepare("UPDATE ms_client_links SET revoked_at=CURRENT_TIMESTAMP WHERE menu_event_id=? AND id LIKE 'unified-client-review:%' AND revoked_at IS NULL").bind(menuId).run();return json({ok:true});
 }
 // A narrow revision-only invitation reuses the two-secret portal. It cannot
 // apply guest, drink, profile, dietary, or menu changes to a Final Event Sheet.
 if(x?.action==='create-revision'){
  if(!int(x.sheetRevision)||!int(x.menuRevision)||Object.keys(x).some(k=>!['action','sheetRevision','menuRevision'].includes(k)))return error('INVALID_CLIENT_REQUEST',400);
  const [row,planning]=await Promise.all([db.prepare(CURRENT).bind(menuId,eventId).first(),db.prepare("SELECT payload,revision FROM weekly_planning_state WHERE singleton=1").first()]);
  let model,expires;
  try{
   if(!planning||planning.revision!==authorizedPlanningRevision)throw Error('stale');
   const event=JSON.parse(planning.payload).events.find(e=>e.id===eventId);
   if(!event||eventPortalSettings(event).permissions.food==='hidden')throw Error('forbidden');
   model=reviewProjection(row,{revisionReview:true});expires=reviewExpiry(row.event_date);
  }catch{return error('CLIENT_REVIEW_STALE');}
  if(model.sheetRevision!==x.sheetRevision||model.menuRevision!==x.menuRevision)return error('CLIENT_REVIEW_STALE');
  const token=random(),hash=await clientTokenHash(token),accessCode=randomCode(),accessCodeHash=await pinDigest(token,accessCode),id=prefix+crypto.randomUUID();
  const label=JSON.stringify({revisionReview:true,sheetRevision:model.sheetRevision,menuRevision:model.menuRevision,accessCodeHash});
  const result=await db.prepare(`INSERT INTO ms_client_links(id,menu_event_id,token_hash,label,expires_at,legacy_created_by) SELECT ?,?,?,?,?,? WHERE ${REVISION_GUARD} AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=? AND payload=?)`).bind(id,menuId,hash,label,expires,actor,...guardArgs(row,menuId),planning.revision,planning.payload).run();
  if(result.meta?.changes!==1)return error('CLIENT_REVIEW_STALE');
  return json({ok:true,url:new URL(request.url).origin+'/client-review#'+token,accessCode,expiresAt:expires});
 }
 if(x?.action==='apply-dietary'){
  if(typeof x.receiptId!=='string'||!x.receiptId.startsWith(prefix)||!int(x.sheetRevision)||!int(x.menuRevision)||x.confirm!==true||x.dietaryReviewed!==true)return error('INVALID_CLIENT_REQUEST',400);
  const row=await db.prepare(CURRENT).bind(menuId,eventId).first();
  let model;try{model=reviewProjection(row);}catch{return error('CLIENT_REVIEW_STALE');}
  if(model.sheetRevision!==x.sheetRevision||model.menuRevision!==x.menuRevision)return error('CLIENT_REVIEW_STALE');
  const receipt=await db.prepare("SELECT d.id,d.design_json,l.label FROM ms_design_submissions d JOIN ms_client_links l ON l.id=d.client_link_id AND l.menu_event_id=d.menu_event_id WHERE d.id=? AND d.menu_event_id=? AND d.status='changes_requested' AND l.revoked_at IS NULL AND julianday(l.expires_at)>julianday('now')").bind(x.receiptId,menuId).first();
  if(!receipt)return error('CLIENT_RESPONSE_UNAVAILABLE',404);
  const label=JSON.parse(receipt.label),evidence=JSON.parse(receipt.design_json);
  if(label.sharePortal!==true||evidence.sheetRevision!==model.sheetRevision||evidence.menuRevision!==model.menuRevision)return error('CLIENT_REVIEW_STALE');
  const planning=await db.prepare("SELECT payload,revision FROM weekly_planning_state WHERE singleton=1").first();
  const event=planning&&JSON.parse(planning.payload).events.find(e=>e.id===eventId);
  if(!event)return error('PLANNING_REVISION_CONFLICT');
  let applied;try{applied=applyClientDietary(JSON.parse(row.sheet_payload),evidence,normalizePortalPermissions(label.permissions),event);}catch(e){return error(e.message);}
  const payload=JSON.stringify(applied.data),revision=model.sheetRevision+1;
  if(payload.length>80000)return error('EVENT_SHEET_TOO_LARGE',413);
  const update=db.prepare(`UPDATE ops_event_sheet SET payload=?,revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE event_id=? AND revision=? AND status='Draft' AND ${CURRENT_GUARD} AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=? AND payload=?) AND EXISTS(SELECT 1 FROM ms_design_submissions d JOIN ms_client_links l ON l.id=d.client_link_id WHERE d.id=? AND d.menu_event_id=? AND d.design_json=? AND d.status='changes_requested' AND l.label=? AND l.revoked_at IS NULL AND julianday(l.expires_at)>julianday('now'))`).bind(payload,actor,eventId,model.sheetRevision,...guardArgs(row,menuId),planning.revision,planning.payload,receipt.id,menuId,receipt.design_json,receipt.label);
  const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),eventId,"client-dietary",receipt.id,"apply",JSON.stringify({revision,changes:applied.changes.map(c=>({tableId:c.tableId,seat:c.after.seat}))}),actor);
  const review=db.prepare("UPDATE ops_event_section_release SET state='review',updated_at=unixepoch() WHERE event_id=? AND state='released' AND changes()=1").bind(eventId);
  const result=await db.batch([update,audit,review]);
  if(!result[0]?.meta?.changes)return error('CLIENT_REVIEW_STALE');
  return json({ok:true,revision,message:'Dietary requirements updated. Review the linked menu and regenerate dietary labels before release.'});
 }
 if(x?.action==='apply-guests'){
  if(!canEditPlanning)return error('ROLE_FORBIDDEN',403);
  if(typeof x.receiptId!=='string'||!x.receiptId.startsWith(prefix)||!int(x.sheetRevision)||!int(x.menuRevision)||x.confirm!==true||x.commercialReviewed!==true)return error('INVALID_CLIENT_REQUEST',400);
  const row=await db.prepare(CURRENT).bind(menuId,eventId).first();
  let model;try{model=reviewProjection(row);}catch{return error('CLIENT_REVIEW_STALE');}
  if(model.sheetRevision!==x.sheetRevision||model.menuRevision!==x.menuRevision)return error('CLIENT_REVIEW_STALE');
  const receipt=await db.prepare("SELECT d.id,d.design_json,l.label FROM ms_design_submissions d JOIN ms_client_links l ON l.id=d.client_link_id AND l.menu_event_id=d.menu_event_id WHERE d.id=? AND d.menu_event_id=? AND d.status='changes_requested' AND l.revoked_at IS NULL AND julianday(l.expires_at)>julianday('now')").bind(x.receiptId,menuId).first();
  if(!receipt)return error('CLIENT_RESPONSE_UNAVAILABLE',404);
  const label=JSON.parse(receipt.label),evidence=JSON.parse(receipt.design_json);
  if(label.sharePortal!==true||!portalCanRequest({permissions:normalizePortalPermissions(label.permissions)},'guests')||evidence.sheetRevision!==model.sheetRevision||evidence.menuRevision!==model.menuRevision)return error('CLIENT_REVIEW_STALE');
  // Contracted changes must use the existing commercial amendment process.
  const commercialGuard="NOT EXISTS(SELECT 1 FROM ops_finance_contracts WHERE event_id=?) AND NOT EXISTS(SELECT 1 FROM ops_finance_extras WHERE event_id=? AND category='Guests')";
  const eligible=await db.prepare("SELECT 1 AS allowed WHERE "+commercialGuard).bind(eventId,eventId).first();
  if(!eligible)return error('GUEST_CHANGE_REQUIRES_COMMERCIAL_REVIEW',409);
  const planning=await db.prepare("SELECT payload,revision FROM weekly_planning_state WHERE singleton=1").first();
  if(!planning)return error('PLANNING_REVISION_CONFLICT');
  const data=JSON.parse(planning.payload),event=data.events.find(e=>e.id===eventId);
  let applied;try{applied=clientGuestPlan(event,JSON.parse(row.sheet_payload),evidence,x.selected);}catch(e){return error(e.message);}
  const planningPayload=JSON.stringify({...data,events:data.events.map(e=>e.id===eventId?applied.event:e)}),sheetPayload=JSON.stringify(applied.sheet),sheetRevision=model.sheetRevision+1;
  if(sheetPayload.length>80000)return error('EVENT_SHEET_TOO_LARGE',413);
  const write=db.prepare(`UPDATE weekly_planning_state SET payload=?,revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE singleton=1 AND revision=? AND payload=? AND ${CURRENT_GUARD} AND ${commercialGuard} AND EXISTS(SELECT 1 FROM ms_design_submissions d JOIN ms_client_links l ON l.id=d.client_link_id WHERE d.id=? AND d.menu_event_id=? AND d.design_json=? AND d.status='changes_requested' AND l.label=? AND l.revoked_at IS NULL AND julianday(l.expires_at)>julianday('now'))`).bind(planningPayload,actor,planning.revision,planning.payload,...guardArgs(row,menuId),eventId,eventId,receipt.id,menuId,receipt.design_json,receipt.label);
  const sheetWrite=db.prepare("UPDATE ops_event_sheet SET payload=?,revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE event_id=? AND revision=? AND changes()=1").bind(sheetPayload,actor,eventId,model.sheetRevision);
  const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),eventId,"client-guests",receipt.id,"apply",JSON.stringify({changes:applied.changes,planningRevision:planning.revision+1,sheetRevision}),actor);
  const review=db.prepare("UPDATE ops_event_section_release SET state='review',updated_at=unixepoch() WHERE event_id=? AND state='released' AND changes()=1").bind(eventId);
  const result=await db.batch([write,sheetWrite,audit,review]);
  if(!result[0]?.meta?.changes||!result[1]?.meta?.changes)return error('CLIENT_REVIEW_STALE');
  return json({ok:true,sheetRevision,planningRevision:planning.revision+1,changes:applied.changes,ordersNeedReview:true,message:'Guest counts updated. Review staffing, POs, dispatch and the linked menu before release.'});
 }
 if(x?.action==='preview-menu-logo'){
  if(typeof x.receiptId!=='string'||!x.receiptId.startsWith(prefix)||!artworkBucket)return error('CLIENT_LOGO_UNAVAILABLE',404);
  const receipt=await db.prepare("SELECT d.design_json,l.label FROM ms_design_submissions d JOIN ms_client_links l ON l.id=d.client_link_id AND l.menu_event_id=d.menu_event_id WHERE d.id=? AND d.menu_event_id=? AND d.status='changes_requested' AND l.revoked_at IS NULL AND julianday(l.expires_at)>julianday('now')").bind(x.receiptId,menuId).first();
  if(!receipt)return error('CLIENT_LOGO_UNAVAILABLE',404);
  try{const label=JSON.parse(receipt.label),evidence=JSON.parse(receipt.design_json);if(label.sharePortal!==true||evidence.reviewed!==true)throw Error('unavailable');const logo=normalizeClientMenuLogo(evidence.proposals?.menuLogo,{portal:{},permissions:normalizePortalPermissions(label.permissions),clientLogoRefs:label.clientLogoRefs});if(!logo?.ref)throw Error('unavailable');const image=await getEventLogo(artworkBucket,eventId,logo.ref);if(!image)throw Error('unavailable');return json({ok:true,image});}catch{return error('CLIENT_LOGO_UNAVAILABLE',404);}
 }
 if(x?.action==='apply-menu-logo'){
  if(typeof x.receiptId!=='string'||!x.receiptId.startsWith(prefix)||!int(x.sheetRevision)||!int(x.menuRevision)||x.confirm!==true)return error('INVALID_CLIENT_REQUEST',400);
  const row=await db.prepare(CURRENT).bind(menuId,eventId).first();
  let model;try{model=reviewProjection(row);}catch{return error('CLIENT_REVIEW_STALE');}
  if(model.sheetRevision!==x.sheetRevision||model.menuRevision!==x.menuRevision||JSON.parse(row.sheet_payload).proMenuApproval)return error('CLIENT_REVIEW_STALE');
  const receipt=await db.prepare("SELECT d.id,d.design_json,l.label FROM ms_design_submissions d JOIN ms_client_links l ON l.id=d.client_link_id AND l.menu_event_id=d.menu_event_id WHERE d.id=? AND d.menu_event_id=? AND d.status='changes_requested' AND l.revoked_at IS NULL AND julianday(l.expires_at)>julianday('now')").bind(x.receiptId,menuId).first();
  if(!receipt)return error('CLIENT_RESPONSE_UNAVAILABLE',404);
  const label=JSON.parse(receipt.label),evidence=JSON.parse(receipt.design_json);
  if(label.sharePortal!==true||evidence.reviewed!==true||evidence.sheetRevision!==model.sheetRevision||evidence.menuRevision!==model.menuRevision)return error('CLIENT_REVIEW_STALE');
  let change,applied;try{change=normalizeClientMenuLogo(evidence.proposals?.menuLogo,{portal:{},permissions:normalizePortalPermissions(label.permissions),clientLogoRefs:label.clientLogoRefs});if(!change||change.ref&&(!artworkBucket||!await getEventLogo(artworkBucket,eventId,change.ref)))throw Error('INVALID_CLIENT_MENU_LOGO');applied=applyClientMenuLogo(JSON.parse(row.event_json).draft,change);}catch(e){return error(e.message);}
  const payload=JSON.stringify({kind:DRAFT_KIND,draft:applied});
  if(payload.length>1000000)return error('MENU_DRAFT_TOO_LARGE',413);
  const update=db.prepare(`UPDATE ms_events SET event_json=?,revision=revision+1,updated_at=unixepoch() WHERE id=? AND revision=? AND status='draft' AND ${CURRENT_GUARD} AND EXISTS(SELECT 1 FROM ms_design_submissions d JOIN ms_client_links l ON l.id=d.client_link_id WHERE d.id=? AND d.menu_event_id=? AND d.design_json=? AND d.status='changes_requested' AND l.label=? AND l.revoked_at IS NULL AND julianday(l.expires_at)>julianday('now'))`).bind(payload,menuId,model.menuRevision,...guardArgs(row,menuId),receipt.id,menuId,receipt.design_json,receipt.label);
  const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),eventId,"client-menu-logo",receipt.id,"apply",JSON.stringify({menuRevision:model.menuRevision+1,ref:change.ref}),actor);
  const review=db.prepare("UPDATE ops_event_section_release SET state='review',updated_at=unixepoch() WHERE event_id=? AND state='released' AND changes()=1").bind(eventId);
  const result=await db.batch([update,audit,review]);
  if(!result[0]?.meta?.changes)return error('CLIENT_REVIEW_STALE');
  return json({ok:true,message:'Bride & Groom logo updated in Menu Studio. Review the menu designs before approval.',menuRevision:model.menuRevision+1});
 }
 if(x?.action==='apply-food'){
  if(typeof x.receiptId!=='string'||!x.receiptId.startsWith(prefix)||!int(x.sheetRevision)||!int(x.menuRevision)||x.confirm!==true)return error('INVALID_CLIENT_REQUEST',400);
  const row=await db.prepare(CURRENT).bind(menuId,eventId).first();
  let model;try{model=reviewProjection(row);}catch{return error('CLIENT_REVIEW_STALE');}
  if(model.sheetRevision!==x.sheetRevision||model.menuRevision!==x.menuRevision||JSON.parse(row.sheet_payload).proMenuApproval)return error('CLIENT_REVIEW_STALE');
  const receipt=await db.prepare("SELECT d.id,d.design_json,l.label FROM ms_design_submissions d JOIN ms_client_links l ON l.id=d.client_link_id AND l.menu_event_id=d.menu_event_id WHERE d.id=? AND d.menu_event_id=? AND d.status='changes_requested' AND l.revoked_at IS NULL AND julianday(l.expires_at)>julianday('now')").bind(x.receiptId,menuId).first();
  if(!receipt)return error('CLIENT_RESPONSE_UNAVAILABLE',404);
  const label=JSON.parse(receipt.label),evidence=JSON.parse(receipt.design_json);
  if(label.sharePortal!==true||normalizePortalPermissions(label.permissions).food!=='edit'||!label.catalogueHash||evidence.reviewed!==true||evidence.sheetRevision!==model.sheetRevision||evidence.menuRevision!==model.menuRevision)return error('CLIENT_REVIEW_STALE');
  let applied;
  try{const catalogue=await clientCatalogue(db,label.cuisineCards===true);if(!constantDigestEqual(label.catalogueHash,await clientTokenHash(JSON.stringify(catalogue))))throw Error('CATALOGUE_CHANGED');applied=applyClientFoodSelection(JSON.parse(row.event_json).draft,evidence.proposals?.selection,catalogue);}catch(e){return error(e.message||'FOOD_SELECTION_REQUIRES_REVIEW');}
  const payload=JSON.stringify({kind:DRAFT_KIND,draft:applied.draft}),revision=model.menuRevision+1;
  if(payload.length>1000000)return error('MENU_DRAFT_TOO_LARGE',413);
  const recipes=[...new Map(applied.recipes.map(r=>[r.id,r])).values()];
  const recipeGuards=recipes.map(()=>" AND EXISTS(SELECT 1 FROM ms_dishes WHERE id=? AND revision=? AND archived=0)").join("");
  const update=db.prepare(`UPDATE ms_events SET event_json=?,revision=revision+1,updated_at=unixepoch() WHERE id=? AND revision=? AND status='draft' AND ${CURRENT_GUARD} AND EXISTS(SELECT 1 FROM ms_design_submissions d JOIN ms_client_links l ON l.id=d.client_link_id WHERE d.id=? AND d.menu_event_id=? AND d.design_json=? AND d.status='changes_requested' AND l.label=? AND l.revoked_at IS NULL AND julianday(l.expires_at)>julianday('now'))`+recipeGuards).bind(payload,menuId,model.menuRevision,...guardArgs(row,menuId),receipt.id,menuId,receipt.design_json,receipt.label,...recipes.flatMap(r=>[r.id,r.revision]));
  const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),eventId,"client-food",receipt.id,"apply",JSON.stringify({menuRevision:revision,changes:applied.changes}),actor);
  const review=db.prepare("UPDATE ops_event_section_release SET state='review',updated_at=unixepoch() WHERE event_id=? AND state='released' AND changes()=1").bind(eventId);
  const result=await db.batch([update,audit,review]);
  if(!result[0]?.meta?.changes)return error('CLIENT_REVIEW_STALE');
  return json({ok:true,menuRevision:revision,changes:applied.changes,message:'Menu Studio draft updated. Review the refreshed menu and allergen summary before approval.'});
 }
 if(x?.action==='apply-profile'){
  if(typeof x.receiptId!=='string'||!x.receiptId.startsWith(prefix)||!int(x.sheetRevision)||!int(x.menuRevision)||x.confirm!==true)return error('INVALID_CLIENT_REQUEST',400);
  const row=await db.prepare(CURRENT).bind(menuId,eventId).first();
  let model;try{model=reviewProjection(row);}catch{return error('CLIENT_REVIEW_STALE');}
  if(model.sheetRevision!==x.sheetRevision||model.menuRevision!==x.menuRevision)return error('CLIENT_REVIEW_STALE');
  const receipt=await db.prepare("SELECT d.id,d.status,d.design_json,l.label FROM ms_design_submissions d JOIN ms_client_links l ON l.id=d.client_link_id AND l.menu_event_id=d.menu_event_id WHERE d.id=? AND d.menu_event_id=? AND d.status='changes_requested' AND l.revoked_at IS NULL AND julianday(l.expires_at)>julianday('now')").bind(x.receiptId,menuId).first();
  if(!receipt)return error('CLIENT_RESPONSE_UNAVAILABLE',404);
  const label=JSON.parse(receipt.label),evidence=JSON.parse(receipt.design_json),raw=JSON.parse(row.sheet_payload);
  if(label.sharePortal!==true||evidence.sheetRevision!==model.sheetRevision||evidence.menuRevision!==model.menuRevision)return error('CLIENT_REVIEW_STALE');
  let applied;try{applied=applyClientProfileChanges(raw,evidence,normalizePortalPermissions(label.permissions),x.selected);}catch{return error('INVALID_CLIENT_PROFILE_SELECTION',400);}
  const payload=JSON.stringify(applied.data),revision=model.sheetRevision+1;
  if(payload.length>80000)return error('EVENT_SHEET_TOO_LARGE',413);
  const update=db.prepare(`UPDATE ops_event_sheet SET payload=?,revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE event_id=? AND revision=? AND status='Draft' AND planner_approved_at IS NULL AND client_approved_at IS NULL AND ${CURRENT_GUARD} AND EXISTS(SELECT 1 FROM ms_design_submissions d JOIN ms_client_links l ON l.id=d.client_link_id WHERE d.id=? AND d.menu_event_id=? AND d.design_json=? AND d.status='changes_requested' AND l.label=? AND l.revoked_at IS NULL AND julianday(l.expires_at)>julianday('now'))`).bind(payload,actor,eventId,model.sheetRevision,...guardArgs(row,menuId),receipt.id,menuId,receipt.design_json,receipt.label);
  const guard=" AND EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=? AND revision=? AND payload=?)";
  const review=db.prepare("UPDATE ops_event_section_release SET state='review',updated_at=unixepoch() WHERE event_id=? AND state='released' AND changes()=1"+guard).bind(eventId,eventId,revision,payload);
  const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1"+guard).bind(crypto.randomUUID(),eventId,"client-profile",receipt.id,"apply",JSON.stringify({revision,fields:applied.changes.map(c=>c.id)}),actor,eventId,revision,payload);
  const result=await db.batch([update,audit,review]);
  if(!result[0]?.meta?.changes)return error('CLIENT_REVIEW_STALE');
  return json({ok:true,revision,applied:applied.changes.map(c=>c.id),message:'Selected client changes applied. Review and save the linked menu before further approval.'});
 }
 if(x?.action==='receipts'){
  const r=await db.prepare("SELECT d.id,d.status,d.design_json,d.submitted_at,l.label,l.revoked_at,l.expires_at FROM ms_design_submissions d LEFT JOIN ms_client_links l ON l.id=d.client_link_id AND l.menu_event_id=d.menu_event_id WHERE d.menu_event_id=? AND d.id LIKE 'unified-client-review:%' ORDER BY d.submitted_at DESC LIMIT 20").bind(menuId).all();
  const links=await db.prepare("SELECT l.id,l.label,l.expires_at,l.revoked_at FROM ms_client_links l WHERE l.menu_event_id=? AND l.id LIKE 'unified-client-review:%' AND NOT EXISTS(SELECT 1 FROM ms_design_submissions d WHERE d.id=l.id) ORDER BY l.expires_at DESC LIMIT 20").bind(menuId).all();
  const current=await db.prepare(CURRENT).bind(menuId,eventId).first();
  const commercial=await db.prepare("SELECT 1 AS blocked WHERE EXISTS(SELECT 1 FROM ops_finance_contracts WHERE event_id=?) OR EXISTS(SELECT 1 FROM ops_finance_extras WHERE event_id=? AND category='Guests')").bind(eventId,eventId).first();
  const drafts=(links.results||[]).flatMap(l=>{const a=JSON.parse(l.label),d=a.clientDraft;if(!a.sharePortal||!d)return [];return [{id:l.id,status:"client_draft",sheetRevision:a.sheetRevision,menuRevision:a.menuRevision,draftRevision:d.revision,submittedAt:d.savedAt,note:d.note,proposalSummary:clientProposalSummary(d.proposals),stale:!!l.revoked_at||Date.parse(l.expires_at)<=Date.now()||current?.sheet_revision!==a.sheetRevision||current?.menu_revision!==a.menuRevision||current?.sheet_status!=="Draft"||current?.menu_status!=="draft"}];});
  const active=await db.prepare("SELECT id,label,expires_at FROM ms_client_links WHERE menu_event_id=? AND id LIKE 'unified-client-review:%' AND revoked_at IS NULL AND julianday(expires_at)>julianday('now') ORDER BY expires_at DESC LIMIT 20").bind(menuId).all();
  const activePortals=(active.results||[]).flatMap(l=>{const a=JSON.parse(l.label);return a.sharePortal===true&&!a.revisionReview?[{id:l.id,sheetRevision:a.sheetRevision,menuRevision:a.menuRevision,expiresAt:l.expires_at,sectionProgress:a.sectionProgress?{sections:a.sectionProgress.sections,savedAt:a.sectionProgress.savedAt}:null}]:[];});
  return json({ok:true,drafts,activePortals,receipts:(r.results||[]).map(x=>{
   const evidence=JSON.parse(x.design_json),label=JSON.parse(x.label||'{}');
   const eligible=x.status==='changes_requested'&&label.sharePortal===true&&!x.revoked_at&&Date.parse(x.expires_at)>Date.now()&&current?.sheet_status==='Draft'&&current?.menu_status==='draft'&&!current?.planner_approved_at&&!current?.client_approved_at&&current.sheet_revision===evidence.sheetRevision&&current.menu_revision===evidence.menuRevision;
   let profileChanges=[];if(eligible){try{reviewProjection(current);profileChanges=clientProfileChanges(JSON.parse(current.sheet_payload),evidence,normalizePortalPermissions(label.permissions));}catch{}}
   const foodSelection=evidence.proposals?.selection;const canApplyFood=eligible&&normalizePortalPermissions(label.permissions).food==='edit'&&!!label.catalogueHash&&!!(foodSelection?.add?.length||foodSelection?.remove?.length)&&!foodSelection?.add?.some(a=>a.pending);
   return {id:x.id,status:x.status,submittedAt:x.submitted_at,...evidence,proposalSummary:clientProposalSummary(evidence.proposals),profileChanges,canApplyFood,canApplyMenuLogo:eligible&&normalizePortalPermissions(label.permissions).personalisation==='edit'&&!!evidence.proposals?.menuLogo,canApplyDietary:eligible&&normalizePortalPermissions(label.permissions).dietary==='edit'&&!!evidence.proposals?.dietaryChanges?.length,canApplyGuests:canEditPlanning&&eligible&&!commercial&&portalCanRequest({permissions:normalizePortalPermissions(label.permissions)},'guests')&&!!evidence.proposals?.guestCounts?.length,guestCommercialReview:!!commercial&&!!evidence.proposals?.guestCounts?.length};
  })});
 }
 if(x?.action==='republish'&&(!canEditPlanning||x.sharePortal!==true||x.confirm!==true||typeof x.linkId!=='string'||!x.linkId.startsWith(prefix)))return error('INVALID_PORTAL_REPUBLISH',403);
 if(!['create','preview','republish'].includes(x?.action)||!int(x.sheetRevision)||!int(x.menuRevision))return error('INVALID_CLIENT_REQUEST',400);
 const row=await db.prepare(CURRENT).bind(menuId,eventId).first();
 let model,expires;try{model=reviewProjection(row);}catch{return error('CLIENT_REVIEW_STALE');}
 try{expires=reviewExpiry(row.event_date);}catch(e){return error(e.message==='EVENT_REVIEW_EXPIRED'?'EVENT_REVIEW_EXPIRED':'INVALID_EVENT_DATE');}
 if(model.sheetRevision!==x.sheetRevision||model.menuRevision!==x.menuRevision)return error('CLIENT_REVIEW_STALE');
 if(x.sharePortal!==undefined&&typeof x.sharePortal!=='boolean')return error('INVALID_CLIENT_REQUEST',400);
 let permissions,portalPlanning=null,branding;
 try{if(x.sharePortal===true){
  portalPlanning=await db.prepare("SELECT payload,revision FROM weekly_planning_state WHERE singleton=1").first();
  if(!portalPlanning||portalPlanning.revision!==authorizedPlanningRevision)throw Error('PORTAL_SETTINGS_CONFLICT');
  const event=JSON.parse(portalPlanning.payload).events.find(e=>e.id===eventId);
  if(!event)throw Error('EVENT_NOT_FOUND');
  const settings=eventPortalSettings(event);
  branding=normalizePortalBranding(settings.branding);
  permissions=x.permissions===undefined?settings.permissions:normalizePortalPermissions(x.permissions);
  if(x.action!=='preview'&&JSON.stringify(permissions)!==JSON.stringify(settings.permissions))throw Error('SAVE_PORTAL_PERMISSIONS_FIRST');
  model.portal=portalEventDetails(JSON.parse(row.sheet_payload));
  if(x.action==='preview')model.portal.branding=await portalBrandingImages(db,artworkBucket,eventId,branding,permissions);
 }else{
  if(x.permissions!==undefined)throw Error('INVALID_PORTAL_PERMISSIONS');
  // Old narrow review/selection link types cannot bypass saved restrictive settings.
  if(x.action==='create'&&authorizedPlanningRevision!==undefined){
   portalPlanning=await db.prepare("SELECT payload,revision FROM weekly_planning_state WHERE singleton=1").first();
   if(!portalPlanning||portalPlanning.revision!==authorizedPlanningRevision)throw Error('PORTAL_SETTINGS_CONFLICT');
   const event=JSON.parse(portalPlanning.payload).events.find(e=>e.id===eventId);
   if(!event)throw Error('EVENT_NOT_FOUND');
   if(JSON.stringify(eventPortalSettings(event).permissions)!==JSON.stringify(normalizePortalPermissions()))throw Error('USE_CONFIGURED_CLIENT_PORTAL');
  }
 }}catch(e){return error(e.message,409);}
 let catalogueHash;
 if(x.shareCatalogue!==undefined&&typeof x.shareCatalogue!=='boolean')return error('INVALID_CLIENT_REQUEST',400);
 if(x.shareCatalogue===true&&(!permissions||portalCanRequest({permissions},'food'))){try{const catalogue=await clientCatalogue(db,true);if(!catalogue.length)throw Error('empty');catalogueHash=await clientTokenHash(JSON.stringify(catalogue));if(x.action==='preview')model.catalogue=catalogue;}catch{return error('CLIENT_CATALOGUE_UNAVAILABLE',409);}}
 let iceHash;
 if(x.sharePortal===true&&permissions?.extras!=="hidden"){try{const ice=await readClientIceCharge(db,eventId);iceHash=await clientTokenHash(JSON.stringify(ice));if(x.action==="preview"&&ice)model.iceCharge=ice;}catch{return error("CLIENT_ICE_CHARGE_UNAVAILABLE",409);}}
 let drinksHash,paymentScope;
 if(x.sharePayments!==undefined&&typeof x.sharePayments!=='boolean')return error('INVALID_CLIENT_REQUEST',400);
 if(x.sharePayments===true&&(x.sharePortal!==true||x.shareDrinks!==true||permissions?.drinks==='hidden'||permissions?.extras==='hidden'))return error('CLIENT_PAYMENT_SHARING_UNAVAILABLE',409);
 if(x.shareDrinks!==undefined&&typeof x.shareDrinks!=='boolean')return error('INVALID_CLIENT_REQUEST',400);
 if(x.shareDrinks===true&&permissions?.drinks!=='hidden'){try{const drinks=await clientDrinksModel(db,eventId,model.event.sessions.map(s=>s.name));if(!drinks&&!model.portal)throw Error('disabled');if(drinks){if(drinks.serviceQuote&&(x.sharePortal!==true||permissions?.extras==='hidden'))return error('CLIENT_SERVICE_REQUIRES_FULL_PORTAL',409);if(drinks.mixerQuote&&(x.sharePortal!==true||permissions?.extras==='hidden'))return error('CLIENT_MIXER_QUOTE_REQUIRES_FULL_PORTAL',409);drinksHash=await clientTokenHash(drinksHashInput(drinks));if(x.sharePayments===true)paymentScope=await buildClientPaymentScope(db,eventId,drinks);if(x.action==='preview')model.drinks=drinks;}}catch{return error('CLIENT_DRINKS_UNAVAILABLE',409);}}
 if(x.action==='preview')return json({ok:true,preview:permissions?projectPortalPermissions(model,permissions):model,expiresAt:expires});
 const releaseLabel={sheetRevision:model.sheetRevision,menuRevision:model.menuRevision,...(x.sharePortal===true?{sharePortal:true,permissions,branding,sectionReviewRequired:true}:{}),...(catalogueHash?{catalogueHash,cuisineCards:true}:{}),...(drinksHash?{drinksHash}:{}),...(paymentScope?.length?{paymentScope}:{}),...(iceHash?{iceHash}:{})};
 if(x.action==='republish'){
  const old=await db.prepare("SELECT id,token_hash,label,expires_at FROM ms_client_links WHERE id=? AND menu_event_id=? AND revoked_at IS NULL AND julianday(expires_at)>julianday('now')").bind(x.linkId,menuId).first();
  if(!old)return error('CLIENT_REVIEW_STALE');
  let next;try{if(!tokenPattern.test(old.token_hash))throw Error('INVALID_PORTAL_REPUBLISH');next=revisedPortalInvitation(JSON.parse(old.label),releaseLabel,old.expires_at,expires);}catch(e){return error(e.message);}
  const id=prefix+crypto.randomUUID(),archivedHash=await clientTokenHash(random()),nextExpiry=next.expiresAt;
  // Archive the entire previous invitation, including its draft and receipts.
  // Transfer the credential digest to a fresh logical invitation in one D1 batch.
  const archive=db.prepare(`UPDATE ms_client_links SET token_hash=?,revoked_at=CURRENT_TIMESTAMP WHERE id=? AND menu_event_id=? AND token_hash=? AND label=? AND revoked_at IS NULL AND julianday(expires_at)>julianday('now') AND ${CURRENT_GUARD} AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=? AND payload=?)`).bind(archivedHash,old.id,menuId,old.token_hash,old.label,...guardArgs(row,menuId),portalPlanning.revision,portalPlanning.payload);
  const insert=db.prepare("INSERT INTO ms_client_links(id,menu_event_id,token_hash,label,expires_at,legacy_created_by) SELECT ?,?,?,?,?,? WHERE changes()=1").bind(id,menuId,old.token_hash,JSON.stringify({...next.label,previousLinkId:old.id}),nextExpiry,actor);
  const results=await db.batch([archive,insert]);if(results[0]?.meta?.changes!==1||results[1]?.meta?.changes!==1)return error('CLIENT_REVIEW_STALE');
  return json({ok:true,republished:true,expiresAt:nextExpiry,message:'Revised portal released. Existing link and access code remain valid; previous responses are retained.'});
 }
 const token=random(),hash=await clientTokenHash(token),accessCode=randomCode(),accessCodeHash=await pinDigest(token,accessCode),id=prefix+crypto.randomUUID();
 const result=await db.prepare(`INSERT INTO ms_client_links(id,menu_event_id,token_hash,label,expires_at,legacy_created_by) SELECT ?,?,?,?,?,? WHERE ${CURRENT_GUARD}${portalPlanning?" AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=? AND payload=?)":""}`).bind(id,menuId,hash,JSON.stringify({...releaseLabel,accessCodeHash}),expires,actor,...guardArgs(row,menuId),...(portalPlanning?[portalPlanning.revision,portalPlanning.payload]:[])).run();
 if(result.meta?.changes!==1)return error('CLIENT_REVIEW_STALE');
 // The secret is returned once, as a fragment (not transmitted in URL requests).
 return json({ok:true,url:new URL(request.url).origin+'/client-review#'+token,accessCode,expiresAt:expires,...(model.portal?{drinksShared:!!drinksHash}:{})});
}
async function portalBrandingImages(db,bucket,eventId,settings,permissions){
 const brand=normalizePortalBranding(settings),result={showCompanyLogo:brand.showCompanyLogo};
 if(permissions?.personalisation!=='hidden'){
  result.welcome=brand.welcome;
  if(brand.coverRef&&bucket){try{result.cover=await getEventLogo(bucket,'portal-cover:'+eventId,brand.coverRef);}catch{}}
 }
 if(brand.showCompanyLogo){try{const logo=await loadCompanyLogo(db);if(logo){parseCompanyLogo(logo);result.logo=logo;}}catch{}}
 return result;
}
export async function clientReviewApi(request,db,origin,{artworkBucket=null}={}){
 if(request.method!=='POST'||request.headers.get('Origin')!==origin||!request.headers.get('Content-Type')?.startsWith('application/json'))return error('INVALID_CLIENT_REQUEST',403);
 const token=request.headers.get('Authorization')?.replace(/^Bearer /,'')||'';
 if(!tokenPattern.test(token))return error('CLIENT_REVIEW_UNAVAILABLE',404);
 let x;try{x=await boundedBody(request,340000);if(x?.action!=='upload-menu-logo'&&JSON.stringify(x).length>10000)throw Error('INVALID_CLIENT_REQUEST');}catch{return error('INVALID_CLIENT_REQUEST',400);}
 // Require both independently shared secrets on every read and response.

 const code=normalizeCode(x?.accessCode);if(!codePattern.test(code))return error('CLIENT_REVIEW_UNAVAILABLE',404);
 const hash=await clientTokenHash(token),row=await db.prepare(INVITE).bind(hash).first();
 let allowed=false;
 try{allowed=await allowReview(db,row,token,hash,code);}catch{}
 if(!allowed){
  const denial=error('CLIENT_REVIEW_UNAVAILABLE',404);
  denial.headers.set('X-Review-Access','denied');
  return denial;
 }
 if(x?.action==='payment-view'){
  if(Object.keys(x).some(k=>!['action','accessCode'].includes(k)))return error('INVALID_CLIENT_REQUEST',400);
  try{const label=JSON.parse(row?.label||'{}');reviewExpiry(row.event_date);const payments=await readClientPaymentSummary(db,row.planning_event_id,label);if(!payments)throw Error('unavailable');return json({ok:true,paymentOnly:true,payments});}catch{return error('CLIENT_REVIEW_UNAVAILABLE',404);}
 }
 let model;try{const label=JSON.parse(row?.label||'{}');model=reviewProjection(row,{revisionReview:label.revisionReview===true});if(label.sheetRevision!==model.sheetRevision||label.menuRevision!==model.menuRevision)throw Error('stale');reviewExpiry(row.event_date);if(label.sharePortal===true)model.portal=portalEventDetails(JSON.parse(row.sheet_payload));if(label.catalogueHash){const catalogue=await clientCatalogue(db,label.cuisineCards===true);if(!catalogue.length||!constantDigestEqual(label.catalogueHash,await clientTokenHash(JSON.stringify(catalogue))))throw Error('catalogue changed');model.catalogue=catalogue;}if(label.drinksHash){const drinks=await clientDrinksModel(db,row.planning_event_id,model.event.sessions.map(s=>s.name));if(!drinks||!constantDigestEqual(label.drinksHash,await clientTokenHash(drinksHashInput(drinks))))throw Error('drinks changed');model.drinks=drinks;}if(label.sharePortal===true&&label.iceHash&&label.permissions?.extras!=="hidden"){const ice=await readClientIceCharge(db,row.planning_event_id);if(!constantDigestEqual(label.iceHash,await clientTokenHash(JSON.stringify(ice))))throw Error("ice charge changed");if(ice)model.iceCharge=ice;}if(label.sharePortal===true)model=projectPortalPermissions(model,label.permissions);}catch{return error('CLIENT_REVIEW_UNAVAILABLE',404);}
 const receiptId=row.link_id,label=JSON.parse(row.label),draft=label.clientDraft||null,draftRevision=draft?.revision||0;
 if(model.portal&&label.sectionReviewRequired===true){model.acceptanceSections=portalAcceptanceSections(model);model.sectionProgress=label.sectionProgress||{revision:0,sections:[]};}
 const prior=await db.prepare('SELECT status,submitted_at FROM ms_design_submissions WHERE id=?').bind(receiptId).first();
 model.clientLogoRefs=Array.isArray(label.clientLogoRefs)?label.clientLogoRefs:[];
 if(x?.action==='upload-menu-logo'){
  if(prior||!model.portal||model.permissions?.personalisation!=='edit'||model.permissions?.food==='hidden'||!artworkBucket||x.sheetRevision!==model.sheetRevision||x.menuRevision!==model.menuRevision||model.clientLogoRefs.length>=12||Object.keys(x).some(k=>!['action','accessCode','sheetRevision','menuRevision','image'].includes(k)))return error('CLIENT_LOGO_UPLOAD_UNAVAILABLE',403);
  let ref;try{ref=await putEventLogo(artworkBucket,row.planning_event_id,x.image);}catch{return error('INVALID_LOGO_IMAGE',422);}
  const refs=[...new Set([...model.clientLogoRefs,ref])];
  const write=await db.prepare(`UPDATE ms_client_links SET label=? WHERE id=? AND label=? AND revoked_at IS NULL AND julianday(expires_at)>julianday('now') AND NOT EXISTS(SELECT 1 FROM ms_design_submissions WHERE id=?) AND ${CURRENT_GUARD}`).bind(JSON.stringify({...label,clientLogoRefs:refs}),receiptId,row.label,receiptId,...guardArgs(row,row.menu_event_id)).run();
  if(!write.meta?.changes)return error('CLIENT_DRAFT_CONFLICT');
  return json({ok:true,ref});
 }
 if(x?.action==='view'&&model.portal&&model.permissions?.personalisation!=='hidden'&&model.permissions?.food!=='hidden'){
  const saved=JSON.parse(row.event_json).draft,change=prior?undefined:draft?.input?.menuLogo;
  const preview=clientMenuPreview(change?applyClientMenuLogo(saved,normalizeClientMenuLogo(change,model)):saved);
  const logoImages={};
  for(const design of Object.values(preview.designs)){if(design.coupleLogoRef&&artworkBucket&&!logoImages[design.coupleLogoRef]){try{const image=await getEventLogo(artworkBucket,row.planning_event_id,design.coupleLogoRef);if(image)logoImages[design.coupleLogoRef]=image;}catch{}}}
  const artworkImages={};
  for(const design of Object.values(preview.designs)){if(design.aiBorderRef&&artworkBucket&&!artworkImages[design.aiBorderRef]){try{const image=await getEventLogo(menuArtworkBucket(artworkBucket),row.planning_event_id,design.aiBorderRef);if(image)artworkImages[design.aiBorderRef]=image;}catch{}}}
  model.menuDesign={savedDraft:preview,logoImages,artworkImages,clientPreview:true,canUpload:!!artworkBucket&&!prior&&model.permissions.personalisation==='edit'};
 }
 if(x?.action==='view'&&model.portal)model.portal.branding=await portalBrandingImages(db,artworkBucket,row.planning_event_id,label.branding,model.permissions);
 if(x?.action==='view'&&label.paymentScope){try{const payments=await readClientPaymentSummary(db,row.planning_event_id,label);if(payments)model.payments=payments;}catch{/* fail closed: never substitute unscoped Finance data */}}
 if(x?.action==='view')return json({ok:true,...model,submitted:!!prior,expiresAt:row.expires_at,...(model.portal&&!prior?{clientDraft:draft?{revision:draft.revision,note:draft.note,input:draft.input,savedAt:draft.savedAt}:null}:{})});
 if(x?.action==='save-section-progress'){
  if(prior||!model.acceptanceSections||x.sheetRevision!==model.sheetRevision||x.menuRevision!==model.menuRevision||Object.keys(x).some(k=>!['action','accessCode','sheetRevision','menuRevision','expectedSectionRevision','sections'].includes(k)))return error('CLIENT_SECTION_REVIEW_CONFLICT');
  let progress;try{progress=portalSectionProgress(x.sections,model,label.sectionProgress,x.expectedSectionRevision);}catch(e){return error(e.message);}
  const updated=await db.prepare(`UPDATE ms_client_links SET label=? WHERE id=? AND label=? AND revoked_at IS NULL AND julianday(expires_at)>julianday('now') AND NOT EXISTS(SELECT 1 FROM ms_design_submissions WHERE id=?) AND ${CURRENT_GUARD}`).bind(JSON.stringify({...label,sectionProgress:progress}),receiptId,row.label,receiptId,...guardArgs(row,row.menu_event_id)).run();
  if(updated.meta?.changes!==1)return error('CLIENT_SECTION_REVIEW_CONFLICT');
  return json({ok:true,sectionProgress:progress,message:'Section review progress saved. Final acceptance has not been submitted.'});
 }
 if(x?.action==='save-draft'){
  if(!model.portal||prior||x.sheetRevision!==model.sheetRevision||x.menuRevision!==model.menuRevision||x.expectedDraftRevision!==draftRevision||typeof x.note!=='string'||x.note.length>2000||Object.keys(x).some(k=>!['action','sheetRevision','menuRevision','expectedDraftRevision','note','accessCode','proposals'].includes(k)))return error('CLIENT_DRAFT_CONFLICT',409);
  let proposals;try{proposals=normalizeClientProposals(x.proposals,model);}catch{return error('INVALID_CLIENT_PROPOSALS',400);}
  const next={revision:draftRevision+1,savedAt:new Date().toISOString(),note:x.note.trim(),input:x.proposals||{},proposals};
  const updated=await db.prepare(`UPDATE ms_client_links SET label=? WHERE id=? AND label=? AND revoked_at IS NULL AND julianday(expires_at)>julianday('now') AND NOT EXISTS(SELECT 1 FROM ms_design_submissions WHERE id=?) AND ${CURRENT_GUARD}`).bind(JSON.stringify({...label,clientDraft:next}),receiptId,row.label,receiptId,...guardArgs(row,row.menu_event_id)).run();
  if(updated.meta?.changes!==1)return error('CLIENT_DRAFT_CONFLICT',409);
  return json({ok:true,draftRevision:next.revision,savedAt:next.savedAt,message:'Draft saved. Your planner can review these preferences.'});
 }
 if(x?.action!=='respond'||!['accept','changes'].includes(x.decision)||x.sheetRevision!==model.sheetRevision||x.menuRevision!==model.menuRevision||x.reviewed!==true||typeof x.note!=='string'||x.note.length>2000||Object.keys(x).some(k=>!['action','decision','sheetRevision','menuRevision','reviewed','note','accessCode','proposals','expectedDraftRevision','acceptedSections','expectedSectionRevision'].includes(k)))return error('INVALID_CLIENT_REQUEST',400);
 if(model.portal&&(x.expectedDraftRevision??0)!==draftRevision)return error('CLIENT_DRAFT_CONFLICT',409);
 let proposals;try{proposals=normalizeClientProposals(x.proposals,model);}catch{return error('INVALID_CLIENT_PROPOSALS',400);}
 const hasProposals=proposals.guestCounts.length>0||proposals.menuRequests.length>0||!!proposals.selection||!!proposals.drinks||!!proposals.portal||!!proposals.dietaryChanges?.length||!!proposals.menuLogo;
 if(model.revisionReview&&hasProposals)return error('INVALID_CLIENT_PROPOSALS',400);
 if(x.decision==='accept'&&hasProposals||x.decision==='changes'&&!x.note.trim()&&!hasProposals)return error('INVALID_CLIENT_REQUEST',400);
 if(prior)return error('CLIENT_RESPONSE_ALREADY_RECORDED');
 let acceptedSections;
 if(model.acceptanceSections&&(x.expectedSectionRevision??0)!==(label.sectionProgress?.revision??0))return error('CLIENT_SECTION_REVIEW_CONFLICT');
 if(x.decision==='accept'&&model.portal&&label.sectionReviewRequired===true){try{acceptedSections=normalizePortalAcceptance(x.acceptedSections,model);}catch(e){return error(e.message,400);}}
 else if(x.acceptedSections!==undefined)return error('INVALID_CLIENT_REQUEST',400);
 const commercialAcceptance=commercialReceiptEvidence(model,x.decision,proposals);
 let mixerAcceptance,serviceAcceptance;try{serviceAcceptance=serviceReceiptEvidence(model,x.decision,commercialAcceptance,acceptedSections);mixerAcceptance=mixerReceiptEvidence(model,x.decision,proposals,acceptedSections);}catch(e){return error(e.message,400);}
 if(mixerAcceptance&&!commercialAcceptance)return error('CLIENT_REVIEW_UNAVAILABLE',409);
 const evidence={sheetRevision:model.sheetRevision,menuRevision:model.menuRevision,decision:x.decision,note:x.note.trim(),reviewed:true,proposals,...(acceptedSections?{acceptedSections}:{}),...(commercialAcceptance?{commercialAcceptance}:{}),...(serviceAcceptance?{serviceAcceptance}:{}),...(mixerAcceptance?{mixerAcceptance}:{}),...(model.revisionReview?{revisionReview:true}:{})};
 // Atomic compare-and-insert: no response for a changed draft, revoked or expired
 // link, or unrelated approval. Unique ID makes repeated submissions impossible.
 let r;try{r=await db.prepare(`INSERT OR IGNORE INTO ms_design_submissions(id,menu_event_id,client_link_id,revision,design_json,status) SELECT ?,?,?,?,?,? WHERE ${model.revisionReview?REVISION_GUARD:CURRENT_GUARD} AND EXISTS(SELECT 1 FROM ms_client_links WHERE id=? AND label=? AND revoked_at IS NULL AND julianday(expires_at)>julianday('now')) RETURNING id`).bind(receiptId,row.menu_event_id,row.link_id,model.menuRevision,JSON.stringify(evidence),x.decision==='accept'?'submitted':'changes_requested',...guardArgs(row,row.menu_event_id),row.link_id,row.label).first();}catch(e){if(/DRINKS_COMMERCIAL_STALE_CONTEXT|MIXER_ONLINE_ACCEPTANCE_STALE/.test(String(e.message)))return error('CLIENT_REVIEW_UNAVAILABLE',409);throw e;}
 if(r?.id!==receiptId)return error('CLIENT_REVIEW_UNAVAILABLE',409);
 return json({ok:true,receipt:receiptId,message:'Response recorded for staff verification. The event is not automatically approved.'});
}
export function clientReviewPage(request){
 if(request.method!=='GET'&&request.method!=='HEAD')return error('METHOD_NOT_ALLOWED',405);
 const nonce=random();
 const html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Ragasaan · Event review</title><style nonce="${nonce}">body{font:15px system-ui;margin:24px auto;max-width:900px;padding:0 16px;color:#111;background:#fff}h1{font-size:22px}h2{font-size:18px;border-bottom:1px solid #ddd;padding:8px 0}article{border-bottom:1px solid #ddd;padding:8px 0}small{display:block}textarea{width:100%;min-height:100px}#access-code{width:100%;max-width:420px;padding:8px;box-sizing:border-box}button{margin:8px 8px 8px 0;padding:8px 14px}label{display:block;margin:12px 0}.selection-panel{border:1px solid #ccc;padding:12px;margin:12px 0;border-radius:6px}.selection-panel select,.selection-panel input:not([type=checkbox]){display:block;width:100%;max-width:100%;box-sizing:border-box;padding:6px;margin:6px 0}.selection-panel label{margin:6px 0}.selection-panel textarea{min-height:60px}.selection-panel ul{padding-left:20px}.decl{color:#9b1212}.may{color:#805500}${DRINKS_PICKER_CSS}
[hidden]{display:none!important}*{box-sizing:border-box}body{max-width:1180px;margin:0 auto;padding:0 20px 32px;font:16px/1.5 system-ui;color:#222;background:white}h1,h2,h3{font-family:Georgia,serif;color:#72562e;font-weight:600}h1{font-size:clamp(24px,4vw,38px);margin:8px 0}h2{font-size:22px;border-bottom:1px solid #e7dece}h3{font-size:19px}p{overflow-wrap:anywhere}header.portal-header{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:18px 0;border-bottom:1px solid #e7dece}header.portal-header strong{letter-spacing:.22em;font-family:Georgia,serif;color:#92733d;font-size:19px}.portal-hero{padding:clamp(18px,5vw,44px);text-align:center;background:#faf7f1;border:1px solid #e7dece;border-radius:10px;margin:16px 0}.portal-hero h1{overflow-wrap:anywhere}.portal-hero p{margin:6px 0}.portal-nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));gap:8px;margin:16px 0}.portal-nav a{display:flex;align-items:center;min-height:48px;text-decoration:none;color:#72562e;background:#fff;border:1px solid #e7dece;border-radius:8px;padding:10px;font-weight:600}.portal-panel{padding:16px;border:1px solid #e7dece;border-radius:8px;margin:12px 0;min-width:0}.portal-panel h2{margin-top:0}.portal-table-wrap{overflow-x:auto;max-width:100%}.portal-table{border-collapse:collapse;width:100%;font-size:15px;min-width:340px}.portal-table th,.portal-table td{text-align:left;padding:8px;border-bottom:1px solid #e7dece}.portal-table th{background:#f4eddf;color:#222}.portal-menu-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:12px}.portal-menu-grid section{padding:12px;border:1px solid #e7dece;border-radius:8px}button{background:#fff;border:1px solid #92733d;border-radius:6px;color:#48351d;min-height:40px;cursor:pointer;font:inherit;padding:8px 12px}button:disabled{opacity:.55;cursor:default}#open-review,#accept{background:#72562e;color:white}input:not([type=checkbox]),select,textarea{max-width:100%;min-height:40px;border:1px solid #d7cdbd;border-radius:5px;padding:8px;font:inherit;background:white;color:#222}input[type=checkbox]{accent-color:#72562e;width:18px;height:18px;vertical-align:middle}button:focus-visible,a:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:2px solid #72562e;outline-offset:2px}#unlock{max-width:440px;margin:24px auto;padding:20px;border:1px solid #e7dece;border-radius:8px}#response{padding:16px;border:1px solid #d9c7a5;border-radius:8px;margin:16px 0}#status{font-size:14px;color:#514b42}#proposals>section{margin:16px 0}footer{border-top:1px solid #e7dece;padding:18px 0;text-align:center;color:#72562e;font-size:13px}@media(max-width:600px){body{padding-inline:10px}header.portal-header{flex-wrap:wrap}.portal-panel{padding:10px}.portal-nav{grid-template-columns:repeat(2,minmax(0,1fr))}.portal-table{font-size:14px}.portal-menu-grid{grid-template-columns:1fr}}
.portal-floor-svg{display:block;width:100%;max-height:560px;min-height:240px;background:#faf7f1;border:1px solid #e7dece;border-radius:8px}.portal-floor-svg text{font:18px system-ui;fill:#362d20;text-anchor:middle;pointer-events:none}.portal-floor-svg g[tabindex]{cursor:pointer}.portal-floor-svg g[tabindex]:focus-visible{outline:4px solid #92733d}.portal-floor-svg .selected rect,.portal-floor-svg .selected circle{stroke:#92733d;stroke-width:6}.portal-diet-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:10px}.portal-diet-fields label{margin:4px 0}.portal-diet-fields input,.portal-diet-fields select{display:block;width:100%}.portal-diet-queue{padding:0;list-style:none}.portal-diet-queue li{border-bottom:1px solid #e7dece;padding:8px 0}.portal-diet-queue button{margin-left:12px}
.portal-company-logo{display:block;max-width:190px;max-height:65px;object-fit:contain}.portal-cover{display:block;width:100%;max-height:340px;object-fit:cover;border-radius:8px;margin-bottom:20px}
.portal-menu-frame{display:block;width:100%;height:800px;border:1px solid #e7dece;border-radius:8px;background:white}.portal-menu-preview{margin-top:12px}
.mb{margin:24px 0;border:1px solid #d6bc83;border-radius:16px;overflow-wrap:anywhere;background:#fcf9f2;scroll-margin:12px}.mb-head{padding:24px;color:#fff8e8;border-radius:15px 15px 0 0;background:repeating-radial-gradient(circle at 100% 0,transparent 0 17px,#dfbc7022 18px 19px,transparent 20px 32px),#183f3a}.mb-head small{color:#f1d096;font-weight:bold}.mb-head h2{color:white;font:clamp(28px,4vw,42px) Georgia;margin:6px 0;border:0}.mb-head p{margin:0;max-width:65ch}.mb-controls,.mb-layout,.mb-grid{display:grid;gap:14px}.mb-controls{padding:16px;grid-template-columns:repeat(4,minmax(0,1fr))}.mb-controls label{margin:0;color:#63471f;font-weight:600}.mb-controls label:last-child{grid-column:1/-1}.mb-controls select,.mb-controls input[type=search]{display:block;width:100%;max-width:none;min-width:0;padding:10px;background:white;border:1px solid #c5ad80;border-radius:8px;font:inherit;color:#193d36;margin:5px 0 0}.mb-layout{padding:0 16px 18px;grid-template-columns:minmax(0,1fr) minmax(220px,26%);align-items:start}.mb-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,225px),1fr));margin-bottom:14px}.mb-card,.mb-aside{background:white;border:1px solid #dfd1b5;border-radius:12px;padding:16px}.mb-card{display:flex;flex-direction:column;gap:7px;border-top:3px solid #bb8b43}.mb-card h3,.mb-aside h3{margin:0;color:#183f3a;font-size:21px}.mb-card p{font-size:14px;margin:0}.mb-card small{color:#755023}.mb-card strong{color:#30634c;font-size:14px}.mb-card button,.mb-aside a,.portal-nav a[href="#menu-builder"]{margin-top:auto;background:#183f3a;color:white;border:0;border-radius:8px;padding:11px}.mb-aside a{display:block;text-decoration:none;margin:12px 0}.mb-aside summary{cursor:pointer;font-weight:bold}.mb-aside strong{display:block;margin-top:12px}.mb-aside>div>div{padding:9px 0;border-bottom:1px solid #e4dac4}.mb-aside button{margin-left:6px}.mb-aside details{margin-top:14px}.mb :focus-visible{outline:3px solid #aa7521;outline-offset:2px}@media(max-width:760px){.mb-controls{grid-template-columns:repeat(2,minmax(0,1fr))}.mb-layout{grid-template-columns:1fr}.mb-aside{grid-row:1}.mb-aside>div{max-height:165px;overflow:auto}.mb-head{padding:18px}}
</style><header class="portal-header"><strong id="portal-brand">RAGASAAN</strong><span>Your event portal</span></header><p id="status" role="status">Enter the 6-digit code from your planner. Older invitations still use their original code.</p><section id="unlock"><label for="access-code">Access code</label><input id="access-code" type="password" autocomplete="off" spellcheck="false" maxlength="40" inputmode="numeric" autocapitalize="off" ><button type="button" id="legacy-code">Use older code</button><button id="open-review" type="button">Open review</button></section><main id="content"></main><section id="response" hidden><details><summary>Review and update your event preferences</summary><p>Send your requested changes to your planner. The saved event details and approvals remain unchanged until reviewed.</p><div id="proposals"></div></details><label for="note">Comments / requested changes</label><textarea id="note" maxlength="2000"></textarea><fieldset id="section-review" hidden><legend>Confirm each released section before final acceptance</legend><button id="save-section-progress" type="button">Save section review progress</button><span id="section-progress-status" role="status"></span></fieldset><label><input type="checkbox" id="reviewed"> I have reviewed the displayed revision and any displayed drinks package charges, and accept those charges when selecting Accept this revision. Empty allergen declarations do not establish allergen-free status.</label><button id="save-draft" type="button" hidden>Save draft</button><span id="draft-status" role="status"></span><button id="accept">Accept this revision</button><button id="changes">Request changes</button></section><footer>RAGASAAN · Your event, thoughtfully planned</footer><script nonce="${nonce}">
 const $=id=>document.getElementById(id),token=location.hash.slice(1);history.replaceState(null,'',location.pathname);let model,accessCode='',guestInputs=[],menuInputs=[],selectionAdd=[],selectionRemove=[],preferenceInputs=[],collectDrinks=null,portalInputs=[],draftRevision=0,saveBusy=false,dietaryChanges=[],menuLogoChange,menuPreviewFrame=null,menuPreviewListener=null;
 // Worker keepNames wraps nested functions in __name. The copied functions
 // run in a separate browser scope and only need the original callable.
 const __name=(fn,_label)=>fn;
 const menuCourseGroups=${menuCourseGroups.toString()};
 const menuAllergenLegend=${JSON.stringify(menuAllergenLegend)};
 const isTableJuiceGroup=${isTableJuiceGroup.toString()};
 const packageDisplayName=${packageDisplayName.toString()};
 const choiceDefaultForSession=${choiceDefaultForSession.toString()};
 ${effectivePackageGroup.toString()}
 ${renderPackagePicker.toString()}
 const add=(parent,tag,value,cls)=>{const n=document.createElement(tag);n.textContent=value;if(cls)n.className=cls;parent.append(n);return n;};
 async function api(x){const r=await fetch('/api/client-review',{method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({...x,accessCode})});const d=await r.json();if(r.headers.get('X-Review-Access')==='denied')throw Error('CODE_REQUIRED');if(!r.ok||!d.ok)throw Error(d.error||'Review unavailable');return d;}
 function renderSelection(parent){selectionAdd=structuredClone(model.clientDraft?.input?.selection?.add||[]);selectionRemove=[];preferenceInputs=[];if(!Array.isArray(model.catalogue))return;if(model.submitted||!canRequest('food')||model.revisionReview)return;
 const box=add($('content'),'section','','mb');box.id='menu-builder';
 const nav=document.querySelector('.portal-nav');if(nav){const link=add(nav,'a','✦ Build your menu');link.href='#menu-builder';nav.prepend(link);}
 const hero=add(box,'div','','mb-head');add(hero,'small','R A G A S A A N   /   MENU COLLECTION');add(hero,'h2','Build your menu');
 add(hero,'p','Choose dishes from the shared catalogue. Your planner will review every request and confirm allergens and availability.');
 const controls=add(box,'div','','mb-controls');
 const field=(label,tag='select')=>{const l=add(controls,'label',label);return add(l,tag,'');};
 const option=(el,v,label)=>{add(el,'option',label).value=String(v);};
 const meal=field('01   Meal'),course=field('02   Course or station'),cuisine=field('03   Cuisine'),diet=field('Dietary preference'),search=field('Find a dish','input');
 search.type='search';search.placeholder='Search by name, cuisine or section';
 model.menu.forEach((m,i)=>option(meal,i,m.name));
 option(cuisine,'','All cuisines');for(const v of new Set(model.catalogue.map(d=>d.cuisine).filter(Boolean)))option(cuisine,v,v);
 for(const [v,label] of [['','All dishes'],['vegetarian','Vegetarian'],['vegan','Vegan']])option(diet,v,label);
 const layout=add(box,'div','','mb-layout'),list=add(layout,'div',''),aside=add(layout,'aside','', 'mb-aside');
 const button=(p,title,fn)=>{const b=add(p,'button',title);b.type='button';b.onclick=fn;return b;};
 const summary=add(list,'p','');summary.setAttribute('aria-live','polite');
 const grid=add(list,'div','','mb-grid'),more=button(list,'Show more dishes',()=>{limit+=12;draw();});
 const tally=add(aside,'h3','');tally.setAttribute('aria-live','polite');
 const queue=add(aside,'div',''),existing=add(aside,'details','');add(existing,'summary','Request removals');
 const review=add(aside,'a','Review & request changes →');review.href='#response';
 add(aside,'small','Use Request changes below to send your choices for review. A dash or blank declaration does not confirm allergy safety.');
 const byId=new Map(model.catalogue.map(d=>[d.id,d])),key=d=>d.recipeId||d.id;
 let limit=12;
 const count=()=>selectionAdd.length+selectionRemove.filter(x=>x.input.checked).length;
 model.menu.forEach((m,mi)=>{if(m.dishes.length)add(existing,'strong',m.name);m.dishes.forEach((d,di)=>{
  const l=add(existing,'label',''),input=add(l,'input','');input.type='checkbox';l.append(document.createTextNode(' '+d.name+' · '+d.course));
  input.checked=(model.clientDraft?.input?.selection?.remove||[]).some(x=>x.mealIndex===mi&&x.dishIndex===di);
  selectionRemove.push({mealIndex:mi,dishIndex:di,input});input.onchange=()=>{if(count()>40)input.checked=false;draw();};
 });});
 function draw(){
  const mi=Number(meal.value),m=model.menu[mi],q=search.value.trim().toLowerCase();
  const matches=model.catalogue.filter(d=>(!cuisine.value||cuisine.value===d.cuisine)&&(!diet.value||(!d.pending&&diet.value===d.dietary))&&[d.name,d.category,d.subcategory,d.cuisine].join(' ').toLowerCase().includes(q));
  tally.textContent='Your requests · '+count()+' / 40';queue.replaceChildren();grid.replaceChildren();
  if(!count())add(queue,'p','Choose a course, then add a dish.');
  const entry=(title,undo)=>{const row=add(queue,'div','');add(row,'span',title);button(row,'Undo',()=>{undo();draw();});};
  selectionAdd.forEach((x,i)=>entry('+ '+byId.get(x.dishId).name+' · '+model.menu[x.mealIndex].name+' / '+x.course,()=>selectionAdd.splice(i,1)));
  for(const x of selectionRemove.filter(x=>x.input.checked)){const mealRow=model.menu[x.mealIndex];entry('− '+mealRow.dishes[x.dishIndex].name+' · '+mealRow.name,()=>{x.input.checked=false;});}
  summary.textContent=matches.length?Math.min(limit,matches.length)+' of '+matches.length+' dishes · '+(m?.name||'Choose a meal'):'No matching dishes. Try another search or filter.';
  more.hidden=matches.length<=limit;
  for(const d of matches.slice(0,limit)){
   const target=m?.dishes.length?course.value:d.category||'Menu';
   const card=add(grid,'article','','mb-card');
   add(card,'small',[d.cuisine,d.category,d.subcategory].filter(Boolean).join('  /  '));
   add(card,'h3',d.name);
   if(d.pending)add(card,'p','Recipe and allergen details require planner review.');
   else{
    add(card,'strong',({vegan:'Vegan',vegetarian:'Vegetarian'})[d.dietary]||'Dietary status unconfirmed');
    add(card,'p','Declared: '+declarations(d.declared));add(card,'p','May contain: '+declarations(d.may));
   }
   const selected=selectionAdd.some(x=>x.mealIndex===mi&&x.course===target&&key(byId.get(x.dishId))===key(d));
   const current=m?.dishes.some(v=>v.course===target&&v.name.trim().toLowerCase()===d.name.trim().toLowerCase());
   const b=button(card,current?'On your menu':selected?'✓ Added':count()>=40?'Limit reached':'+ Add to '+target,()=>{selectionAdd.push({mealIndex:mi,course:target,dishId:d.id,dishRevision:d.revision});draw();});
   b.disabled=!m||!target||current||selected||count()>=40;
  }
 }
 function reset(){limit=12;draw();}
 function chooseMeal(){course.replaceChildren();const dishes=model.menu[Number(meal.value)]?.dishes||[];for(const v of new Set(dishes.map(d=>d.course)))option(course,v,v);if(!dishes.length)option(course,'','From dish category');reset();}
 meal.onchange=chooseMeal;course.onchange=cuisine.onchange=diet.onchange=reset;search.oninput=reset;chooseMeal();
 add(parent,'h2','Event and design preferences (optional)');for(const [key,label,max] of [['bride','Bride name',90],['groom','Groom name',90],['welcome','Welcome message — Table Menu Card only',300],['dietaryNotes','Dietary requirements / allergy concerns (planner verification required)',400],['designNotes','Design or logo preferences (request only)',400]]){if(!canRequest(key==='dietaryNotes'?'dietary':'personalisation'))continue;const l=add(parent,'label',label);const t=document.createElement('textarea');t.maxLength=max;t.value=model.clientDraft?.input?.selection?.preferences?.[key]||'';l.append(t);preferenceInputs.push({key,input:t});}}
 function collectSelection(){if(!Array.isArray(model.catalogue))return undefined;const remove=selectionRemove.filter(x=>x.input.checked).map(({mealIndex,dishIndex})=>({mealIndex,dishIndex}));if(remove.length+selectionAdd.length>40)throw Error('Limit: 40 combined dish changes.');const preferences={};for(const {key,input} of preferenceInputs)if(input.value.trim())preferences[key]=input.value.trim();if(!selectionAdd.length&&!remove.length&&!Object.keys(preferences).length)return undefined;return {add:selectionAdd,remove,preferences};}

 function portalTable(parent,head,rows){const wrap=add(parent,'div','','portal-table-wrap'),t=add(wrap,'table','','portal-table'),tr=add(add(t,'thead',''),'tr','');for(const h of head)add(tr,'th',h);const b=add(t,'tbody','');for(const row of rows){const r=add(b,'tr','');for(const v of row)add(r,'td',v===null||v===undefined?'':String(v));}}
 function portalSection(parent,id,title){const s=add(parent,'section','','portal-panel');s.id=id;add(s,'h2',title);return s;}

 function renderClientSeating(parent){
  dietaryChanges=structuredClone(model.clientDraft?.input?.dietaryChanges||[]);
  const floor=model.portal?.floorPlan,tables=model.portal?.dietaryTables||[],editable=!model.submitted&&canRequest('dietary');
  const dietary=tables.length?portalSection(parent,'portal-dietary','Table-wise dietary requirements'):null;
  let chooseTable=null,redrawFloor=()=>{};
  if(dietary){
   const controls=add(dietary,'div','','portal-diet-fields'),field=(name,tag)=>{const l=add(controls,'label',name),e=document.createElement(tag);l.append(e);return e;};
   const table=field('Table','select'),seat=field('Seat (optional)','select');
   const option=(select,value,label)=>{const o=add(select,'option',label);o.value=value;};
   for(const t of tables)option(table,t.id,[t.session,t.hall,'Table '+t.number].filter(Boolean).join(' · '));
   const existing=add(dietary,'div',''),queue=add(dietary,'ul','','portal-diet-queue');
   let diet,allergy;
   if(editable){diet=field('Dietary requirement','input');diet.maxLength=120;diet.placeholder='e.g. Vegan';allergy=field('Allergy details','input');allergy.maxLength=180;allergy.placeholder='e.g. Milk allergy';}
   const current=()=>tables.find(t=>t.id===table.value);
   function fill(){const t=current(),n=Number(seat.value),p=dietaryChanges.find(x=>x.tableId===t?.id&&x.seat===n)||t?.requirements.find(x=>x.seat===n);if(editable){diet.value=p?.diet||'';allergy.value=p?.allergy||'';}}
   function changeTable(){const t=current();seat.replaceChildren();existing.replaceChildren();if(!t)return;option(seat,'0','Whole table');for(let i=1;i<=t.capacity;i++)option(seat,String(i),'Seat '+i);add(existing,'strong','Table '+t.number+' · '+t.capacity+' seats');if(t.requirements.length)portalTable(existing,['Seat','Dietary','Allergy'],t.requirements.map(r=>[r.seat||'Whole table',r.diet,r.allergy]));else add(existing,'p','No dietary requirements recorded for this table.');fill();}
   function drawQueue(){queue.replaceChildren();for(const [i,r] of dietaryChanges.entries()){const t=tables.find(x=>x.id===r.tableId);if(!t)continue;const li=add(queue,'li',[t.session,t.hall,'Table '+t.number,r.seat?'Seat '+r.seat:'Whole table',r.diet,r.allergy?'Allergy: '+r.allergy:''].filter(Boolean).join(' · '));if(editable){const b=add(li,'button','Undo');b.type='button';b.onclick=()=>{dietaryChanges.splice(i,1);drawQueue();fill();redrawFloor();};}}}
   table.onchange=changeTable;seat.onchange=fill;
   chooseTable=id=>{if(tables.some(t=>t.id===id)){table.value=id;changeTable();dietary.scrollIntoView({block:'nearest'});}};
   if(editable){const b=add(dietary,'button','Add / update requirement');b.type='button';b.onclick=()=>{const t=current(),n=Number(seat.value),d=diet.value.trim(),a=allergy.value.trim();if(!t||!d&&!a){$('status').textContent='Enter a dietary requirement or allergy detail. Request removal separately for planner verification.';return;}const previous=t.requirements.find(r=>r.seat===n);const index=dietaryChanges.findIndex(r=>r.tableId===t.id&&r.seat===n);if(previous&&previous.diet===d&&previous.allergy===a){if(index>=0)dietaryChanges.splice(index,1);drawQueue();redrawFloor();return;}if(index<0&&dietaryChanges.length>=40){$('status').textContent='Save up to 40 dietary changes per review.';return;}const r={tableId:t.id,seat:n,diet:d,allergy:a};if(index<0)dietaryChanges.push(r);else dietaryChanges[index]=r;drawQueue();redrawFloor();$('status').textContent='Dietary change added to draft. Save draft or submit for review.';};add(dietary,'p','All changes require planner verification before catering. Contact your planner to remove a dietary requirement.');}
   changeTable();drawQueue();
  }
  if(floor){
   const section=portalSection(parent,'portal-floor','Floor plan');if(dietary)parent.insertBefore(section,dietary);
   const scopes=[...new Set([...floor.tables,...floor.fixtures].map(t=>JSON.stringify([t.session,t.hall])))];
   if(!scopes.length){add(section,'p','No saved floor plan available.');return;}
   const label=add(section,'label','Meal / hall'),select=document.createElement('select');label.append(select);
   for(const scope of scopes){const o=add(select,'option',JSON.parse(scope).filter(Boolean).join(' · '));o.value=scope;}
   const canvas=add(section,'div',''),ns='http://www.w3.org/2000/svg';
   const svgNode=(tag,attrs,value)=>{const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));if(value!==undefined)el.textContent=value;return el;};
   function draw(){canvas.replaceChildren();const [session,hall]=JSON.parse(select.value),list=floor.tables.filter(t=>t.session===session&&t.hall===hall),fixtures=floor.fixtures.filter(t=>t.session===session&&t.hall===hall);
    const svg=svgNode('svg',{viewBox:'0 0 1000 1000',class:'portal-floor-svg',role:'group','aria-label':session+' floor plan'});canvas.append(svg);
    for(const f of fixtures){const g=svgNode('g',{transform:'translate('+f.x+' '+f.y+') rotate('+f.rotation+')'});g.append(svgNode('rect',{x:-f.width/2,y:-f.height/2,width:f.width,height:f.height,rx:4,fill:'#e9e1d1',stroke:'#9c8b6c','stroke-width':2}),svgNode('text',{y:6},f.type));svg.append(g);}
    const positioned=list.filter(t=>t.layout);for(const t of positioned){const p=t.layout,g=svgNode('g',{transform:'translate('+p.x+' '+p.y+')'}),shape=p.shape==='round'||p.shape==='cabaret'?svgNode('circle',{r:28,fill:'#fff',stroke:'#92733d','stroke-width':2}):svgNode('rect',{x:-34,y:-19,width:68,height:38,rx:4,fill:'#fff',stroke:'#92733d','stroke-width':2,transform:'rotate('+p.rotation+')'});g.append(shape,svgNode('text',{y:6},t.number));
     const dietaryTable=tables.find(x=>x.id===t.id);
     if(dietaryTable){const pending=dietaryChanges.filter(r=>r.tableId===t.id),requirements=new Map(dietaryTable.requirements.map(r=>[r.seat,r]));for(const r of pending)requirements.set(r.seat,r);
      if(requirements.size){shape.setAttribute('fill',pending.length?'#f4eddf':'#e6efe5');const note=svgNode('text',{y:48,'font-size':14},pending.length?'Dietary · pending':'Dietary');g.append(note);const title=svgNode('title',{},'Table '+t.number+' · '+(pending.length?'dietary changes pending review':'dietary requirements recorded'));g.append(title);}
     }
     if(chooseTable&&tables.some(x=>x.id===t.id)){g.setAttribute('tabindex','0');g.setAttribute('role','button');g.setAttribute('aria-label','Select table '+t.number);const open=()=>{svg.querySelectorAll('.selected').forEach(n=>n.classList.remove('selected'));g.classList.add('selected');chooseTable(t.id);};g.addEventListener('click',open);g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open();}});}svg.append(g);}
    if(positioned.length!==list.length)add(canvas,'p','Some saved tables do not have positions. Use the table list below.');if(tables.length)add(canvas,'p','Green tables: recorded dietary requirements. Gold tables: client changes pending review.');
    portalTable(canvas,['Table','Capacity','Seating type'],list.map(t=>[t.number,t.capacity,t.layout?.shape||'Not positioned']));
   }
   select.onchange=draw;redrawFloor=draw;draw();
  }
 }

 function renderMenuDesign(parent){
  if(!model.menuDesign)return;
  const section=portalSection(parent,'portal-menu-design','Menu Card Design');
  const editable=model.menuDesign.canUpload&&!model.submitted,base=structuredClone(model.menuDesign);
  menuLogoChange=model.clientDraft?.input?.menuLogo;
  const status=add(section,'p',''),preview=add(section,'div','','portal-menu-preview');
  const draw=()=>{
   if(menuPreviewListener)window.removeEventListener('message',menuPreviewListener);
   preview.replaceChildren();const frame=document.createElement('iframe'),nonce=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
   frame.title='A4 and Table Menu Card preview';frame.setAttribute('sandbox','allow-scripts');frame.referrerPolicy='no-referrer';frame.className='portal-menu-frame';
   const envelope=structuredClone(base);
   if(menuLogoChange){for(const d of Object.values(envelope.savedDraft.designs)){d.coupleLogoRef=menuLogoChange.ref;d.showCoupleLogo=!!menuLogoChange.ref;}}
   menuPreviewListener=e=>{if(e.source!==frame.contentWindow||e.origin!=='null'||e.data?.protocol!=='po-raga-preview-handoff-v1'||e.data.nonce!==nonce)return;if(e.data.type==='ready')frame.contentWindow.postMessage({protocol:'po-raga-preview-handoff-v1',nonce,type:'draft',draft:envelope},'*');else if(e.data.type==='error')status.textContent='Menu preview unavailable. Contact your planner.';};
   window.addEventListener('message',menuPreviewListener);frame.src='/__menu-local/#handoff='+nonce;preview.append(frame);menuPreviewFrame=frame;
  };
  if(editable){
   const controls=add(section,'div','','portal-diet-fields'),label=add(controls,'label','Bride & Groom logo'),file=document.createElement('input');file.type='file';file.accept='image/png,image/jpeg,image/webp';label.append(file);
   const upload=add(controls,'button','Upload / replace logo');upload.type='button';
   const remove=add(controls,'button','Remove logo');remove.type='button';
   const setBusy=value=>{saveBusy=value;upload.disabled=remove.disabled=file.disabled=value;$('save-draft').disabled=$('accept').disabled=$('changes').disabled=value;};
   upload.onclick=async()=>{if(saveBusy||model.submitted)return;const selected=file.files?.[0];if(!selected)return;setBusy(true);try{
    if(!['image/png','image/jpeg','image/webp'].includes(selected.type)||selected.size>20*1024*1024)throw Error('Choose a PNG, JPEG or WebP image under 20 MB.');
    const bitmap=await createImageBitmap(selected);let image='';try{const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');if(!ctx)throw Error('Image conversion unavailable.');let limit=1000;while(limit>=200){const scale=Math.min(1,limit/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);image=canvas.toDataURL('image/png');if(image.length<=333350)break;limit=Math.floor(limit*.8);}}finally{bitmap.close();}
    if(!image.startsWith('data:image/png;base64,')||image.length>333350)throw Error('Logo is too large after resizing.');
    const response=await api({action:'upload-menu-logo',sheetRevision:model.sheetRevision,menuRevision:model.menuRevision,image});menuLogoChange={ref:response.ref};base.logoImages[response.ref]=image;file.value='';status.textContent='Logo ready. Save draft or submit for planner review.';draw();
   }catch(e){status.textContent=e.message;}finally{setBusy(false);}};
   remove.onclick=()=>{if(saveBusy||model.submitted)return;menuLogoChange={ref:''};status.textContent='Logo removal ready for review.';draw();};
  }
  draw();
 }
 function renderPortalContent(c){
  const event=model.event,portal=model.portal,hero=add(c,'section','','portal-hero'),branding=portal?.branding;
  const brand=$('portal-brand');if(branding?.logo){const img=document.createElement('img');img.className='portal-company-logo';img.src=branding.logo;img.alt='Ragasaan';brand.replaceChildren(img);}else brand.textContent='RAGASAAN';
  if(branding?.cover){const img=document.createElement('img');img.className='portal-cover';img.src=branding.cover;img.alt='Event cover photograph';hero.append(img);}
  add(hero,'small','YOUR EVENT');add(hero,'h1',event.title||'Your event');add(hero,'p',[event.date,event.venue].filter(Boolean).join(' · '));
  if(branding?.welcome||portal?.personalisation?.welcome)add(hero,'p',branding?.welcome||portal.personalisation.welcome);
  const nav=add(c,'nav','','portal-nav');nav.setAttribute('aria-label','Event sections');
  const links=[['portal-details','Event details'],...(visible('guests')?[['portal-guests','Meal sessions']]:[]),...(portal?.itinerary?[['portal-itinerary','Itinerary']]:[]),...(portal?.hallSetup?[['portal-setup','Hall setup']]:[]),...(portal?.floorPlan?[['portal-floor','Floor plan']]:[]),...(portal?.dietaryTables?.length?[['portal-dietary','Dietary']]:[]),...(model.menuDesign?[['portal-menu-design','Menu Card Design']]:[]),...(visible('food')?[['portal-food','Food menu']]:[]),...(model.drinks?[['portal-drinks','Drinks packages']]:[]),...(model.iceCharge?[['portal-ice','Ice Charges']]:[]),...(!model.submitted?[['response','Review & respond']]:[])];
  for(const [id,label] of links){const a=add(nav,'a',label);a.href='#'+id;}
  const details=portalSection(c,'portal-details','Event details');add(details,'p',[event.title,event.date,event.venue].filter(Boolean).join(' · '));
  if(portal){const p=portal.personalisation||{},contact=portal.clientContact||{};if(p.bride||p.groom)add(details,'p',[p.bride,p.groom].filter(Boolean).join(' & '));if(contact.name||contact.phone)add(details,'p','Client contact: '+[contact.name,contact.phone].filter(Boolean).join(' · '));}
  if(visible('guests')){const guests=portalSection(c,'portal-guests','Meal sessions');portalTable(guests,['Session','Guests','Hall'],event.sessions.map(s=>[s.name,s.guests,s.hall]));}
  if(portal){
   if(portal.itinerary){const itinerary=portalSection(c,'portal-itinerary','Event itinerary');if(portal.itinerary.length)portalTable(itinerary,['Time','Activity','Hall'],portal.itinerary.map(r=>[[r.start,r.end].filter(Boolean).join(' – ')+(r.endDay?' (+1 day)':''),r.activity||r.session,r.hall]));else add(itinerary,'p','No itinerary recorded.');}
   if(portal.hallSetup){const setup=portalSection(c,'portal-setup','Hall setup');if(portal.hallSetup.length)portalTable(setup,['Session','Hall','Tables','Layout','Seating'],portal.hallSetup.map(r=>[r.session,r.hall,r.tables,r.layout,r.seating]));else add(setup,'p','No hall setup recorded.');}
  }
  renderClientSeating(c);renderMenuDesign(c);
  if(visible('food')){const food=portalSection(c,'portal-food','Food menu');add(food,'small',menuAllergenLegend);const grid=add(food,'div','','portal-menu-grid');
  for(const m of model.menu){const section=add(grid,'section','');add(section,'h3',[m.name,m.service,m.time].filter(Boolean).join(' · '));for(const group of menuCourseGroups(m)){add(section,'h4',group.heading);for(const d of group.dishes){const a=add(section,'article','');add(a,'strong',d.name);add(a,'small',d.dietary);const line=add(a,'small','','allergen-line');add(line,'span',declarations(d.declared),'decl').title='Declared allergens';if(d.may.length){line.append(document.createTextNode(' · '));add(line,'span','MC: '+declarations(d.may),'may').title='May contain';}}}add(section,'p','Meal declared: '+declarations(m.declared)+' | May contain: '+declarations(m.may));}
  }
  if(model.drinks){const s=portalSection(c,'portal-drinks','Drinks packages');const q=model.drinks.commercialQuote;if(q){const cash=n=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(n/100);if(model.drinks.serviceQuote){const service=model.drinks.serviceQuote;add(s,'h3','Alcohol service');add(s,'p',service.sessions.map(v=>v.name+' · '+v.pax+' guests').join(' / '));add(s,'p','Cocktails · '+(service.cocktails.join(', ')||'None selected'));add(s,'p','Mocktails · '+(service.mocktails.join(', ')||'None selected'));add(s,'p','Use comments to request changes. Your Planner must approve the service after you accept.');}add(s,'h3','Your quoted drinks package charges');for(const row of q.rows){for(const line of [row.package,row.wine].filter(Boolean)){add(s,'p',line.label+' · '+({'contract':'Included in contract','add-on':'New add-on','complimentary':'Complimentary'}[line.classification])+' · '+line.pax+' PAX · '+cash(line.ratePence)+'/PAX · Discount '+cash(line.discountPence)+' · VAT '+cash(line.vatPence)+' · Total '+cash(line.grossPence));}}add(s,'strong','Drinks package charges including VAT: '+cash(q.grossPence));if(model.drinks.mixerQuote){const m=model.drinks.mixerQuote;add(s,'h3','Premium mixer upgrade · '+m.format);add(s,'p',m.sessions.map(v=>v.name+' · '+v.pax+' guests').join(' / '));add(s,'p',(m.priceBasis==='fixed'?'Fixed price':'Per guest')+' · '+cash(m.netPence)+' net · VAT '+cash(m.vatPence)+' · '+cash(m.grossPence)+' total');add(s,'strong','Combined additional charges including VAT: '+cash(q.grossPence+m.grossPence));add(s,'p','Mixer upgrade requires Planner approval before activation.');}add(s,'p','Accept this revision to confirm these quoted charges. Changes are requests only and require a revised quote from your planner. Acceptance does not record payment.');}if(model.submitted)add(s,'p','Your response has been recorded. Contact your planner for changes.');else if(!canRequest('drinks'))for(const p of model.drinks.packages)add(s,'p',p.name+(typeof p.price==='number'?' · £'+p.price.toFixed(2)+' + VAT / guest':''));}
  if(model.iceCharge){const ice=model.iceCharge,s=portalSection(c,'portal-ice','Ice Charges'),cash=n=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(n/100);add(s,'p',ice.label);add(s,'strong','Total including VAT: '+cash(ice.grossPence));add(s,'small','VAT: '+cash(ice.vatPence)+' · Agreed charge, not a payment receipt.');}
 }
 function renderPortalRequests(c){portalInputs=[];if(!model.portal)return;const s=add(c,'section','','portal-panel');add(s,'h2','Other event preferences');for(const [key,label,max] of [['contactName','Client contact name',80],['contactPhone','Client contact phone',35],['itinerary','Itinerary changes',400],['hallSetup','Hall setup changes',400],['floorPlan','Floor plan requests',400],['dietary','Table-wise dietary requirements',400],['personalisation','Menu card personalisation',400],['extras','Additional charge queries',400]]){const section=({contactName:'contact',contactPhone:'contact',itinerary:'itinerary',hallSetup:'hallSetup',floorPlan:'floorPlan',dietary:'dietary',personalisation:'personalisation',extras:'extras'})[key];if(!canRequest(section))continue;const l=add(s,'label',label);const t=document.createElement(max<100?'input':'textarea');t.maxLength=max;if(key==='contactName')t.placeholder=model.portal.clientContact?.name||'';if(key==='contactPhone')t.placeholder=model.portal.clientContact?.phone||'';t.value=model.clientDraft?.input?.portal?.[key]||'';l.append(t);portalInputs.push({key,input:t});}}

 function renderSectionReview(){const box=$('section-review');box.querySelectorAll('label').forEach(e=>e.remove());box.hidden=!model.acceptanceSections?.length;for(const section of model.acceptanceSections||[]){const label=add(box,'label','');const input=document.createElement('input');input.type='checkbox';input.value=section.key;input.checked=!!model.sectionProgress?.sections.includes(section.key);label.append(input,document.createTextNode(' Reviewed and accept: '+section.label));box.insertBefore(label,$('save-section-progress'));}$('section-progress-status').textContent=model.sectionProgress?.revision?'Saved review restored. Final acceptance is separate.':'';}
 async function saveSectionProgress(){if(saveBusy||model.submitted||!model.acceptanceSections)return;const box=$('section-review'),inputs=[...box.querySelectorAll('input')],sections=inputs.filter(e=>e.checked).map(e=>e.value);saveBusy=true;for(const e of inputs)e.disabled=true;$('save-section-progress').disabled=true;try{const d=await api({action:'save-section-progress',sheetRevision:model.sheetRevision,menuRevision:model.menuRevision,expectedSectionRevision:model.sectionProgress.revision,sections});model.sectionProgress=d.sectionProgress;$('section-progress-status').textContent=d.message;}catch(e){$('section-progress-status').textContent='Not saved: '+e.message;}finally{saveBusy=false;for(const e of inputs)e.disabled=false;$('save-section-progress').disabled=false;}}
 function renderProposals(){const c=$('proposals');c.replaceChildren();guestInputs=[];menuInputs=[];if(model.revisionReview){add(c,'p','Use the comments field to request a revision, or accept the displayed menu. The previous approved service version is retained until release.');return;}add(c,'h2','Guest counts');model.event.sessions.forEach((s,i)=>{if(s.guests===null||!canRequest('guests'))return;const label=add(c,'label',[s.name,s.hall,'Current: '+s.guests+' guests'].filter(Boolean).join(' · '));const input=document.createElement('input');input.type='number';input.min='0';input.max='100000';input.step='1';input.value=String(model.clientDraft?.input?.guestCounts?.find(x=>x.sessionIndex===i)?.guests??s.guests);label.append(input);guestInputs.push({i,original:s.guests,input});});add(c,'h2','Menu changes');model.menu.forEach((m,i)=>{if(!canRequest('food'))return;const label=add(c,'label',m.name+' · '+m.service);const input=document.createElement('textarea');input.maxLength=400;input.placeholder='Dishes to add, remove or replace (request only)';input.value=model.clientDraft?.input?.menuRequests?.find(x=>x.mealIndex===i)?.request||'';label.append(input);menuInputs.push({i,input});});renderSelection(c);renderPortalRequests(c);collectDrinks=null;if(model.drinks&&!model.drinks.serviceQuote&&!model.submitted&&canRequest('drinks')){const section=add($('portal-drinks')||c,'section','','selection-panel');const enable=add(section,'label','Request / upgrade drinks package ');const cb=document.createElement('input');cb.type='checkbox';enable.append(cb);const picker=add(section,'div','');picker.hidden=true;const savedDrinks=model.clientDraft?.input?.drinks;const collect=renderPackagePicker(picker,model.drinks,savedDrinks||model.drinks.initial||{});cb.checked=!!savedDrinks;picker.hidden=!cb.checked;cb.onchange=()=>picker.hidden=!cb.checked;collectDrinks=()=>cb.checked?collect():undefined;}}
 function collectProposals(){const guestCounts=[],menuRequests=[];for(const {i,original,input} of guestInputs){if(input.value===' '||input.value===''||!input.checkValidity()||!Number.isSafeInteger(Number(input.value)))throw Error('Enter a valid guest count.');const guests=Number(input.value);if(guests!==original)guestCounts.push({sessionIndex:i,guests});}for(const {i,input} of menuInputs){if(input.value.trim())menuRequests.push({mealIndex:i,request:input.value.trim()});}if(menuRequests.reduce((n,m)=>n+m.request.length,0)>2000)throw Error('Please keep menu requests within 2,000 characters in total.');const selection=collectSelection(),drinks=collectDrinks?.(),portal=Object.fromEntries(portalInputs.filter(x=>x.input.value.trim()).map(x=>[x.key,x.input.value.trim()]));return {guestCounts,menuRequests,...(selection?{selection}:{}),...(drinks?{drinks}:{}),...(Object.keys(portal).length?{portal}:{}),...(dietaryChanges.length?{dietaryChanges}:{}),...(menuLogoChange?{menuLogo:menuLogoChange}:{})};}
 function canRequest(key){return !model.permissions||['review','edit'].includes(model.permissions[key]);}
 function visible(key){return !model.permissions||model.permissions[key]!=='hidden';}
 function declarations(a){return a.length?a.join(', '):'No entries recorded — verify with catering team';}
 function renderPayments(c,payments){if(!payments?.rows?.length)return;const s=portalSection(c,'portal-payments','Payment summary'),cash=n=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(n/100);for(const r of payments.rows){add(s,'h3',r.name);add(s,'p','Approved charge: '+cash(r.originalGrossPence)+' · Credits: '+cash(r.creditPence)+' · Current charge: '+cash(r.grossPence));add(s,'p','Received: '+cash(r.receivedPence)+' · Refunded: '+cash(r.refundedPence));add(s,'strong','Outstanding: '+cash(r.outstandingPence)+(r.overpaidPence?' · Overpayment: '+cash(r.overpaidPence):'')+' · '+r.status);}add(s,'small','Recorded payments only for shared drinks charges. This is not a complete event account or payment request.');}
 async function load(){if($('open-review').disabled)return;if(!/^[a-f0-9]{64}$/.test(token)){$('status').textContent='Reopen the complete original invitation link from your planner. Refreshing this page removes the private link.';return;}
 accessCode=$('access-code').value.trim().toLowerCase().replace(/[\\s‐‑–—-]/g,'');
 if(!/^(?:[0-9]{6}|[a-f0-9]{32})$/.test(accessCode)){$('status').textContent='Enter the 6-digit code or the original code for an older invitation. A staff password will not work here.';return;}
 $('open-review').disabled=true;try{model=null;try{model=await api({action:'view'});}catch(err){if(err.message!=='CLIENT_REVIEW_UNAVAILABLE')throw err;model=await api({action:'payment-view'});}if(model.paymentOnly){$('access-code').value='';$('unlock').hidden=true;$('response').hidden=true;$('content').replaceChildren();renderPayments($('content'),model.payments);$('status').textContent='Payment summary only. Ask your planner for the current event review.';return;}$('access-code').value='';$('unlock').hidden=true;const c=$('content');c.replaceChildren();renderPortalContent(c);renderPayments(c,model.payments);$('status').textContent=model.submitted?'Response already recorded.':'Review the saved revision. Acceptance requires staff verification before release.';draftRevision=model.clientDraft?.revision||0;$('note').value=model.clientDraft?.note||'';renderProposals();renderSectionReview();$('save-draft').hidden=!model.portal||model.submitted;$('draft-status').textContent=draftRevision?'Draft restored':'';$('response').hidden=model.submitted;}catch(e){accessCode='';$('status').textContent=model?'Review opened but could not be displayed. Contact your planner.':e.message==='CODE_REQUIRED'?'Check your code. After five failed attempts, wait 15 minutes before trying again.':e.message==='CLIENT_REVIEW_UNAVAILABLE'?'Review unavailable. Check the separate access code or ask your planner for a new link.':'Unable to load your review. Check your connection and try again.';$('unlock').hidden=false;$('content').replaceChildren();$('response').hidden=true;$('open-review').disabled=false;}}
 async function saveDraft(){if(saveBusy||!model?.portal||model.submitted)return;let proposals;try{proposals=collectProposals();}catch(e){$('draft-status').textContent=e.message;return;}saveBusy=true;$('save-draft').disabled=$('accept').disabled=$('changes').disabled=true;try{const d=await api({action:'save-draft',sheetRevision:model.sheetRevision,menuRevision:model.menuRevision,expectedDraftRevision:draftRevision,note:$('note').value,proposals});draftRevision=d.draftRevision;$('draft-status').textContent=d.message;}catch(e){$('draft-status').textContent='Not saved: '+e.message;}finally{saveBusy=false;$('save-draft').disabled=$('accept').disabled=$('changes').disabled=false;}}
 async function submit(decision){if(saveBusy)return;const sections=Array.from($('section-review').querySelectorAll('input:checked'),e=>e.value);if(decision==='accept'&&model.acceptanceSections&&sections.length!==model.acceptanceSections.length){$('status').textContent='Confirm every released section before accepting the revision.';return;}if(!$('reviewed').checked){$('status').textContent='Please confirm you reviewed the displayed revision.';return;}let proposals;try{proposals=collectProposals();}catch(e){$('status').textContent=e.message;return;}const changed=proposals.guestCounts.length||proposals.menuRequests.length||!!proposals.selection||!!proposals.drinks||!!proposals.portal||!!proposals.dietaryChanges?.length||!!proposals.menuLogo;if(decision==='accept'&&changed){$('status').textContent='You have proposed changes. Use Request changes instead.';return;}if(decision==='changes'&&!$('note').value.trim()&&!changed){$('status').textContent='Please describe the requested changes.';return;}saveBusy=true;$('save-draft').disabled=$('accept').disabled=$('changes').disabled=true;try{const d=await api({action:'respond',decision,reviewed:true,sheetRevision:model.sheetRevision,menuRevision:model.menuRevision,note:$('note').value,proposals,...(model.portal?{expectedDraftRevision:draftRevision}:{}),...(model.acceptanceSections?{expectedSectionRevision:model.sectionProgress.revision,...(decision==='accept'?{acceptedSections:sections}:{})}:{})});$('status').textContent=d.message;$('response').hidden=true;model.submitted=true;const design=$('portal-menu-design');if(design)design.querySelectorAll('input,button').forEach(e=>e.disabled=true);const dietary=$('portal-dietary');if(dietary){dietary.querySelectorAll('input,button,select').forEach(e=>e.disabled=true);}const drinks=$('portal-drinks');if(drinks){drinks.replaceChildren();add(drinks,'h2','Drinks packages');add(drinks,'p','Your response has been recorded. Contact your planner for changes.');}accessCode='';}catch(e){$('status').textContent='Response not recorded: '+e.message;$('save-draft').disabled=$('accept').disabled=$('changes').disabled=false;}finally{saveBusy=false;}}
 $('save-section-progress').onclick=saveSectionProgress;$('save-draft').onclick=saveDraft;$('accept').onclick=()=>submit('accept');$('changes').onclick=()=>submit('changes');$('legacy-code').onclick=()=>{const input=$('access-code');input.inputMode='text';input.focus();};$('open-review').onclick=load;$('access-code').addEventListener('keydown',e=>{if(e.key==='Enter')load();});
 </script></html>`;
 return new Response(request.method==='HEAD'?null:html,{headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':`default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; img-src data:; frame-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`}});
}
