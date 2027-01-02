import {applyPlanningInline,sharedInlineFields} from "./planning-inline-edit.mjs";
import {bookingReferences} from './event-identity.mjs';
import {welcomeRoute} from "./coordinator-welcome.mjs";
import {alignHalls} from "./public/session-halls.mjs";
import {planningMeals} from './planning-meals.mjs';
import {approvedCodes,displayCode,suggestVenueCode,reservedCodes} from './venue-codes.mjs';
function allocateVenueCode(profile,v,data,masters){
 const used=reservedCodes(masters.venues,data,v.id);
 const fixed=approvedCodes[v.id];
 if(fixed){profile.shortCode=fixed;return}
 const code=profile.shortCode||suggestVenueCode(v.name,used);
 if(used.has(code))bad("Venue code already used. Choose a different four-letter code.");
 profile.shortCode=code
}
import {sheetClocks} from "./sheet-clocks.mjs";
import {travelRates,travelRows} from "./public/vehicle-travel.mjs";
import {purgeEventBin,currentBin,expireEventBin,restoreNumberStatus,inspectEventRemoval,publicRemovalPreview,archiveEventRemoval,restoreEventRemoval} from "./event-removal.mjs";
import {protectedPO,protectedEvent,assertProtectedPlanningQuantities} from "./po-protected-order.mjs";
import {readOfficeWarehouseDemand,officeDispatchRows,officeBlueAllocation,officeEquipmentStockDemand} from "./office-warehouse-demand.mjs";
import {normalizeSessionService,counterServiceKind} from "./public/session-service.mjs";
import {supplierActive,supplierPlanningTypes} from './public/supplier-record-groups.mjs';
import {contactCommunication} from "./public/communication-preferences.mjs";
import {normalizeWhatsApp} from "./public/whatsapp-contact.mjs";
import {addProfileRate,staffRateFields} from "./staff-profile-rates.mjs";
import {planningMailStatus} from "./planning-mail-status.mjs";
import {dispatchQuantitySnapshot,dispatchQuantityChanges} from "./dispatch-quantity-history.mjs";
import {cclgRouteAvailable} from "./public/cclg-variant-selection.mjs";
import {cleanPlannerPay,preserveLegacyKitchenStaffing} from "./review22-staffing.mjs";
import {readOperationalExtras,projectExtraDemand} from "./finance-extra-operational.mjs";
import {readWarehouseDispatchExtras,financeDispatchRows,financeEquipmentStockDemand} from "./finance-warehouse-review.mjs";
import {eventPackageRows} from "./public/drinks-package-master.mjs";
import {readDrinksReceivables} from "./drinks-commercial-payments.mjs";
import {supplierTaskSource,readSupplierTaskStates} from "./supplier-confirmation.mjs";
import {changedVenueProfiles,refreshVenueBookingDefaults} from "./venue-profile-propagation.mjs";
import {duplicateStaffPairs,newDuplicateStaffPairs} from "./public/staff-directory-duplicates.mjs";
import {hasSplitRoutes,reconcileNewSplitCCLG} from "./cclg-split-reconcile.mjs";
import {findVenueRegistration,retainRegisteredVenues,visiblePlanningVenues,venueArchived,venueAssignmentAllowed,archiveVenueChange,completeVenueRegistration} from "./venue-registration.mjs";
import {floorSessionBasis} from "./public/event-seating.mjs";
import {staffingSheetSummary} from "./public/staffing-summary.mjs";
import {EVENT_TYPES} from "./public/event-sheet-templates.mjs";
import {splitWarehouseZoneRows} from "./public/yellow-zone.mjs";
import {eventSheetConflicts,eventSheetConflictSummary,eventNumberInUse} from "./event-sheet-lifecycle.mjs";
import {deliveryProblem,firstFloorArrival,isWarehouseBlueRoute,cleanCCLGRules,cleanOrder,assertFinalCCLGServiceChoices,savedHallRoute,glassCrateSize,items as cclgItems,venueRoute,unitRoute,isCCLGCoveredFacility,unavailableVenueRoutes} from "./public/cclg-engine.mjs";
import {normalizeEmailList} from "./email-routing.mjs";
import {planningMailRoute,notifyPlanningAmendments,changedPlanningMailKinds} from "./planning-mail.mjs";
import {can} from "./public/permissions.mjs";
import {addMissingWarehouseItems,WAREHOUSE_ADDITIONS,warehouseRef,poLocations,warehouseSource,routingChanges,unitInventoryCatalog,isUnitEquipmentProduct} from "./warehouse-items.mjs";
import "./public/planning-engine.mjs";
import "./public/planning-method.mjs";
import {loadLookupMasters} from "./po-api.mjs";
import {masterText,venueContactField} from "./po-master-options.mjs";
import {indexIngredients,records,displayCategory,routingPacks} from "./po-engine.mjs";
import {venueProfile,legacyVenuePlanningFields,VENUE_FACILITIES} from "./venue-profile.mjs";
import {sha256Hex} from "./auth.mjs";
const E=globalThis.WeeklyPlanning,M=globalThis.WeeklyMethod;
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store, private","X-Content-Type-Options":"nosniff"}});
const fail=(error,status=422)=>json({ok:false,error},status);
const bad=(message="Invalid planning data.")=>{throw Error(message);};
const idPattern=/^[a-z0-9][a-z0-9-]{0,63}$/i;
const key=(v)=>typeof v==="string"&&idPattern.test(v)&&!["constructor","prototype","__proto__"].includes(v)?v:bad("Invalid record ID.");
const optionalKey=v=>v?key(v):"";
const txt=(x,max=120)=>x==null?"":typeof x==="string"&&x.length<=max&&!/[\u0000-\u001f]/.test(x)?x.trim():bad("Invalid text field.");
const q=(n,max=1e6)=>Number.isSafeInteger(Number(n??0))&&Number(n??0)>=0&&Number(n??0)<=max?Number(n??0):bad("Invalid quantity.");
const dec=(n,max=1e6)=>n===""||n==null?"":Number.isFinite(Number(n))&&Number(n)>=0&&Number(n)<=max?Number(n):bad("Invalid amount.");
const select=(v,choices,fallback=choices[0])=>v==null?fallback:choices.includes(v)?v:bad("Invalid option.");
function cleanDriverProfileFields(r){
 if(r.role!=="Chef"&&r.role!=="Driver")return {};
 const present=["canDrive","active","drivingAllowancePence","vehicle","licenceExpiry"].some(k=>Object.hasOwn(r,k));
 if(!present&&r.role!=="Driver")return {};
 if(r.canDrive!==undefined&&typeof r.canDrive!=="boolean"||r.active!==undefined&&typeof r.active!=="boolean")bad("Invalid driver profile status.");
 const canDrive=r.role==="Driver"||r.canDrive===true;
 const allowance=r.drivingAllowancePence;
 if(allowance!=null&&(!Number.isSafeInteger(allowance)||allowance<0||allowance>1000000))bad("Invalid driving allowance.");
 const expiry=txt(r.licenceExpiry,10);
 if(expiry&&(!/^\d{4}-\d{2}-\d{2}$/.test(expiry)||!Number.isFinite(Date.parse(expiry+"T00:00:00Z"))||new Date(expiry+"T00:00:00Z").toISOString().slice(0,10)!==expiry))bad("Invalid driving licence expiry.");
 return {canDrive,active:r.active!==false,drivingAllowancePence:r.role==="Chef"?allowance??null:null,vehicle:txt(r.vehicle,90),licenceExpiry:expiry};
}
const array=(x,max)=>Array.isArray(x??[])&&(x??[]).length<=max?(x??[]):bad("Too many or invalid records.");
const dict=x=>x==null?{}:typeof x==="object"&&!Array.isArray(x)?x:bad();
const unique=(x,get=y=>y.id)=>new Set(x.map(get)).size===x.length?x:bad("Duplicate record ID.");
const activeDay=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const baseFields=[...Object.values(VENUE_FACILITIES),"Ramekins","Jugs","Bowls","Trays","Trolleys","Thali","Katori"];
const activeVenueFields=data=>[...new Set([...baseFields,...(data.fields||[])])].filter(f=>baseFields.includes(f)||!Object.hasOwn(data.venueFieldArchive||{},f));
const dispatchStates=["To prepare","Prepared","Printed","Needs review","Needs reprint"];
const unitItems=[["thali","Thali"],["katori","Katori"],["ramekins","Ramekins"],["bowls","Bowls"],["glasses","Cocktail glasses"],["mocktail-glasses","Mocktail glasses"],["jugs","Water jugs"],["trays","Trays"],["trolleys","Trolleys"],["dinner-plates","Dinner plates"],["dessert-plates","Dessert plates"],["dinner-forks","Dinner forks"],["dinner-knives","Dinner knives"],["water-glasses","Water glasses"],["table-numbers","Table numbers"],["flasks","Tea / coffee flasks"],["hot-water-urn","Hot water urn"]].map(([id,name])=>({id:"unit-"+id,name,category:E.ACCESSORIES,unit:"each",pack:1}));
const period=()=>[{id:"current",mode:"Auto",...E.autoRange(E.periodRange("Mon–Sun",activeDay()).start)}];
const cleanDate=x=>E.parseDay(x)?x:bad("Enter a valid date.");
const sessions=planningMeals;
function makeEmpty(){return {plans:period(),events:[],fields:baseFields,stock:{},venueProfiles:{},staffRecords:[],teams:[],suppliers:[]};}
async function stored(db){
 const row=await db.prepare("SELECT revision,payload FROM weekly_planning_state WHERE singleton=1").first();
 return {revision:row?.revision||0,data:row?JSON.parse(row.payload):makeEmpty()};
}
export async function planningAccess(db,session){
 if(session.generalManager&&can(session,"planning"))return {role:"OPM",exclusive:false};
 const policy=session.policyRole;
 if(!policy){
  if(session.role==="Admin")return {role:"OPM",exclusive:false};
  if(session.finance)return {role:"Finance",exclusive:false};
  if(session.role!=="Standard user")return {role:null,exclusive:false};
  const member=await db.prepare("SELECT role FROM weekly_planning_members WHERE user_id=?").bind(session.id).first();
  return {role:member?.role||"Planner",exclusive:!!member};
 }
 const role=policy==="Admin"?"OPM":policy==="GM"?"GM":policy==="Finance"?"Finance":["Planner","Standard user","Bartenders"].includes(policy)&&can(session,"planning")?"Planner":null;
 const exclusive=["Planner","GM"].includes(policy)&&!["orders","recipes","ingredients","vendors","prices","formulas","recipeBook"].some(f=>can(session,f));
 return {role,exclusive};
}
// A named Planner assignment takes precedence over the creator.
export async function plannerMayAccessLinkedPO(db,planner,orderId){
 const link=await db.prepare("SELECT event_id FROM weekly_planning_po_links WHERE order_id=?").bind(orderId).first();
 if(!link)return true;
 const rec=await stored(db);
 return plannerOwnsEvent(planner,rec.data.events.find(e=>e.id===link.event_id));
}
export function plannerOwnsEvent(session,e){
 if(!e||!session)return false;
 return e.plannerId?Boolean(session.planner_contact_id&&session.planner_contact_id===e.plannerId):Boolean(e.ownerAccountId&&e.ownerAccountId===session.id);
}
const plannerEvents=(events,session)=>events.filter(e=>plannerOwnsEvent(session,e));
// Both Event Planning views use the same server-side, explicit assignment scope.
// Existing owner fallback is retained for separate unallocated-draft workflows.
export function eventPlanningViewEvents(events,access){
 if(!can(access.session,"planning"))return [];
 if(access.role==="Planner")return events.filter(e=>Boolean(e.plannerId)&&plannerOwnsEvent(access.session,e));
 return ["OPM","GM","Finance"].includes(access.role)?events:[];
}
// Reports are more restrictive than ownership fallback for unassigned drafts.
// Derive membership on the server; clients must not supply a planner identity.
export function reportEventIds(events,access){
 if(!can(access.session,"reports")||!can(access.session,"planning"))return [];
 if(access.role==="Planner")return events.filter(e=>Boolean(e.plannerId)&&plannerOwnsEvent(access.session,e)).map(e=>e.id);
 if(["OPM","GM","Finance"].includes(access.role))return events.map(e=>e.id);
 return [];
}
function temporaryFor(temporary=[],events){
 return visiblePlanningVenues(temporary,events);
}
// The archive must restrict rows and venue facets before paging. This is the
// same assignment-first rule as plannerOwnsEvent, including owner fallback.
export const plannerOrderScopeSQL=`NOT EXISTS (
 SELECT 1 FROM weekly_planning_po_links scope_link
 WHERE scope_link.order_id=po_orders.id AND scope_link.event_id NOT IN (
  SELECT json_extract(scope_event.value,'$.id') FROM weekly_planning_state scope_state, json_each(scope_state.payload,'$.events') scope_event
  WHERE scope_state.singleton=1 AND json_type(scope_event.value,'$.id')='text' AND
   CASE WHEN COALESCE(json_extract(scope_event.value,'$.plannerId'),'')=''
    THEN json_extract(scope_event.value,'$.ownerAccountId')=?
    ELSE json_extract(scope_event.value,'$.plannerId')=? END
 )
)`;
function cleanWorkflow(raw,prior) {
 return Object.fromEntries(Object.keys(E.workflows).map(group=>{
  const rows=unique(array(E.workflowRows(raw,group),50).map(r=>({
   id:txt(r.id,64)||bad(),label:txt(r.label,60)||bad(),color:select(r.color,E.tones),enabled:r.enabled===true,
   initial:r.initial===true,next:[...new Set(array(r.next,50).map(id=>txt(id,64)))]
  })));
  const ids=new Set(rows.map(r=>r.id));
  if(E.workflowRows(prior,group).some(r=>!ids.has(r.id))||rows.some(r=>r.next.some(id=>!ids.has(id))))
   bad("Disable an existing status to keep its history.");
  if(!rows.some(r=>r.enabled)||rows.filter(r=>r.initial).length>1||rows.some(r=>r.initial&&!r.enabled))
   bad("Keep an enabled status and at most one enabled default per workflow.");
  return [group,rows];
 }));
}
function cleanEvent(raw,old,admin,workflow,masters){
 const status=(group,value,from,fallback)=>{
  const current=from||E.statusDefault(workflow,group,fallback);
  return select(value,E.availableStatuses(workflow,group,current).map(r=>r.id),current);
 };
 const x=dict(raw),s=dict(x.staffing),c=dict(x.calc),b=dict(x.bookings);
 const extras=ys=>array(ys,120).map(y=>({itemId:key(y.itemId),qty:q(y.qty),hall:txt(y.hall,65),variant:txt(y.variant,60)})).filter(y=>y.qty);
 const newPackages=x.drinkPackages==null?null:Object.fromEntries(Object.entries(dict(x.drinkPackages)).map(([k,v])=>[
  select(k,["Breakfast + Lunch",...sessions]),{base:select(v.base,["No drinks","Soft Drink Package","Table Drink Package"]),alcohol:v.alcohol===true}
 ]));
 const cleanShifts=(rows,label,roles=[])=>array(rows,50).map(row=>{
   const shift={label:txt(row.label,65)||label,...(row.description?{description:txt(row.description,240)}:{}),count:q(row.count,1000),start:txt(row.start,5),end:txt(row.end,5),...(row.agencyId?{agencyId:optionalKey(row.agencyId)}:{})};
   const input=row.breakMinutes==null?{...shift,breakStart:txt(row.breakStart,5),breakEnd:txt(row.breakEnd,5)}:{...shift,breakMinutes:row.breakMinutes};
   const pause=M.actualShift(input).breakMinutes;
   const scheduled=row.breakMinutes!=null&&(row.breakStart||row.breakEnd)?{breakStart:txt(row.breakStart,5),breakEnd:txt(row.breakEnd,5)}:null;
   if(scheduled&&M.actualShift({...shift,...scheduled,breakMinutes:null}).breakMinutes!==pause)bad("Break timing must match break duration.");
   return {...shift,...(roles.length?{role:select(E.canonicalStaffRole(row.role),roles,roles[0])}:{}),breakMinutes:pause,...(scheduled||{})};
 });
 const countReview=Object.fromEntries(Object.keys(M.staffingRoles).flatMap(kind=>{
  const r=dict((s.countReview??old?.staffing?.countReview)?.[kind]);
  if(!r.source)return [];
  const source=select(r.source,["manual","sheet","formula"]);
  return [[kind,source==="formula"?{source,basis:txt(r.basis,700)||bad("Confirm this staffing suggestion.")}:{source}]];
 }));
 const plannerPay=cleanPlannerPay(s.plannerPay,old,optionalKey(x.plannerId),masters.people||[],admin);
 const event={id:key(x.id),ownerAccountId:old?.ownerAccountId||"",planId:key(x.planId),date:cleanDate(x.date),no:txt(x.no,48),manualNo:x.manualNo===true,title:txt(x.title,100),eventType:select(x.eventType??old?.eventType,["",...EVENT_TYPES],""),importRef:txt(x.importRef,90),
  venueId:key(x.venueId),...(x.brideName||old?.brideName?{brideName:txt(x.brideName??old?.brideName,90)}:{}),...(x.groomName||old?.groomName?{groomName:txt(x.groomName??old?.groomName,90)}:{}),plannerId:optionalKey(x.plannerId),dayContactId:optionalKey(x.dayContactId),dayName:txt(x.dayName,80),dayPhone:txt(x.dayPhone,35),
  arrivalTime:/^([01]\d|2[0-3]):[0-5]\d$/.test(x.arrivalTime||"")?x.arrivalTime:"",
  ...(x.bookingPackage||old?.bookingPackage?{bookingPackage:txt(x.bookingPackage??old?.bookingPackage,100)}:{}),
  ...(x.bookingRoom||old?.bookingRoom?{bookingRoom:txt(x.bookingRoom??old?.bookingRoom,100)}:{}),
  ...(x.roomBilling||old?.roomBilling?{roomBilling:select(x.roomBilling??old?.roomBilling,["Included","Charge separately"],"Included")}:{}),
  hall:txt(x.hall,65),sessions:unique(array(x.sessions,20).map(v=>({name:txt(v.name,48)||bad("Enter a session name."),pax:q(v.pax,100000),...splitPax(v),hall:txt(v.hall,65),pack:select(v.pack,E.PACKAGES,"No drinks"),...(/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v.sessionTime)?{sessionTime:v.sessionTime}:{}),...(normalizeSessionService(v,old?.sessions?.find(m=>M.norm(m.name)===M.norm(v.name)))||bad("Invalid meal service selection."))})),v=>M.norm(v.name)),
  ...(x.cclg||old?.cclg?{cclg:cleanOrder(x.cclg??old.cclg)}:{}),
  ...(x.linen||old?.linen?{linen:cleanOrder(x.linen??old.linen,"Linen")}:{}),
  ...(x.furniture||old?.furniture?{furniture:cleanOrder(x.furniture??old.furniture,"Furniture")}:{}),
  ...(x.ice||old?.ice?{ice:cleanOrder(x.ice??old.ice,"Ice")}:{}),
  extras:admin?extras(x.extras):(old?.extras||[]),ccgUnit:admin?extras(x.ccgUnit):(old?.ccgUnit||[]),
  ...(old?.blueDispatchOverrides?{blueDispatchOverrides:old.blueDispatchOverrides}:{}),
  ...(old?.bluePrintedQuantities?{bluePrintedQuantities:old.bluePrintedQuantities,bluePrintedAt:old.bluePrintedAt}:{}),
  // Session bar timings are server-managed through the revision-checked shared timing endpoint.
  ...(Array.isArray(old?.barSessionTimings)?{barSessionTimings:old.barSessionTimings}:{}),
  ...(old?.operationalTimingVersion===1?{operationalTimingVersion:1,operationalTimingSessions:old.operationalTimingSessions||[],customMealTimings:old.customMealTimings||[]}:{}),
  staffNote:txt(x.staffNote,240),staffing:{...(masters.mileage&&s.journeys!==undefined?{journeys:travelRows(s.journeys,masters.mileage,old?.staffing?.journeys)}:old?.staffing?.journeys?{journeys:old.staffing.journeys}:{}),...(plannerPay?{plannerPay}:{}),teamId:optionalKey(s.teamId),managerId:optionalKey(s.managerId),managerShift:select(s.managerShift,["Single","Double"]),
    managerAssignments:unique(array(s.managerAssignments??old?.staffing?.managerAssignments,20).map(a=>({managerId:optionalKey(a.managerId),managerShift:select(a.managerShift,["Single","Double"],"Single"),...(a.financeExtraId?{financeExtraId:txt(a.financeExtraId,64),financeExtraRevision:a.financeExtraRevision}:{})})).filter(a=>a.managerId),a=>a.managerId),
    roleAgencies:Object.fromEntries(Object.entries(dict(s.roleAgencies??old?.staffing?.roleAgencies)).filter(([k])=>E.STAFF.includes(E.canonicalStaffRole(k))).map(([k,v])=>[E.canonicalStaffRole(k),optionalKey(v)])),
    chefAssignments:array(s.chefAssignments??old?.staffing?.chefAssignments,50).map(a=>({agencyId:optionalKey(a.agencyId),name:txt(a.name,90),count:q(a.count,1000),shift:select(a.shift,["Single","Double"],"Single")})).filter(a=>a.count),
    status:status("staffing",s.status,old?.staffing?.status,"To plan"),
   counts:Object.fromEntries(E.staffRoles(s).map(k=>[k,q(E.staffCount(s,k),1000)])),assignments:Object.fromEntries(E.staffRoles(s).flatMap(k=>E.staffAssignment(s,k)?[[k,key(E.staffAssignment(s,k))]]:[])),countReview},
  ...((x.financeStaffShifts??old?.financeStaffShifts)?.length?{financeStaffShifts:array(x.financeStaffShifts??old?.financeStaffShifts,50).map(row=>{
   const extraId=txt(row.financeExtraId,36),revision=row.financeExtraRevision,role=E.canonicalStaffRole(row.role);
   if(!/^[a-f0-9-]{36}$/i.test(extraId)||!Number.isSafeInteger(revision)||revision<1||!["Floor waiter","Bar staff","Mixologist",...M.specialistRoles.filter(r=>r!=="Kitchen Porter")].includes(role))bad("Invalid finance staff link.");
   const shift=cleanShifts([row],role+" extra")[0];
   if(!shift.count||!shift.start||!shift.end)bad("Confirm extra staff shift timings.");
   return {...shift,role,financeExtraId:extraId,financeExtraRevision:revision,...(row.cancelled===true?{cancelled:true,cancellationReason:txt(row.cancellationReason,300)||bad("Enter cancellation reason.")}:{})};
  })}:{}),
  waiterShifts:cleanShifts(x.waiterShifts??old?.waiterShifts,"Floor-waiter shift"),
  barShifts:cleanShifts(x.barShifts??old?.barShifts,"Bar staff shift",["Bar staff","Mixologist"]),
  specialShifts:array(x.specialShifts??old?.specialShifts,50).filter(row=>M.specialistRoles.includes(row.role)).map(row=>({...cleanShifts([row],row.role+" shift")[0],role:row.role})),
  calc:Object.fromEntries(Object.entries(c).flatMap(([k,v])=>/^[a-zA-Z]{1,32}$/.test(k)&&["number","boolean","string"].includes(typeof v)?[[k,typeof v==="string"?txt(v,32):typeof v==="number"?dec(v):v]]:[]).slice(0,40)),
  bookings:Object.fromEntries(E.BOOKING_TYPES.map(k=>[k,{status:(!b[k]?.userSet&&b[k]?.status==="Not required")?"Not required":status("booking",b[k]?.status,old?.bookings?.[k]?.userSet?old.bookings[k].status:M.bookingDefault(masters,x,k),"Not required"),supplier:txt(b[k]?.supplier,160),userSet:b[k]?.userSet===true,...(k==="Ice"?{unitQty:q(b[k]?.unitQty,100000)}:{}),...(k==="Linen"?{supplierOverridden:b[k]?.supplierOverridden===false?false:b[k]?.supplierOverridden===true?true:!!(old?.bookings?.Linen?.supplier&&old?.bookings?.Linen?.supplier!==old?.bookings?.CCG?.supplier)}:{})}])),
  ...(old?.approvedDrinksPackages?{approvedDrinksPackages:old.approvedDrinksPackages}:{}),
  ...(Array.isArray(old?.appliedGuestExtras)?{appliedGuestExtras:old.appliedGuestExtras}:{}),
  ...(Array.isArray(old?.appliedDrinksExtras)?{appliedDrinksExtras:old.appliedDrinksExtras}:{}),
  ...(old?.clientPortalSettings?{clientPortalSettings:old.clientPortalSettings}:{}),
  drinkPackages:old?.approvedDrinksPackages?old.drinkPackages:admin?newPackages:old?.drinkPackages||null,
  drinkOrder:admin?status("order",x.drinkOrder,old?.drinkOrder,"To order"):old?.drinkOrder||"To order",drinkSupplier:admin?txt(x.drinkSupplier,160):old?.drinkSupplier||"",
  dispatch:admin?select(x.dispatch,dispatchStates):old?.dispatch||"To prepare",readyRevision:admin?q(x.readyRevision):old?.readyRevision||0,
  readyStamp:admin?txt(x.readyStamp,64):old?.readyStamp||"",printFingerprint:admin?txt(x.printFingerprint,64):old?.printFingerprint||""
 };
 // Ratio overrides are event-level settings, not edits to the Admin matrix.
 const ratioInput={...old?.calc,...c},ratios=M.cleanStaffRatios(ratioInput,masters.staffMatrix,old?.calc||{});
 for(const session of ["Breakfast","Lunch","Reception","Dinner"])for(const basis of ["guests","tables"]){
  const k=M.staffRatioKey(session,basis);delete event.calc[k];
 }
 Object.assign(event.calc,ratios);
 const overrides=c.counterInputs===undefined?old?.calc?.counterInputs:c.counterInputs;
 if(overrides){
  const inputs=[];
  for(const meal of event.sessions){
   const entry=overrides[meal.name];if(!entry)continue;
   const previous=old?.sessions?.find(s=>s.name===meal.name);
   if(meal.style&&!counterServiceKind(meal.style,meal.courseSelection)||previous?.style&&counterServiceKind(previous.style,previous.courseSelection)!==counterServiceKind(meal.style,meal.courseSelection))continue;
   const clean={};
   for(const k of ["count","team"]){
    if(entry[k]==null||entry[k]===""||k==="count"&&previous?.counters!==meal.counters&&meal.counters!==undefined)continue;
    if(!Number.isSafeInteger(entry[k])||entry[k]<1||entry[k]>(k==="team"?100:1000))throw Error("Invalid counter staffing input");
    clean[k]=entry[k];
   }
   if(Object.keys(clean).length)inputs.push([meal.name,clean]);
  }
  if(inputs.length)event.calc.counterInputs=Object.fromEntries(inputs);
 }
 const linen=event.bookings.Linen,cc=event.bookings.CCG;
 if(!linen.supplierOverridden&&linen.status!=="Not required")linen.supplier=cc.supplier||"";
 for(const [kind,review] of Object.entries(countReview)){
  if(review.source!=="formula")continue;
  const role=M.staffingRoles[kind],previous=old?.staffing?.countReview?.[kind];
  if(previous?.source==="formula"&&previous.basis===review.basis&&E.staffCount(old.staffing,role)===E.staffCount(event.staffing,role))continue;
  const sheet=masters.staffingSheets?.get(event.id);
  const basisEvent=sheet||event.sessions.some(s=>counterServiceKind(s.style,s.courseSelection))?{...event,floorBasis:floorSessionBasis(event,sheet||{})}:event;
  const suggestion=M.staffingSuggestions(masters,basisEvent)[kind];
  if(suggestion.basis!==review.basis||suggestion.count!==E.staffCount(event.staffing,role))bad("The staffing suggestion has changed. Review the current number and confirm it again.");
 }
 return event;
}
import {reviewedDelivery,cclgDeliveryKey} from "./public/cclg-supplier-quote.mjs";
import {catalogueMasters} from "./review22-supplier-catalogue.mjs";
import {mappedProductOptions,validateMappedDelivery,validateThaliMealProduct} from "./cclg-product-links.mjs";
const cclgAliases={SG11:"Trays",SG19:"Tea / coffee flasks",SG20:"Hot water urn"};
function cclgRouteOptions(masters,locations){
 return Object.fromEntries(Object.entries(cclgItems).map(([id,[category,name]])=>{
  const key=warehouseRef(cclgAliases[id]||name);
  const matches=Object.entries(masters.ingredients).filter(([,p])=>warehouseRef(p.item)===key);
  const linked=mappedProductOptions(masters.ingredients,locations)[id];
  if(linked)return [id,[...new Set(linked.flatMap(p=>p.locations))]];
  const routes=matches.length===1?locations[matches[0][0]]||[]:[];
  return [id,routes.map(x=>warehouseSource(x.source)?unitRoute:x.name)];
 }));
}
function updateCCLGRouting(event,old,masters,locations,key="cclg",kind=({cclg:"CCLG",linen:"Linen",furniture:"Furniture",ice:"Ice"})[key]){
 const order=event[key],prev=old?.[key];
 if(!order)return;
 if(order.logistics?.floorArrival&&JSON.stringify(order)!==JSON.stringify(prev)){
  const issue=deliveryProblem(event,order.logistics,true);
  if(issue)bad(issue);
 }
 if(kind==="CCLG")assertFinalCCLGServiceChoices(order,prev,event.sessions||[],old?.sessions||[]);
 if(order.finalised&&JSON.stringify(order)!==JSON.stringify(prev)){
  const venue=masters.venues?.find(v=>v.id===event.venueId);
  const conflicts=unavailableVenueRoutes(event,order,venue,E.hallVenue,masters.cclgRules||{});
  if(conflicts.length)bad("Venue availability marked N: "+conflicts.join(", ")+". Review the order route.");
 }
 const options=cclgRouteOptions(masters,locations);
 const service=({linen:"LINEN",furniture:"FURNITURE",ice:"ICE"})[key]||"CCLG";
 const suppliers=(masters.suppliers||[]).filter(v=>{const types=v.routing??v.types??[v.type];return types.includes(service)||service==="LINEN"&&types.includes("CCLG");}).map(v=>v.name);
 const permittedRoute=source=>source===unitRoute||suppliers.includes(source);
 if(order.defaultSupplier&&!suppliers.includes(order.defaultSupplier)&&order.defaultSupplier!==prev?.defaultSupplier)bad("Choose a registered supplier for this PO type.");
 const findLine=(source,d)=>d.financeExtraId?source?.customLines?.find(x=>x.extraId===d.financeExtraId):d.lineKey?source?.extraLines?.find(x=>x.key===d.lineKey&&x.baseId===d.id):source?.lines?.[d.id];
 const allLines=[
  ...Object.entries(order.lines).map(([id,line])=>({id,line,prior:prev?.lines?.[id]})),
  ...(order.extraLines||[]).filter(x=>x.baseId).map(x=>({id:x.baseId,line:x,prior:prev?.extraLines?.find(p=>p.key===x.key&&p.baseId===x.baseId)}))
 ];
 for(const {id,line,prior} of allLines){
  if(line.autoRoute!==false||!line.source||(prior?.source===line.source&&prior?.sku===line.sku))continue;
  // Furniture POs use the supplier directory as well as product-level availability.
  // Newly registered and legacy suppliers may not yet have a product location mapping.
  // Other PO types retain strict per-product availability validation.
  const furnitureSuppliers=(masters.suppliers||[])
   .filter(v=>v.name&&v.type!=="Warehouse")
   .map(v=>v.name);
  const linked=mappedProductOptions(masters.ingredients,locations)[id]?.find(p=>p.id===String(line.sku));
  const valid=linked?.requiresAvailability?linked.locations:key==="furniture"?
   [...new Set([unitRoute,...furnitureSuppliers,...(options[id]||[])])]:
   cclgItems[id][0]==="Glass Ware"?
    (locations[line.sku]||[]).map(x=>warehouseSource(x.source)?unitRoute:x.name):
   cclgItems[id][0]==="Ice"?
    [unitRoute,...(masters.suppliers||[]).filter(v=>v.type==="ICE"||v.routing?.includes("ICE")).map(v=>v.name)]:
    options[id];
  if(!permittedRoute(line.source)&&!cclgRouteAvailable(valid,line.source)&&line.source!==venueRoute)bad("Product unavailable at "+line.source+" for "+cclgItems[id][1]+". Update Products availability first.");
 }
 if((order.customLines?.length||prev?.customLines?.length)&&(hasSplitRoutes(order)||hasSplitRoutes(prev)))bad("Custom extras with split routes require separate review.");
 const replacing=JSON.stringify(order.deliveries)!==JSON.stringify(prev?.deliveries||[])||!!order.finalised!==!!prev?.finalised;
 if(order.finalised&&(replacing||
  JSON.stringify(order.lines)!==JSON.stringify(prev?.lines)||
  JSON.stringify(order.extraLines)!==JSON.stringify(prev?.extraLines))){
  const mapped=mappedProductOptions(masters.ingredients,locations);
  for(const d of order.deliveries){
   if(d.financeExtraId)continue;
   const line=findLine(order,d);
   if(d.supplierOffer){
    if(key!=="cclg"||hasSplitRoutes(order))bad("Review supplier packs on an unsplit CCLG PO.");
    const previous=prev?.deliveries?.find(x=>cclgDeliveryKey(x)===cclgDeliveryKey(d));
    if(prev?.finalised&&JSON.stringify(previous)!==JSON.stringify(d))bad("Saved supplier offer requires a controlled amendment.");
    if(!prev?.finalised){
     const catalogue={masters:catalogueMasters(masters.productRows),suppliers:masters.vendorRows.map(v=>({id:String(v.id),name:String(v.vendor_name||"").trim()})),offers:masters.reviewedCCLGOffers||[]};
     const expected=reviewedDelivery(d,line,catalogue,event.date,d.supplierOffer);
     if(expected.pack!==d.pack||expected.order!==d.order||JSON.stringify(expected.supplierOffer)!==JSON.stringify(d.supplierOffer))bad("Review the current supplier pack and minimum order.");
    }
   }
   const problem=validateMappedDelivery(d,line,mapped,{reviewedPack:!!d.supplierOffer,allowUnlistedRoute:permittedRoute(d.source)});
   if(problem)bad(problem);
   const thaliProblem=validateThaliMealProduct(event,order,d,line,mapped,masters.cclgRules||{});
   if(thaliProblem)bad(thaliProblem);
  }
 }
 if(prev?.finalised&&(prev.deliveries||[]).some(d=>d.supplierOffer&&!order.deliveries.some(x=>JSON.stringify(x)===JSON.stringify(d))))bad("Saved supplier offer requires a controlled amendment.");
 const split=hasSplitRoutes(order),priorSplit=hasSplitRoutes(prev);
 if(priorSplit&&JSON.stringify(cleanOrder(prev,key==="cclg"?"CCLG":key==="linen"?"Linen":key==="furniture"?"Furniture":"Ice"))!==JSON.stringify(order))bad("SAVED_SPLIT_ORDER_REVIEW_REQUIRED");
 if(split&&!priorSplit){
  const ctx=masters.splitContext,base=ctx?.events.get(event.id);
  if(key!=="cclg"||!base||ctx.linked.has(event.id)||prev?.finalised||!order.finalised||["Prepared","Printed","Needs review","Needs reprint"].includes(base.dispatch)||JSON.stringify([base.venueId,base.date,base.hall,base.sessions,base.bookings])!==JSON.stringify([event.venueId,event.date,event.hall,event.sessions,event.bookings]))bad("HALL_ROUTE_RELEASE_NOT_READY");
  const venue=ctx.venues.find(v=>v.id===event.venueId);
  const errors=reconcileNewSplitCCLG(event,order,venue,{rules:ctx.rules,routingRules:ctx.routingRules,ingredients:masters.ingredients});
  if(errors.length)bad(errors[0]);
  ctx.validated.add(event.id);
 }
 if(replacing&&order.deliveries.some(d=>savedHallRoute(findLine(order,d),d.hall)!==d.source||d.source===venueRoute))bad("Review the CCLG delivery routes before saving.");
 const oldRoutes=prev?.deliveries?.length?prev.deliveries:order.deliveries.flatMap(d=>{
  const source=findLine(prev,d)?.source;return source?[{...d,source}]:[];
 });
 const venueSupplied=oldRoutes.filter(d=>findLine(order,d)?.source===venueRoute).map(d=>({...d,source:venueRoute}));
 const changes=replacing?routingChanges(oldRoutes,[...order.deliveries,...venueSupplied]):[];
 order.routingUpdates=changes.length?changes:prev?.routingUpdates||[];
 if(changes.length&&["Printed","Prepared"].includes(event.dispatch))event.dispatch=event.dispatch==="Printed"?"Needs reprint":"Needs review";
}
// Directory diagnostics preserve identifiers; never infer or recreate a missing agency.
export function staffingDirectoryDiagnostics(data){
 const teams=Array.isArray(data.teams)?data.teams:[],staff=Array.isArray(data.staffRecords)?data.staffRecords:[],events=data.events||[];
 const ids=new Set(teams.map(t=>t.id)),managerIds=new Set([...staff.map(s=>s.id),...teams.flatMap(t=>(t.managerProfiles||[]).map(m=>m.id))]);
 const unresolved=new Map(),managerRefs=new Map();
 const add=(map,id,source)=>{if(!id)return;if(!map.has(id))map.set(id,new Set());map.get(id).add(source);};
 const check=(id,source)=>{if(id&&!ids.has(id))add(unresolved,id,source);};
 const checkManager=(id,source)=>{if(id&&!managerIds.has(id))add(managerRefs,id,source);};
 for(const e of events){
  const label=e.no||e.id,s=e.staffing||{};
  check(s.teamId,label);checkManager(s.managerId,label);
  for(const id of Object.values(s.roleAgencies||{}))check(id,label);
  for(const chef of s.chefAssignments||[])check(chef.agencyId,label);
  for(const m of s.managerAssignments||[])checkManager(m.managerId,label);
  for(const shift of [...(e.waiterShifts||[]),...(e.barShifts||[]),...(e.specialShifts||[])])check(shift.agencyId,label);
 }
 const legacy=staff.filter(s=>s.agencyId||s.agency).map(s=>{
  check(s.agencyId,"Staffing directory");
  const matches=s.agency?teams.filter(t=>M.norm(t.name)===M.norm(s.agency)):[];
  const mapped=s.agencyId?teams.find(t=>t.id===s.agencyId):matches.length===1?matches[0]:null;
  return {id:s.id,name:s.name,role:s.role,agency:s.agency||"",agencyId:s.agencyId||"",mappedAgency:mapped?.name||"",resolved:!!mapped};
 });
 const format=map=>[...map].map(([id,refs])=>({id,references:refs.size,examples:[...refs].slice(0,5)}));
 return {agencyCount:teams.length,staffCount:staff.length,legacy,missingAgencies:format(unresolved),missingManagers:format(managerRefs),duplicates:duplicateStaffPairs(data)};
}
function preserveStaffingDirectory(prior,incoming,explicit){
 // Ordinary workbook saves cannot modify agency masters. Only a dedicated
 // staffing-directory edit can change them, and existing agency IDs survive.
 if(!explicit)return {teams:prior.teams||[],staffRecords:prior.staffRecords||[]};
 if(!Array.isArray(incoming.teams)||!Array.isArray(incoming.staffRecords))bad("Staffing directory is incomplete. Reload before saving.");
 const ids=new Set(incoming.teams.map(t=>t.id));
 if((prior.teams||[]).some(t=>!ids.has(t.id)))bad("Existing agency IDs must be retained. Do not overwrite or delete the agency directory.");
 const personIds=new Set(incoming.staffRecords.map(p=>p.id));
 if((prior.staffRecords||[]).some(p=>!personIds.has(p.id)))bad("Deactivate existing staff instead of deleting them.");
 for(const old of prior.teams||[]){
  const current=incoming.teams.find(t=>t.id===old.id);
  const managerIds=new Set((current?.managerProfiles||[]).map(p=>p.id));
  if((old.managerProfiles||[]).some(p=>!managerIds.has(p.id)))bad("Deactivate existing agency managers instead of deleting them.");
 }
 const old=staffingDirectoryDiagnostics(prior),next=staffingDirectoryDiagnostics({...prior,teams:incoming.teams,staffRecords:incoming.staffRecords});
 const previous=new Set(old.missingManagers.map(m=>m.id));
 if(next.missingManagers.some(m=>!previous.has(m.id)))bad("Reassign existing Event Manager allocations before removing a manager.");
 return {teams:incoming.teams,staffRecords:incoming.staffRecords};
}

async function validateChangedFinanceStaff(db,event,old,masters){
 const managerRows=(event.staffing?.managerAssignments||[]).filter(r=>r.financeExtraId),oldManagers=(old?.staffing?.managerAssignments||[]).filter(r=>r.financeExtraId);
 if(JSON.stringify(managerRows)!==JSON.stringify(oldManagers)){
  const demand=await readOperationalExtras(db,event.id),totals=new Map(),profiles=[...(masters.staffRecords||[]).filter(r=>r.role==="Event Manager"),...(masters.teams||[]).flatMap(t=>t.managerProfiles||[])];
  if(oldManagers.some(r=>!managerRows.some(x=>x.financeExtraId===r.financeExtraId&&x.managerId===r.managerId)))bad("Existing Finance manager allocation requires cancellation review.");
  for(const r of managerRows){const x=demand.find(x=>x.extraId===r.financeExtraId&&x.key==="staff:Event Manager"&&x.status==="Confirmed"&&x.revision===r.financeExtraRevision);if(!x||!profiles.some(p=>p.id===r.managerId)||r.managerId===event.staffing.managerId)bad("Review approved Finance manager allocation and named profile.");const n=(totals.get(x.extraId)||0)+1;if(n>x.quantity)bad("Finance manager quantity exceeds approved extra.");totals.set(x.extraId,n);}
 }
 const rows=event.financeStaffShifts||[],prior=old?.financeStaffShifts||[];
 if(JSON.stringify(rows)===JSON.stringify(prior))return;
 if(new Set(rows.map(r=>r.financeExtraId)).size!==rows.length)bad("Duplicate finance staff allocation.");
 if(prior.some(r=>!rows.some(x=>x.financeExtraId===r.financeExtraId)))bad("Use controlled cancellation review for existing finance staff.");
 const demand=await readOperationalExtras(db,event.id);
 for(const row of rows){
  const previous=prior.find(x=>x.financeExtraId===row.financeExtraId);
  if(JSON.stringify(row)===JSON.stringify(previous))continue;
  const extra=demand.find(x=>x.extraId===row.financeExtraId&&x.target==="Staffing");
  if(row.cancelled){if(!previous||extra||!row.cancellationReason||JSON.stringify({...row,cancelled:undefined,cancellationReason:undefined})!==JSON.stringify({...previous,cancelled:undefined,cancellationReason:undefined}))bad("Cancellation requires a withdrawn Finance extra and the original saved allocation.");continue;}
  if(extra?.status!=="Confirmed")bad("Client approval required before allocating Finance extras.");
  if(!extra||extra.revision!==row.financeExtraRevision||extra.key!=="staff:"+row.role||extra.quantity!==row.count)bad("Finance staff requirement changed. Review the current extra.");
  if(row.agencyId&&!((masters.teams||[]).some(t=>t.id===row.agencyId&&t.roles?.some(r=>M.roleFits(row.role,r)))))bad("Choose an agency eligible for the extra staff role.");
 }
}
async function validateChangedFinanceCustomOrders(db,event,old,masters){
 for(const [key,kind,booking] of [["cclg","CCLG","CCG"],["linen","Linen","Linen"],["furniture","Furniture","Furniture"],["ice","Ice","Ice"]]){
  const order=event[key],prior=old?.[key],rows=order?.customLines||[],previous=prior?.customLines||[];
  if(!rows.length&&!previous.length)continue;
  const changed=JSON.stringify(rows)!==JSON.stringify(previous)||!!order?.finalised!==!!prior?.finalised||JSON.stringify(order?.deliveries?.filter(x=>x.financeExtraId)||[])!==JSON.stringify(prior?.deliveries?.filter(x=>x.financeExtraId)||[]);
  if(!changed)continue;
  if(prior?.finalised||["Order sent","Confirmed"].includes(old?.bookings?.[booking]?.status))bad("Saved or issued PO requires a controlled amendment.");
  if(!rows.length)continue;
  const demand=await readOperationalExtras(db,event.id);
  for(const row of rows){
   const linked=demand.find(x=>x.extraId===row.extraId&&x.target===kind&&x.custom&&x.category===row.category);
   if(!linked||linked.revision!==row.extraRevision||linked.name!==row.name)bad("Finance extra changed. Review the latest item.");
   if(order.finalised&&linked.status!=="Confirmed")bad("Client approval required before finalising a custom extra.");
   if(!(masters.suppliers||[]).some(v=>v.name===row.source&&v.type!=="Warehouse"))bad("Choose a registered external supplier.");
  }
 }
}
function cleanProfileActive(v){if(typeof v!=="boolean")bad("Invalid profile status.");return v;}
function cleanProfileArchive(r){if(r.archived===undefined)return {};if(typeof r.archived!=="boolean"||r.archived&&r.active!==false)bad("Archived profiles must be inactive.");return {archived:r.archived};}
function cleanCommunicationProfile(r){const p=contactCommunication(r.communicationMode,r.whatsappOptIn);return {...(r.communicationMode!==undefined?{communicationMode:p.mode}:{}),...(r.whatsappOptIn!==undefined?{whatsappOptIn:p.whatsappOptIn}:{})};}
function cleanStaffWhatsApp(v){const number=normalizeWhatsApp(v);if(number===null)bad("Enter a valid WhatsApp number, including international country code where needed.");return number;}
function cleanStaffDirectory(x,prior){
 const staffRecords=unique(array(x.staffRecords??prior.staffRecords,500).map(r=>({id:key(r.id),name:txt(r.name,90)||bad(),agency:txt(r.agency,90),role:select(E.canonicalStaffRole(r.role),[...M.VALID_ROLES,"Planner","Driver"]),...cleanDriverProfileFields(r),...cleanCommunicationProfile(r),...(r.active!==undefined?{active:cleanProfileActive(r.active)}:{}),...cleanProfileArchive(r),...(r.role==="Planner"?{plannerContactId:optionalKey(r.plannerContactId)}:{}),phone:txt(r.phone,35),...(r.whatsapp!==undefined?{whatsapp:cleanStaffWhatsApp(r.whatsapp)}:{}),...(r.email?{email:normalizeEmailList(txt(r.email,254))?.includes(",")?bad("Enter one staff email address."):normalizeEmailList(r.email)||bad("Enter a valid staff email address.")}:{}),rate:dec(r.rate,10000),agencyId:optionalKey(r.agencyId),singleShiftRate:dec(r.singleShiftRate,10000),doubleShiftRate:dec(r.doubleShiftRate,10000)})));
 const teams=unique(array(x.teams??prior.teams,250).map(r=>({id:key(r.id),name:txt(r.name,90)||bad(),...cleanCommunicationProfile(r),...(r.active!==undefined?{active:cleanProfileActive(r.active)}:{}),...cleanProfileArchive(r),...(r.whatsapp!==undefined?{whatsapp:cleanStaffWhatsApp(r.whatsapp)}:{}),mailGroup:r.mailGroup?(normalizeEmailList(r.mailGroup)||bad("Enter valid email addresses for the staffing agency.")):"",managers:array(r.managers,100).map(key),
  managerProfiles:unique(array(r.managerProfiles,60).map(m=>({id:key(m.id),name:txt(m.name,90)||bad("Enter an Event Manager name."),...cleanCommunicationProfile(m),...(m.whatsapp!==undefined?{whatsapp:cleanStaffWhatsApp(m.whatsapp)}:{}),...(m.active!==undefined?{active:cleanProfileActive(m.active)}:{}),...cleanProfileArchive(m),singleShiftRate:dec(m.singleShiftRate,100000),doubleShiftRate:dec(m.doubleShiftRate,100000)})),m=>m.id),
  ...(r.travelMethod!==undefined?{travelMethod:["pending","full","excess","none"].includes(r.travelMethod)?r.travelMethod:bad("Invalid travel pay method.")}:{}),
  ...(r.travelThreshold!==undefined?{travelThreshold:r.travelThreshold===null||Number.isFinite(r.travelThreshold)&&r.travelThreshold>=0&&r.travelThreshold<=2000?r.travelThreshold:bad("Invalid mileage threshold.")}:{}),
  ...(r.vehicleSeats!==undefined?{vehicleSeats:Number.isInteger(r.vehicleSeats)&&r.vehicleSeats>0&&r.vehicleSeats<=100?r.vehicleSeats:bad("Invalid vehicle capacity.")}:{}),
  ...(r.vehiclePence!==undefined?{vehiclePence:r.vehiclePence===null||Number.isSafeInteger(r.vehiclePence)&&r.vehiclePence>=0&&r.vehiclePence<=10000000?r.vehiclePence:bad("Invalid vehicle fare.")}:{}),
  hourlyRate:dec(r.hourlyRate,10000),porterSingleShiftRate:dec(r.porterSingleShiftRate,100000),porterDoubleShiftRate:dec(r.porterDoubleShiftRate,100000),chefSingleShiftRate:dec(r.chefSingleShiftRate,100000),chefDoubleShiftRate:dec(r.chefDoubleShiftRate,100000),
  roles:[...new Set(array(r.roles,20).map(x=>select(E.canonicalStaffRole(x),M.ROLES)))]})));
 // History is server-owned: ordinary directory and workbook saves cannot replace it.
 const retain=(kind,p,old)=>{
  for(const k of ["whatsapp","communicationMode","whatsappOptIn","archived"])if(!Object.hasOwn(p,k)&&old&&Object.hasOwn(old,k))p={...p,[k]:old[k]};
  if(!old?.rateHistory?.length)return p;
  if(JSON.stringify(staffRateFields(kind,p))!==JSON.stringify(staffRateFields(kind,old)))bad("Use effective-date rate history to change existing rates.");
  return {...p,rateHistory:old.rateHistory};
 };
 return {staffRecords:staffRecords.map(p=>retain("staff",p,(prior.staffRecords||[]).find(x=>x.id===p.id))),teams:teams.map(t=>{
  const old=(prior.teams||[]).find(x=>x.id===t.id);
  for(const field of ["vehicleSeats","vehiclePence","travelThreshold","travelMethod"])if(old&&Object.hasOwn(old,field)&&!Object.hasOwn(t,field))t[field]=old[field];
  return {...retain("agency",t,old),managerProfiles:t.managerProfiles.map(m=>retain("manager",m,(old?.managerProfiles||[]).find(x=>x.id===m.id)))};
 })};
}
function cleanVenueItemExceptions(raw){
 const allowed=["Provided","Not provided","Limited"];
 return Object.fromEntries(Object.entries(dict(raw)).map(([id,status])=>{
  if(!Object.hasOwn(cclgItems,id)||!allowed.includes(status))bad("Invalid venue item availability exception.");
  return [id,status];
 }));
}
function cleanVenueProfile(r,fields,previous={}){
 const suppliedCode=String(r.shortCode??previous.shortCode??'').trim().toUpperCase();
 const shortCode=suppliedCode===previous.shortCode&&suppliedCode.length===3?'':suppliedCode;
 if(shortCode&&!/^[A-Z]{4}$/.test(shortCode))bad("Enter four letters for the venue code.");
 const travel={};
 const wasteManagement=r.wasteManagement??previous.wasteManagement??"";
 if(!["","By venue","To arrange"].includes(wasteManagement))bad("Choose By venue or To arrange for waste management.");
 const area=r.transportArea??previous.transportArea;
 if(area){if(!["local","outside"].includes(area))bad("Check staff transport area.");travel.transportArea=area;}
 for(const [k,max] of [["standingCapacity",10000],["sittingCapacity",10000],["travelMiles",2000],["travelMinutes",1440]]){
  const v=r[k]??previous[k];if(v==null||v==="")continue;
  if(k.endsWith("Capacity")&&(!Number.isSafeInteger(v)||v<1||v>max))bad("Check standing and seated capacities (1–10,000).");
  if(!Number.isFinite(v)||v<0||v>max||k==="travelMinutes"&&!Number.isInteger(v))bad("Check one-way distance and minutes.");
  travel[k]=v;
 }
 return {...travel,...(wasteManagement?{wasteManagement}:{}),...(shortCode?{shortCode}:{}),
  ...(Object.hasOwn(r,"address")||Object.hasOwn(previous,"address")?{address:txt(r.address??previous.address,350)}:{}),
  ...(r.contactDetails!==undefined||previous.contactDetails!==undefined?{contactDetails:Object.fromEntries(Object.entries(dict(r.contactDetails??previous.contactDetails)).map(([k,v])=>venueContactField(k)?[k,txt(v,350)]:bad("Invalid venue contact field.")))}:{}),
  ...(previous?.name?{name:previous.name}:{}),
  ...(Array.isArray(previous?.previousNames)?{previousNames:previous.previousNames}:{}),
  ...(r.itemExceptions!==undefined||previous?.itemExceptions!==undefined?{itemExceptions:cleanVenueItemExceptions(r.itemExceptions??previous?.itemExceptions)}:{}),
  hire:select(r.hire,E.HIRE),band:select(r.band,["","Regular","Premium"]),halls:array(r.halls,30).map(s=>txt(s,65)).filter(Boolean),
  hallProfiles:unique(array(r.hallProfiles,30).map(h=>({name:txt(h.name,65)||bad(),hire:select(h.hire,E.HIRE),band:select(h.band,["","Regular","Premium"]),facilities:Object.fromEntries(fields.filter(f=>Object.hasOwn(h.facilities||{},f)).map(f=>[f,{status:select(h.facilities[f].status,E.FACILITY_STATES,"Unknown"),...(h.facilities[f].amount!==undefined?{amount:h.facilities[f].amount===""||h.facilities[f].amount==null?"":q(h.facilities[f].amount)}:{})}]))})),h=>M.norm(h.name)),
  facilities:Object.fromEntries(fields.flatMap(f=>r.facilities&&Object.hasOwn(r.facilities,f)?[[f,{status:select(r.facilities[f].status,E.FACILITY_STATES),amount:r.facilities[f].amount===""||r.facilities[f].amount==null?"":q(r.facilities[f].amount)}]]:[]))
 };}
function cleanState(raw,prior,masters,admin){
 const x=dict(raw),before=new Map(prior.events.map(v=>[v.id,v]));
 const plans=admin?unique(array(x.plans,270).map(p=>{
  const start=cleanDate(p.start),end=cleanDate(p.end),mode=select(p.mode,["Auto","Mon–Sun","Mon–Mon","Wed–Tue","Fri–next Mon","Custom dates"]);
  if(!E.periodLength(start,end)||E.periodLength(start,end)>60)bad("A planning period must be 1–60 days.");
  return {id:key(p.id),mode,start,end,...(p.fixed===true?{fixed:true}:{})};
 })):prior.plans;
 if(!plans.length)bad("Keep at least one planning period.");
 const previous=prior.temporaryVenues||[];
 const submittedVenues=admin?unique(array(x.temporaryVenues??previous,1300).map(v=>({
  id:key(v.id),name:txt(v.name,150)||bad("Enter a venue name."),halls:array(v.halls,30).map(s=>txt(s,65)),
  hire:select(v.hire,E.HIRE,""),temporary:true,facilities:{}
 }))):previous;
 const temporaryVenues=retainRegisteredVenues(submittedVenues,previous,[...prior.events,...array(x.events,1300)]);
 if(temporaryVenues.length>1300||temporaryVenues.some(v=>!v.id.startsWith("temp-")||masters.venues.some(m=>m.id===v.id)))bad("Invalid registered or one-time venue.");
 const allVenues=[...masters.venues,...temporaryVenues];
 const planIds=new Set(plans.map(p=>p.id)),venueIds=new Set(allVenues.map(v=>v.id));
 const workflow=cleanWorkflow(admin?(x.workflow??prior.workflow):prior.workflow,prior.workflow);
 const staffMatrix=admin?M.cleanStaffMatrix(x.staffMatrix??prior.staffMatrix):M.cleanStaffMatrix(prior.staffMatrix);
 const mileage=prior.travelRates||{};
 const statusMasters={...masters,mileage,locations:poLocations(masters.productRows||[],masters.vendorRows||[],prior.warehouseMatches),fields:prior.fields,workflow,staffMatrix,venues:allVenues.map(v=>({...v,...prior.venueProfiles?.[v.id]}))};
 const events=unique(array(x.events,1300).map(y=>{
  const old=before.get(y.id),ev=cleanEvent(y,old,admin,workflow,statusMasters);
  if(!planIds.has(ev.planId)||!venueIds.has(ev.venueId)&&old?.venueId!==ev.venueId)bad("Choose an existing plan and venue.");
  if(!venueAssignmentAllowed(prior,ev.venueId,old,ev.date))bad("VENUE_ARCHIVED");
  for(const key of ["cclg","linen","furniture","ice"]){
   if(!admin){if(old?.[key])ev[key]=old[key];else delete ev[key];}
   else if(y[key])updateCCLGRouting(ev,old,{...masters,venues:statusMasters.venues,cclgRules:prior.cclgRules},statusMasters.locations,key);
  }
  if(!admin&&old&&old.planId!==ev.planId)bad("Only the Operations Manager can move an existing event.");
  return ev;
 }));
 if(!admin&&!masters.allowEventDelete&&prior.events.some(e=>!events.some(n=>n.id===e.id)))bad("Only the Operations Manager can remove an event.");
 unique(events.filter(e=>e.manualNo&&e.no),e=>e.date+"|"+e.no.toLowerCase());
 const fields=admin?[...new Set([...baseFields,...array(x.fields,55).map(s=>txt(s,48)).filter(s=>s&&!["__proto__","prototype","constructor"].includes(s)),...Object.keys(prior.venueFieldArchive||{})])]:prior.fields;
 const profiles=admin?Object.fromEntries(Object.entries(dict(x.venueProfiles)).filter(([k])=>venueIds.has(k)).map(([k,r])=>[k,cleanVenueProfile(r,fields,prior.venueProfiles?.[k])])):prior.venueProfiles;
 const stock=admin?Object.fromEntries(Object.entries(dict(x.stock)).filter(([k])=>planIds.has(k)).map(([k,v])=>[k,Object.fromEntries(Object.entries(dict(v)).slice(0,1800).map(([i,n])=>[/^[\w:.-]{1,140}$/.test(i)&&i!=="__proto__"?i:bad(),q(n)]))])):prior.stock;
 const {staffRecords,teams}=admin?cleanStaffDirectory(x,prior):prior;
 const suppliers=admin?unique(array(x.suppliers,500).map(r=>{const types=[...new Set(array(r.types, M.TYPES.length).map(v=>select(v,M.TYPES)))];const type=select(r.type,M.TYPES,types[0]||M.TYPES[0]);return {id:key(r.id),name:txt(r.name,150)||bad(),type,types:types.length?types:[type]};})):prior.suppliers;
 M.autoNumbers({events,venues:allVenues});
 const knownRefs=new Set(WAREHOUSE_ADDITIONS.map(x=>warehouseRef(x.item)));
 const warehouseMatches=admin?Object.fromEntries(Object.entries(dict(x.warehouseMatches??prior.warehouseMatches)).map(([ref,id])=>{
  if(!knownRefs.has(ref)||!Object.hasOwn(masters.ingredients,id))bad("Match a warehouse reference to an existing ingredient ID.");
  return [ref,String(id)];
 })):prior.warehouseMatches||{};
 const gridRaw=dict(x.gridDefaults??prior.gridDefaults);
 const gridDefaults=admin?{width:select(gridRaw.width,["Fit","Standard","Wide"],"Standard"),spacing:select(gridRaw.spacing,["Compact","Standard","Roomy"],"Standard")}:prior.gridDefaults;

 return {travelRates:mileage,venueArchive:prior.venueArchive||{},venueFieldArchive:prior.venueFieldArchive||{},cclgRules:admin?cleanCCLGRules(x.cclgRules??prior.cclgRules):prior.cclgRules||{},workflow,temporaryVenues:retainRegisteredVenues(temporaryVenues,previous,events),plans,events,fields,stock,venueProfiles:profiles,staffRecords,teams,suppliers,warehouseMatches,gridDefaults,staffMatrix};
}
async function loadReviewedCCLGOffers(db,masters){
 masters.reviewedCCLGOffers=(await db.prepare("SELECT * FROM r22_supplier_offers WHERE available=1 AND price_basis='hire'").all()).results||[];
}
async function bluePackingRecords(db){
 try{return await db.prepare("SELECT id,record_name AS name,category,unit FROM ops_admin_extra_records WHERE active=1 AND record_type='Blue Zone' AND record_scope='Permanent' AND id LIKE 'BZ-%' ORDER BY record_name").all();}
 catch(error){
  // Older planning-only databases predate the optional extra-record catalogue.
  if(/no such table: (?:main\.)?ops_admin_extra_records\b/i.test(error.message))return {results:[]};
  throw error;
 }
}
async function masterData(db,readContext){
 const [l,rows]=await Promise.all([loadLookupMasters(db),db.prepare("SELECT dataset,payload FROM po_master_snapshots WHERE dataset IN ('venue','ingredients')").all()]);
 const matrices=Object.fromEntries((rows.results||[]).map(r=>[r.dataset,JSON.parse(r.payload)]));
 const raw=Object.fromEntries(Object.entries(matrices).map(([k,v])=>[k,records(v)]));
 const venueRecords=new Map();
 for(const row of raw.venue||[]){const id=String(row.id),group=venueRecords.get(id)||[];group.push(row);venueRecords.set(id,group);}
 const venueContacts=new Map();
 const venues=l.venues.map(v=>{
  const group=venueRecords.get(v.id)||[],source=group.at(-1)||{},p=venueProfile(source),duplicateId=group.length>1;
  // Shared legacy IDs cannot safely select a staffing profile. Match only the
  // source name for hall display; leave existing facility projection unchanged
  // until the linked venue identities have been reconciled separately.
  const named=duplicateId?group.filter(r=>M.norm(r.name)===M.norm(v.originalName||v.name)):group;
  const planningFields=legacyVenuePlanningFields(named.length===1?named[0]:{},duplicateId);
  if(!duplicateId)venueContacts.set(v.id,Object.fromEntries(Object.entries(source).filter(([k])=>venueContactField(k)).map(([k,value])=>[k,masterText(value,350)])));
  const map={provided:"Provided",limited:"Limited",arrange:"Not provided",check:"Limited"};
  return {...v,hire:p.hireType,...planningFields,...(duplicateId?{venueIdentityConflict:true}:{}),facilities:Object.fromEntries(p.facilities.flatMap(f=>map[f.status]?[[f.label,{status:map[f.status],note:f.detail||""}]]:[]))};
 });
 const suppliers=l.vendors.flatMap(v=>{
  const name=String(v.vendor_name||"").trim(),cat=String(v.category||v.vendor_type||v.type||"");
  if(!name||!supplierActive(v))return [];
  const types=supplierPlanningTypes(v).map(t=>M.TYPES.find(x=>x.toUpperCase()===t)).filter(Boolean);
  const warehouse=/unit|warehouse/i.test(name+" "+cat);
  return [{id:"vendor-"+String(v.id).replace(/\.0+$/,""),name,type:warehouse?"Warehouse":types[0]||"",routing:warehouse?null:types,master:true}];
 });
 const ingredients=indexIngredients(raw.ingredients||[]);
 const items=Object.entries(ingredients).flatMap(([id,x])=>(isUnitEquipmentProduct(x)||group(displayCategory(x,x.Source))===E.ACCESSORIES)?[{id:"stock-"+id+"-each-1",name:x.item,category:E.ACCESSORIES,unit:"each",pack:1}]:[]);
 const masters={productRows:matrices.ingredients||[],vendorRows:l.vendors,venues,venueContacts,people:l.contacts.map(({id,name,phone})=>({id,name,phone})),suppliers,items,ingredients};
 if(readContext)readContext.lookup=l;
 return masters;
}
function group(raw){
 if(/wine|beer|spirit|tequila|liqueur|champagne|alcohol/i.test(raw))return "Alcohol";
 if(/glassware|accessor|utensil|equipment|crockery|cutlery/i.test(raw))return E.ACCESSORIES;
 if(/garnish|fresh|fruit/i.test(raw))return "Garnishes";
 return ({"juices":"Juice","soft drinks":"Fizzy drinks","water":"Water","mixers":"Mixers","puree & syrups":"Syrups and purées"})[String(raw).toLowerCase()]||"Other drinks";
}
function planningStockItem(productId,name,category,spec){
   const unitText=String(spec.unit||"each").toLowerCase(),unit=/case|pack/.test(unitText)?"case":/bottle/.test(unitText)?"bottle":/^(each|no|unit|pcs|piece)s?$/.test(unitText)?"each":unitText;
   const pack=Math.max(1,Number(spec.factor)||1);
   const unitKey=unit.replace(/[^a-z0-9]+/g,"-");
   const id=/^\d+$/.test(productId)?"stock-"+productId+"-"+unitKey+"-"+pack:"manual-"+name.toLowerCase().replace(/[^a-z0-9]+/g,"-").slice(0,75)+"-"+unitKey+"-"+pack;
   return {id,name,category,unit,pack};
}
function snapshotLines(row,ingredients={}){
 const plan=JSON.parse(row.plan_json||"{}");
 return (JSON.parse(row.snapshot_json).order||[]).filter(y=>Number(y.quantity)>0).map(y=>{
  const productId=String(y.id),factor=Math.max(1,Number(y.packFactor)||Number(y.caseSize)||1);
  const master=ingredients[productId],fallback={factor,unit:y.unit||"Each"};
  const packs=master?routingPacks(master):{Unit:fallback,Supplier:fallback,Majestics:fallback};
  const category=group(y.category);
  const stockItem=spec=>planningStockItem(productId,y.ingredient,category,spec);
  const directSource=plan.sourceAllocation?.[productId]?.directSource||(y.source==="Majestics"||master?.Source==="Majestics"?"Majestics":"Supplier");
  return {recipeGlass:y.recipeGlass===true,item:stockItem({unit:y.unit,factor}),warehouseItem:y.source==="warehouse-alc"?{...stockItem(packs.Unit),id:stockItem(packs.Unit).id+"-alc",name:y.ingredient+" · Warehouse-ALC"}:stockItem(packs.Unit),productId,factor,packs,directSource,qty:y.quantity,source:y.source,toUnit:warehouseSource(y.source),halls:(y.orderHallQuantities||[]).map(h=>({hall:h.hall,qty:h.quantity})).filter(h=>h.hall&&h.qty)};
 });
}
async function staffingSheetsFor(db,events,before){
 const changed=events.filter(e=>Object.entries(e.staffing?.countReview||{}).some(([kind,review])=>review?.source==="formula"&&(JSON.stringify(before.get(e.id)?.staffing?.countReview?.[kind])!==JSON.stringify(review)||E.staffCount(before.get(e.id)?.staffing,M.staffingRoles[kind])!==E.staffCount(e.staffing,M.staffingRoles[kind]))));
 const result=new Map();
 for(const ids of batches(changed.map(e=>e.id))){
  const rows=await db.prepare("SELECT event_id,payload FROM ops_event_sheet WHERE event_id IN ("+ids.map(()=>"?").join(",")+")").bind(...ids).all();
  for(const r of rows.results||[])result.set(r.event_id,JSON.parse(r.payload||"{}"));
 }
 return result;
}
function batches(list,n=60){return Array.from({length:Math.ceil(list.length/n)},(_,i)=>list.slice(i*n,(i+1)*n));}
async function links(db,events){
 const merged=[];
 for(const ids of batches(events.map(e=>e.id))){
  const result=await db.prepare("SELECT l.event_id,l.input_stamp,o.id,o.po_number,o.status,o.revision,o.snapshot_json,o.plan_json FROM weekly_planning_po_links l JOIN po_orders o ON o.id=l.order_id WHERE l.event_id IN ("+ids.map(()=>"?").join(",")+")").bind(...ids).all();
  merged.push(...(result.results||[]));
 }
 return new Map(merged.map(x=>[x.event_id,x]));
}
export function inputStamp(e,v){
 const inputs=[e.date,e.no,e.title,v?.id||e.venueId,v?.name||"",e.hall,e.sessions,e.dayContactId,e.dayName,e.dayPhone,e.drinkPackages];
 if(e.approvedDrinksPackages)inputs.push(e.approvedDrinksPackages);
 if(e.operationalTimingVersion===1)inputs.push({access:e.calc?.accessTime||"",timings:Object.fromEntries(Object.entries(e.calc||{}).filter(([k])=>/^(?:breakfast|lunch|reception|dinnerService|hiTea|lateNightSnack)(?:Start|End)$/.test(k)||["barOpen","barClose","barLastOrders"].includes(k)).sort(([a],[b])=>a.localeCompare(b))),custom:e.customMealTimings||[],bars:e.barSessionTimings||[]});
 if(e.arrivalTime||(!e.dayContactId&&!e.dayName&&e.plannerId))inputs.push(e.arrivalTime||"",e.dayContactId||e.dayName?"":e.plannerId||"");
 return sha256Hex(JSON.stringify(inputs));
}
async function splitContext(db,rec,masters,events){
 const candidates=events.filter(e=>hasSplitRoutes(e.cclg));
 if(!candidates.length)return null;
 const routingRules=(await db.prepare("SELECT product_sku,venue_id,hire_type,source,priority FROM ops_routing_rules WHERE enabled=1 ORDER BY priority DESC").all()).results||[];
 return {events:new Map(rec.data.events.map(e=>[e.id,e])),linked:await links(db,candidates),venues:[...masters.venues,...(rec.data.temporaryVenues||[])].map(v=>pickVenue(v,rec.data)),rules:rec.data.cclgRules||{},routingRules,validated:new Set()};
}
function guardedSplitWrite(db,rec,payload,actor,context){
 const ids=JSON.stringify([...context.validated]);
 return db.prepare("UPDATE weekly_planning_state SET revision=revision+1,payload=?,updated_by=?,updated_at=unixepoch() WHERE singleton=1 AND revision=? AND NOT EXISTS(SELECT 1 FROM weekly_planning_po_links WHERE event_id IN (SELECT value FROM json_each(?)))").bind(payload,actor,rec.revision,ids);
}
function pickVenue(v,data){
 const overlay=data.venueProfiles[v.id],{contactDetails:_privateContacts,...venue}={...v,...overlay};
 const base=venue.hire==="Dry Hire"?{...v.facilities,...Object.fromEntries(data.fields.filter(isCCLGCoveredFacility).map(f=>[f,{status:"Not provided",amount:""}]))}:v.facilities;
 const facilities={...base,...overlay?.facilities};
 if(facilities.CCLG?.status==="Not provided")for(const field of ["Linen","Cutlery","Crockery","Glassware"]){
   if(!facilities[field]||facilities[field].status==="Unknown")facilities[field]={status:"Not provided",amount:""};
 }
 return {...venue,shortCode:displayCode(v,overlay),facilities,archived:venueArchived(data,v.id)};
}
export async function eventStaffingSummary(db,found,raw){
 const d=found.data,master=await masterData(db),e=found.event;
 const venues=[...master.venues,...(d.temporaryVenues||[])].map(v=>pickVenue(v,d));
 const managers=[...(d.staffRecords||[]).filter(x=>M.roleFits("Event Manager",x.role)),...(d.teams||[]).flatMap(t=>t.managerProfiles||[])];
 const floorBasis=floorSessionBasis(e,raw||{});
 return staffingSheetSummary(E,M,{...d,venues,people:master.people,managers},{...e,...(floorBasis?{floorBasis}:{}),sheetClocks:sheetClocks(raw?.itinerary)});
}
const potext=e=>eventPackageRows(e).map(s=>s.session+": "+s.label).join(" · ")||"Not set";
// Restricted caller supplies already authorised, paged events. Return only task status inputs.
export async function operationalTaskSources(db,rec,events,{dispatchOnly=false}={}){
 if(!events.length)return new Map();
 const d=rec.data,masters=await masterData(db),linked=await links(db,events);
 const venues=[...masters.venues,...(d.temporaryVenues||[])].map(v=>pickVenue(v,d));
 const view={...d,venues};
 const financeDispatch=await readWarehouseDispatchExtras(db,events,"BLUE");
 const officeDemand=await readOfficeWarehouseDemand(db,events,(await blueCatalogueRows(db,rec,masters)).filter(i=>i.category!=="Garnishes"));
 const supplierStates=new Map();
 if(!dispatchOnly){
  // Use the same venue/overlay source as confirmation and Planning mail.
  const lookup=await loadLookupMasters(db);
  const mailVenues=[...lookup.venues,...(d.temporaryVenues||[])].map(v=>({...v,...d.venueProfiles?.[v.id]}));
  const supplierSources=await Promise.all(events.map(e=>supplierTaskSource(e,mailVenues.find(v=>v.id===e.venueId),lookup.vendors)));
  for(const entry of await readSupplierTaskStates(db,supplierSources))supplierStates.set(...entry);
 }
 return new Map(await Promise.all(events.map(async e=>{
  const po=linked.get(e.id),stamp=await inputStamp(e,venues.find(v=>v.id===e.venueId)),current=po?.input_stamp===stamp;
  const ready=po?.status==="Draft"&&current&&e.readyRevision===po.revision&&e.readyStamp===stamp;
  const allLines=po?.status==="Draft"?snapshotLines(po,masters.ingredients):[];
  const hasUnit=allLines.some(x=>x.toUnit&&x.qty)||E.cclgUnitLines(e).length>0||[...(e.extras||[]),...(e.cclg?.finalised||e.cclg?.deliveries?.length?[]:e.ccgUnit||[])].some(x=>x.qty);
  const sourceProof=await sha256Hex(JSON.stringify([po?.status==="Draft"&&current?po.revision:0,e.extras,e.ccgUnit,e.bookings?.CCG,e.planId,e.no,e.date,e.venueId,e.hall,...(e.cclg?.finalised||e.cclg?.deliveries?.length?[E.cclgUnitLines(e)]:[])]));
  const overrides=e.blueDispatchOverrides||{},baseProof=Object.keys(overrides).length?await sha256Hex(JSON.stringify([sourceProof,overrides])):sourceProof;
  const extra=financeDispatch.get(e.id),office=officeDemand.get(e.id),financeProof=extra?.allocations.length||extra?.warnings.length?await sha256Hex(JSON.stringify([baseProof,extra])):baseProof;
  const proof=office?await sha256Hex(JSON.stringify([financeProof,office])):financeProof;
  const dispatch=["Prepared","Printed"].includes(e.dispatch)&&e.printFingerprint!==proof?(e.dispatch==="Printed"?"Needs reprint":"Needs review"):e.dispatch;
  if(dispatchOnly)return [e.id,{dispatch}];
  const bookingStatus=Object.fromEntries(["CCG","Linen","Furniture","Ice"].map(k=>[k,effectiveBooking(view,e,k)]));
  const drinkStatus=po?(po.status==="Cancelled"?"Deleted":!current?"Needs review":ready?"Ready":po.status==="Draft"?"Draft":"Needs review"):null;
  // Only saved positive external deliveries qualify; warehouse and venue supply are internal.
  const externalSource=s=>typeof s==="string"&&s.trim()&&!["Venue provided","Unassigned"].includes(s)&&!isWarehouseBlueRoute(s);
  const externalOrders={Drinks:current&&po?.status==="Draft"&&allLines.some(x=>Number(x.qty)>0&&!x.toUnit&&externalSource(x.source))};
  for(const [kind,field] of [["CCLG","cclg"],["Linen","linen"],["Furniture","furniture"],["Ice","ice"]]){
   const order=e[field];externalOrders[kind]=!!order?.finalised&&!(order.routingUpdates||[]).length&&(order.deliveries||[]).some(x=>Number(x.qty)>0&&externalSource(x.source));
  }
  return [e.id,{bookingStatus,drinkStatus,hasUnit:hasUnit||!!extra?.allocations.length||!!office?.allocations.some(a=>a.zone==="BLUE"),dispatch,externalOrders,supplierTasks:supplierStates.get(e.id)}];
 })));
}
async function projected(db,rec,access,masters,dispatchIds=null,readContext=null){
 const dispatchOnly=dispatchIds!==null;
 const d=rec.data,admin=dispatchOnly||access.role==="OPM",finance=access.role==="Finance",planner=access.role==="Planner";
 const locations=poLocations(masters.productRows||[],masters.vendorRows||[],d.warehouseMatches);
 const smartRoutingRules=!dispatchOnly&&(admin||planner)?(await db.prepare("SELECT product_sku,venue_id,hire_type,source,priority FROM ops_routing_rules WHERE enabled=1 ORDER BY priority DESC").all()).results||[]:[];
 const visible=dispatchOnly?d.events.filter(e=>dispatchIds.has(e.id)):eventPlanningViewEvents(d.events,access),linked=await links(db,visible);
 const sheetRows=[];
 for(const ids of batches(visible.map(e=>e.id))){const r=await db.prepare("SELECT event_id,status,revision,payload FROM ops_event_sheet WHERE event_id IN ("+ids.map(()=>"?").join(",")+")").bind(...ids).all();sheetRows.push(...(r.results||[]));}
 const savedSheets=new Map(sheetRows.map(r=>[r.event_id,r]));
 const drinksCommercialByEvent=new Map();
 if(!dispatchOnly&&(admin||planner||finance||access.role==="GM"))for(const ids of batches(visible.map(e=>e.id))){for(const r of await readDrinksReceivables(db,ids)){const rows=drinksCommercialByEvent.get(r.eventId)||[];rows.push(r);drinksCommercialByEvent.set(r.eventId,rows);}}
 const extrasByEvent=new Map();
 if(!dispatchOnly&&(admin||planner)){for(const ids of batches(visible.map(e=>e.id))){const r=await db.prepare("SELECT id,event_id,operational_key,operational_target,description,quantity,units,client_status,revision FROM ops_finance_extras WHERE operational_key<>\'\' AND event_id IN ("+ids.map(()=>"?").join(",")+")").bind(...ids).all();for(const row of r.results||[]){const list=extrasByEvent.get(row.event_id)||[];list.push(row);extrasByEvent.set(row.event_id,list);}}}
 const temporary=planner?temporaryFor(d.temporaryVenues,visible):d.temporaryVenues||[];
 const venues=[...masters.venues,...temporary].map(v=>pickVenue(v,d));
 const financeDispatch=admin?await readWarehouseDispatchExtras(db,visible,"BLUE"):new Map();
 const officeDemand=await readOfficeWarehouseDemand(db,visible,(await blueCatalogueRows(db,rec,masters,locations)).filter(i=>i.category!=="Garnishes"));
 let mailStatus=new Map(),mailStatusUnavailable=false;
 if(!dispatchOnly&&(admin||planner))try{
  const lookup=readContext?.lookup??await loadLookupMasters(db),mailVenues=[...lookup.venues,...(d.temporaryVenues||[])].map(v=>({...v,...d.venueProfiles?.[v.id]}));
  mailStatus=await planningMailStatus(db,visible,d,mailVenues,lookup,{staff:can(access.session,"staffTiming"),orders:can(access.session,"orders")});
 }catch{mailStatusUnavailable=true;}
 const inventory=admin&&!dispatchOnly?unitInventoryCatalog(masters.productRows||[]):{};
 const financeInventory=admin&&!dispatchOnly?financeEquipmentStockDemand(await readWarehouseDispatchExtras(db,visible,"YELLOW"),inventory):{demand:[],unmatched:[]};
 const officeInventory=admin&&!dispatchOnly?officeEquipmentStockDemand(officeDemand,inventory):{demand:[],unmatched:[]};
 const events=await Promise.all(visible.map(async e=>{
  const po=linked.get(e.id),stamp=await inputStamp(e,venues.find(v=>v.id===e.venueId)),current=po?.input_stamp===stamp;
  // Old revisions or changed planning inputs cannot silently remain ready.
  const ready=po?.status==="Draft"&&current&&e.readyRevision===po.revision&&e.readyStamp===stamp;
  const allLines=po?.status==="Draft"?snapshotLines(po,masters.ingredients):[],lines=admin?allLines:[];
  const hasUnit=allLines.some(x=>x.toUnit&&x.qty)||E.cclgUnitLines(e).length>0||[...e.extras,...(e.cclg?.finalised||e.cclg?.deliveries?.length?[]:e.ccgUnit)].some(x=>x.qty);
  const sourceProof=await sha256Hex(JSON.stringify([po?.status==="Draft"&&current?po.revision:0,e.extras,e.ccgUnit,e.bookings.CCG,e.planId,e.no,e.date,e.venueId,e.hall,...(e.cclg?.finalised||e.cclg?.deliveries?.length?[E.cclgUnitLines(e)]:[])]));
  const overrides=e.blueDispatchOverrides||{};
  const baseProof=Object.keys(overrides).length?await sha256Hex(JSON.stringify([sourceProof,overrides])):sourceProof;
  const extra=financeDispatch.get(e.id),office=officeDemand.get(e.id),financeProof=extra?.allocations.length||extra?.warnings.length?await sha256Hex(JSON.stringify([baseProof,extra])):baseProof;
  const proof=office?await sha256Hex(JSON.stringify([financeProof,office])):financeProof;
  const dispatch=["Prepared","Printed"].includes(e.dispatch)&&e.printFingerprint!==proof?(e.dispatch==="Printed"?"Needs reprint":"Needs review"):e.dispatch;
  const snapshot=po?.status==="Draft"&&current?JSON.parse(po.snapshot_json):null;
  const glassIds=new Set((snapshot?.order||[]).filter(row=>row.recipeGlass).map(row=>String(row.id)));
  const glassDemand=(snapshot?.breakdownRows||[]).filter(row=>glassIds.has(String(row.id))).map(row=>{
   const factor=Number(masters.ingredients[row.id]?.["case size"])||1;
   return {id:String(row.id),sessions:Object.fromEntries(Object.entries(row.sessionQuantities||{}).map(([k,v])=>[k,Math.ceil(v*factor-1e-8)]))};
  });
  const {ownerAccountId,blueDispatchOverrides,bluePrintedQuantities,bluePrintedAt,...event}=e;
  const commercial=drinksCommercialByEvent.get(e.id)||[];
  if(commercial.length)event.drinksCommercialStatus={approval:commercial.some(x=>x.syncStatus!=="Current")?"Needs review":commercial.some(x=>x.status==="Provisional")?"Provisional":commercial.some(x=>x.status==="Confirmed")?"Confirmed":"Cancelled",payment:commercial.some(x=>x.syncStatus!=="Current"||x.overpaidPence>0)?"Needs review":commercial.some(x=>x.outstandingPence>0)?commercial.some(x=>x.paidPence>0)?"Part paid":"Unpaid":commercial.some(x=>x.provisionalPence>0)?"Awaiting approval":commercial.some(x=>x.paidPence>0)?"Paid":"No extra charge"};
  const sheet=savedSheets.get(e.id),floorBasis=sheet||e.sessions.some(s=>counterServiceKind(s.style,s.courseSelection))?floorSessionBasis(e,JSON.parse(sheet?.payload||"{}")):null;
  if(floorBasis&&can(access.session,"staffTiming"))event.floorBasis=floorBasis;
  if(sheet){const clocks=sheetClocks(JSON.parse(sheet.payload||"{}").itinerary);event.sheetClocks=can(access.session,"staffTiming")?clocks:(clocks.guestArrival?{guestArrival:clocks.guestArrival}:{});}
  if(sheet&&(admin||planner||access.role==="GM"))event.sheetStatus=sheet.status;
  const floorTables=Object.fromEntries((floorBasis||[]).filter(x=>x.complete&&x.hasLayout).map(x=>[x.session,x.tables]));
  const eventBookings={...event.bookings,Furniture:event.bookings?.Furniture||{status:M.bookingDefault({...d,venues},event,"Furniture"),supplier:"",userSet:false}};
  if(!can(access.session,"staffTiming"))for(const key of ["staffNote","waiterShifts","barShifts","specialShifts","financeStaffShifts","calc","staffing"])event[key]=key==="staffing"?{status:"Not required",counts:{}}:key.endsWith("Shifts")?[]:undefined;
  return {...event,...(admin||planner?{mailStatus:mailStatus.get(e.id)||{},mailStatusUnavailable}:{}),bookings:eventBookings,...(admin||planner?{financeExtraDemand:projectExtraDemand(extrasByEvent.get(e.id)||[]).filter(x=>x.target!=="Staffing"||can(access.session,"staffTiming")),smartRoutingRules,cclgInputs:{drinksReady:!!snapshot,drinksStatus:snapshot?"Current":po?.status==="Cancelled"?"Cancelled":po?"Needs review":"Not linked",drinksTables:snapshot?.meta?.tableCount||{},glassDemand,tables:{...(snapshot?.meta?.tableCount||{}),...floorTables},floorBasis:floorBasis||[]}}:{}),canEdit:(admin||access.role==="GM"||planner)&&can(access.session,"planning","edit"),dispatch,hasUnit:hasUnit||!!extra?.allocations.length||!!office?.allocations.some(a=>a.zone==="BLUE"),packageLabel:potext(e),...(admin?{inputStamp:stamp,dispatchFingerprint:proof,blueSourceProof:sourceProof,blueDispatchOverrides:overrides,officeBlueDemand:officeBlueAllocation(office)}:{extras:[],ccgUnit:[],readyRevision:0,readyStamp:"",printFingerprint:""}),
   reportDrinkRoutes:[...new Set(allLines.map(line=>line.source))],
   po:po?{status:po.status==="Cancelled"?"Deleted":!current?"Needs review":ready?"Ready":"Draft",...(admin?{id:po.id,number:po.po_number,revision:po.revision,lines}:{}),orderStatus:e.drinkOrder}:null};
 }));
 if(dispatchOnly)return {events,venues,plans:d.plans,stock:d.stock||{},customItems:[...masters.items,...unitItems]};
 const managers=[
  ...d.staffRecords.filter(x=>M.roleFits("Event Manager",x.role)).map(({id,name,agency,agencyId,singleShiftRate,doubleShiftRate})=>({id,name,agency,agencyId,...(admin||finance?{singleShiftRate,doubleShiftRate}:{})})),
  ...d.teams.flatMap(t=>(t.managerProfiles||[]).map(m=>({id:m.id,name:m.name,agency:t.name,agencyId:t.id,...(admin||finance?{singleShiftRate:m.singleShiftRate,doubleShiftRate:m.doubleShiftRate}:{})})))
 ];
 const users=admin?(await db.prepare("SELECT u.id,u.username,u.role,m.role AS planning_role FROM auth_users u LEFT JOIN weekly_planning_members m ON m.user_id=u.id WHERE NOT EXISTS(SELECT 1 FROM auth_user_deletions a WHERE a.user_id=u.id) ORDER BY u.username").all()).results||[]:[];
 const masterSuppliers=masters.suppliers.map(x=>{
  const exact=d.suppliers.find(y=>y.id===x.id),legacy=d.suppliers.filter(y=>y.id!==x.id&&M.norm(y.name)===M.norm(x.name));
  const types=x.routing??[...new Set([...(exact?.types||[]),exact?.type,...legacy.flatMap(y=>y.types||[y.type]),x.type].filter(v=>M.TYPES.includes(v)))];
  return {id:x.id,name:x.name,master:true,type:types[0]||"",types};
 });
 const suppliers=[...d.suppliers.filter(y=>!String(y.id).startsWith("vendor-")&&!masters.suppliers.some(x=>M.norm(x.name)===M.norm(y.name))),...masterSuppliers,{id:"warehouse-unit",name:"Warehouse / Unit",type:"Warehouse"}];
 return {...((admin||planner||finance)&&can(access.session,"staffTiming")?{travelRates:d.travelRates||{}}:{}),smartRoutingRules,cclgRules:admin||planner?d.cclgRules||{}:{},cclgRoutes:admin||planner?cclgRouteOptions(masters,locations):{},cclgProducts:admin||planner?mappedProductOptions(masters.ingredients,locations):{},glassProducts:admin||planner?Object.entries(masters.ingredients).filter(([,p])=>displayCategory(p)==="Glassware").map(([id,p])=>({id,name:String(p.item),pack:glassCrateSize(p),locations:(locations[id]||[]).map(x=>warehouseSource(x.source)?unitRoute:x.name)})):[],equipmentProducts:admin||planner?Object.entries(masters.ingredients).filter(([,p])=>isUnitEquipmentProduct(p)).map(([id,p])=>({id,name:String(p.item),variant:String(p.variant||p.variety||""),locations:(locations[id]||[]).map(x=>warehouseSource(x.source)?unitRoute:x.name)})):[],workflow:d.workflow||{},version:1,methodV2:true,live:true,plans:d.plans,fields:[...new Set([...baseFields,...d.fields,...venues.flatMap(v=>Object.keys(v.facilities||{}))])],events,reportEventIds:reportEventIds(visible,access),...(admin?{staffingDirectoryAudit:staffingDirectoryDiagnostics(d)}:{}),venues,people:masters.people,teams:(d.teams||[]).map(t=>{const {vehiclePence,mailGroup,managerProfiles,hourlyRate,chefSingleShiftRate,chefDoubleShiftRate,porterSingleShiftRate,porterDoubleShiftRate,rateHistory,whatsapp,...agency}=t;return {...agency,roles:[...new Set((agency.roles||[]).map(E.canonicalStaffRole))],...(admin||finance?{...(rateHistory?.length?{travelPayHistory:rateHistory.map(h=>[h.effectiveDate,h.rates.hourlyPence])}:{}),vehiclePence,mailGroup,managerProfiles,hourlyRate,chefSingleShiftRate,chefDoubleShiftRate,porterSingleShiftRate,porterDoubleShiftRate,...(whatsapp!==undefined?{whatsapp}:{})}:{})};}),managers,
  staffRecords:!can(access.session,"staffTiming")?[]:(d.staffRecords||[]).map(r=>{const {rate,singleShiftRate,doubleShiftRate,email,drivingAllowancePence,licenceExpiry,rateHistory,whatsapp,...x}=r;return {...x,role:E.canonicalStaffRole(x.role),...(admin||finance?{rate,singleShiftRate,doubleShiftRate,email,...(whatsapp!==undefined?{whatsapp}:{}),...(drivingAllowancePence!==undefined?{drivingAllowancePence}:{}),...(licenceExpiry!==undefined?{licenceExpiry}:{})}:{})};}),suppliers,users,staffMatrix:M.cleanStaffMatrix(d.staffMatrix),gridDefaults:d.gridDefaults||{width:"Standard",spacing:"Standard"},warehouseMatches:admin?d.warehouseMatches||{}:{},stock:admin?d.stock:{},unitInventory:inventory,financeInventory,officeInventory,
  venueProfiles:admin?d.venueProfiles:{},supplierProfiles:admin?d.suppliers:[],customItems:admin?[...masters.items,...unitItems]:[]};
}

// Dispatch-only final packing quantities: source PO rows stay immutable.
// The basis is rechecked after any source revision, hall or unit change.
const blueBasis=(event,item,line)=>JSON.stringify([event.blueSourceProof,item.id,item.name,item.unit,item.pack,line?.qty??null,line?.halls||[],event.sessions?.map(s=>[s.name,s.hall])||[]]);
const blueHallsFor=(event,line)=>[...new Set([...(line?.halls||[]).map(h=>h.hall),event.hall,...(event.sessions||[]).map(s=>s.hall)].filter(Boolean))];
function bluePlanRows(view,plan,catalog){
 const events=E.eventList(view,plan),base=E.weeklyAllocation(view,plan,{readyOnly:true});
 const byId=new Map(base.filter(r=>r.unit>0).map(r=>[String(r.item.id),r]));
 const items=new Map(catalog.map(r=>[r.id,r]));
 for(const r of splitWarehouseZoneRows([...byId.values()]).blue){
  const item=r.item;if(!items.has(String(item.id)))items.set(String(item.id),{id:String(item.id),name:String(item.name||""),category:String(item.category||"Other"),unit:String(item.unit||"each"),pack:Number(item.pack)||1,stockTracked:E.countsStock(item)});
 }
 const stale=new Map(),rows=[];
 for(const [id,item] of items){
  const original=byId.get(id);
  // Only a current Blue allocation or master catalogue row is eligible.
  const baseRow=original&&!splitWarehouseZoneRows([original]).yellow.length?original:null;
  const stock=baseRow?baseRow.stock:item.stockTracked&&Object.hasOwn(view.stock?.[plan.id]||{},id)?Number(view.stock[plan.id][id]):null;
  let remaining=stock;
  const result={...item,events:{}};
  for(const e of events){
   const line=baseRow?.by?.[e.id],override=e.blueDispatchOverrides?.[id];
   if(!line&&!override)continue;
   const basis=blueBasis(e,item,line),valid=!!override&&!line?.officeQty&&override.basis===basis;
   if(override&&!valid)stale.set(e.id,(stale.get(e.id)||0)+1);
   const qty=valid?override.qty:line?.qty??null;
   let picked=0,topup=0;
   if(item.stockTracked&&stock!==null&&qty!==null){picked=Math.min(remaining,qty);remaining-=picked;topup=qty-picked;}
   result.events[e.id]={qty,sourceQty:line?.qty??null,sourceHalls:line?.halls||[],halls:valid?override.halls:line?.halls||[],picked,topup,topupKnown:!item.stockTracked||stock!==null,manual:valid,staleOverride:!!override&&!valid,officeQty:line?.officeQty||0,officeKeys:line?.officeKeys||[],basis,allowedHalls:blueHallsFor(e,line)};
  }
  if(Object.keys(result.events).length)rows.push(result);
 }
 for(const e of events)for(const id of Object.keys(e.blueDispatchOverrides||{}))if(!items.has(id))stale.set(e.id,(stale.get(e.id)||0)+1);
 return {rows,stale};
}

async function blueCatalogueRows(db,rec,masters,existingLocations){
 masters.bluePacking??=(await bluePackingRecords(db)).results||[];
 const locations=existingLocations??poLocations(masters.productRows||[],masters.vendorRows||[],rec.data.warehouseMatches);
 const catalogue=[];
 for(const [id,master] of Object.entries(masters.ingredients)){
  const raw=displayCategory(master,master.Source);
  if(!["Water","Juices","Soft Drinks","Mixers","Sparkling Wine / Champagne","Wines","Beer","Tequila","Liqueur","Spirits","Puree & Syrups","Garnish","Unit List"].includes(raw))continue;
  const sources=[...new Set((locations[id]||[]).map(x=>x.source).filter(warehouseSource))];
  if(raw==="Garnish"&&!sources.length)sources.push("Unit");
  const spec=routingPacks(master).Unit;
  if(!master.item||!spec.factor||!Number.isFinite(spec.factor))continue;
  for(const source of sources){
   const base=planningStockItem(id,String(master.item),group(raw),spec);
   const item=source==="warehouse-alc"?{...base,id:base.id+"-alc",name:base.name+" · Warehouse-ALC"}:base;
   catalogue.push({...item,stockTracked:E.countsStock(item),events:{}});
  }
 }
 const catalog=splitWarehouseZoneRows(catalogue).blue.sort((a,b)=>E.CATEGORIES.indexOf(a.category)-E.CATEGORIES.indexOf(b.category)||a.name.localeCompare(b.name));
 return catalog.concat((masters.bluePacking||[]).map(i=>({...i,pack:1,stockTracked:false,events:{}})));
}
// Read-only event projection of the two saved PO sources. Reuse the same
// allocation calculation as Warehouse, including linked glassware exclusion.
// Do not copy these rows into the editable Kitchen request register.
export function kitchenLinkedUnitRows(event,lines,{drinksReview=false}={}){
 const plan={id:event.planId||'kitchen-source'};
 const source={...event,planId:plan.id,extras:[],ccgUnit:[],linen:null,furniture:null,ice:null,bookings:{...(event.bookings||{}),Ice:null},po:{status:'Draft',lines}};
 const view={events:[source],stock:{},customItems:[],venues:[]};
 const allocations=E.weeklyAllocation(view,plan,{readyOnly:true}).filter(r=>r.unit>0&&r.item.category!=='Garnishes');
 const zones=splitWarehouseZoneRows(allocations);
 return [['BLUE',zones.blue],['YELLOW',zones.yellow]].flatMap(([zone,rows])=>rows.map(r=>{
  const line=r.by[source.id],cclg=String(r.item.id).startsWith('cclg-');
  return {id:String(r.item.id),zone,name:r.item.name,unit:r.item.unit,pack:r.item.pack,qty:line.qty,halls:line.halls||[],source:cclg?'CCLG PO':'Drinks PO',review:cclg?!event.cclg?.finalised:drinksReview};
 }));
}
export async function kitchenLinkedUnitView(db,event){
 const [masters,linked,rec]=await Promise.all([masterData(db),links(db,[event]),stored(db)]);
 const po=linked.get(event.id);
 const venue=[...masters.venues,...(rec.data.temporaryVenues||[])].find(v=>v.id===event.venueId);
 const stamp=await inputStamp(event,venue?pickVenue(venue,rec.data):null);
 const saved=po?.status==='Draft';
 return kitchenLinkedUnitRows(event,saved?snapshotLines(po,masters.ingredients):[],{drinksReview:!!saved&&po.input_stamp!==stamp});
}
export async function kitchenBlueCatalogue(db){
 const [rec,masters]=await Promise.all([stored(db),masterData(db)]);
 return (await blueCatalogueRows(db,rec,masters)).filter(i=>i.category!=='Garnishes').map(({id,name,category,unit,pack})=>({id,name,category,unit,pack}));
}
// Both the full Yellow workspace and the read-only alert use the same allocation.
function yellowAllocationRows(view,events,financeYellow,office){
 const ids=new Set(events.map(e=>e.id)),yellow=new Map();
 const merge=(map,r)=>{
  if(!map.has(r.id))map.set(r.id,{...r,events:{}});
  for(const [id,line] of Object.entries(r.events||{}))if(ids.has(id))map.get(r.id).events[id]=line;
 };
 for(const plan of view.plans.filter(p=>events.some(e=>e.planId===p.id))){
  for(const r of splitWarehouseZoneRows(E.weeklyAllocation(view,plan,{readyOnly:true}).filter(r=>r.unit>0)).yellow){
   const item=r.item;
   merge(yellow,{id:String(item.id),name:String(item.name||""),category:String(item.category||"Other"),unit:String(item.unit||"each"),pack:Number(item.pack)||1,stockTracked:E.countsStock(item),yellowCategory:r.yellowCategory,events:Object.fromEntries(Object.entries(r.by||{}).map(([id,line])=>[id,{qty:line.qty,picked:line.picked,topup:line.topup??0,topupKnown:line.topup!=null,halls:line.halls||[]}]))});
  }
 }
 for(const r of officeDispatchRows(office,"YELLOW"))merge(yellow,{...r,yellowCategory:"Warehouse CCLG & service equipment"});
 for(const r of financeDispatchRows(financeYellow,"Finance additions"))merge(yellow,{...r,yellowCategory:"Warehouse CCLG & service equipment"});
 return [...yellow.values()].filter(r=>Object.keys(r.events).length).sort((a,b)=>a.category.localeCompare(b.category)||a.name.localeCompare(b.name));
}
// Internal read-only projection. Only caller-authorised event IDs are processed;
// never return PO quantities or commercial data from the alert endpoint.
export async function yellowAlertBase(db,rec,session,access,events){
 if(!events.length)return {events:[],yellowRows:[]};
 const monday=value=>{const d=new Date(value+"T12:00:00Z");d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10);};
 const valid=e=>typeof e.date==="string"&&E.parseDay(e.date);
 const ids=new Set(events.map(e=>e.id)),weeks=new Set(events.map(e=>monday(e.date)));
 // Shared weekly rows may use an item's first saved label from another event.
 // Compute their canonical plan/week context internally, but return only the
 // authorised receipt events to the alert calculation (never other quantities).
 const weekContext=rec.data.events.filter(e=>valid(e)&&weeks.has(monday(e.date))),planIds=new Set(weekContext.map(e=>e.planId));
 const contextIds=new Set(rec.data.events.filter(e=>planIds.has(e.planId)||ids.has(e.id)).map(e=>e.id));
 if(contextIds.size>200)return {events:[],yellowRows:[],incomplete:true};
 const masters=await masterData(db),view=await projected(db,rec,{...access,session},masters,contextIds),venues=new Map(view.venues.map(v=>[v.id,v.name]));
 const ev=view.events.filter(e=>valid(e)&&weeks.has(monday(e.date))),target=ev.filter(e=>ids.has(e.id));
 const [finance,office]=await Promise.all([readWarehouseDispatchExtras(db,ev,"YELLOW"),readOfficeWarehouseDemand(db,ev,(await blueCatalogueRows(db,rec,masters)).filter(i=>i.category!=="Garnishes"))]);
 const rows=[];
 for(const week of weeks){
  const group=ev.filter(e=>monday(e.date)===week),groupIds=new Set(group.map(e=>e.id));
  const subset=map=>new Map([...map].filter(([id])=>groupIds.has(id)));
  for(const row of yellowAllocationRows(view,group,subset(finance),subset(office))){
   const allowed=Object.fromEntries(Object.entries(row.events).filter(([id])=>ids.has(id)));
   if(Object.keys(allowed).length)rows.push({...row,events:allowed});
  }
 }
 return {events:target.map(e=>({id:e.id,date:e.date,venue:venues.get(e.venueId)||"",halls:blueHallsFor(e,null),yellowFinanceWarnings:finance.get(e.id)?.warnings||[],officeWarnings:office.get(e.id)?.warnings||[]})),yellowRows:rows};
}
export async function blueZoneDispatchView(db,session,access,week,action=null){
 if(access.role!=="OPM"||!can(session,"planning","view"))
  return {ok:false,error:"ROLE_FORBIDDEN",status:403};
 if(typeof week!=="string"||!E.parseDay(week))
  return {ok:false,error:"INVALID_WEEK",status:422};
 const from=new Date(week+"T12:00:00Z");
 const to=new Date(from);to.setUTCDate(to.getUTCDate()+6);
 const end=to.toISOString().slice(0,10);
 const [rec,masters]=await Promise.all([stored(db),masterData(db)]);
 const view=await projected(db,rec,{...access,session},masters);
 const ev=view.events.filter(e=>e.date>=week&&e.date<=end);
 const allowedIds=new Set(ev.map(e=>e.id));
 const coveredPlans=view.plans.filter(p=>ev.some(e=>e.planId===p.id));
 const venues=new Map(view.venues.map(v=>[v.id,v.name]));
 // Catalogue rows are reference-only unless Operations explicitly saves a packing quantity.
 const catalog=(await blueCatalogueRows(db,rec,masters));
 const blue=new Map(),stale=new Map();
 const merge=(map,r)=>{
  if(!map.has(r.id))map.set(r.id,{...r,events:{}});
  const target=map.get(r.id);for(const [id,line] of Object.entries(r.events||{}))if(allowedIds.has(id))target.events[id]=line;
 };
 for(const plan of coveredPlans){
  const adjusted=bluePlanRows(view,plan,catalog);
  for(const r of adjusted.rows)merge(blue,r);
  for(const [id,n] of adjusted.stale)stale.set(id,n);

 }
 const financeBlue=await readWarehouseDispatchExtras(db,ev,"BLUE"),financeYellow=await readWarehouseDispatchExtras(db,ev,"YELLOW");
 const office=await readOfficeWarehouseDemand(db,ev,catalog.filter(i=>i.category!=="Garnishes"));
 // Blue Office demand is already included in the canonical weekly allocation.
 for(const r of financeDispatchRows(financeBlue,"Finance additions"))merge(blue,r);
 const blueRows=[...blue.values()].filter(r=>Object.keys(r.events).length).sort((a,b)=>E.CATEGORIES.indexOf(a.category)-E.CATEGORIES.indexOf(b.category)||a.name.localeCompare(b.name));
 const yellowRows=yellowAllocationRows(view,ev,financeYellow,office);
 const inventoryAlerts=coveredPlans.flatMap(p=>E.unitInventoryAlerts(view,p).map(r=>({...r,planId:p.id})));
 const printedByEvent=new Map(rec.data.events.filter(e=>allowedIds.has(e.id)).map(e=>[e.id,e]));
 const result={ok:true,week,weekEnd:end,rows:blueRows,yellowRows,catalog,inventoryAlerts,financeInventoryUnmatched:view.financeInventory?.unmatched.filter(r=>allowedIds.has(r.eventId))||[],officeInventoryUnmatched:view.officeInventory?.unmatched.filter(r=>allowedIds.has(r.eventId))||[],canEdit:can(session,"planning","edit"),
  events:ev.map(e=>({id:e.id,no:e.no||"",date:e.date,venue:venues.get(e.venueId)||"",
   dispatch:e.dispatch||"To prepare",drinksPOStatus:e.po?.status||"Not created",halls:blueHallsFor(e,null),
   officeWarnings:office.get(e.id)?.warnings||[],financeWarnings:financeBlue.get(e.id)?.warnings||[],yellowFinanceWarnings:financeYellow.get(e.id)?.warnings||[],staleOverrides:stale.get(e.id)||0,manualCount:Object.keys(e.blueDispatchOverrides||{}).length,
   bluePrintedAt:printedByEvent.get(e.id)?.bluePrintedAt||null,blueQuantityChanges:dispatchQuantityChanges(printedByEvent.get(e.id)?.bluePrintedQuantities,dispatchQuantitySnapshot(blueRows,e.id)),
   blueItemCount:blueRows.filter(r=>Number(r.events[e.id]?.qty)>0).length,
   yellowItemCount:yellowRows.filter(r=>Number(r.events[e.id]?.qty)>0).length}))};
 result.reviewKey=await sha256Hex(JSON.stringify([rec.revision,result.rows,result.events]));
 if(action===null)return result;
 if(!can(session,"planning","edit"))return {ok:false,error:"ROLE_FORBIDDEN",status:403};
 if(!action||!["prepare","printed","set-quantity","reset-overrides"].includes(action.action)||typeof action.eventId!=="string"||
    (action.eventId&&!allowedIds.has(action.eventId)))return {ok:false,error:"INVALID_BLUE_ACTION",status:422};
 if(action.reviewKey!==result.reviewKey)return {ok:false,error:"BLUE_ALLOCATION_CHANGED",status:409};
 if(["set-quantity","reset-overrides"].includes(action.action)){
  const event=ev.find(e=>e.id===action.eventId);
  if(!event)return {ok:false,error:"INVALID_BLUE_ACTION",status:422};
  const overrides={...(event.blueDispatchOverrides||{})};
  if(action.action==="reset-overrides"){for(const id of Object.keys(overrides))delete overrides[id];}
  else {
   const id=action.itemId;
   if(typeof id!=="string"||id.length>180||(id.startsWith("finance-extra-")||id.startsWith("office-requirement:")))return {ok:false,error:"INVALID_BLUE_ITEM",status:422};
   if(action.quantity===null){
    if(!Object.hasOwn(overrides,id))return {ok:false,error:"INVALID_BLUE_ITEM",status:422};
    delete overrides[id];
   }else{
    const row=blueRows.find(r=>r.id===id),line=row?.events?.[event.id];if(line?.officeQty)return {ok:false,error:"EDIT_OFFICE_REQUIREMENT_AT_SOURCE",status:409};const item=(line?.sourceQty!=null?row:catalog.find(r=>r.id===id));
    if(!item||!Number.isSafeInteger(action.quantity)||action.quantity<0||action.quantity>1000000)return {ok:false,error:"INVALID_BLUE_QUANTITY",status:422};
    const original=line?.sourceQty==null?null:{qty:line.sourceQty,halls:line.sourceHalls||[]};
    const halls=blueHallsFor(event,original),splits=action.halls;
    if(!Array.isArray(splits)||splits.length>halls.length||splits.some(h=>!h||!halls.includes(h.hall)||!Number.isSafeInteger(h.qty)||h.qty<=0)||new Set(splits.map(h=>h.hall)).size!==splits.length||(halls.length&&splits.reduce((n,h)=>n+h.qty,0)!==action.quantity)||(!halls.length&&splits.length))return {ok:false,error:"INVALID_BLUE_HALL_ALLOCATION",status:422};
    if(Object.keys(overrides).length>=500&&!Object.hasOwn(overrides,id))return {ok:false,error:"BLUE_OVERRIDE_LIMIT",status:422};
    overrides[id]={qty:action.quantity,halls:splits.map(h=>({hall:h.hall,qty:h.qty})),basis:blueBasis(event,item,original)};
   }
  }
  const data={...rec.data,events:rec.data.events.map(e=>e.id===event.id?{...e,blueDispatchOverrides:overrides,dispatch:["Printed","Needs reprint"].includes(event.dispatch)?"Needs reprint":"Needs review"}:e)};
  const write=await stateWrite(db,rec,JSON.stringify(data),session.id).run();
  if(!write.meta?.changes)return {ok:false,error:"PLANNING_REVISION_CONFLICT",status:409};
  return {ok:true,changed:1};
 }
 if(result.events.some(e=>(!action.eventId||e.id===action.eventId)&&e.officeWarnings?.length))return {ok:false,error:"OFFICE_REQUIREMENTS_REVIEW_REQUIRED",status:409};
 if(result.events.some(e=>(!action.eventId||e.id===action.eventId)&&e.financeWarnings.length))return {ok:false,error:"FINANCE_WAREHOUSE_REVIEW_REQUIRED",status:409};
 if(result.events.some(e=>(!action.eventId||e.id===action.eventId)&&e.staleOverrides))return {ok:false,error:"BLUE_OVERRIDES_NEED_REVIEW",status:409};
 const selected=ev.filter(e=>(!action.eventId||e.id===action.eventId)&&(result.rows.some(r=>Number(r.events[e.id]?.qty)>0)||Object.keys(e.blueDispatchOverrides||{}).length));
 if(!selected.length)return {ok:false,error:"NO_BLUE_ITEMS",status:422};
 if(action.action==="printed"&&selected.some(e=>!["Prepared","Printed"].includes(e.dispatch)))
  return {ok:false,error:"PREPARE_BLUE_FIRST",status:409};
 const changed=new Map(selected.map(e=>[e.id,e]));
 const data={...rec.data,events:rec.data.events.map(e=>{
  const current=changed.get(e.id);if(!current)return e;
  if(action.action==="prepare"&&current.dispatch==="Printed")return e;
  return {...e,dispatch:action.action==="prepare"?"Prepared":"Printed",printFingerprint:current.dispatchFingerprint,...(action.action==="printed"?{bluePrintedQuantities:dispatchQuantitySnapshot(blueRows,e.id),bluePrintedAt:Math.floor(Date.now()/1000)}:{})};
 })};
 const write=await stateWrite(db,rec,JSON.stringify(data),session.id).run();
 if(!write.meta?.changes)return {ok:false,error:"PLANNING_REVISION_CONFLICT",status:409};
 return {ok:true,changed:selected.length};
}

export async function getPlanningEvent(db,id){
 if(!idPattern.test(id))return null;
 const rec=await stored(db),e=rec.data.events.find(x=>x.id===id);
 if(!e)return null;
 const master=await masterData(db),v=[...master.venues,...(rec.data.temporaryVenues||[])].find(x=>x.id===e.venueId);
 if(!v)return null;
 const savedStamp=await inputStamp(e,v);
 const assigned=master.people.find(p=>p.id===e.plannerId)||rec.data.staffRecords.find(r=>r.id===e.staffing?.managerId);
 if(!e.dayName&&assigned){e.dayName=assigned.name;e.dayPhone=assigned.phone||"";}
 e.firstArrival=firstFloorArrival(e);
 const venue=pickVenue(v,rec.data),p=(await links(db,[e])).get(id),stamp=savedStamp;
 return {event:e,venue,stamp,stateRevision:rec.revision,order:p?{id:p.id,number:p.po_number,status:p.status,revision:p.revision,stale:p.input_stamp!==stamp}:null};
}

const matchText=x=>M.norm(x);
function poSessionInputs(plan){
 const guests=dict(plan.guests),halls=dict(plan.halls),packages=dict(plan.mealPackages);
 const sessions=["Breakfast","Lunch","Dinner"].flatMap(name=>{
  const pax=q(guests[name]??0,100000);if(!pax)return [];
  const mode=select(packages[name],["Full","TableOnly","None"],"None");
  const pack=mode==="Full"?"Full":mode==="TableOnly"?"Table drinks":"No drinks";
  return [{name,pax,hall:txt(halls[name]||halls.Default,65),pack}];
 });
 const receptionPax=q(plan.alcoholGuests??0,100000);
 if(receptionPax)sessions.push({name:"Reception",pax:receptionPax,hall:txt(halls.Reception||halls.Default,65),pack:plan.alcoholPackage===true?"Reception":"No drinks"});
 return sessions;
}
function poPackageBase(mode){return mode==="Full"?"Soft Drink Package":mode==="TableOnly"?"Table Drink Package":"No drinks";}
function sessionMatch(candidate,incoming){
 const shared=incoming.filter(x=>candidate.sessions.some(s=>matchText(s.name)===matchText(x.name)));
 if(!incoming.length)return {compatible:true,exact:true,shared:0};
 if(!candidate.sessions.length)return {compatible:true,exact:false,shared:0};
 if(!shared.length)return {compatible:false,exact:false,shared:0};
 const compatible=shared.every(x=>{
  const s=candidate.sessions.find(y=>matchText(y.name)===matchText(x.name));
  return s&&s.pax===x.pax&&(!x.hall||!s.hall||matchText(s.hall)===matchText(x.hall));
 });
 const exact=compatible&&incoming.every(x=>{
  const s=candidate.sessions.find(y=>matchText(y.name)===matchText(x.name));
  return s&&s.pax===x.pax&&(!x.hall||!s.hall||matchText(s.hall)===matchText(x.hall));
 });
 return {compatible,exact,shared:shared.length};
}
function syncPOEvent(event,plan,venue,create=false){
 const before=JSON.stringify(event);
 const eventNo=txt(plan.eventNumber,48),title=txt(plan.eventName,100),halls=dict(plan.halls),incomingSessions=poSessionInputs(plan);
 if(eventNo&&(!event.no||!event.manualNo)){event.no=eventNo;event.manualNo=true;}
 if(title&&!event.title)event.title=title;
 if(halls.Default&&!event.hall)event.hall=txt(halls.Default,65);
 if(plan.contactOnDayId&&!event.dayContactId)event.dayContactId=optionalKey(plan.contactOnDayId);
 if(plan.contactOnDayName&&!event.dayName)event.dayName=txt(plan.contactOnDayName,80);
 if(plan.contactOnDayPhone&&!event.dayPhone)event.dayPhone=txt(plan.contactOnDayPhone,35);
 // Approved service PAX and session coverage originate in Planning.
 if(protectedEvent(event))return before!==JSON.stringify(event);
 for(const incoming of incomingSessions){
  const current=event.sessions.find(s=>matchText(s.name)===matchText(incoming.name));
  if(current){current.pax=incoming.pax;if(incoming.hall)current.hall=incoming.hall;current.pack=incoming.pack;}
  else event.sessions.push({...incoming});
 }
 const modes=dict(plan.mealPackages),breakfast=modes.Breakfast,lunch=modes.Lunch;
 const combined=breakfast&&lunch&&breakfast!==lunch&&Number(plan.guests?.Breakfast)>0&&Number(plan.guests?.Lunch)>0?null:breakfast||lunch;
 if(event.approvedDrinksPackages)return before!==JSON.stringify(event);
 event.drinkPackages=dict(event.drinkPackages);
 if(combined!==null&&combined!==undefined){
  event.drinkPackages["Breakfast + Lunch"]={base:poPackageBase(combined),alcohol:false};
 }
 if(modes.Dinner!==undefined){
  event.drinkPackages.Dinner={base:poPackageBase(modes.Dinner),alcohol:plan.alcoholPackage===true};
 }
 if(plan.alcoholPackage===true){
  if(event.sessions.some(s=>matchText(s.name)==="reception"))event.drinkPackages.Reception={base:event.drinkPackages.Reception?.base||"No drinks",alcohol:true};
  else if(event.sessions.some(s=>matchText(s.name)==="dinner"))event.drinkPackages.Dinner={base:event.drinkPackages.Dinner?.base||"No drinks",alcohol:true};
 }
 if(plan.alcoholPackage===false){
  for(const slot of ["Reception","Dinner"])if(event.drinkPackages[slot])event.drinkPackages[slot]={...event.drinkPackages[slot],alcohol:false};
 }
 if(!Object.keys(event.drinkPackages).length)event.drinkPackages=null;
 return before!==JSON.stringify(event);
}
function poEventView(event){
 const view={...event};for(const field of ["ownerAccountId","staffing","waiterShifts","barShifts","staffNote","calc"])delete view[field];return view;
}
function candidateSummary(event,venue,linked){
 return {eventId:event.id,planId:event.planId,date:event.date,eventNo:event.no||"",title:event.title||"",venue:venue.name,
  sessions:event.sessions.map(s=>({name:s.name,pax:s.pax,hall:s.hall})),reason:linked?"Already has a linked PO":"Venue/date candidate",
  existingPO:linked?{id:linked.id,number:linked.po_number,status:linked.status,revision:linked.revision}:null};
}
function stateWrite(db,rec,payload,actor){
 const revision=rec.revision+1,stamp=Math.floor(Date.now()/1000);
 return db.prepare("INSERT INTO weekly_planning_state(singleton,revision,payload,updated_by,updated_at) SELECT 1,?,?,?,? WHERE ?=0 OR EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) ON CONFLICT(singleton) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,updated_by=excluded.updated_by,updated_at=excluded.updated_at WHERE weekly_planning_state.revision=?")
  .bind(revision,payload,actor,stamp,rec.revision,rec.revision,rec.revision);
}
export async function syncPlanningFromPO(db,plan,orderId,actor,{eventId="",planner=null,warehouseChanged=false}={}){
 let rec,masters;
 try{rec=await stored(db);masters=await masterData(db);}
 catch(error){if(/no such (table|column):/i.test(String(error?.message||"")))return {status:"unavailable",message:"Planning schema is not available."};throw error;}
 const date=E.parseDay(plan.eventDate)?plan.eventDate:"",venueName=txt(plan.venue,150);
 if(!date||!venueName)return {status:"unmatched",message:"The PO is missing a valid event date or venue."};
 const datedIds=new Set(rec.data.events.filter(e=>e.date===date&&(!eventId||e.id===eventId)&&(!planner||plannerOwnsEvent(planner,e))).map(e=>e.venueId));
 const temp=(rec.data.temporaryVenues||[]).filter(v=>datedIds.has(v.id)&&matchText(v.name)===matchText(venueName));
 const permanent=masters.venues.find(v=>matchText(v.name)===matchText(venueName));
 const venue=eventId&&temp.length===1?temp[0]:permanent||(temp.length===1?temp[0]:null);
 if(!venue)return {status:"unmatched",message:"The venue is not matched to the existing venue master.",venueName};
 const original=JSON.stringify(rec.data);
 const sameSlot=rec.data.events.filter(e=>e.date===date&&e.venueId===venue.id);
 const candidates=planner?sameSlot.filter(e=>plannerOwnsEvent(planner,e)):sameSlot;
 if(planner&&sameSlot.length&&!candidates.length)return {status:"unmatched",message:"No matching event assigned to this Planner. Ask Operations to assign or link the event."};
 let selected=null,matchMethod="";
 if(eventId){
  selected=candidates.find(e=>e.id===eventId)||null;
  if(!selected)return {status:"unmatched",message:"The selected planning event does not match this PO's venue and date."};
  matchMethod="user-selected";
 }else if(candidates.length){
  const eventNumber=matchText(plan.eventNumber||"");
   const numbered=eventNumber?candidates.filter(e=>matchText(e.no)===eventNumber):[];
   if(numbered.length===1){selected=numbered[0];matchMethod="event-number";}
   else{
    const incoming=poSessionInputs(plan);
    const manualNumberConflict=eventNumber&&candidates.some(e=>e.manualNo&&e.no&&matchText(e.no)!==eventNumber);
    const compatible=manualNumberConflict?[]:candidates.filter(e=>sessionMatch(e,incoming).compatible);
    const exact=compatible.filter(e=>sessionMatch(e,incoming).exact);
    if(exact.length===1){selected=exact[0];matchMethod="session-pax-hall";}
    else if(compatible.length===1){selected=compatible[0];matchMethod=incoming.length?"session-compatible":"venue-date";}
    else{
     const candidateLinks=await links(db,candidates),refs=await bookingReferences(db,candidates,[venue]);
     return {status:"review",message:"More than one planning event may match, or an Event No. differs. Select the correct event before linking.",candidates:candidates.map(e=>({...candidateSummary(e,venue,candidateLinks.get(e.id)),bookingCode:refs.get(e.id),importRef:e.importRef,brideName:e.brideName,groomName:e.groomName}))};
    }
   } }else{
  if(venueArchived(rec.data,venue.id))return {status:"review",message:"Venue is archived. Restore it before creating a new Planning event."};
  const id=crypto.randomUUID(),planId=E.datePlan(rec.data,date,rec.data.events.map(e=>e.date),prefix=>prefix+crypto.randomUUID().slice(0,8)).id;
  const created=E.blankEvent(id,planId,date,rec.data.workflow);
  created.ownerAccountId=actor;
  if(planner?.planner_contact_id)created.plannerId=planner.planner_contact_id;
  created.venueId=venue.id;created.no=txt(plan.eventNumber,48);created.manualNo=!!created.no;created.title=txt(plan.eventName,100);
  created.hall=txt(dict(plan.halls).Default,65);created.sessions=poSessionInputs(plan);
  created.dayContactId=optionalKey(plan.contactOnDayId);created.dayName=txt(plan.contactOnDayName,80);created.dayPhone=txt(plan.contactOnDayPhone,35);
  syncPOEvent(created,plan,venue,true);rec.data.events.push(created);
  if(planner){
   const used=new Set(rec.data.events.filter(e=>e.id!==id&&e.date===date).map(e=>String(e.no).toLowerCase()));
   if(!created.manualNo||used.has(created.no.toLowerCase())){
    let next=1;while(used.has(String(next)))next++;created.no=String(next);created.manualNo=false;
   }
  }else M.autoNumbers({events:rec.data.events,venues:masters.venues});
  selected=created;matchMethod="new-event";
 }
 const eventLinks=selected?await links(db,[selected]):new Map(),linked=eventLinks.get(selected?.id),alreadyLinked=linked?.id===orderId;
 if(linked&&!alreadyLinked)return {status:"review",message:"This planning event already has a linked PO. Open the existing PO instead of creating another.",candidates:[candidateSummary(selected,venue,linked)]};
 const target=rec.data.events.find(e=>e.id===selected.id);
 if(planner&&!plannerOwnsEvent(planner,target))return {status:"unmatched",message:"This event is not assigned to this Planner."};
 if(protectedEvent(target)){
  if(!protectedPO(plan)||plan.planningEventId!==target.id||JSON.stringify(plan.packagePolicy.alcoholService||null)!==JSON.stringify(target.approvedDrinksPackages.alcoholService||null)||JSON.stringify(plan.packagePolicy.premiumMixerUpgrade||null)!==JSON.stringify(target.approvedDrinksPackages.mixerActivation?.quote||null))return {status:"review",message:"Build the PO from the approved event service or premium format before linking."};
  if(plan.planningInputStamp!==await inputStamp(target,venue))return {status:"conflict",message:"Approved planning inputs changed. Refresh the linked event before saving."};
  assertProtectedPlanningQuantities(plan,target);
 }
 const changed=syncPOEvent(target,plan,venue,false);
 // A changed saved warehouse allocation needs review even if no sheet was printed.
 const dispatchChanged=alreadyLinked&&warehouseChanged;
 if(dispatchChanged)target.dispatch=["Printed","Needs reprint"].includes(target.dispatch)?"Needs reprint":"Needs review";
 let data=rec.data;
 if(changed||dispatchChanged){
  if(planner){
   const workflow=cleanWorkflow(rec.data.workflow,rec.data.workflow);
   const venues=[...masters.venues,...(rec.data.temporaryVenues||[])].map(v=>pickVenue(v,rec.data));
   const next=cleanEvent(target,target,true,workflow,{...masters,venues,fields:rec.data.fields,workflow,staffMatrix:rec.data.staffMatrix});
   data={...rec.data,events:rec.data.events.map(e=>e.id===target.id?next:e)};
  }else data=cleanState(rec.data,rec.data,masters,true);
  data.events.sort((a,b)=>a.date.localeCompare(b.date)||String(a.no||"").localeCompare(String(b.no||""),undefined,{numeric:true}));
 }
 const payload=JSON.stringify(data),stateChanged=payload!==original;
 const event=data.events.find(e=>e.id===target.id)||target,v=venue,stamp=await inputStamp(event,v);
 const expectedRevision=stateChanged?rec.revision+1:rec.revision;
 const statements=[];
 if(stateChanged)statements.push(stateWrite(db,rec,payload,actor));
 if(alreadyLinked)statements.push(db.prepare("UPDATE weekly_planning_po_links SET input_stamp=? WHERE order_id=? AND event_id=? AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?)").bind(stamp,orderId,event.id,expectedRevision));
 else statements.push(db.prepare("INSERT INTO weekly_planning_po_links(event_id,order_id,input_stamp) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?)").bind(event.id,orderId,stamp,expectedRevision));
 return {status:matchMethod==="new-event"?"created":"linked",matchMethod:eventLinks.get(event.id)?.id===orderId?"existing-link":matchMethod,eventId:event.id,planId:event.planId,stamp,event:poEventView(event),venue:pickVenue(v,data),message:matchMethod==="new-event"?"Created a Planning event from the saved PO.":"Linked the saved PO to the matching Planning event.",statements,stateChanged,expectedRevision};
}

async function standaloneCCLG(request,env,session,access,path){
 const db=env.DB,method=request.method,id=path[1],mail=!!path[2],admin=access.role==="OPM";
 if(access.exclusive||!can(session,"orders"))return fail("ROLE_FORBIDDEN",403);
 if(!id&&method==="GET"){
  const rows=await db.prepare("SELECT id,title,venue,event_date,revision,COALESCE(json_extract(payload,'$.kind'),'CCLG') AS kind FROM cclg_orders WHERE (?=1 OR created_by=?) ORDER BY updated_at DESC,id LIMIT 150").bind(admin?1:0,session.id).all();
  return json({ok:true,orders:rows.results||[]});
 }
 const row=id?await db.prepare("SELECT id,title,venue,event_date,revision,payload FROM cclg_orders WHERE id=? AND (?=1 OR created_by=?)").bind(id,admin?1:0,session.id).first():null;
 if(id&&!row)return fail("CCLG_ORDER_NOT_FOUND",404);
 if(mail&&method==="POST"){
  if(!can(session,"orders","edit"))return fail("ROLE_FORBIDDEN",403);
  const metadata=JSON.parse(row.payload),venue={id:row.id,name:row.venue},lookup=await loadLookupMasters(db);
  const event={...metadata,id:row.id,venueId:row.id,date:row.event_date,title:row.title,no:({Linen:"LIN",Furniture:"FUR",Ice:"ICE",CCLG:"CCLG"}[metadata.kind]||"CCLG")+"-"+row.id.slice(0,8).toUpperCase()};
  return planningMailRoute(request,env,session,{events:[event]},[venue],lookup,{onlyKind:"cclg"});
 }
 if(!mail&&id&&method==="GET")return json({ok:true,order:{...row,...JSON.parse(row.payload),payload:undefined}});
 if(mail||!((!id&&method==="POST")||(id&&method==="PATCH")))return fail("METHOD_NOT_ALLOWED",405);
 if(!can(session,"orders",id?"edit":"add"))return fail("ROLE_FORBIDDEN",403);
 try{
  const body=await request.text();
  if(body.length>320000)return fail("CCLG_ORDER_TOO_LARGE",413);
  const input=JSON.parse(body),title=txt(input.title,100)||bad(),venue=txt(input.venue,150)||bad(),eventDate=cleanDate(input.date);
  const sessions=unique(array(input.sessions,6).map(s=>({name:select(s.name,planningMeals),pax:q(s.pax,100000),hall:txt(s.hall,65)})),s=>s.name);
  if(!sessions.length)return fail("CCLG_SESSION_REQUIRED");
  const kind=select(input.kind,["CCLG","Linen","Furniture","Ice"],"CCLG"),prior=row?JSON.parse(row.payload):null;
  if(prior&&(prior.kind||"CCLG")!==kind)return fail("INVALID_CCLG_ORDER_TYPE");
  const cclg=cleanOrder(input.cclg,kind);
  if(cclg?.customLines?.length)return fail("FINANCE_CUSTOM_EXTRAS_REQUIRE_LINKED_EVENT");
  if(!cclg||Object.keys(cclg.sessions).some(name=>!sessions.some(s=>s.name===name)))return fail("INVALID_CCLG_ORDER");
  if(id&&input.expectedRevision!==row.revision)return fail("REVISION_CONFLICT",409);
  const [ccMasters,ccRecord]=await Promise.all([masterData(db),stored(db)]);
  if(cclg.deliveries.some(d=>d.supplierOffer))await loadReviewedCCLGOffers(db,ccMasters);
  updateCCLGRouting({cclg,date:eventDate,sessions},prior,{...ccMasters,cclgRules:ccRecord.data.cclgRules},poLocations(ccMasters.productRows,ccMasters.vendorRows,ccRecord.data.warehouseMatches),"cclg",kind);
  const contact=ccMasters.people.find(p=>p.id===input.contactId);
  const payload=JSON.stringify({sessions,cclg,kind,deliveryAddress:txt(input.deliveryAddress,350),contactId:contact?.id||"",dayName:contact?.name||"",dayPhone:contact?.phone||""});
  if(!id){
   const created=crypto.randomUUID();
   await db.prepare("INSERT INTO cclg_orders(id,created_by,title,venue,event_date,revision,payload) VALUES(?,?,?,?,?,1,?)").bind(created,session.id,title,venue,eventDate,payload).run();
   return json({ok:true,id:created,revision:1},201);
  }
  const saved=await db.prepare("UPDATE cclg_orders SET title=?,venue=?,event_date=?,payload=?,revision=revision+1,updated_at=unixepoch() WHERE id=? AND revision=? AND (?=1 OR created_by=?)").bind(title,venue,eventDate,payload,id,row.revision,admin?1:0,session.id).run();
  return saved.meta?.changes?json({ok:true,id,revision:row.revision+1,routingUpdates:cclg.routingUpdates||[]}):fail("REVISION_CONFLICT",409);
 }catch(e){return fail("INVALID_CCLG_ORDER");}
}

function staffingGuard(input,old,session){
 if(can(session,"staffTiming","edit"))return preserveLegacyKitchenStaffing(input,old);
 const safe={...input};
 for(const key of ["staffing","staffNote","waiterShifts","barShifts","specialShifts","financeStaffShifts","calc"])safe[key]=old?.[key];
 return safe;
}

// Create and update a canonical Planning event from the Event Sheet workspace.
// This does not create a supplier PO, staffing assignment or approved sheet.
const sheetCanAdd=(session,access)=>["Planner","OPM"].includes(access.role)&&can(session,"eventSheets","add")&&can(session,"planning","view");
const sheetCanEdit=(session,access,event)=>can(session,"eventSheets","edit")&&can(session,"planning","edit")&&
 (access.role==="OPM"||access.role==="Planner"&&plannerOwnsEvent(session,event));
const sheetName=v=>M.norm(String(v||""));
function splitPax(row){
 const fields={};
 for(const key of ["children","drinksPax"]){
  if(row[key]==null||row[key]==="")continue;
  if(!Number.isSafeInteger(row[key])||row[key]<0||row[key]>100000||key==="children"&&row[key]>row.pax)bad("Check child and drinks guest counts.");
  fields[key]=row[key];
 }
 return fields;
}
const sheetInputSessions=input=>{
 if(!Array.isArray(input)||input.length>20)bad("INVALID_EVENT_SESSIONS");
 const seen=new Set();
 return input.map(row=>{
  const name=txt(row?.name,48),hall=txt(row?.hall,65),pack=select(row?.pack,E.PACKAGES,"No drinks"),pax=q(row?.pax,100000);
  if(!name)bad("Enter the meal/session name.");
  const key=sheetName(name);
  if(seen.has(key))bad("Duplicate meal/session names.");
  seen.add(key);
  return {name,pax,hall,pack,...splitPax(row),...(/^([01]\d|2[0-3]):[0-5]\d$/.test(row.sessionTime)?{sessionTime:row.sessionTime}:{}),...(counterServiceKind(row.style,row.courseSelection)?{counters:1}:{}),...(normalizeSessionService(row)||bad("Invalid meal service selection."))};
 });
};
function chooseSheetVenue(data,masters,{venueId="",venueName="",newVenue=null,hall=""},old=null,date="",canRegister=false){
 const existing=[...masters.venues,...(data.temporaryVenues||[]).filter(v=>v.registered===true||v.id===old?.venueId)].map(v=>({...v,...data.venueProfiles?.[v.id]}));
 const name=txt(venueName,150);
 if(!name&&venueId){
  const found=existing.find(v=>v.id===venueId);
  if(!found)bad("UNKNOWN_EVENT_VENUE");
  if(!venueAssignmentAllowed(data,found.id,old,date))bad("VENUE_ARCHIVED");
  return {venueId:found.id};
 }
 if(!name)bad("Choose an existing venue or enter a new one.");
 const match=findVenueRegistration(existing,venueId,name);
 if(match.error)bad(match.error);
 if(match.venue){if(!venueAssignmentAllowed(data,match.venue.id,old,date))bad("VENUE_ARCHIVED");return {venueId:match.venue.id};}
 if(newVenue!==null&&(!newVenue||typeof newVenue!=="object"||!["one-time","register"].includes(newVenue.mode)))bad("INVALID_NEW_VENUE");
 const register=newVenue?.mode==="register";
 const fields=activeVenueFields(data);
 if(register&&!canRegister)bad("VENUE_REGISTRATION_FORBIDDEN");
 if(register&&!completeVenueRegistration(newVenue.profile,fields,E.HIRE,E.FACILITY_STATES))bad("Complete the venue hire type, staffing tier, halls and every availability field before registering.");
 if((data.temporaryVenues||[]).length>=1300)bad("TOO_MANY_TEMPORARY_VENUES");
 const id="temp-"+crypto.randomUUID();
 const venue={id,name,halls:[],hire:"",temporary:true,registered:register,facilities:{}};
 if(register){
  const profile=cleanVenueProfile(newVenue.profile,fields);allocateVenueCode(profile,venue,data,masters);
  if(profile.hire==="Dry Hire"&&fields.some(f=>isCCLGCoveredFacility(f)&&profile.facilities[f]?.status!=="Not provided"))bad("Dry Hire requires CCLG availability fields to be Not provided.");
  data.venueProfiles={...data.venueProfiles,[id]:profile};
 }else{venue.shortCode=suggestVenueCode(name,reservedCodes(masters.venues,data));if(hall)venue.halls=[txt(hall,65)];}
 data.temporaryVenues=[...(data.temporaryVenues||[]),venue];
 return {venueId:id,temporaryVenue:venue};
}

function sheetVisibleConflict(session,access,event){
 return access.role!=="Planner"||plannerOwnsEvent(session,event);
}
export async function salesVenueDirectory(db,venues,includeArchived=false){
 const {data}=await stored(db);
 const profiles=[...venues,...(data.temporaryVenues||[]).filter(v=>v.registered===true)];
 return profiles.filter(v=>includeArchived||!venueArchived(data,v.id)).map(v=>{
  const profile=data.venueProfiles?.[v.id];
  return {id:v.id,wasteManagement:profile?.wasteManagement||v.wasteManagement,standingCapacity:profile?.standingCapacity,sittingCapacity:profile?.sittingCapacity,name:profile?.name||v.name,shortCode:displayCode(v,profile),archived:venueArchived(data,v.id)}
 })
}
export async function eventSheetCreationOptions(db,session,access,forProposal=false){
 if(!sheetCanAdd(session,access))return {ok:false,error:"ROLE_FORBIDDEN",status:403};
 const [rec,masters]=await Promise.all([stored(db),masterData(db)]);
 const visible=access.role==="Planner"?plannerEvents(rec.data.events,session):rec.data.events;
 const temporary=temporaryFor(rec.data.temporaryVenues||[],visible);
 return {ok:true,venues:[...masters.venues,...temporary.filter(v=>v.registered===true)].filter(v=>!venueArchived(rec.data,v.id)).map(v=>pickVenue(v,rec.data)).map(v=>({id:v.id,name:v.name,shortCode:v.shortCode,halls:v.halls||[],...(forProposal?{wasteManagement:v.wasteManagement,address:v.address||"",contact:[v.contactName,v.contactPhone].filter(Boolean).join(" · "),hallProfiles:v.hallProfiles||[],facilities:Object.entries(v.facilities||{}).filter(([,x])=>x.status&&x.status!=="Unknown").map(([k,x])=>k+" · "+x.status+(x.amount?" × "+x.amount:"")),hire:v.hire}:{} )})),
  canCreate:true,canRegisterVenue:can(session,"venueProfiles","add"),venueFields:activeVenueFields(rec.data),hireTypes:E.HIRE,facilityStates:E.FACILITY_STATES,eventTypes:EVENT_TYPES,revision:rec.revision};
}
export async function checkEventSheetDuplicate(db,session,access,input,{excludeId=""}={}){
 if(!sheetCanAdd(session,access)&&!["OPM","GM"].includes(access.role))return {ok:false,error:"ROLE_FORBIDDEN",status:403};
 try{
  const rec=await stored(db),masters=await masterData(db);
  const dateValue=cleanDate(input?.date);
  const existing=rec.data.events.find(e=>e.id===excludeId);
  if(existing&&sheetCanEdit(session,access,existing)&&eventNumberInUse(rec.data.events,existing,txt(input?.eventNo??existing.no,48)))return {ok:false,error:"EVENT_NUMBER_IN_USE",status:409};
  const probe=structuredClone(rec.data),venue=chooseSheetVenue(probe,masters,input||{},existing,dateValue,can(session,"venueProfiles","add"));
  const sessions=sheetInputSessions(input?.sessions||[]);
  const candidate={date:dateValue,venueId:venue.venueId,sessions,hall:txt(input?.hall||"",65)};
  const conflicts=eventSheetConflicts(rec.data.events,candidate,{excludeId,
   canView:e=>sheetVisibleConflict(session,access,e)});
  return {ok:true,conflicts,message:eventSheetConflictSummary(conflicts)};
 }catch(error){return {ok:false,error:error.message||"INVALID_EVENT",status:422};}
}

export async function syncPlanningEventFromSheet(db,session,access,input){
 try{
  const rec=await stored(db),old=rec.data.events.find(e=>e.id===input?.eventId);
  if(!old)return {ok:false,error:"PLANNING_EVENT_NOT_FOUND",status:404};
  if(!sheetCanEdit(session,access,old))return {ok:false,error:"ROLE_FORBIDDEN",status:403};
  if(!Number.isSafeInteger(input?.expectedRevision)||input.expectedRevision!==rec.revision)
   return {ok:false,error:"PLANNING_REVISION_CONFLICT",status:409};
  const master=input?.details;
  if(!master||typeof master!=="object"||Array.isArray(master))
   return {ok:false,error:"INVALID_EVENT_DETAILS",status:422};
  const data=structuredClone(rec.data),masters=await masterData(db);
  const title=txt(master.title||"",100),dateValue=cleanDate(master.date);
  const hall=txt(master.hall||"",65),arrivalTime=txt(master.arrivalTime||"",5);
  const sessions=sheetInputSessions(master.sessions||[]);
  for(const meal of sessions){
   const previous=old.sessions.find(v=>sheetName(v.name)===sheetName(meal.name));
   if(!meal.sessionTime&&previous?.sessionTime)meal.sessionTime=previous.sessionTime;
  }
  const eventType=select(master.eventType,["",...EVENT_TYPES],"");
  const eventNo=txt(master.eventNo??old.no,48)||old.no;
  if(eventNumberInUse(rec.data.events,old,eventNo))
   return {ok:false,error:"EVENT_NUMBER_IN_USE",status:409};
  const venue=chooseSheetVenue(data,masters,master,old,dateValue,can(session,"venueProfiles","add"));
  const candidate={date:dateValue,venueId:venue.venueId,sessions,hall};
  const conflicts=eventSheetConflicts(rec.data.events,candidate,{excludeId:old.id,
   canView:e=>sheetVisibleConflict(session,access,e)});
  if(conflicts.length&&!(input?.confirmDuplicate===true&&txt(input?.duplicateReason||"",300))){
   return {ok:false,error:"POTENTIAL_DUPLICATE_EVENT",status:409,conflicts,
    message:eventSheetConflictSummary(conflicts)};
  }
  let planId=old.planId;
  const currentPlan=(data.plans||[]).find(p=>p.id===old.planId);
  if(!currentPlan||dateValue<currentPlan.start||dateValue>currentPlan.end){
   const plan=E.datePlan(data,dateValue,data.events.map(e=>e.date),prefix=>prefix+crypto.randomUUID().slice(0,8));
   planId=plan.id;
  }
  const raw={...old,title,date:dateValue,venueId:venue.venueId,planId,hall,arrivalTime,
   eventType,sessions,brideName:master.brideName??old.brideName,groomName:master.groomName??old.groomName,dayName:txt(master.dayName??old.dayName??"",80),
   dayPhone:txt(master.dayPhone??old.dayPhone??"",35),
   no:eventNo||old.no,manualNo:eventNo!==old.no?true:old.manualNo===true};
  const workflow=cleanWorkflow(data.workflow,data.workflow);
  const next=cleanEvent(staffingGuard(raw,old,session),old,access.role==="OPM",workflow,{
   ...masters,venues:[...masters.venues,...(data.temporaryVenues||[])].map(v=>pickVenue(v,data)),
   fields:data.fields||baseFields,workflow,staffMatrix:data.staffMatrix
  });
  // Preserve the original confirmation signature until timings are reviewed.
  const rooms=alignHalls({eventInfo:next,barSessionTimings:next.barSessionTimings,customMealTimings:next.customMealTimings},{},old);
  for(const key of ["barSessionTimings","customMealTimings"])if(rooms[key])next[key]=rooms[key];
  next.ownerAccountId=old.ownerAccountId;
  next.plannerId=old.plannerId;
  const impactful=JSON.stringify([old.date,old.venueId,old.hall,old.sessions,old.arrivalTime,old.no])!==
   JSON.stringify([next.date,next.venueId,next.hall,next.sessions,next.arrivalTime,next.no]);
  if(impactful){
   E.markChange(next,true);
   next.readyRevision=0;
   next.readyStamp="";
  }
  const unchanged=JSON.stringify(next)===JSON.stringify(old)&&JSON.stringify(data.temporaryVenues||[])===
   JSON.stringify(rec.data.temporaryVenues||[]);
  if(unchanged)return {ok:true,unchanged:true,revision:rec.revision,eventId:old.id};
  data.events=data.events.map(e=>e.id===old.id?next:e);
  const result=await stateWrite(db,rec,JSON.stringify(data),session.id).run();
  if(!result.meta?.changes)return {ok:false,error:"PLANNING_REVISION_CONFLICT",status:409};
  return {ok:true,eventId:old.id,revision:rec.revision+1,impactful,
   ordersNeedReview:impactful,message:impactful?
    "Planning updated; dependent POs and dispatch require review before issue.":
    "Planning event details synchronized."};
 }catch(error){return {ok:false,error:error.message||"INVALID_EVENT_DETAILS",status:422};}
}
export async function createPlanningEventFromSheet(db,session,access,request,fromProposal=false){
 if(!sheetCanAdd(session,access))return {ok:false,error:"ROLE_FORBIDDEN",status:403};
 try{
  const rec=await stored(db);
  const inputs=fromProposal&&Array.isArray(request)?request:[request],created=[];
  if(!inputs.length||inputs.length>20||rec.data.events.length+inputs.length>1300)return {ok:false,error:"EVENT_LIMIT_REACHED",status:409};
  const masters=await masterData(db);
  const data=structuredClone(rec.data);
  for(const input of inputs){
  const dateValue=cleanDate(input?.date);
  const title=txt(input?.title||"",100);
  const sessions=sheetInputSessions(input?.sessions||[]);
  const venue=chooseSheetVenue(data,masters,input||{},null,dateValue,can(session,"venueProfiles","add"));
  const hall=txt(input?.hall||"",65);
  const candidate={date:dateValue,venueId:venue.venueId,sessions,hall};
  const conflicts=eventSheetConflicts(data.events,candidate,{canView:e=>sheetVisibleConflict(session,access,e)});
  if(conflicts.length&&!(input?.confirmDuplicate===true&&txt(input?.duplicateReason||"",300))){
   return {ok:false,error:"POTENTIAL_DUPLICATE_EVENT",status:409,conflicts,
    message:eventSheetConflictSummary(conflicts)};
  }
  const plan=E.datePlan(data,dateValue,data.events.map(e=>e.date),prefix=>prefix+crypto.randomUUID().slice(0,8));
  const id=crypto.randomUUID();
  const raw=E.blankEvent(id,plan.id,dateValue,data.workflow);
  Object.assign(raw,{...(fromProposal?{brideName:input.brideName||"",groomName:input.groomName||""}:{}),title,eventType:select(input?.eventType,["",...EVENT_TYPES],""),
   venueId:venue.venueId,hall,sessions,arrivalTime:txt(input?.arrivalTime||"",5),
   plannerId:access.role==="Planner"?session.planner_contact_id||"":""});
  const workflow=cleanWorkflow(data.workflow,data.workflow);
  const allVenues=[...masters.venues,...(data.temporaryVenues||[])];
  const next=cleanEvent(raw,null,access.role==="OPM",workflow,{
   ...masters,venues:allVenues.map(v=>pickVenue(v,data)),fields:data.fields||baseFields,
   workflow,staffMatrix:data.staffMatrix
  });
  next.ownerAccountId=session.id;
  for(let n=1;!next.no;n++)if(!data.events.some(e=>e.no===String(n)))next.no=String(n);
  data.events=[...data.events,next];
  created.push({next,input,duplicate:!!conflicts.length});
  }
  const result=await stateWrite(db,rec,JSON.stringify(data),session.id).run();
  if(!result.meta?.changes)return {ok:false,error:"PLANNING_REVISION_CONFLICT",status:409};
  let sheetReady=true;
  for(const {next,input} of created){
  const initialSheet={...(next.brideName?{brideName:next.brideName}:{}),...(next.groomName?{groomName:next.groomName}:{}),...(fromProposal&&input.arrangementNotes?{specialRequests:input.arrangementNotes}:{}),...(fromProposal&&input.mealInstructions?.length?{mealInstructions:input.mealInstructions}:{}),
   ...(fromProposal&&input.menus?.length?{menus:input.menus}:{}),
   ...(fromProposal&&input.drinks?.length?{packageNotes:input.drinks.map(x=>[x.session,x.name,...x.items].join(" · ")).join("\n").slice(0,1800)}:{}),eventType:next.eventType||"",eventInfo:{
   ...(fromProposal?{clientContactEmail:txt(input.clientContactEmail||"",240),clientContactName:txt(input.clientContactName||"",80),clientContactPhone:txt(input.clientContactPhone||"",35)}:{}),
   date:next.date,title:next.title||"",eventNo:next.no,venueId:next.venueId,venueName:"",
   hall:next.hall||"",arrivalTime:next.arrivalTime||"",dayName:next.dayName||"",
   dayPhone:next.dayPhone||"",sessions:next.sessions.map(x=>({name:x.name,pax:x.pax,...splitPax(x),hall:x.hall,pack:x.pack,...normalizeSessionService(x)}))
  }};

  try{
   const saved=await db.prepare("INSERT INTO ops_event_sheet(event_id,revision,status,payload,updated_by) VALUES(?,1,'Draft',?,?) ON CONFLICT(event_id) DO NOTHING")
    .bind(next.id,JSON.stringify(initialSheet),session.id).run();
   sheetReady=sheetReady&&!!saved.meta?.changes;
  }catch{
   // The canonical Planning event was created; allow the user to retry draft save.
   sheetReady=false;
  }
  }
  const {next}=created[0];
  return {ok:true,...(created.length>1?{ids:created.map(x=>x.next.id)}:{}),id:next.id,eventNo:next.no,date:next.date,venueId:next.venueId,sheetReady,
   message:sheetReady?"New event and Draft Event Sheet created in Weekly Planning.":
    "Planning event created. Event Sheet draft storage was unavailable; review and save the draft again.",
   duplicateAcknowledged:created.some(x=>x.duplicate)};
 }catch(error){return {ok:false,error:error.message||"INVALID_EVENT",status:422};}
}


const allocationRoles={floorAgency:"Floor waiter",barAgency:"Bar staff",barLead:"Bar staff"};
export const eventViewAccess=(session,role)=>["OPM","GM"].includes(role)&&can(session,"planning");
const BATCH_FIELDS={floorAgency:"Floor agency",barAgency:"Bar agency",barLead:"Bar team lead",plannerId:"Planner",managerId:"Event Manager",teamId:"Staffing agency",drinkSupplier:"Drinks supplier",CCG:"CCLG supplier",Linen:"Linen supplier",Ice:"Ice supplier",Furniture:"Furniture supplier"};
function batchFieldRights(session,role){
 if(!["OPM","GM","Planner"].includes(role)||!can(session,"planning","edit")||!can(session,"batchAssign","edit"))return [];
 return Object.keys(BATCH_FIELDS).filter(k=>Object.hasOwn(allocationRoles,k)?eventViewAccess(session,role)&&can(session,"staffTiming","edit"):k==="plannerId"?role!=="Planner":
  ["managerId","teamId"].includes(k)?can(session,"staffTiming","edit"):
  k==="drinkSupplier"?role==="OPM"&&can(session,"orders","edit"):can(session,"orders","edit"));
}
function batchRights(session,role){
 const batchFields=batchFieldRights(session,role);
 return {eventView:eventViewAccess(session,role),batchFields,batchOverwrite:batchFields.length>0&&can(session,"batchAssignOverwrite","edit")};
}
function batchChoices(view,k){
 if(k==="barLead")return (view.staffRecords||[]).filter(r=>r.active!==false&&M.roleFits("Bar staff",r.role)).map(x=>[x.id,x.name]);
 if(Object.hasOwn(allocationRoles,k))return view.teams.filter(t=>t.active!==false&&M.agencySupportsRole(t,allocationRoles[k])).map(x=>[x.id,x.name]);
 if(k==="plannerId")return view.people.map(x=>[x.id,x.name]);
 if(k==="managerId")return view.managers.map(x=>[x.id,x.name]);
 if(k==="teamId")return view.teams.map(x=>[x.id,x.name]);
 return M.contactsFor(view,M.supplierType(k==="drinkSupplier"?"Drinks":k)).map(x=>[x.name,x.name]);
}
const bookingEditable=new Set(["Check availability","To assign","Supplier assigned"]);
const staffingEditable=new Set(["To plan","Planned"]);
function effectiveBooking(view,e,k){
 const b=e.bookings?.[k];
 return b?.userSet||b?.status&&b.status!=="Not required"?b.status:M.bookingDefault(view,e,k);
}
export function buildBatchAssignments(events,allocations,{view,overwrite=false,locked=new Set(),linked=new Set()}){
 const rows=[],updates=new Map();
 for(const old of events){
  const e=E.clone(old);
  const add=(field,before,after,reason="")=>rows.push({eventId:e.id,field,before:before||"",after:after||"",status:reason?"skipped":"change",reason});
  const consider=(k,before,after,reason,apply)=>{
   if(reason){add(k,before,after,reason);return false;}
   if(before===after){add(k,before,after,"Already assigned");return false;}
   if(before&&!overwrite){add(k,before,after,"Existing allocation retained");return false;}
   apply();add(k,before,after);return true;
  };
  const eventLocked=locked.has(e.id)||!!e.approvedDrinksPackages;
  const general=eventLocked?"Event approval or release requires individual review":"";
  let changed=false;
  // Explicit Linen allocation first, so a CCLG change cannot overwrite it.
  const ordered=Object.keys(allocations).sort((a,b)=>Number(b==="Linen")-Number(a==="Linen"));
  for(const k of ordered){
   const value=allocations[k];
   if(k==="plannerId"){
    changed=consider(k,e.plannerId,value,general,()=>{e.plannerId=value;})||changed;
   }else if(Object.hasOwn(allocationRoles,k)){
    const staff=e.staffing||{},role=allocationRoles[k],lead=k==="barLead",floor=k==="floorAgency";
    const prior=lead?E.staffAssignment(staff,role):staff.roleAgencies?.[role]||(!floor&&staff.roleAgencies?.Bartender)||"";
    const shifts=floor?e.waiterShifts:e.barShifts;
    const person=view.staffRecords?.find(r=>r.id===(lead?value:E.staffAssignment(staff,role)));
    const agency=lead?staff.roleAgencies?.[role]||staff.roleAgencies?.Bartender:value;
    const reason=general||(!staffingEditable.has(staff.status)?"Staffing confirmed":shifts?.length?"Review existing shifts individually":
      person?.agencyId&&agency&&person.agencyId!==agency?"Staff and agency do not match":"");
    changed=consider(k,prior,value,reason,()=>{
     const field=lead?"assignments":"roleAgencies";
     e.staffing={...staff,[field]:{...staff[field],[role]:value}};
    })||changed;
   }else if(k==="teamId"||k==="managerId"){
    const s=e.staffing||{};
    const reason=general||(!staffingEditable.has(s.status)?"Staffing already confirmed, awaiting confirmation or not editable":"");
    changed=consider(k,s[k],value,reason,()=>{e.staffing={...s,[k]:value};})||changed;
   }else if(k==="drinkSupplier"){
    const reason=general||(linked.has(e.id)?"Saved Drinks PO requires individual review":!["To order"].includes(e.drinkOrder)?"Drinks order not editable":"");
    changed=consider(k,e.drinkSupplier,value,reason,()=>{e.drinkSupplier=value;})||changed;
   }else{
    const b=e.bookings?.[k]||{},order=e[({CCG:"cclg",Linen:"linen",Ice:"ice",Furniture:"furniture"})[k]];
    const status=effectiveBooking(view,e,k);
    const before=k==="Linen"&&!b.supplierOverridden?(e.bookings?.CCG?.supplier||b.supplier):b.supplier;
    let reason=general||(!bookingEditable.has(status)?"Booking not required, sent, confirmed or not editable":order?.finalised||order?.deliveries?.length?"Saved supplier PO requires individual review":"");
    const linen=e.bookings?.Linen||{},linenStatus=effectiveBooking(view,e,"Linen");
    const inherited=k==="CCG"&&!linen.supplierOverridden&&linenStatus!=="Not required";
    const linenBefore=e.bookings?.CCG?.supplier||linen.supplier||"";
    if(inherited&&linenBefore!==value){
     if(!bookingEditable.has(linenStatus)||e.linen?.finalised||e.linen?.deliveries?.length)reason||="Inherited Linen booking requires individual review";
     if(linenBefore&&!overwrite)reason||="Existing inherited Linen allocation retained";
    }
    changed=consider(k,before,value,reason,()=>{
     e.bookings={...e.bookings,[k]:{...b,status,supplier:value,userSet:true,...(k==="Linen"?{supplierOverridden:true}:{})}};
     if(inherited&&linenBefore!==value){
      e.bookings.Linen={...linen,supplier:value};
      add("Linen",linenBefore,value);
     }
    })||changed;
   }
  }
  if(changed){
   E.markChange(e,old.plannerId!==e.plannerId);
   updates.set(e.id,e);
  }
 }
 return {rows,updates};
}
async function batchAssignRoute(request,db,session,access,env){
 const fields=batchFieldRights(session,access.role);
 if(!fields.length)return fail("ROLE_FORBIDDEN",403);
 if(request.method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
 let input;
 try{
  if(!String(request.headers.get("Content-Type")).includes("application/json"))return fail("JSON_REQUIRED",415);
  const raw=await request.text();if(raw.length>32000)return fail("BATCH_TOO_LARGE",413);
  input=JSON.parse(raw);
 }catch{return fail("INVALID_BATCH");}
 if(!input||!["preview","apply"].includes(input.action)||!Array.isArray(input.eventIds)||!input.eventIds.length||input.eventIds.length>200||
  new Set(input.eventIds).size!==input.eventIds.length||input.eventIds.some(id=>typeof id!=="string"||!idPattern.test(id))||
  !input.allocations||typeof input.allocations!=="object"||Array.isArray(input.allocations))return fail("INVALID_BATCH");
 if(input.eventView&&!eventViewAccess(session,access.role))return fail("ROLE_FORBIDDEN",403);
 const allocations=Object.fromEntries(Object.entries(input.allocations));
 if(!Object.keys(allocations).length||Object.keys(allocations).some(k=>!fields.includes(k))||
  Object.values(allocations).some(v=>typeof v!=="string"||!v.trim()||v.length>160))return fail("INVALID_BATCH_ALLOCATION");
 if(input.overwrite!==undefined&&typeof input.overwrite!=="boolean")return fail("INVALID_BATCH");
 const overwrite=input.overwrite===true;
 if(overwrite&&!can(session,"batchAssignOverwrite","edit"))return fail("ROLE_FORBIDDEN",403);
 const [rec,masters]=await Promise.all([stored(db),masterData(db)]);
 if(input.revision!==rec.revision)return fail("PLANNING_REVISION_CONFLICT",409);
 const selected=input.eventIds.map(id=>rec.data.events.find(e=>e.id===id));
 if(selected.some(e=>!e||access.role==="Planner"&&!plannerOwnsEvent(session,e)))return fail("ROLE_FORBIDDEN",403);
 const view=await projected(db,rec,access,masters);
 for(const [k,v] of Object.entries(allocations))if(!batchChoices(view,k).some(([id])=>id===v))return fail("INVALID_BATCH_ALLOCATION");
 const lockSQL="SELECT event_id FROM ops_event_sheet WHERE status<>'Draft' OR planner_approved_at IS NOT NULL OR client_approved_at IS NOT NULL UNION SELECT event_id FROM ops_event_section_release WHERE state='released' UNION SELECT planning_event_id AS event_id FROM ms_events WHERE status='approved'";
 const locked=new Set(((await db.prepare(lockSQL).all()).results||[]).map(x=>x.event_id));
 const linked=new Set((await links(db,selected)).keys());
 const {rows,updates}=buildBatchAssignments(selected,allocations,{view,overwrite,locked,linked});
 const displayRows=rows.map(r=>{
  const e=selected.find(x=>x.id===r.eventId),choices=batchChoices(view,r.field);
  const display=v=>choices.find(([id])=>id===v)?.[1]||v||"Unassigned";
  return {...r,label:BATCH_FIELDS[r.field],eventNo:e.no,date:e.date,venue:view.venues.find(v=>v.id===e.venueId)?.name||"",before:display(r.before),after:display(r.after)};
 });
 const reviewKey=await sha256Hex(JSON.stringify([session.id,rec.revision,input.eventIds,allocations,overwrite,rows,displayRows]));
 const summary={ok:true,reviewKey,rows:displayRows,changedEvents:updates.size,changedFields:rows.filter(x=>x.status==="change").length,skippedFields:rows.filter(x=>x.status==="skipped").length};
 if(input.action==="preview")return json(summary);
 if(input.reviewKey!==reviewKey)return fail("BATCH_PREVIEW_CHANGED",409);
 if(!updates.size)return fail("NO_BATCH_CHANGES",409);
 const data={...rec.data,events:rec.data.events.map(e=>updates.get(e.id)||e)};
 const changedIds=JSON.stringify([...updates.keys()]);
 const drinkIds=JSON.stringify(rows.filter(r=>r.field==="drinkSupplier"&&r.status==="change").map(r=>r.eventId));
 // Compare-and-swap the workbook and recheck concurrent releases/PO creation in the same write.
 const result=await db.prepare("UPDATE weekly_planning_state SET payload=?,revision=revision+1,updated_by=?,updated_at=? WHERE singleton=1 AND revision=? AND NOT EXISTS(SELECT 1 FROM ("+lockSQL+") locks WHERE locks.event_id IN (SELECT value FROM json_each(?))) AND NOT EXISTS(SELECT 1 FROM weekly_planning_po_links WHERE event_id IN (SELECT value FROM json_each(?)))")
  .bind(JSON.stringify(data),session.id,Math.floor(Date.now()/1000),rec.revision,changedIds,drinkIds).run();
 if(!result.meta?.changes)return fail("BATCH_PREVIEW_CHANGED",409);
 return json({...summary,mailOutcomes:[],applied:true,role:access.role,rights:{intro:session.generalManager?"manager":session.policyRole==="GM"?"director":"",edit:can(session,"planning","edit"),add:can(session,"planning","add"),venueAdd:can(session,"venueProfiles","add"),delete:can(session,"planning","delete"),staffEdit:can(session,"staffTiming","edit"),staffView:can(session,"staffTiming"),reportView:can(session,"reports"),...batchRights(session,access.role)},revision:rec.revision+1,csrf:session.csrf_token,state:await projected(db,{revision:rec.revision+1,data},access,masters)});
}

async function savedPlanningMail(env,session,rec,data,events){
 const rights={staff:can(session,"staffTiming","edit"),orders:can(session,"orders","edit")};
 const before=new Map(rec.data.events.map(e=>[e.id,e])),changed=events.filter(e=>changedPlanningMailKinds(before.get(e.id),e,rights).length);
 if(!changed.length)return [];
 // Bound request time and avoid surprising mass emails from bulk master changes.
 if(changed.length>10)return [{status:"Review required",message:"More than 10 events changed; review staffing and supplier emails individually."}];
 try{
  const lookup=await loadLookupMasters(env.DB);
  const venues=[...lookup.venues,...(data.temporaryVenues||[])].map(v=>({...v,...data.venueProfiles?.[v.id]}));
  const stillCurrent=async()=>Number((await env.DB.prepare("SELECT revision FROM weekly_planning_state WHERE singleton=1").first())?.revision)===rec.revision+1;
  const outcomes=[];
  for(const e of changed)outcomes.push(...await notifyPlanningAmendments(env,session,before.get(e.id),e,data,venues,lookup,rights,stillCurrent));
  return outcomes;
 }catch(e){return [{status:"Not sent",message:e.message||"MAIL_REVIEW_REQUIRED"}];}
}
export async function planningRoute(request,env,session,csrfOkay,access){
 const u=new URL(request.url),db=env.DB,method=request.method;
 if(method!=="GET"&&!csrfOkay(request,session))return fail("CSRF_CHECK_FAILED",403);
 const admin=access.role==="OPM";
 access={...access,session};
 if(u.pathname==="/api/planning/introductions"){
  if(method!=="POST"||!can(session,"planning","edit")||!(session.generalManager||session.policyRole==="GM"))return fail("ROLE_FORBIDDEN",403);
  return welcomeRoute(env,session,await request.json(),await stored(db),{json,fail});
 }
 const removalPath=u.pathname.match(/^\/api\/planning\/event-removal(?:\/([a-z0-9-]{1,64})(\/(?:restore|purge))?)?$/i);
 if(removalPath){
  if(!["OPM","GM","Planner"].includes(access.role)||!can(session,"planning","delete"))return fail("ROLE_FORBIDDEN",403);
  const [_,id,restore]=removalPath,rec=await stored(db);
  const owned=e=>access.role!=="Planner"||plannerOwnsEvent(session,e);
  const response=async saved=>json({ok:true,role:access.role,rights:{intro:session.generalManager?"manager":session.policyRole==="GM"?"director":"",edit:can(session,"planning","edit"),add:can(session,"planning","add"),venueAdd:can(session,"venueProfiles","add"),delete:can(session,"planning","delete"),staffEdit:can(session,"staffTiming","edit"),staffView:can(session,"staffTiming"),reportView:can(session,"reports"),...batchRights(session,access.role)},revision:saved.revision,csrf:session.csrf_token,state:await projected(db,saved,access,await masterData(db))});
  const equipment=["cclg","linen","furniture","ice"];
  const permitted=key=>key==="finance"?admin:equipment.includes(key)?admin&&can(session,"orders","delete"):key==="po"?can(session,"orders","delete"):can(session,"eventSheets","edit");
  try{
   if(!id&&method==="GET"){
    const scope=access.role==="Planner"?" AND ((COALESCE(json_extract(event_json,'$.plannerId'),'')<>'' AND json_extract(event_json,'$.plannerId')=?) OR (COALESCE(json_extract(event_json,'$.plannerId'),'')='' AND json_extract(event_json,'$.ownerAccountId')=?))":"";
    const query=db.prepare("SELECT id,event_json,removed_at,sheet_action,menu_archived,po_archived,json_extract(venue_json,'$.bin.version') binVersion,json_extract(venue_json,'$.bin.partial') partial,json_extract(venue_json,'$.bin.selected') selections FROM ops_event_removal_archive WHERE restored_at IS NULL AND "+currentBin+scope+" ORDER BY removed_at DESC");
    const rows=(await (scope?query.bind(session.planner_contact_id||"",session.id):query).all()).results||[];
    return json({ok:true,revision:rec.revision,events:rows.filter(r=>owned(JSON.parse(r.event_json))).map(r=>{const e=JSON.parse(r.event_json);return {id:r.id,no:e.no,date:e.date,removedAt:r.removed_at,partial:!!r.partial,expires:r.selections?r.removed_at+2592000:null,selected:JSON.parse(r.selections||"[]").filter(permitted),...(admin&&can(session,"planning","edit")&&restoreNumberStatus(rec.data.events,e)==="different-date"?{differentDateNumber:true}:{}),purgeAllowed:admin&&r.binVersion===1,canRestore:JSON.parse(r.selections||"[]").every(permitted)&&(r.sheet_action==="keep"||permitted("sheet"))&&(!r.menu_archived||permitted("menu"))&&(!r.po_archived||permitted("po"))};})});
   }
   if(!id||method!=="GET"&&method!=="POST"||restore&&method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
   if(restore){
    const row=await db.prepare("SELECT * FROM ops_event_removal_archive WHERE id=? AND restored_at IS NULL").bind(id).first();
    if(!row||!owned(JSON.parse(row.event_json)))return fail("PLANNING_EVENT_NOT_FOUND",404);
    if(JSON.parse(row.venue_json||"{}").bin?.selected.some(k=>!permitted(k)))return fail("ROLE_FORBIDDEN",403);
    if(row.sheet_action!=="keep"&&!permitted("sheet")||row.menu_archived&&!permitted("menu")||row.po_archived&&!permitted("po"))return fail("ROLE_FORBIDDEN",403);
    const input=await request.json();
    if(input?.revision!==rec.revision||input?.confirm!==true)return fail("EVENT_RESTORE_CONFLICT",409);
    if(restore.toLowerCase()==="/purge"){
     if(!admin)return fail("ROLE_FORBIDDEN",403);
     await purgeEventBin(db,rec,row,session.id,input);
     return json({ok:true});
    }
    return response(await restoreEventRemoval(db,rec,row,session.id,{keepDifferentDateNumber:admin&&can(session,"planning","edit")&&input.keepDifferentDateNumber===true}));
   }
   const event=rec.data.events.find(e=>e.id===id);
   if(!event||!owned(event))return fail("PLANNING_EVENT_NOT_FOUND",404);
   if(method==="POST")await expireEventBin(db);
   const info=await inspectEventRemoval(db,rec,event,admin);
   if(await db.prepare("SELECT 1 FROM ops_event_removal_archive WHERE event_id=? AND restored_at IS NULL AND "+currentBin).bind(id).first())info.blockers.push("Restore the existing Recycle Bin entry before removing more items from this event.");
   const reserved=new Set((await db.prepare("SELECT event_id FROM ops_event_removal_archive WHERE restored_at IS NULL AND event_id IN (?,?,?,?,?,?) AND "+currentBin).bind(...["sheet","po",...equipment].map(k=>id+":"+k)).all()).results.map(r=>r.event_id));
   const complete=(!info.protectedCount||admin||access.role==="GM")&&info.choices.every(c=>permitted(c.key))&&(!info.menus.length||permitted("menu"))&&(!info.po||permitted("po"));
   const individual=info.choices.filter(c=>!reserved.has(id+":"+c.key)&&permitted(c.key)&&["sheet","po",...equipment].includes(c.key)&&(!info.protectedCount||admin)&&
    !(equipment.includes(c.key)&&(event[c.key]?.finalised||event[c.key]?.deliveries?.some(d=>d.sent||d.issued||d.status==="Sent")))&&
    !(c.key==="po"&&(info.poIssued||!info.po)));
   info.choices=info.choices.filter(c=>permitted(c.key));
   if(method==="GET")return json({ok:true,...publicRemovalPreview(info),individual,complete,...(individual.some(x=>x.key==="po")?{orderId:info.po.order_id,orderRevision:info.po.revision}:{})});
   const input=await request.json();
   if(input?.eventView&&!eventViewAccess(session,access.role))return fail("ROLE_FORBIDDEN",403);
   if(Array.isArray(input?.selected)&&input.selected.some(k=>!permitted(k)))return fail("ROLE_FORBIDDEN",403);
   if(!input?.scope)return fail("EVENT_REMOVAL_PREVIEW_CHANGED",409);
   if(input.scope!=="event"){
    if(!individual.some(c=>c.key===input.scope))return fail("ROLE_FORBIDDEN",403);
   }else if(!complete)return fail("ROLE_FORBIDDEN",403);
   return response(await archiveEventRemoval(db,rec,event,info,input,session.id));
  }catch(e){return fail(/^EVENT_|^INVALID_EVENT_REMOVAL/.test(e.message)?e.message:"EVENT_REMOVAL_SCHEMA_REVIEW",409);}
 }
 const cclgPath=u.pathname.match(/^\/api\/planning\/cclg(?:\/([a-z0-9-]{1,64})(\/mail)?)?$/i);
 if(cclgPath)return standaloneCCLG(request,env,session,access,cclgPath);
 // Dedicated directory boundary: Finance does not gain Planning write permission.
 if(u.pathname==="/api/planning/staff-profiles"){
  if(!["OPM","Finance"].includes(access.role))return fail("ROLE_FORBIDDEN",403);
  const rec=await stored(db);
  const directoryOptions=await loadLookupMasters(db);
  const directoryResponse=(data,revision)=>json({ok:true,revision,travelRates:data.travelRates||{},staffRecords:data.staffRecords||[],teams:data.teams||[],roles:[...new Set([...M.ROLES,"Planner","Driver"])],agencyRoles:M.ROLES,people:(directoryOptions.contacts||[]).map(p=>({id:p.id,name:p.name,phone:p.phone||""})),audit:staffingDirectoryDiagnostics(data)});
  if(method==="GET")return directoryResponse(rec.data,rec.revision);
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  try{
   const raw=await request.text();if(raw.length>500000)return fail("STAFF_DIRECTORY_TOO_LARGE",413);
   const input=JSON.parse(raw);
   if(input.revision!==rec.revision)return fail("PLANNING_REVISION_CONFLICT",409);
   if(input.action==="set-mileage"){
    const next=structuredClone(rec.data),id=input.profileId;
    const before=next.travelRates||{};
    if(typeof id!=="string"||! /^(agency|staff|manager):/.test(id))bad("Select a travel profile.");
    if(input.rate===null&&!Object.hasOwn(before,id))bad("No mileage rate to clear.");
    const rates={...before,[id]:input.rate};
    if(input.rate===null)delete rates[id];
    next.travelRates=travelRates(rates,next.teams||[],next.staffRecords||[],before);
    const [write]=await db.batch([stateWrite(db,rec,JSON.stringify(next),session.id),db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),"","staff-rate",id,"mileage_changed",JSON.stringify({before:before[id]??null,after:next.travelRates[id]??null}),session.id)]);
    if(!write.meta?.changes)return fail("PLANNING_REVISION_CONFLICT",409);
    return directoryResponse(next,rec.revision+1);
   }
   if(input.action==="append-rate"){
    const next=structuredClone(rec.data),kind=input.kind;
    const owner=kind==="manager"?(next.teams||[]).find(t=>t.id===input.parentId):null;
    const profiles=kind==="staff"?next.staffRecords:kind==="agency"?next.teams:kind==="manager"?owner?.managerProfiles:null;
    const index=profiles?.findIndex(p=>p.id===input.profileId)??-1;
    if(index<0)bad("Staff profile not found.");
    const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
    if(typeof input.effectiveDate!=="string"||input.effectiveDate<today)bad("Choose today or a future effective date. Historical rates require a separate review.");
    const old=profiles[index],updated=addProfileRate(kind,old,{effectiveDate:input.effectiveDate,rates:input.rates});
    if(updated.rateHistory.length>250)bad("Rate history limit reached.");
    profiles[index]=updated;
    const [write]=await db.batch([stateWrite(db,rec,JSON.stringify(next),session.id),db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),"","staff-rate",old.id,"rate_added",JSON.stringify({kind,parentId:input.parentId||"",before:old.rateHistory||[],after:updated.rateHistory}),session.id)]);
    if(!write.meta?.changes)return fail("PLANNING_REVISION_CONFLICT",409);
    return directoryResponse(next,rec.revision+1);
   }
   const submitted=preserveStaffingDirectory(rec.data,input,true);
   const directory=cleanStaffDirectory(submitted,rec.data);
   if(newDuplicateStaffPairs(rec.data,directory).length)bad("Possible duplicate staff or agency profile. Review the existing active record before adding another.");
   const ids=new Set(directory.staffRecords.map(p=>p.id));
   if((rec.data.staffRecords||[]).some(p=>!ids.has(p.id)))bad("Deactivate existing staff instead of deleting them.");
   for(const old of rec.data.teams||[]){
    const next=directory.teams.find(t=>t.id===old.id);
    const managers=new Set(next.managerProfiles.map(p=>p.id));
    if((old.managerProfiles||[]).some(p=>!managers.has(p.id)))bad("Deactivate existing agency managers instead of deleting them.");
   }
   // Existing rate changes require effective-date persistence; reject rather than overwrite historical rates.
   const rateFields=["rate","singleShiftRate","doubleShiftRate","drivingAllowancePence","hourlyRate","porterSingleShiftRate","porterDoubleShiftRate","chefSingleShiftRate","chefDoubleShiftRate"];
   const sameRates=(old,next)=>rateFields.every(k=>String(old[k]??"")===String(next[k]??""));
   for(const old of rec.data.staffRecords||[])if(!sameRates(old,directory.staffRecords.find(p=>p.id===old.id)))bad("Existing rate changes require effective-date history.");
   for(const old of rec.data.teams||[]){
    const next=directory.teams.find(t=>t.id===old.id);
    if(!sameRates(old,next))bad("Existing rate changes require effective-date history.");
    for(const m of old.managerProfiles||[])if(!sameRates(m,next.managerProfiles.find(p=>p.id===m.id)))bad("Existing rate changes require effective-date history.");
   }
   const next={...rec.data,...directory};
   const [write]=await db.batch([stateWrite(db,rec,JSON.stringify(next),session.id),db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),"","staff-directory","master","updated",JSON.stringify({before:{staffRecords:rec.data.staffRecords||[],teams:rec.data.teams||[]},after:directory}),session.id)]);
   if(!write.meta?.changes)return fail("PLANNING_REVISION_CONFLICT",409);
   return directoryResponse(next,rec.revision+1);
  }catch(e){return json({ok:false,error:"INVALID_INPUT",message:String(e.message||"Invalid staff directory.")},422);}
 }
 if(!access.role||!can(session,"planning"))return fail("ROLE_FORBIDDEN",403);
 if(u.pathname==="/api/planning/staff-formulas"){
  if(!admin||!can(session,"formulas","edit"))return fail("ROLE_FORBIDDEN",403);
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  const input=await request.json().catch(()=>null);
  if(!input||!Number.isSafeInteger(input.revision)||!input.matrix||typeof input.matrix!=="object"||Array.isArray(input.matrix))return fail("INVALID_STAFF_MATRIX");
  const rec=await stored(db);
  if(input.revision!==rec.revision)return fail("PLANNING_REVISION_CONFLICT",409);
  let matrix;try{matrix=M.cleanStaffMatrix(input.matrix);}catch(e){return fail("INVALID_STAFF_MATRIX",400);}
  const next={...rec.data,staffMatrix:matrix};
  const [write]=await db.batch([stateWrite(db,rec,JSON.stringify(next),session.id),db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),"","staff-formulas","master","updated",JSON.stringify({before:rec.data.staffMatrix||{},after:matrix}),session.id)]);
  return write.meta?.changes?json({ok:true,revision:rec.revision+1,matrix}):fail("PLANNING_REVISION_CONFLICT",409);
 }
 if(u.pathname==="/api/planning/cclg-formulas"){
  if(!admin||!can(session,"formulas","edit"))return fail("ROLE_FORBIDDEN",403);
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  const input=await request.json().catch(()=>null);
  if(!input||!Number.isSafeInteger(input.revision)||!input.rules||typeof input.rules!=="object"||Array.isArray(input.rules))return fail("INVALID_CCLG_RULES");
  const rec=await stored(db);
  if(input.revision!==rec.revision)return fail("PLANNING_REVISION_CONFLICT",409);
  let rules;try{rules=cleanCCLGRules(input.rules);}catch(e){return fail("INVALID_CCLG_RULES",400);}
  const next={...rec.data,cclgRules:rules};
  const [write]=await db.batch([stateWrite(db,rec,JSON.stringify(next),session.id),db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),"","cclg-formulas","master","updated",JSON.stringify({before:rec.data.cclgRules||{},after:rules}),session.id)]);
  return write.meta?.changes?json({ok:true,revision:rec.revision+1,rules}):fail("PLANNING_REVISION_CONFLICT",409);
 }
 if(u.pathname==="/api/planning/venue-profiles"){
  if(!["OPM","Planner"].includes(access.role)||!can(session,"venueProfiles"))return fail("ROLE_FORBIDDEN",403);
  const [rec,masters]=await Promise.all([stored(db),masterData(db)]);
  const allVenues=[...masters.venues,...(rec.data.temporaryVenues||[]).filter(v=>v.registered===true)];
  const fields=[...new Set([...baseFields,...(rec.data.fields||[])])];
  const seeContacts=can(session,"vendors"),editContacts=can(session,"vendors","edit")&&can(session,"venueProfiles","edit");
  const contactFields=[...new Set(["contact_name","contact_phone","email","website",...[...masters.venueContacts.values()].flatMap(v=>Object.keys(v))])];
  const response=(data,revision)=>json({ok:true,reservedCodes:[...reservedCodes(masters.venues,data)],revision,fields:activeVenueFields(data),displayFields:E.venueDisplayFields(activeVenueFields(data)),fieldCatalog:(data.fields||[]).filter(f=>!baseFields.includes(f)).map(name=>({name,archived:Object.hasOwn(data.venueFieldArchive||{},name)})),canManageFields:admin&&can(session,"planning","edit"),canBatch:admin&&can(session,"planning","edit")&&can(session,"venueProfiles","edit"),contactFields:seeContacts?contactFields:[],canEditContacts:editContacts,hireTypes:E.HIRE,facilityStates:E.FACILITY_STATES,items:Object.entries(cclgItems).map(([id,[category,name]])=>({id,category,name})),venues:[...masters.venues,...(data.temporaryVenues||[]).filter(v=>v.registered===true)].map(v=>({...pickVenue(v,data),fixedCode:!!approvedCodes[v.id],...(seeContacts&&!v.venueIdentityConflict?{contactDetails:{...masters.venueContacts.get(v.id),...data.venueProfiles[v.id]?.contactDetails}}:{})})),canAdd:can(session,"venueProfiles","add"),canEdit:can(session,"venueProfiles","edit"),canArchive:admin&&can(session,"planning","edit"),requireCompleteAdd:access.role==="Planner"});
  if(method==="GET")return response(rec.data,rec.revision);
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  const input=await request.json().catch(()=>null);
  if(!input||!["add","edit","field","batch"].includes(input.action))return fail("INVALID_INPUT",422);
  if(input.revision!==rec.revision)return fail("PLANNING_REVISION_CONFLICT",409);
  if(input.action==="field"){
   if(!admin||!can(session,"planning","edit"))return fail("ROLE_FORBIDDEN",403);
   try{
    const name=txt(input.name,48),op=input.operation,fieldKey=x=>M.norm(x).replace(/[^a-z0-9]/g,""),match=fields.find(f=>fieldKey(f)===fieldKey(name));
    if(!fieldKey(name)||["proto","prototype","constructor"].includes(fieldKey(name))||!["add","archive","restore"].includes(op))bad("Invalid facility field.");
    const next=structuredClone(rec.data);next.venueFieldArchive={...next.venueFieldArchive};
    if(op==="add"){if(match||fields.length>=55)bad("Facility already exists or field limit reached.");next.fields=[...fields,name];}
    else {if(!match||baseFields.includes(match))bad("Standard facility fields are protected.");if(op==="archive")next.venueFieldArchive[match]=true;else delete next.venueFieldArchive[match];}
    const [saved]=await db.batch([stateWrite(db,rec,JSON.stringify(next),session.id),db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),"","venue-field",match||name,op,JSON.stringify({field:match||name}),session.id)]);
    return saved.meta?.changes?response(next,rec.revision+1):fail("PLANNING_REVISION_CONFLICT",409);
   }catch(e){return json({ok:false,error:"INVALID_INPUT",message:String(e.message)},422);}
  }
  if(input.action==="batch"?!(admin&&can(session,"planning","edit")&&can(session,"venueProfiles","edit")):!can(session,"venueProfiles",input.action))return fail("ROLE_FORBIDDEN",403);
  try{
   const next=structuredClone(rec.data),changedIds=new Set();
   let venue=allVenues.find(v=>v.id===input.venueId);
   if(input.action==="batch"){
    const ids=unique(array(input.venueIds,250),id=>id);
    if(!ids.length)bad("Select at least one venue.");
    const kind=input.kind,field=input.field,value=input.value;
    if(!["hire","band","halls","status","amount"].includes(kind)||(["status","amount"].includes(kind)&&!activeVenueFields(next).includes(field)))bad("Invalid batch column.");
    for(const id of ids){
     const v=allVenues.find(x=>x.id===id);
     if(!v||v.venueIdentityConflict||venueArchived(next,id))bad("One or more venues are no longer available.");
     const previous=next.venueProfiles[id]||{},current=pickVenue(v,next);
     const draft={...previous,hire:current.hire||"",band:current.band||"",halls:current.halls||[],hallProfiles:current.hallProfiles||[],facilities:structuredClone(current.facilities||{})};
     if(kind==="hire"){draft.hire=select(value,E.HIRE);if(draft.hire==="Dry Hire")for(const f of activeVenueFields(next).filter(isCCLGCoveredFacility))draft.facilities[f]={status:"Not provided",amount:""};else if(current.hire==="Dry Hire")for(const f of activeVenueFields(next).filter(isCCLGCoveredFacility))draft.facilities[f]={status:"Unknown",amount:""};}
     else if(kind==="band")draft.band=select(value,["","Regular","Premium"]);
     else if(kind==="halls")draft.halls=txt(value,600).split(",").map(x=>x.trim()).filter(Boolean);
     else if(draft.hire!=="Dry Hire"||!isCCLGCoveredFacility(field)){
      const old=draft.facilities[field]||{status:"Unknown",amount:""};
      draft.facilities[field]={status:kind==="status"?select(value,E.FACILITY_STATES):old.status,amount:kind==="amount"?(value===""?"":q(value)):value==="Not provided"?"":old.amount};
      if(kind==="status"&&field==="CCLG"&&["Provided","Not provided","Limited"].includes(value))for(const f of activeVenueFields(next).filter(x=>x!=="CCLG"&&isCCLGCoveredFacility(x)))draft.facilities[f]={status:value,amount:""};
     }
     next.venueProfiles[id]=cleanVenueProfile(draft,fields,previous);changedIds.add(id);
    }
   }else{
   if(input.action==="add"){
    const name=txt(input.name,150);
    if(!name)bad("Enter a venue name.");
    const match=findVenueRegistration([...masters.venues,...(next.temporaryVenues||[])].map(v=>({...v,...next.venueProfiles?.[v.id]})),"",name);
    if(match.error||match.venue)bad("Venue already exists or needs duplicate review.");
    if((next.temporaryVenues||[]).length>=1300)bad("TOO_MANY_TEMPORARY_VENUES");
    venue={id:"temp-"+crypto.randomUUID(),name,halls:[],hire:"",temporary:true,registered:true,facilities:{}};
    next.temporaryVenues=[...(next.temporaryVenues||[]),venue];
   }else if(!venue||venueArchived(next,venue.id))return fail("VENUE_NOT_AVAILABLE",404);
   if(venue.venueIdentityConflict)return fail("VENUE_IDENTITY_CONFLICT",409);
   if(!input.profile||typeof input.profile!=="object"||Array.isArray(input.profile))bad("Enter a venue profile.");
   if(input.action==="add"&&access.role==="Planner"&&!completeVenueRegistration(input.profile,activeVenueFields(next),E.HIRE,E.FACILITY_STATES))bad("Complete the venue hire type, staffing tier, halls and every availability field before registering.");
   if(input.profile.contactDetails!==undefined&&!editContacts)return fail("ROLE_FORBIDDEN",403);
   const priorProfile=next.venueProfiles?.[venue.id]||{};
   const archivedFields=fields.filter(f=>!activeVenueFields(next).includes(f));
   const supplied={...input.profile,facilities:{...input.profile.facilities}};
   for(const f of archivedFields){if(Object.hasOwn(priorProfile.facilities||{},f))supplied.facilities[f]=priorProfile.facilities[f];else delete supplied.facilities[f];}
   const profile=cleanVenueProfile(supplied,fields,priorProfile);
   allocateVenueCode(profile,venue,next,masters);
   const currentName=next.venueProfiles?.[venue.id]?.name||venue.name;
   const name=input.name===undefined?currentName:txt(input.name,150);
   if(!name)bad("Enter a venue name.");
   const match=findVenueRegistration([...masters.venues,...(next.temporaryVenues||[])].filter(v=>v.id!==venue.id).map(v=>({...v,...next.venueProfiles?.[v.id]})),"",name);
   if(match.error||match.venue)bad("Venue already exists or needs duplicate review.");
   if(name!==currentName){profile.previousNames=[...new Set([currentName,...(profile.previousNames||[])])].filter(n=>n!==name).slice(0,25);profile.name=name;}
   else if(profile.name)profile.name=name;
   if(profile.hire==="Dry Hire")for(const f of activeVenueFields(next).filter(isCCLGCoveredFacility))profile.facilities[f]={status:"Not provided",amount:""};
   next.venueProfiles={...next.venueProfiles,[venue.id]:profile};changedIds.add(venue.id);
   }
   const affected=(next.events||[]).filter(e=>changedIds.has(e.venueId)),refreshed=[],review=[];
   if(affected.length){
    const lockSQL="SELECT event_id FROM ops_event_sheet WHERE status<>'Draft' OR planner_approved_at IS NOT NULL OR client_approved_at IS NOT NULL UNION SELECT event_id FROM ops_event_section_release WHERE state='released' UNION SELECT planning_event_id AS event_id FROM ms_events WHERE status='approved'";
    const locked=new Set(((await db.prepare(lockSQL).all()).results||[]).map(r=>r.event_id)),linked=await links(db,affected);
    const oldView={...rec.data,venues:[...masters.venues,...(rec.data.temporaryVenues||[])].map(v=>pickVenue(v,rec.data))};
    const newView={...next,venues:[...masters.venues,...(next.temporaryVenues||[])].map(v=>pickVenue(v,next))};
    const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
    next.events=next.events.map(e=>{
     if(!changedIds.has(e.venueId))return e;
     const old=rec.data.events.find(x=>x.id===e.id);
     const result=refreshVenueBookingDefaults(old,e,{today,locked:locked.has(e.id),linked:linked.has(e.id),oldDefault:k=>M.bookingDefault(oldView,old,k),newDefault:k=>M.bookingDefault(newView,e,k)});
     if(result.changes.length)refreshed.push(e.id);
     review.push({eventId:e.id,reason:result.reason,changes:result.changes});
     return result.event;
    });
   }
   const payload=JSON.stringify(next),write=refreshed.length?db.prepare("UPDATE weekly_planning_state SET revision=revision+1,payload=?,updated_by=?,updated_at=unixepoch() WHERE singleton=1 AND revision=? AND NOT EXISTS(SELECT 1 FROM (SELECT event_id FROM ops_event_sheet WHERE status<>'Draft' OR planner_approved_at IS NOT NULL OR client_approved_at IS NOT NULL UNION SELECT event_id FROM ops_event_section_release WHERE state='released' UNION SELECT planning_event_id AS event_id FROM ms_events WHERE status='approved' UNION SELECT event_id FROM weekly_planning_po_links) locks WHERE locks.event_id IN (SELECT value FROM json_each(?)))").bind(payload,session.id,rec.revision,JSON.stringify(refreshed)):stateWrite(db,rec,payload,session.id);
   const [saved]=await db.batch([write,db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),"","venue-master",input.action==="batch"?"batch":[...changedIds][0],input.action==="add"?"registered":input.action==="batch"?"batch-updated":"profile-updated",JSON.stringify(input.action==="batch"?{before:Object.fromEntries([...changedIds].map(id=>[id,rec.data.venueProfiles?.[id]||null])),after:Object.fromEntries([...changedIds].map(id=>[id,next.venueProfiles[id]])),review}:{before:rec.data.venueProfiles?.[venue.id]||null,after:next.venueProfiles[venue.id],review}),session.id)]);
   if(!saved.meta?.changes)return fail("PLANNING_REVISION_CONFLICT",409);
   return response(next,rec.revision+1);
  }catch(e){return json({ok:false,error:"INVALID_INPUT",message:String(e.message||"Invalid venue profile.")},422);}
 }
 if(u.pathname==="/api/planning/venue-archive"){
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  if(!admin||!can(session,"planning","edit"))return fail("ROLE_FORBIDDEN",403);
  const input=await request.json().catch(()=>null);
  if(!input||Object.keys(input).length!==3||typeof input.venueId!=="string"||typeof input.archive!=="boolean"||!Number.isSafeInteger(input.revision))return fail("INVALID_VENUE_ARCHIVE");
  const [rec,masters]=await Promise.all([stored(db),masterData(db)]);
  if(input.revision!==rec.revision)return fail("PLANNING_REVISION_CONFLICT",409);
  const venue=[...masters.venues,...(rec.data.temporaryVenues||[])].find(v=>v.id===input.venueId);
  if(venue?.venueIdentityConflict)return fail("VENUE_IDENTITY_CONFLICT",409);
  const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const changed=archiveVenueChange(rec.data,venue,input.archive,today);
  if(!changed.ok)return fail(changed.error,409);
  if(changed.unchanged)return json({ok:true,revision:rec.revision});
  const [write]=await db.batch([stateWrite(db,rec,JSON.stringify(changed.data),session.id),db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),"","venue-master",venue.id,input.archive?"archived":"restored",JSON.stringify({venueId:venue.id,name:venue.name,archived:input.archive}),session.id)]);
  return write.meta?.changes?json({ok:true,revision:rec.revision+1}):fail("PLANNING_REVISION_CONFLICT",409);
 }
 if(u.pathname==="/api/planning/batch-assign")return batchAssignRoute(request,db,session,access,env);
 if(u.pathname==="/api/planning/mail"){
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  if(!can(session,"planning","edit")&&!can(session,"orders","edit"))return fail("ROLE_FORBIDDEN",403);
  const [rec,lookup]=await Promise.all([stored(db),loadLookupMasters(db)]);
  const data=access.role==="Planner"?{...rec.data,events:plannerEvents(rec.data.events,session)}:rec.data;
  const venues=[...lookup.venues,...(data.temporaryVenues||[])].map(v=>({...v,...data.venueProfiles?.[v.id]}));
  return planningMailRoute(request,env,session,data,venues,lookup,access.role==="Planner"||!can(session,"staffTiming","edit")?{onlyKind:"cclg"}:{});
 }
 const inlinePath=u.pathname.match(/^\/api\/planning\/event\/([a-z0-9-]+)\/inline$/i);
 if(inlinePath){
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  if(!["OPM","GM","Planner"].includes(access.role)||!can(session,"planning","edit"))return fail("ROLE_FORBIDDEN",403);
  let input;
  try{const raw=await request.text();if(raw.length>8000)return fail("INVALID_INLINE_VALUE");input=JSON.parse(raw);}catch{return fail("INVALID_INLINE_VALUE");}
  const rec=await stored(db),old=rec.data.events.find(e=>e.id===inlinePath[1]);
  if(!old||access.role==="Planner"&&!plannerOwnsEvent(session,old))return fail("ROLE_FORBIDDEN",403);
  if(input?.revision!==rec.revision)return fail("PLANNING_REVISION_CONFLICT",409);
  if(!sharedInlineFields.has(input.field)&&!["plannerId","allocation"].includes(input.field))return fail("INVALID_INLINE_FIELD");
  if(input.field==="plannerId"&&access.role==="Planner")return fail("ROLE_FORBIDDEN",403);
  const lockSQL="SELECT event_id FROM ops_event_sheet WHERE event_id=? AND (status<>'Draft' OR planner_approved_at IS NOT NULL OR client_approved_at IS NOT NULL) UNION SELECT event_id FROM ops_event_section_release WHERE event_id=? AND state='released' UNION SELECT planning_event_id AS event_id FROM ms_events WHERE planning_event_id=? AND status='approved'";
  const id=old.id;
  const [sheet,locked]=await Promise.all([
   db.prepare("SELECT revision,payload FROM ops_event_sheet WHERE event_id=?").bind(id).first(),
   db.prepare("SELECT 1 FROM ("+lockSQL+") LIMIT 1").bind(id,id,id).first()
  ]);
  if(locked||old.approvedDrinksPackages||protectedEvent(old))return json({ok:false,error:"APPROVED_RECORD_REVIEW_REQUIRED",message:"This event has approved or released records. Review the change in Event Sheet or the applicable amendment workflow."},409);
  try{
   const masters=await masterData(db),data=structuredClone(rec.data);
   const venues=[...masters.venues,...(data.temporaryVenues||[])].map(v=>pickVenue(v,data));
   const payload=sheet?JSON.parse(sheet.payload):null;
   let result;
   if(input.field==="allocation"){
    const key=input.allocationKey;
    if(key==="plannerId"||!batchFieldRights(session,access.role).includes(key)||typeof input.value!=="string"||!input.value.trim())return fail("ROLE_FORBIDDEN",403);
    const view=await projected(db,rec,access,masters);
    if(!batchChoices(view,key).some(([id])=>id===input.value))return fail("INVALID_BATCH_ALLOCATION");
    const linked=new Set((await links(db,[old])).keys());
    const batch=buildBatchAssignments([old],{[key]:input.value},{view,overwrite:can(session,"batchAssignOverwrite","edit"),linked});
    if(!batch.updates.size){
     const reason=batch.rows[0]?.reason||"Review this assignment in its editor.";
     if(reason==="Already assigned")return json({ok:true,revision:rec.revision});
     return json({ok:false,message:reason+" · Open the assignment editor to review."},409);
    }
    result={next:batch.updates.get(id),payload,affectsPO:false};
   }else result=applyPlanningInline(old,payload,input,{validDate:v=>typeof v==="string"&&!!E.parseDay(v),venues,people:masters.people,events:data.events});
   if(result.unchanged)return json({ok:true,revision:rec.revision});
   const next=result.next;
   if(input.field==="venueId"&&!venueAssignmentAllowed(data,next.venueId,old,next.date))return fail("VENUE_ARCHIVED",409);
   if(["date","venueId"].includes(input.field)){
    const conflicts=eventSheetConflicts(rec.data.events,next,{excludeId:id,canView:e=>sheetVisibleConflict(session,access,e)});
    if(conflicts.length&&!(input.confirmDuplicate===true&&txt(input.duplicateReason||"",300)))
     return json({ok:false,error:"POTENTIAL_DUPLICATE_EVENT",message:eventSheetConflictSummary(conflicts),duplicate:true},409);
   }
   if(input.field==="date"){
    const p=data.plans.find(p=>p.id===old.planId);
    if(!p||next.date<p.start||next.date>p.end){
     if(!E.can(access.role,"plan:manage"))return json({ok:false,message:"This date is outside the assigned planning period. Use the event edit workflow."},409);
     let destination=E.planForDate(data.plans,next.date);
     if(!destination){
      const week=E.periodRange("Mon–Sun",next.date);
      const prior=data.plans.filter(p=>p.end<next.date).sort((a,b)=>b.end.localeCompare(a.end))[0];
      const following=data.plans.filter(p=>p.start>next.date).sort((a,b)=>a.start.localeCompare(b.start))[0];
      destination={id:"plan-"+crypto.randomUUID(),mode:"Auto",start:prior&&prior.end>=week.start?E.addDays(prior.end,1):week.start,end:following&&following.start<=week.end?E.addDays(following.start,-1):week.end};
      data.plans.push(destination);
     }
     next.planId=destination.id;
    }
   }
   if(result.affectsPO)E.markChange(next,true);
   data.events=data.events.map(e=>e.id===id?next:e);
   // Recheck approvals and both revisions in the same transaction as the write.
   const guard="NOT EXISTS(SELECT 1 FROM ("+lockSQL+")) AND COALESCE((SELECT revision FROM ops_event_sheet WHERE event_id=?),0)=?";
   const poGuard=input.field==="allocation"&&input.allocationKey==="drinkSupplier"?" AND NOT EXISTS(SELECT 1 FROM weekly_planning_po_links WHERE event_id=?)":"";
   const write=db.prepare("UPDATE weekly_planning_state SET payload=?,revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE singleton=1 AND revision=? AND "+guard+poGuard)
    .bind(JSON.stringify(data),session.id,rec.revision,id,id,id,id,sheet?.revision||0,...(poGuard?[id]:[]));
   let sheetWrite;
   if(sheet&&JSON.stringify(result.payload)!==JSON.stringify(payload)){
    sheetWrite=db.prepare("UPDATE ops_event_sheet SET payload=?,revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE event_id=? AND revision=? AND changes()=1")
     .bind(JSON.stringify(result.payload),session.id,id,sheet.revision);
   }
   const writes=await db.batch(sheetWrite?[write,sheetWrite]:[write]);
   if(!writes[0].meta?.changes)return fail("PLANNING_REVISION_CONFLICT",409);
   return json({ok:true,revision:rec.revision+1});
  }catch(e){return fail(e.message||"INVALID_INLINE_VALUE");}
 }
 const eventPath=u.pathname.match(/^\/api\/planning\/event\/([a-z0-9-]+)$/i);
 if(eventPath&&method==="DELETE")return fail("EVENT_REMOVAL_REVIEW_REQUIRED",409);
 if(u.pathname==="/api/planning/event"&&method==="POST"){
  const create=method==="POST";
  if(access.role!=="Planner"&&!["GM","OPM"].includes(access.role)||!can(session,"planning",create?"add":"delete"))return fail("ROLE_FORBIDDEN",403);
  const rec=await stored(db);
  try{
   const raw=await request.text();if(raw.length>64000)return fail("EVENT_TOO_LARGE",413);
   const input=JSON.parse(raw);if(input.revision!==rec.revision)return fail("PLANNING_REVISION_CONFLICT",409);
   const masters=await masterData(db),data=structuredClone(rec.data);
   const visible=access.role==="Planner"?plannerEvents(rec.data.events,session):rec.data.events;
   if(create){
    const raw=input.event;
    if(!raw||rec.data.events.length>=1300||rec.data.events.some(e=>e.id===raw.id))return fail("INVALID_EVENT");
    if(await db.prepare("SELECT 1 FROM ops_event_removal_archive WHERE event_id=? AND restored_at IS NULL").bind(raw.id).first())return fail("EVENT_REMOVAL_REVIEW_REQUIRED",409);
    let createdVenue=null;
    if(input.newVenue){
     if(raw.venueId)return fail("INVALID_NEW_VENUE");
     const assigned=chooseSheetVenue(data,masters,{venueName:input.newVenue.name,newVenue:input.newVenue,hall:raw.hall},null,cleanDate(raw.date),can(session,"venueProfiles","add"));
     raw.venueId=assigned.venueId;createdVenue=assigned.temporaryVenue||null;
    }
    if(input.autoPlan===true){
     if(!E.can(access.role,"plan:manage"))return fail("ROLE_FORBIDDEN",403);
     data.plans=structuredClone(rec.data.plans);
     raw.planId=E.datePlan(data,cleanDate(raw.date),[...rec.data.events.map(e=>e.date),raw.date],prefix=>prefix+crypto.randomUUID().slice(0,8)).id;
    }
    const venues=[...masters.venues,...temporaryFor(data.temporaryVenues,createdVenue?[...visible,raw]:visible)].map(v=>pickVenue(v,data));
    if(!data.plans.some(p=>p.id===raw.planId)||!venues.some(v=>v.id===raw.venueId&&!v.archived&&(!v.temporary||v.registered===true||createdVenue?.id===v.id)))return fail("INVALID_EVENT");
    const workflow=cleanWorkflow(rec.data.workflow,rec.data.workflow);
    const next=cleanEvent(staffingGuard({...raw,plannerId:access.role==="Planner"?session.planner_contact_id||"":raw.plannerId,cclg:undefined,linen:undefined},null,session),null,admin,workflow,{...masters,venues,fields:rec.data.fields,workflow,staffMatrix:rec.data.staffMatrix});
    if(next.manualNo&&rec.data.events.some(e=>String(e.no||"").toLowerCase()===String(next.no||"").toLowerCase()))return fail("EVENT_NUMBER_IN_USE");
    if(["cclg","linen","furniture","ice"].some(k=>next[k]?.customLines?.length))bad("Save the linked event before adding finance extras.");
    if(next.financeStaffShifts?.length)bad("Save the linked event before allocating finance staff.");
    next.ownerAccountId=session.id;
    if(!next.manualNo){next.no="";for(let n=1;!next.no;n++)if(!rec.data.events.some(e=>String(e.no||"")===String(n)))next.no=String(n);}
    data.events=[...data.events,next];
   }
   const result=await stateWrite(db,rec,JSON.stringify(data),session.id).run();
   if(!result.meta?.changes)return fail("PLANNING_REVISION_CONFLICT",409);
   return json({ok:true,mailOutcomes:[],role:access.role,rights:{intro:session.generalManager?"manager":session.policyRole==="GM"?"director":"",edit:can(session,"planning","edit"),add:can(session,"planning","add"),venueAdd:can(session,"venueProfiles","add"),delete:can(session,"planning","delete"),staffEdit:can(session,"staffTiming","edit"),staffView:can(session,"staffTiming"),reportView:can(session,"reports"),...batchRights(session,access.role)},revision:rec.revision+1,csrf:session.csrf_token,state:await projected(db,{revision:rec.revision+1,data},access,masters)},create?201:200);
  }catch(e){return fail(e.message||"INVALID_EVENT");}
 }
 if(eventPath&&method==="PATCH"){
   if(access.role!=="Planner"||!can(session,"planning","edit"))return fail("ROLE_FORBIDDEN",403);
   const rec=await stored(db),old=rec.data.events.find(e=>e.id===eventPath[1]);
   if(!old||!plannerOwnsEvent(session,old))return fail("ROLE_FORBIDDEN",403);
   let input;
   try{const body=await request.text();if(body.length>64000)return fail("EVENT_TOO_LARGE",413);input=JSON.parse(body);}
   catch{return fail("INVALID_EVENT");}
   if(input?.revision!==rec.revision)return fail("PLANNING_REVISION_CONFLICT",409);
   if(!input.event||input.event.id!==old.id||input.event.planId!==old.planId||input.event.plannerId!==old.plannerId)return fail("ROLE_FORBIDDEN",403);
   try{
    const masters=await masterData(db),workflow=cleanWorkflow(rec.data.workflow,rec.data.workflow);
    masters.splitContext=await splitContext(db,rec,masters,[input.event]);
    masters.staffingSheets=await staffingSheetsFor(db,[input.event],new Map([[old.id,old]]));
    if(input.event.cclg?.deliveries?.some(d=>d.supplierOffer))await loadReviewedCCLGOffers(db,masters);
    const venues=[...masters.venues,...temporaryFor(rec.data.temporaryVenues,plannerEvents(rec.data.events,session))].map(v=>pickVenue(v,rec.data));
    const saved=cleanEvent(staffingGuard(input.event,old,session),old,false,workflow,{...masters,mileage:rec.data.travelRates||{},venues,fields:rec.data.fields,workflow,staffMatrix:rec.data.staffMatrix});
    for(const key of ["cclg","linen","furniture","ice"]){
     if(access.exclusive||!can(session,"orders","edit")){if(old[key])saved[key]=old[key];else delete saved[key];}
     else if(input.event[key])updateCCLGRouting(saved,old,{...masters,cclgRules:rec.data.cclgRules},poLocations(masters.productRows||[],masters.vendorRows||[],rec.data.warehouseMatches),key);
    }
    if(!venues.some(v=>v.id===saved.venueId&&(!v.temporary||v.registered===true))&&saved.venueId!==old.venueId)bad("Choose an existing venue.");
    if(!venueAssignmentAllowed(rec.data,saved.venueId,old,saved.date))bad("VENUE_ARCHIVED");
    if(saved.manualNo&&String(saved.no||"").toLowerCase()!==String(old.no||"").toLowerCase()&&rec.data.events.some(e=>e.id!==old.id&&String(e.no||"").toLowerCase()===String(saved.no||"").toLowerCase()))bad("That event number already exists across Ragasaan events.");
    if(!saved.manualNo)saved.no=old.no;
    await validateChangedFinanceStaff(db,saved,old,{...masters,teams:rec.data.teams,staffRecords:rec.data.staffRecords});
    await validateChangedFinanceCustomOrders(db,saved,old,masters);
    const data={...rec.data,events:rec.data.events.map(e=>e.id===old.id?saved:e)};
    const result=await (masters.splitContext?.validated.size?guardedSplitWrite(db,rec,JSON.stringify(data),session.id,masters.splitContext):stateWrite(db,rec,JSON.stringify(data),session.id)).run();
    if(!result.meta?.changes)return fail("PLANNING_REVISION_CONFLICT",409);
    const mailOutcomes=[...await savedPlanningMail(env,session,rec,data,[saved])];
    return json({ok:true,mailOutcomes,role:access.role,rights:{intro:session.generalManager?"manager":session.policyRole==="GM"?"director":"",edit:can(session,"planning","edit"),add:can(session,"planning","add"),venueAdd:can(session,"venueProfiles","add"),delete:can(session,"planning","delete"),staffEdit:can(session,"staffTiming","edit"),staffView:can(session,"staffTiming"),reportView:can(session,"reports"),...batchRights(session,access.role)},revision:rec.revision+1,csrf:session.csrf_token,state:await projected(db,{revision:rec.revision+1,data},access,masters)});
   }catch(e){return fail(e.message||"INVALID_EVENT");}
 }
 if(eventPath&&method==="GET"){
   const data=await getPlanningEvent(db,eventPath[1]);if(!data)return fail("PLANNING_EVENT_NOT_FOUND",404);
   const mealInputs=async()=> (await import('./drinks-package-api.mjs')).contractPOInputs(db,data);
   if(admin)return json({ok:true,...data,...await mealInputs(),financeExtraDemand:(await readOperationalExtras(db,data.event.id)).filter(x=>x.target==="Drinks"),iceReview:E.iceAvailabilityReview(data.event,data.venue)});
   if(access.role!=="Planner"||access.exclusive)return fail("ROLE_FORBIDDEN",403);
   if(!plannerOwnsEvent(session,data.event))return fail("PLANNING_EVENT_NOT_FOUND",404);
   const financeExtraDemand=(await readOperationalExtras(db,data.event.id)).filter(x=>x.target==="Drinks");
   if(!data.order)return json({ok:true,...await mealInputs(),event:poEventView(data.event),venue:data.venue,stamp:data.stamp,order:null,financeExtraDemand,iceReview:E.iceAvailabilityReview(data.event,data.venue)});
   const owner=await db.prepare("SELECT created_by FROM po_orders WHERE id=?").bind(data.order.id).first();
   if(owner?.created_by!==session.id)return fail("ROLE_FORBIDDEN",403);
   return json({ok:true,event:poEventView(data.event),venue:data.venue,stamp:data.stamp,order:data.order,financeExtraDemand,iceReview:E.iceAvailabilityReview(data.event,data.venue)});
  }
if(u.pathname==="/api/planning/access"&&method==="POST"){
  if(!admin)return fail("ROLE_FORBIDDEN",403);
  let input;try{input=await request.json();key(input.userId);select(input.role,["","GM","Planner"]);}catch{return fail("INVALID_PLANNING_ROLE");}
  const user=await db.prepare("SELECT id FROM auth_users WHERE id=? AND role='Standard user' AND NOT EXISTS(SELECT 1 FROM auth_user_deletions WHERE user_id=?)").bind(input.userId,input.userId).first();
  if(!user)return fail("STANDARD_ACCOUNT_REQUIRED");
  if(!input.role)await db.prepare("DELETE FROM weekly_planning_members WHERE user_id=?").bind(user.id).run();
  else await db.prepare("INSERT INTO weekly_planning_members(user_id,role) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET role=excluded.role").bind(user.id,input.role).run();
  return json({ok:true});
 }
 if(u.pathname==="/api/planning/warehouse-catalog"&&["GET","POST","PATCH"].includes(method)){
  if(!admin)return fail("ROLE_FORBIDDEN",403);
  const current=await db.prepare("SELECT payload,revision FROM po_master_snapshots WHERE dataset='ingredients'").first();
  if(!current)return fail("PO_MASTER_NOT_READY",503);
  const rec=await stored(db),matrix=JSON.parse(current.payload),matches=rec.data.warehouseMatches||{};
  if(method==="PATCH"){
   const input=await request.json().catch(()=>({}));
   if(input?.expectedRevision!==rec.revision)return fail("PLANNING_REVISION_CONFLICT",409);
   const ref=WAREHOUSE_ADDITIONS.find(x=>warehouseRef(x.item)===input.reference);
   const product=typeof input?.productId==="string"&&/^\d{1,24}$/.test(input.productId)&&
    Object.hasOwn(indexIngredients(records(matrix)),input.productId);
   if(!ref||!product)return fail("INVALID_WAREHOUSE_MATCH");
   const data={...rec.data,warehouseMatches:{...matches,[input.reference]:input.productId}};
   if(!(await stateWrite(db,rec,JSON.stringify(data),session.id).run()).meta?.changes)return fail("PLANNING_REVISION_CONFLICT",409);
   return json({ok:true,revision:rec.revision+1});
  }
  const {rows,added}=addMissingWarehouseItems(matrix,matches);
  const preview=added.map(x=>({id:x.id,name:x.item,qtyPerCase:x["case size"],source:x.Source}));
  if(method==="GET"){
   const catalog=Object.entries(indexIngredients(records(matrix))).map(([id,x])=>({id,name:x.item,category:x.category,source:x.Source,pack:x["case size"],size:x["Bottle Size"],unit:x.unit}));
   return json({ok:true,revision:current.revision,items:preview,catalog,references:WAREHOUSE_ADDITIONS.map(x=>({...x,key:warehouseRef(x.item),matchedId:matches[warehouseRef(x.item)]||""}))});
  }
  const body=await request.json().catch(()=>({}));
  if(body.expectedRevision!==current.revision)return fail("REVISION_CONFLICT",409);
  if(!added.length)return json({ok:true,added:0});
  const [result]=await db.batch([
   db.prepare("UPDATE po_master_snapshots SET payload=?,row_count=?,revision=revision+1,imported_at=CURRENT_TIMESTAMP WHERE dataset='ingredients' AND revision=?").bind(JSON.stringify(rows),rows.length-1,current.revision),
   db.prepare("INSERT INTO po_master_audit(audit_id,dataset,operation,record_key,actor_id,before_json,after_json,revision,changed_at) SELECT ?,?,?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),"ingredients","publish:warehouse-additions","blue-zone",session.id,null,JSON.stringify(added),current.revision+1,Math.floor(Date.now()/1000))
  ]);
  return result.meta?.changes?json({ok:true,added:added.length}):fail("REVISION_CONFLICT",409);
 }
 if(u.pathname!=="/api/planning")return fail("NOT_FOUND",404);
 if(!["GET","POST"].includes(method))return fail("METHOD_NOT_ALLOWED",405);
 if(method==="POST"&&(!["OPM","GM"].includes(access.role)||!can(session,"planning","edit")))return fail("ROLE_FORBIDDEN",403);
 const readContext=method==="GET"?{}:null;
 const [rec,masters]=await Promise.all([stored(db),masterData(db,readContext)]);
 if(method==="GET")return json({ok:true,role:access.role,rights:{intro:session.generalManager?"manager":session.policyRole==="GM"?"director":"",edit:can(session,"planning","edit"),add:can(session,"planning","add"),venueAdd:can(session,"venueProfiles","add"),delete:can(session,"planning","delete"),staffEdit:can(session,"staffTiming","edit"),staffView:can(session,"staffTiming"),reportView:can(session,"reports"),...batchRights(session,access.role)},revision:rec.revision,csrf:session.csrf_token,state:await projected(db,rec,access,masters,null,readContext)});
 let raw,data,payload,venueChanges=[],venueReview=[],refreshedIds=[];
 try{
  if(!String(request.headers.get("Content-Type")).includes("application/json"))return fail("JSON_REQUIRED",415);
  const size=935000;
  if(Number(request.headers.get("Content-Length"))>size)return fail("PLANNING_WORKBOOK_TOO_LARGE",413);
  const text=await request.text();if(text.length>size)return fail("PLANNING_WORKBOOK_TOO_LARGE",413);
  raw=JSON.parse(text);
  if(!Number.isSafeInteger(raw.revision)||raw.revision!==rec.revision)return fail("PLANNING_REVISION_CONFLICT",409);
  const before=new Map(rec.data.events.map(e=>[e.id,e])),nextIds=new Set((raw.state?.events||[]).map(e=>e.id));
  if(!can(session,"planning","add")&&(raw.state.events||[]).some(e=>!before.has(e.id)))return fail("ROLE_FORBIDDEN",403);
  if(rec.data.events.some(e=>!nextIds.has(e.id)))return fail(can(session,"planning","delete")?"EVENT_REMOVAL_REVIEW_REQUIRED":"ROLE_FORBIDDEN",can(session,"planning","delete")?409:403);
  const newIds=(raw.state.events||[]).filter(e=>!before.has(e.id)).map(e=>e.id);
  if(newIds.length&&await db.prepare("SELECT 1 FROM ops_event_removal_archive WHERE restored_at IS NULL AND event_id IN (SELECT value FROM json_each(?)) LIMIT 1").bind(JSON.stringify(newIds)).first())return fail("EVENT_REMOVAL_REVIEW_REQUIRED",409);
  if(raw.staffingDirectoryEdit===true&&(!admin||!can(session,"staffTiming","edit")))return fail("ROLE_FORBIDDEN",403);
  Object.assign(raw.state,preserveStaffingDirectory(rec.data,raw.state,raw.staffingDirectoryEdit===true));
  if(!can(session,"staffTiming","edit")){raw.state.staffMatrix=rec.data.staffMatrix;delete raw.state.travelRates;}
  raw.state.events=(raw.state.events||[]).map(e=>{
   const old=before.get(e.id),safe=staffingGuard(e,old,session);
   if(!can(session,"orders","edit"))for(const key of ["cclg","linen","furniture","ice"])safe[key]=old?.[key];
   return safe;
  });
  // Resolve one-time venues inside the same revision-checked planning write.
  let planningPrior=rec.data;
  const customRows=raw.state.events.filter(e=>e.customVenueName!==undefined);
  if(customRows.length){
   if(!eventViewAccess(session,access.role)||customRows.length!==1)return fail("ROLE_FORBIDDEN",403);
   const row=customRows[0],old=before.get(row.id);
   if(!old||old.approvedDrinksPackages||typeof row.customVenueName!=="string"||!row.customVenueName.trim()||row.customVenueName.length>150)return fail("INVALID_NEW_VENUE",409);
   planningPrior={...rec.data};
   const register=row.customVenueProfile!==undefined,canRegister=can(session,"venueProfiles","add");
   if(register&&!canRegister)return fail("VENUE_REGISTRATION_FORBIDDEN",403);
   const newVenue=register?{mode:"register",profile:row.customVenueProfile}:{mode:"one-time"};
   const choice=chooseSheetVenue(planningPrior,masters,{venueName:row.customVenueName,newVenue,hall:row.hall},old,cleanDate(row.date),canRegister);
   if(!choice.temporaryVenue)return fail("Choose the matching venue from the list.",409);
   row.venueId=choice.venueId;delete row.customVenueName;delete row.customVenueProfile;
   if(register&&admin)raw.state.venueProfiles={...(raw.state.venueProfiles??rec.data.venueProfiles),[choice.venueId]:planningPrior.venueProfiles[choice.venueId]};
   if(admin)raw.state.temporaryVenues=[...(raw.state.temporaryVenues??rec.data.temporaryVenues??[]),choice.temporaryVenue];
  }
  masters.splitContext=await splitContext(db,rec,masters,raw.state.events||[]);
  masters.staffingSheets=await staffingSheetsFor(db,raw.state.events||[],before);
  if((raw.state.events||[]).some(e=>e.cclg?.deliveries?.some(d=>d.supplierOffer)))await loadReviewedCCLGOffers(db,masters);
  data=cleanState(raw.state,planningPrior,{...masters,allowEventDelete:false},admin);
  for(const e of data.events){await validateChangedFinanceStaff(db,e,before.get(e.id),{...masters,teams:data.teams,staffRecords:data.staffRecords});await validateChangedFinanceCustomOrders(db,e,before.get(e.id),masters);}
  if(masters.splitContext?.validated.size&&(changedVenueProfiles(rec.data.venueProfiles,data.venueProfiles).length||JSON.stringify(rec.data.cclgRules||{})!==JSON.stringify(data.cclgRules||{})))bad("Save master settings separately before finalising split CCLG.");
  venueChanges=changedVenueProfiles(rec.data.venueProfiles,data.venueProfiles);
  if(admin&&venueChanges.length){
   const ids=new Set(venueChanges),affected=data.events.filter(e=>ids.has(e.venueId));
   const lockSQL="SELECT event_id FROM ops_event_sheet WHERE status<>'Draft' OR planner_approved_at IS NOT NULL OR client_approved_at IS NOT NULL UNION SELECT event_id FROM ops_event_section_release WHERE state='released' UNION SELECT planning_event_id AS event_id FROM ms_events WHERE status='approved'";
   const locked=new Set(((await db.prepare(lockSQL).all()).results||[]).map(r=>r.event_id)),linked=await links(db,affected);
   const oldView={...rec.data,venues:[...masters.venues,...(rec.data.temporaryVenues||[])].map(v=>pickVenue(v,rec.data))};
   const newView={...data,venues:[...masters.venues,...(data.temporaryVenues||[])].map(v=>pickVenue(v,data))};
   const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
   data.events=data.events.map(e=>{
    if(!ids.has(e.venueId))return e;
    const old=before.get(e.id);
    const result=refreshVenueBookingDefaults(old,e,{today,locked:locked.has(e.id),linked:linked.has(e.id),
     oldDefault:k=>M.bookingDefault(oldView,old,k),newDefault:k=>M.bookingDefault(newView,e,k)});
    if(result.changes.length)refreshedIds.push(e.id);
    venueReview.push({eventId:e.id,venueId:e.venueId,reason:result.reason,changes:result.changes});
    return result.event;
   });
  }
  const previous=new Set(rec.data.events.map(e=>e.id));
  for(const e of data.events)if(!previous.has(e.id))e.ownerAccountId=session.id;
  payload=JSON.stringify(data);
 }catch(e){return fail(e.message||"INVALID_PLANNING_DATA");}
 let result;
 if(venueChanges.length&&rec.revision>0){
  const ids=JSON.stringify(refreshedIds);
  const write=db.prepare("UPDATE weekly_planning_state SET revision=revision+1,payload=?,updated_by=?,updated_at=unixepoch() WHERE singleton=1 AND revision=? AND NOT EXISTS(SELECT 1 FROM (SELECT event_id FROM ops_event_sheet WHERE status<>'Draft' OR planner_approved_at IS NOT NULL OR client_approved_at IS NOT NULL UNION SELECT event_id FROM ops_event_section_release WHERE state='released' UNION SELECT planning_event_id AS event_id FROM ms_events WHERE status='approved' UNION SELECT event_id FROM weekly_planning_po_links) locks WHERE locks.event_id IN (SELECT value FROM json_each(?)))").bind(payload,session.id,rec.revision,ids);
  const auditPayload=JSON.stringify({venueIds:venueChanges,planningRevision:rec.revision+1,review:venueReview});
  [result]=await db.batch([write,db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),"","venue-master","planning-profiles","profiles-updated",auditPayload,session.id)]);
 }else result=await (masters.splitContext?.validated.size?guardedSplitWrite(db,rec,payload,session.id,masters.splitContext):stateWrite(db,rec,payload,session.id)).run();
 if(!result.meta?.changes)return fail("PLANNING_REVISION_CONFLICT",409);
 const mailOutcomes=[...await savedPlanningMail(env,session,rec,data,data.events)];
 return json({ok:true,mailOutcomes,role:access.role,rights:{intro:session.generalManager?"manager":session.policyRole==="GM"?"director":"",edit:can(session,"planning","edit"),add:can(session,"planning","add"),venueAdd:can(session,"venueProfiles","add"),delete:can(session,"planning","delete"),staffEdit:can(session,"staffTiming","edit"),staffView:can(session,"staffTiming"),reportView:can(session,"reports"),...batchRights(session,access.role)},revision:rec.revision+1,csrf:session.csrf_token,state:await projected(db,{revision:rec.revision+1,data},access,masters)});
}

// Return only stock exceptions relevant to the authorised kitchen events.
export async function kitchenStockExceptions(db,rec,events,from,until){
 if(!events.length)return {rows:[],incomplete:false};
 const ids=new Set(events.map(e=>e.id)),plans=new Set(events.map(e=>e.planId));
 const context=rec.data.events.filter(e=>plans.has(e.planId));
 if(context.length>200)return {rows:[],incomplete:true};
 const scoped={...rec,data:{...rec.data,events:context}};
 const masters=await masterData(db);
 // Shared inventory must include all events in the same planning periods.
 // Only authorised event references are included in the response.
 const view=await projected(db,scoped,{role:"OPM",session:{role:"OPM"}},masters);
 const alerts=view.plans.filter(p=>plans.has(p.id)).flatMap(p=>E.unitInventoryAlerts(view,p).map(a=>({...a,planId:p.id})));
 return {rows:scopedKitchenStockRows(alerts,ids),incomplete:false};
}
export function scopedKitchenStockRows(alerts,ids){
 return alerts.flatMap(a=>{
  const eventIds=Object.keys(a.byEvent||{}).filter(id=>ids.has(id));
  return eventIds.length?[{kind:"stock",planId:a.planId,label:a.name,shortage:a.shortage,available:a.available,eventIds}]:[];
 });
}
