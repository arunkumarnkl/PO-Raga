import {followupKeys,readFollowups,writeFollowup,plannerFollowupTasks} from "./followup-calendar.mjs";
import {scheduledPayments} from './scheduled-payments.mjs';
import {accounts as eventAccounts} from './event-accounts.mjs';
import {kitchenStockExceptions} from './weekly-planning.mjs';
import {localDay} from './sales-studio.mjs';
import {readBeerKegs} from "./beer-keg-catalog.mjs";
import {bookingReferences,searchDetails} from './event-identity.mjs';
import {alignHalls} from "./public/session-halls.mjs";
import {normalizeSessionService,sessionServiceIssues,validServiceCatalogue,counterFields,counterServiceKind} from "./public/session-service.mjs";
import {validRichNote} from "./public/rich-instructions.mjs";
import {readManualStatus,recordManualStatus,manualDocumentReview} from "./manual-whatsapp-status.mjs";
import {normalizeWhatsApp} from "./public/whatsapp-contact.mjs";
import {miseEnPlaceRoute} from "./mise-en-place.mjs";
import {vanEventBasis,cleanVanInput,vanScheduleProjection} from "./van-schedule-model.mjs";
import {reconcileEventAgencyBill} from "./event-agency-bill.mjs";
import {eventDocumentKinds,finalEventDocument,printDocumentStatus} from "./event-document-prints.mjs";
import {venuePrepDocx,cleanVenuePrepLines} from "./venue-prep-document.mjs";
import {sha256Hex} from "./auth.mjs";
import {cleanVenueRecipient} from "./venue-handover-recipient.mjs";
import {reviewVenuePrepMail,submitVenuePrepMail} from "./venue-prep-mail.mjs";
import {readOperationalExtras} from "./finance-extra-operational.mjs";
import {iceChargeId,validateIceCharge,validatePlannerIceConfirmation} from "./ice-charge-policy.mjs";
import {kitchenRequirementsRoute} from './review22-kitchen-requirements.mjs';
import {cclgCostQuoteRoute} from "./review22-cclg-cost-quote.mjs";
import {supplierCatalogueRoute} from "./review22-supplier-catalogue.mjs";
import {supplierMatchingDraftRoute} from "./supplier-matching-draft.mjs";
import {pettyCashRoute} from "./review22-petty-cash.mjs";
import {operationalFinanceReport,eventCashbookRoute,eventCashbookList,financePeriod} from "./finance-operational.mjs";
import {labourBasis,actualLabour} from "./review22-finance-actual.mjs";
import {weeklyLabourReport} from "./weekly-finance-labour.mjs";
import {financeLabourView} from "./review22-finance-labour.mjs";
import {planningMailRoute,notifyKitchenAmendments} from "./planning-mail.mjs";
import {chefProfiles,porterProfiles,kitchenAgencyOptions,cleanKitchenStaffing,legacyKitchenStaffing,hasLegacyKitchenStaffing,kitchenExtraDemand,validateKitchenExtraAllocations} from "./review22-staffing.mjs";
import {financeExtraPhase,cleanFinanceExtraRules,readFinanceExtraRule,readFinanceExtraRules,saveFinanceExtraRule,readFinanceExtraTasks,financeExtraProjection,assignFinanceExtra} from "./finance-extra-tasks.mjs";
import {reminderAccount} from "./account-policy.mjs";
import {cleanReminderInput,readReminder,saveReminder,reminderDigest,reminderMailEnabled} from "./task-email-reminders.mjs";
import {cleanFinanceDeadlineRule,readFinanceDeadlineRule,readFinanceDeadlineRules,saveFinanceDeadlineRule,financeCustomDueDate,financeCustomDeadlineProjection,setFinanceDeadlineMode} from "./finance-custom-deadlines.mjs";
import {financeTaskOwners,financeOwnerView,assignFinanceTask} from "./finance-task-owner.mjs";
import {readDrinksReceivables,recordDrinksPayment,recordDrinksRefund,projectDrinksPaymentTasks} from "./drinks-commercial-payments.mjs";
import {isMixerReceivable,readMixerReceivables,readMixerPayments,recordMixerPayment,recordMixerInvoice,recordMixerCredit,recordMixerRefund,readMixerCredits,readMixerRefunds} from "./drinks-mixer-payments.mjs";
import {provisionalDrinksSQL,drinksApprovalWhere} from "./drinks-commercial-client.mjs";
const allDrinksReceivables=async(db,ids)=>[...await readDrinksReceivables(db,ids),...await readMixerReceivables(db,ids)];
import {settleDrinks,pendingDrinkSettlements} from "./drinks-service-settlement.mjs";
import {prepareCommercialDiscountWrite} from "./drinks-commercial-discounts.mjs";
import {clientCommercialQuote} from "./drinks-commercial-client.mjs";
import {ownerDeadlineKeys,cleanOwnerDeadline,effectiveOwnerDeadlines,readOwnerDeadline,readOwnerDeadlines,writeOwnerDeadline} from "./task-owner-deadlines.mjs";
import {TASK_VIEW_ROLES,TASK_VIEW_CATEGORIES,validPreferenceTarget,cleanTaskViewPreference,effectiveTaskView,readTaskViewPreference,writeTaskViewPreference} from "./task-view-preferences.mjs";
import {summariseTaskPage,taskAlertPage} from "./public/task-overview-summary.mjs";
import {currentSupplierOrders,supplierConfirmationView,saveSupplierConfirmation} from "./supplier-confirmation.mjs";
import {tastingStatus} from "./tasting-status.mjs";
import {london as tastingNow} from "./tasting-rules.mjs";
import {calendarAppointments,projectAppointmentTasks,readVenueVisits,saveVenueVisit} from "./event-appointment-tasks.mjs";
import {readCustomTasks,saveCustomTask,projectCustomTasks} from "./event-custom-tasks.mjs";
import {cleanDeadlineOverride,applyDeadlineOverride,readDeadlineOverrides,saveDeadlineOverride} from "./task-deadline-overrides.mjs";
import {readTaskDeadlines,writeTaskDeadlines,taskDeadline} from "./task-deadline-settings.mjs";
import {validateArrangements} from "./public/event-arrangements.mjs";
import {taskEventScope,taskDateRange,projectEventTasks,projectOperationalTasks} from "./event-task-overview.mjs";
import {validVenueMailInput,venueMailReview,submitVenueMail} from "./venue-handover-email.mjs";
import {venueSharingEnabled,readVenueGrant,venueGrantManagementView,validVenueGrantRevocation,issueVenueGrant,revokeVenueGrant} from "./venue-handover-grant.mjs";
import {venueReviewSnapshot,readVenueRecipient,venueRecipientView,saveVenueRecipient,revokeVenueRecipient} from "./venue-handover-recipient.mjs";
import {venueExternalPreviewDocument} from "./venue-external-handover.mjs";
import {mergeSection,sectionModels,readSectionRows,progressForEvent,departmentScope} from "./event-section-progress.mjs";
import {projectSharedTimings,operationalTimingIssues} from "./event-timing-model.mjs";
import {saveDraftMealTiming} from "./event-timing-save.mjs";
import {prepareItineraryMenuSync,prepareWholeSheetItinerarySync,itineraryMenuWrite} from "./itinerary-menu-sync.mjs";
import {pendingTimingAlerts,recordTimingReview} from "./timing-revision-alerts.mjs";
import {listEventReleases,readEventRelease} from "./event-release-history.mjs";
import {readAmendment,saveAmendment} from "./event-amendment-draft.mjs";
import {recordAmendmentApproval} from "./event-amendment-approval.mjs";
import {tryReleaseAmendment} from "./event-amendment-release.mjs";
import {validateClientAcceptance} from "./event-client-acceptance.mjs";
import {finalDepartmentStatements} from "./event-final-handover.mjs";
import {attachHandoverNotices} from "./event-handover-notices.mjs";
import {HANDOVER_DEPARTMENTS,readHandoverSettings,handoverDocument} from "./event-handover-email.mjs";
import {reviewedHandoverEmails,submitHandoverEmail,automaticHandoverEmails} from "./event-handover-mail-dispatch.mjs";
import {previewAmendmentTiming} from "./event-amendment-timing-preview.mjs";
import {buildDesignerDraft} from "./menu-designer-draft.mjs";
import {historicalMenuCandidates,linkHistoricalMenu} from "./historical-menu-link.mjs";
import {temporaryMenuRoute} from "./temporary-menu.mjs";
import {readMenuDraft,readEditableMenuDraft,writeMenuDraft} from "./menu-saved-draft-store.mjs";
import {readWorkingMenuPresentation} from "./menu-admin.mjs";
import {PIN,sheetData,lockedSummary,canonicalMenus,draftRow,resolveApproval} from "./menu-approval-lock.mjs";
import {menuExportResponse} from "./menu-approved-export.mjs";
import {currentAllergenRoute,allergenPrintDepartments,attachAllergenReprints} from "./menu-allergen-revisions.mjs";
import {menuChangeRoute,attachMenuChangeNotices} from "./menu-change-approval.mjs";
import {serverMenuOriginAllowed,eventArtworkStorageEnabled,clientCollaborationEnabled,productionPrintEnabled} from "./public/menu-staging-origin.mjs";
import {manageClientReview,verifyPortalAcceptance} from "./menu-client-review.mjs";
import {eventPortalSettings} from "./client-portal-model.mjs";
import {buildDraftCatalog} from "./public/menu-saved-draft.mjs";
import {readMealDefaults} from "./public/menu-master-defaults.mjs";
import {defaultPayShift} from "./public/staffing-summary.mjs";
import {approvedPackageSummary} from "./public/drinks-package-master.mjs";
import {projectDrinksPO} from "./public/drinks-reconciliation.mjs";
import {guestExtraPlan} from "./guest-extra-application.mjs";
import {logoRequest,checkLogoReferences,putEventLogo} from "./menu-logo-storage.mjs";
import {readLogoUpload} from "./company-logo.mjs";
import {artworkRequest,generateArtwork,checkArtworkReferences} from "./menu-ai-artwork.mjs";
import {validateSeating,validateFloorFixtures,withoutGuestNames,floorSessionBasis,floorAttachmentScopes,floorAttachmentRequestError,floorImageInfo,isFloorImageName,floorMeasurements} from "./public/event-seating.mjs";
import {sharedEventTemplate,EVENT_TYPES} from "./public/event-sheet-templates.mjs";
import {yellowRoute,yellowDispatchSnapshot} from "./yellow-ops.mjs";
import {ZONE_GUIDES} from "./public/warehouse-guidance.mjs";
import {plannerOwnsEvent,eventSheetCreationOptions,checkEventSheetDuplicate,createPlanningEventFromSheet,syncPlanningEventFromSheet,blueZoneDispatchView,yellowAlertBase,operationalTaskSources,eventStaffingSummary} from "./weekly-planning.mjs";
import {REUSABLE_SHEET_SECTIONS,reuseEventSheetSections} from "./public/event-sheet-templates.mjs";
import {can as permitted} from "./public/permissions.mjs";
import {loadLookupMasters} from "./po-api.mjs";
import {warehouseExtraReview,saveWarehouseExtraReview,cancelWarehouseExtraReview,readWarehouseDispatchExtras,financePackingBasis} from "./finance-warehouse-review.mjs";
import {financeExtraCatalog,resolveExtraLink,projectExtraDemand,customExtraCategories} from "./finance-extra-operational.mjs";
import {records} from "./po-engine.mjs";
import {items as cclgItems,cclgQuantity,suggestedRoute,reuseWithinHall,deliveryRows,venueRoute,cclgSessionSettings,isDryHire} from "./public/cclg-engine.mjs";

const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
const fail=(code,status=422)=>reply({ok:false,error:code},status);
const idPattern=/^[a-z0-9][a-z0-9-]{0,63}$/i;
const validId=x=>typeof x==="string"&&idPattern.test(x)&&!["__proto__","constructor","prototype"].includes(x);
const text=(v,max=180)=>typeof v==="string"&&v.length<=max&&!/[\x00-\x1f]/.test(v)?v.trim():null;
const whole=(v,max=1e8)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
const positive=(v,max=10000)=>whole(v,max)&&v>0;
const obj=x=>x&&typeof x==="object"&&!Array.isArray(x);
const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!Number.isNaN(Date.parse(x+"T12:00:00Z"));
const audit=async(db,eventId,type,id,action,by,payload={})=>{
 await db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) VALUES(?,?,?,?,?,?,?)")
  .bind(crypto.randomUUID(),eventId||"",type,id,action,JSON.stringify(payload),by).run();
};
async function state(db){
 const r=await db.prepare("SELECT payload,revision FROM weekly_planning_state WHERE singleton=1").first();
 return {data:r?JSON.parse(r.payload):{events:[],plans:[]},revision:r?.revision||0};
}
async function kitchenMember(db,session){
 if(session.generalManager||session.policyRole==="Kitchen")return true;
 const r=await db.prepare("SELECT team_role FROM ops_team_access WHERE user_id=?").bind(session.id).first();
 return r?.team_role==="Kitchen";
}
function allowedEvent(session,access,event,kitchen){
 if(!event)return false;
 if(["OPM","GM","Finance"].includes(access.role))return true;
 if(access.role==="Planner")return plannerOwnsEvent(session,event);
 return kitchen;
}
async function eventContext(db,session,access,id,kitchen){
 if(!validId(id))return null;
 const rec=await state(db),event=(rec.data.events||[]).find(e=>e.id===id);
 if(!allowedEvent(session,access,event,kitchen))return null;
 if(kitchen&&!["OPM","GM","Finance","Planner"].includes(access.role)){
  const status=await db.prepare("SELECT status FROM ops_event_sheet WHERE event_id=?").bind(id).first();
  if(status?.status!=="Final")return null;
 }
 return {event,data:rec.data,planningRevision:rec.revision};
}
const evMeta=(event,venues,people)=>({
 id:event.id,no:event.no||"",date:event.date||"",venueId:event.venueId||"",
 venue:venues.find(v=>v.id===event.venueId)?.name||event.venueId||"",
 planner:people.find(p=>p.id===event.plannerId)?.name||event.plannerId||"",
 title:event.title||"",eventType:event.eventType||"",brideName:event.brideName||"",groomName:event.groomName||"",sessions:(event.sessions||[]).map(s=>({name:s.name,pax:s.pax||0,hall:s.hall||event.hall||"",style:s.style||"",courseSelection:s.courseSelection||[],...(s.thali?{thali:s.thali}:{}),...(counterFields(s)||{})})),
 hall:event.hall||"",hireType:event.hireType||""
});
export function proposeVenueMiseenplace(event,venue,formulaRules={}){
 const hire=venue?.hire||venue?.hireType;
 if(hire!=="Full Hire"||!event?.sessions?.length)return [];
 const order=event.cclg||{sessions:{},lines:{},reuseService:true};
 const results=[];
 for(const [id,record] of Object.entries(cclgItems)){
  const [category,name,,reusable]=record;
  if(category==="Ice")continue; // Separate Ice PO is not part of the CCLG calculation.
  const line=order.lines?.[id]||{autoRoute:true,reuse:!!reusable};
  const cells=event.sessions.flatMap(session=>{
   const settings=cclgSessionSettings(event,session,order.sessions?.[session.name]);
   const hall=settings.hall||session.hall||event.hall||venue.name||"Main";
   const profile=globalThis.WeeklyPlanning.hallVenue(venue,hall);
   const savedHallRoute=line.hallRoutes?.find(r=>r.hall===hall);
   const route=savedHallRoute?.source||(line.autoRoute===false?line.source:suggestedRoute(id,event,profile,line));
   if(route!==venueRoute||isDryHire(profile))return [];
   const calc=cclgQuantity(id,session,settings,formulaRules);
   const qty=settings.qty?.[id]??(calc.quantity+(event.cclgInputs?.glassDemand?.find(d=>d.id===line.sku)?.sessions?.[session.name]||0));
   return [{name:session.name,hall,qty:Number.isFinite(qty)?Math.max(0,qty):0}];
  });
  const consolidated=deliveryRows(cells,1,reuseWithinHall(id,line,order));
  for(const row of consolidated){
   const included=cells.filter(x=>x.hall===row.hall&&x.qty);
   results.push({itemId:id,category,item:name,variant:line.variety||"",hall:row.hall,quantity:row.qty,
    meals:Object.fromEntries(included.map(x=>[x.name,x.qty])),
    note:reuseWithinHall(id,line,order)?"Approved reuse in same hall":"Calculated from CCLG session requirements"});
  }
 }
 return results.sort((a,b)=>a.category.localeCompare(b.category)||a.item.localeCompare(b.item)||a.hall.localeCompare(b.hall));
}
// Restricted catalog for Smart Routing; only public-facing IDs, names and categories.
async function routingMasterOptions(db){
 const [snapshot,lookup]=await Promise.all([
  db.prepare("SELECT payload FROM po_master_snapshots WHERE dataset='ingredients'").first(),
  loadLookupMasters(db)
 ]);
 let products=[];
 if(snapshot?.payload){
  let matrix;
  try{matrix=JSON.parse(snapshot.payload);}
  catch{throw new Error("ROUTING_PRODUCT_MASTER_INVALID");}
  products=records(matrix);
 }
 const catalog=new Map();
 for(const row of products){
  const id=String(row.id??"").trim(),name=String(row.item??"").trim();
  if(!validId(id)||!name)continue;
  catalog.set(id,{id,name:name.slice(0,180),category:String(row.category??"").slice(0,100),kind:"Product"});
 }
 for(const [id,item] of Object.entries(cclgItems)){
  if(!validId(id)||!Array.isArray(item)||catalog.has(id))continue;
  const name=String(item[1]||"").trim();
  if(name)catalog.set(id,{id,name:name.slice(0,180),category:String(item[0]||"CCLG").slice(0,100),kind:"CCLG"});
 }
 return {
  products:[...catalog.values()].sort((a,b)=>a.kind.localeCompare(b.kind)||a.category.localeCompare(b.category)||a.name.localeCompare(b.name)||a.id.localeCompare(b.id)),
  venues:(lookup.venues||[]).filter(v=>validId(String(v.id))&&v.name).map(v=>({id:String(v.id),name:String(v.name).slice(0,150)})),
  suppliers:[...new Set((lookup.vendors||[]).filter(v=>v.vendor_name&&String(v.vendor_name).length<=120).map(v=>String(v.vendor_name).trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b))
 };
}

// Event Sheet logistics are revisioned coordination data, not new PO, staffing
// or Planning master records. Validate each row against a bounded schema.
function validEventSheetLogistics(data){
 const fields={floorPlanRef:400,seatingPlanRef:400,seatingNotes:1800,venueNotes:1800,
  supplierNotes:1800,packageNotes:1800,staffingNotes:1800,staffingBriefing:5};
 const multiline=(v,max)=>typeof v==="string"&&v.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v);
 for(const [k,max] of Object.entries(fields))if(data[k]!==undefined&&!(max===1800?multiline(data[k],max):text(data[k],max)!==null))return false;
 const time=v=>v===""||typeof v==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
 if(data.staffingBriefing!==undefined&&!time(data.staffingBriefing))return false;
 const rowSet=(key,max,shape)=>data[key]===undefined||(Array.isArray(data[key])&&data[key].length<=max&&data[key].every(row=>
  obj(row)&&Object.keys(row).every(k=>Object.prototype.hasOwnProperty.call(shape,k))&&
  Object.entries(shape).every(([k,spec])=>{
   const v=row[k];if(v===undefined)return true;
   if(spec==="setupText")return multiline(v,4000);
   if(spec==="setupRich")return validRichNote(v,4000)&&(!v||v.text===row.setupText);
   if(spec==="stageRich")return validRichNote(v,140)&&(!v||v.text===row.stage);
   if(spec==="int")return v===""||Number.isSafeInteger(v)&&v>=0&&v<=3000;
   if(spec==="time")return time(v);
   if(spec==="hidden")return typeof v==="boolean"&&typeof row.timingLink==="string"&&!!row.timingLink;
   if(spec==="timingLink"){try{const k=JSON.parse(v);return typeof v==="string"&&v.length<=260&&Array.isArray(k)&&k.length===3&&["meal","course","bar"].includes(k[0])&&typeof k[1]==="string"&&k[1]===row.session&&typeof k[2]==="string"&&k[2].length<=120;}catch{return false;}}
   if(spec==="endDay")return v===1&&time(row.start)&&time(row.end)&&!!row.start&&!!row.end&&row.end<row.start;
   return text(v,spec)!==null;
  })));
 return rowSet("itinerary",80,{start:"time",end:"time",endDay:"endDay",timingLink:"timingLink",hidden:"hidden",activity:180,session:80,hall:100,team:80,notes:500})&&
  rowSet("hallSetup",40,{session:80,activity:180,hall:100,tables:"int",layout:80,seating:140,stage:140,equipment:200,notes:400,setupText:"setupText",setupRich:"setupRich",stageRich:"stageRich"})&&
  rowSet("supplierPlan",80,{kind:80,supplier:160,supplierId:80,status:80,arrival:"time",collection:"time",contact:160,phone:50,email:180,notes:400});
}
const eventSupplierCategories=["Drinks","CCLG","Linen","Furniture","Ice","Staffing","Food","Production","Transport","DJ","Decor","Musician","Magician","Entertainment","Photographer","Videographer","Florist","Lighting / AV","Cake","Other"];
export function eventSupplierDirectory(lookup,planning,{includeAgencyEmail=false}={}){
 const clean=(v,max)=>String(v??"").replace(/[\x00-\x1f]/g," ").trim().slice(0,max);
 const norm=v=>String(v??"").trim().toUpperCase();
 const categories=values=>eventSupplierCategories.filter(c=>values.some(v=>norm(v)===norm(c)));
 const profiles=planning?.suppliers||[];
 const vendors=(lookup.vendors||[]).filter(v=>v.vendor_name&&v.id!=null).map(v=>{
  const id=clean("vendor-"+String(v.id).replace(/\.0+$/,""),80);
  const explicit=String(v.planning_types||"").trim();
  const legacy=profiles.filter(p=>p.id===id||norm(p.name)===norm(v.vendor_name)).flatMap(p=>p.types||[p.type]);
  const raw=String(v.category||v.vendor_type||v.type||"");
  const fallback=/linen/i.test(raw)?"Linen":/furniture|chairs?|chiavari|chivari/i.test(raw)?"Furniture":/glass|cutlery|crockery|cclg|equipment|hire/i.test(raw)?"CCLG":/\bice\b/i.test(raw)?"Ice":/drink|wine|alcohol|beverage/i.test(raw+" "+v.vendor_name)?"Drinks":"";
  return {id,name:clean(v.vendor_name,160),categories:categories(explicit?explicit.split(/[|,]/):[...legacy,...raw.split(/[|,]/),fallback]),contact:clean(v.contact1_name||v.contact2_name,160),phone:clean(v.contact1_phone||v.contact2_phone,50),email:clean(v.contact1_email||v.contact2_email,180)};
 });
 const agencies=(planning?.teams||[]).filter(t=>t.id&&t.name).map(t=>({id:clean('agency-'+t.id,80),name:clean(t.name,160),categories:['Staffing'],contact:'',phone:'',email:includeAgencyEmail?clean(t.mailGroup,180):''}));
 // Keep existing vendor IDs for historical allocations; avoid presenting a duplicate agency name as a new staffing choice.
 for(const vendor of vendors)if(agencies.some(a=>norm(a.name)===norm(vendor.name)))vendor.categories=vendor.categories.filter(c=>c!=='Staffing');
 return [...vendors,...agencies];
}
function sheetPlanningSource(found){
 const event=found.event,data=found.data;
 const sessions=(event.sessions||[]).map(s=>({name:s.name,pax:Number(s.pax||0),...(s.children!=null?{children:s.children}:{}),...(s.drinksPax!=null?{drinksPax:s.drinksPax}:{}),hall:s.hall||event.hall||"",
  pack:s.pack||"",style:s.style||"",courseSelection:s.courseSelection||[],...(s.thali?{thali:s.thali}:{}),...(counterFields(s)||{}),
  tables:Number.isSafeInteger(Number(event.cclg?.sessions?.[s.name]?.tables))&&Number(event.cclg.sessions[s.name].tables)>0?Number(event.cclg.sessions[s.name].tables):null}));
 const bookings=Object.entries(event.bookings||{}).map(([type,rec])=>({
  type,status:String(rec?.status||""),supplier:String(rec?.supplier||"")
 }));
 const names=[
  ...(data.suppliers||[]).map(x=>x?.name||""),
  ...bookings.map(x=>x.supplier),event.drinkSupplier||""
 ].map(x=>String(x).trim()).filter(Boolean);
 return {eventType:event.eventType||"",arrivalTime:event.arrivalTime||"",dayName:event.dayName||"",dayPhone:event.dayPhone||"",
  sessions,bookings,drinkSupplier:event.drinkSupplier||"",drinkOrder:event.drinkOrder||"",drinksPO:projectDrinksPO(event),
  staffing:{status:event.staffing?.status||"",counts:event.staffing?.counts||{}},
  suppliers:[...new Set(names)].sort((a,b)=>a.localeCompare(b))};
}

async function details(db,event,includeReference=false){
 const [refs,rec]=await Promise.all([loadLookupMasters(db),state(db)]);
 const venues=[...(refs.venues||[]),...(rec.data.temporaryVenues||[])];
 const code=includeReference&&(await bookingReferences(db,[event],venues)).get(event.id);
 return {...evMeta(event,venues,refs.contacts||[]),...(code?{bookingCode:code}:{})};
}
const isManager=a=>["OPM","GM"].includes(a.role);
const isFinance=a=>["OPM","Finance"].includes(a.role);
const canKitchenEdit=(session,a,k)=>a.role==="OPM"||(k&&permitted(session,"kitchenPacking","edit"));
const canPlannerEdit=(session,a,event)=>permitted(session,"eventSheets","edit")&&(a.role==="OPM"||(a.role==="Planner"&&plannerOwnsEvent(session,event)));
async function body(request){try{return await request.json()}catch{return null}}
function cleanExtra(x){
 if(!obj(x)||!["Guests","Food","Drinks","Package Upgrade","Staff","Butler","Mixologist","Parking","Hotel","CCLG","Linen","Furniture","Ice","Equipment","Other"].includes(x.category)||
  !text(x.description,180)||!positive(x.quantity,10000)||!positive(x.units,10000)||
  !whole(x.unitCostPence)||!whole(x.unitSalePence)||![0,500,2000].includes(x.vatBasisPoints)||text(x.note||"",1000)===null)return null;
 if(!Number.isSafeInteger(x.quantity*x.units*x.unitSalePence)||!Number.isSafeInteger(x.quantity*x.units*x.unitCostPence))return null;
 return {category:x.category,description:x.description.trim(),quantity:x.quantity,units:x.units,unitCostPence:x.unitCostPence,unitSalePence:x.unitSalePence,vatBasisPoints:x.vatBasisPoints,note:x.note||""};
}
export function kitchenWeekTotals(plan){
 const out={chefs:0,porters:0,single:0,double:0,legacyHourly:0,unallocated:0};
 for(const r of plan?.rows||[]){
  if(r.cancelled||!Number.isSafeInteger(r.quantity)||r.quantity<1)continue;
  if(r.role==="Chef")out.chefs+=r.quantity;else if(r.role==="Kitchen Porter")out.porters+=r.quantity;else continue;
  if(r.payBasis==="hourly")out.legacyHourly+=r.quantity;
  else if(r.shift==="Single")out.single+=r.quantity;else if(r.shift==="Double")out.double+=r.quantity;else out.unallocated+=r.quantity;
 }
 return out;
}
async function kitchenStaffingWeek(db,session,access,kitchen,week){
 if(!session.generalManager&&!["Kitchen","Admin"].includes(session.policyRole||session.role)||!permitted(session,"kitchenStaffing"))return fail("ROLE_FORBIDDEN",403);
 const all=week==="all";
 let end="";
 if(!all){const date=new Date(week+"T12:00:00Z");
 if(!/^\d{4}-\d{2}-\d{2}$/.test(week)||!Number.isFinite(+date)||date.toISOString().slice(0,10)!==week||date.getUTCDay()!==1)return fail("INVALID_WEEK");
 date.setUTCDate(date.getUTCDate()+7);end=date.toISOString().slice(0,10);}

 const {data}=await state(db),lookup=await loadLookupMasters(db);
 const venues=[...(lookup.venues||[]),...(data.temporaryVenues||[])],people=lookup.contacts||[];
 const events=(data.events||[]).filter(e=>(all||e.date>=week&&e.date<end)&&allowedEvent(session,access,e,kitchen));
 const rows=[];
 for(let i=0;i<events.length;i+=50){
  const ids=events.slice(i,i+50).map(e=>e.id),q=ids.map(()=>"?").join(",");
  const [sheets,plans]=await Promise.all([db.prepare("SELECT event_id,status FROM ops_event_sheet WHERE event_id IN ("+q+")").bind(...ids).all(),db.prepare("SELECT event_id,status,payload,revision FROM r22_staffing_plans WHERE department='kitchen' AND event_id IN ("+q+")").bind(...ids).all()]);
  const byId=new Map((plans.results||[]).map(r=>[r.event_id,r])),sheetStatus=new Map((sheets.results||[]).map(r=>[r.event_id,r.status]));
  for(const e of events.slice(i,i+50)){
   const saved=byId.get(e.id);
   // Match the existing event-level Kitchen authorization. Admins can plan ahead.
   if(kitchen&&!["OPM","GM","Finance","Planner"].includes(access.role)&&sheetStatus.get(e.id)!=="Final")continue;
   let plan=null;
   if(saved?.payload)plan=JSON.parse(saved.payload);
   const m=evMeta(e,venues,people);
   rows.push({id:e.id,date:m.date,venue:m.venue,title:m.title,planner:m.planner,sessions:m.sessions.map(s=>({name:s.name,pax:s.pax})),status:saved?.status||"Not planned",revision:saved?.revision||0,...kitchenWeekTotals(plan)});
  }
 }
 return reply({ok:true,week,events:rows.sort((a,b)=>a.date.localeCompare(b.date)||a.venue.localeCompare(b.venue))});
}
async function overview(db,session,access,kitchen){
 const {data}=await state(db),lookup=await loadLookupMasters(db);
 const venues=[...(lookup.venues||[]),...(data.temporaryVenues||[])],people=lookup.contacts||[];
 let events=(data.events||[]).filter(e=>allowedEvent(session,access,e,kitchen));
 const sheets=(await db.prepare("SELECT event_id,status,revision FROM ops_event_sheet").all()).results||[];
 const status=new Map(sheets.map(s=>[s.event_id,s]));
 if(kitchen&&!access.role)events=events.filter(e=>status.get(e.id)?.status==="Final");
 const details=await searchDetails(db,events,venues);
 const rows=events.map(e=>({...evMeta(e,venues,people),...details.get(e.id),sheetStatus:status.get(e.id)?.status||"Not started"}))
  .sort((a,b)=>(a.date||"").localeCompare(b.date||"")||a.no.localeCompare(b.no));
 return reply({ok:true,events:rows});
}

export function eventQueueStaffing(event,timingCount=0,timingLatest=null){
 const status=String(event.staffing?.status||"To plan"),notices=[];
 if(timingCount>0&&status!=="Not required")notices.push({kind:"review",label:"Meal / bar timing changed — review staffing",count:timingCount,recordedAt:timingLatest});
 if(/review|stale/i.test(status))notices.push({kind:"review",label:"Staffing plan needs review"});
 else if(status==="To plan")notices.push({kind:"pending",label:"Staffing to plan"});
 else if(status==="Awaiting confirmation")notices.push({kind:"pending",label:"Awaiting agency confirmation"});
 else if(status==="Planned")notices.push({kind:"activity",label:"Staffing planned"});
 else if(status==="Confirmed")notices.push({kind:"activity",label:"Staffing confirmed"});
 return {status,notices};
}
async function eventQueue(db,session,access,kitchen){
 if(!permitted(session,"eventSheets")||!["OPM","GM","Planner","Finance"].includes(access.role))return fail("ROLE_FORBIDDEN",403);
 const {data}=await state(db),lookup=await loadLookupMasters(db);
 const events=(data.events||[]).filter(e=>allowedEvent(session,access,e,kitchen));
 const venues=[...(lookup.venues||[]),...(data.temporaryVenues||[])],people=lookup.contacts||[];
 const details=await searchDetails(db,events,venues);
 const canStaff=permitted(session,"staffTiming"),sheets=new Map(),timings=new Map();
 for(let i=0;i<events.length;i+=50){
  const ids=events.slice(i,i+50).map(e=>e.id),q=ids.map(()=>"?").join(",");
  const result=await db.prepare("SELECT event_id,status,revision,planner_approved_at,client_approved_at FROM ops_event_sheet WHERE event_id IN ("+q+")").bind(...ids).all();
  for(const row of result.results||[])sheets.set(row.event_id,row);
  if(canStaff){
   const result=await db.prepare("SELECT a.event_id,count(*) AS count,max(a.recorded_at) AS latest FROM ops_operations_audit a WHERE a.event_id IN ("+q+") AND a.record_type='shared-timing' AND a.action IN ('draft-meal-timing-confirmed','draft-bar-timing-confirmed','approved-meal-timing-confirmed','draft-operational-timing-confirmed') AND NOT EXISTS(SELECT 1 FROM ops_operations_audit r WHERE r.event_id=a.event_id AND r.record_type='shared-timing-review' AND r.record_id=a.id AND r.action='review-recorded') GROUP BY a.event_id").bind(...ids).all();
   for(const row of result.results||[])timings.set(row.event_id,row);
  }
 }
 return reply({ok:true,canCreate:["OPM","Planner"].includes(access.role)&&permitted(session,"eventSheets","add"),events:events.map(e=>{
  const meta=evMeta(e,venues,people),sheet=sheets.get(e.id),timing=timings.get(e.id);
  const final=sheet?.status==="Final"&&!!sheet.planner_approved_at&&!!sheet.client_approved_at;
  return {id:e.id,no:e.no,...details.get(e.id),reference:details.get(e.id)?.bookingCode||meta.no,planId:e.planId||"",date:meta.date,title:meta.title,eventType:meta.eventType,venue:meta.venue,planner:meta.planner,assigned:!!e.plannerId,sessions:meta.sessions.map(s=>({name:s.name,pax:s.pax})),sheetStatus:final?"Final approved":sheet?sheet.status==="Final"?"Approval review":sheet.planner_approved_at||sheet.client_approved_at?"Awaiting approval":"Draft":"Not started",revision:sheet?.revision||0,canEdit:canPlannerEdit(session,access,e),...(canStaff?{staffing:eventQueueStaffing(e,Number(timing?.count||0),timing?.latest??null)}:{})};
 }).sort((a,b)=>a.date.localeCompare(b.date)||a.venue.localeCompare(b.venue))});
}
async function readSessionServiceCatalogue(db){const row=await db.prepare("SELECT options FROM ops_session_service_catalogue WHERE singleton=1").first();const options=row&&JSON.parse(row.options);if(!validServiceCatalogue(options))throw Error("INVALID_SERVICE_CATALOGUE");return options;}
async function readArrangementTemplates(db){
 const row=await db.prepare("SELECT revision,templates FROM ops_arrangement_templates WHERE singleton=1").first();
 const templates=row&&validateArrangements(JSON.parse(row.templates),{templates:true});
 if(!templates)throw Error("Arrangement template database unavailable or invalid");
 return {revision:row.revision,templates};
}
// Same basis for the kitchen screen and workspace-wide alerts. Query helpers
// return rows without event/zone metadata in the fingerprint, as before.
export async function kitchenPackingReview(e,zone,items,qty,pack,dept,revision,receipt,finance){
 const id=e.id;
  const scope=new Set((e.sessions||[]).map(x=>x.name)),activeQty=qty.filter(x=>scope.has(x.session));
  const assessed=item=>activeQty.some(q=>q.itemId===item.itemId&&q.quantity!==null)||pack.some(p=>p.itemId===item.itemId&&(p.required===0||p.prepareQty!==null));
  const missing=items.filter(item=>pack.some(p=>p.itemId===item.itemId&&p.required===1)&&!assessed(item)).map(x=>x.name);
  const conflict=items.filter(item=>qty.some(q=>q.itemId===item.itemId&&!scope.has(q.session)&&q.quantity>0)||((dept.some(d=>d.department===item.department&&d.required===0)||pack.some(p=>p.itemId===item.itemId&&p.required===0))&&(activeQty.some(q=>q.itemId===item.itemId&&q.quantity>0)||pack.some(p=>p.itemId===item.itemId&&p.prepareQty>0)))).map(x=>x.name);
  for(const w of finance.warnings)conflict.push(w.name+" · "+w.status);
  const basis=financePackingBasis([id,zone,e.date,e.venueId,e.hall,e.sessions,revision||0,items,qty,pack,dept],finance);
  const fingerprint=await sha256Hex(JSON.stringify(basis));
  const current=receipt?.fingerprint===fingerprint,ready=!missing.length&&!conflict.length;
  const status=current&&ready?(receipt.printedAt?"PE":"Y"):"N";
 return {status,fingerprint,missing,conflict,finance,current,ready,needsReprint:!!receipt?.printedAt&&!current};
}
async function eventPackingItems(db,ids){
 const q=await db.prepare("SELECT p.event_id AS eventId,i.item_id AS id,i.zone,i.department,i.item_name AS name,i.unit,p.prepare_qty AS quantity FROM ops_kitchen_event_packing p JOIN ops_kitchen_items i ON i.item_id=p.item_id WHERE i.active=0 AND i.item_id LIKE 'KTE-%' AND p.event_id IN (SELECT value FROM json_each(?)) ORDER BY i.item_id").bind(JSON.stringify(ids)).all();
 return q.results||[];
}
async function kitchenPackingReviews(db,events,receipts){
 const result=new Map();if(!receipts.length)return result;
 const ids=JSON.stringify(events.map(e=>e.id)),zones=[...new Set(receipts.map(r=>r.zone))];
 const [catalog,quantities,packs,sections,sheets,temporary]=await Promise.all([
  db.prepare("SELECT zone,item_id AS itemId,department,item_name AS name,unit FROM ops_kitchen_items WHERE active=1 AND item_id NOT IN (SELECT source_kitchen_item_id FROM ops_blue_accessories WHERE source_kitchen_item_id IS NOT NULL) ORDER BY item_id").all(),
  db.prepare("SELECT event_id,item_id AS itemId,session_name AS session,quantity,revision FROM ops_kitchen_session_qty WHERE event_id IN (SELECT value FROM json_each(?)) ORDER BY item_id,session_name").bind(ids).all(),
  db.prepare("SELECT event_id,item_id AS itemId,required,prepare_qty AS prepareQty,override_reason AS reason FROM ops_kitchen_event_packing WHERE event_id IN (SELECT value FROM json_each(?)) ORDER BY item_id").bind(ids).all(),
  db.prepare("SELECT event_id,zone,department,required FROM ops_kitchen_section_review WHERE event_id IN (SELECT value FROM json_each(?)) ORDER BY department").bind(ids).all(),
  db.prepare("SELECT event_id,revision FROM ops_event_sheet WHERE event_id IN (SELECT value FROM json_each(?))").bind(ids).all(),eventPackingItems(db,events.map(e=>e.id))
 ]);
 for(const zone of zones){
  const matching=events.filter(e=>receipts.some(r=>r.zone===zone&&r.event_id===e.id));
  const finance=await readWarehouseDispatchExtras(db,matching,zone);
  const shared=(catalog.results||[]).filter(r=>r.zone===zone).map(({zone,...row})=>row);
  for(const e of matching){
   const items=shared.concat(temporary.filter(i=>i.eventId===e.id&&i.zone===zone).map(({id,department,name,unit})=>({itemId:id,department,name,unit}))),itemIds=new Set(items.map(x=>x.itemId));
   const qty=(quantities.results||[]).filter(r=>r.event_id===e.id&&itemIds.has(r.itemId)).map(({event_id,...r})=>r);
   const pack=(packs.results||[]).filter(r=>r.event_id===e.id&&itemIds.has(r.itemId)).map(({event_id,...r})=>r);
   const dept=(sections.results||[]).filter(r=>r.event_id===e.id&&r.zone===zone).map(({event_id,zone,...r})=>r);
   const receipt=receipts.find(r=>r.event_id===e.id&&r.zone===zone),revision=sheets.results?.find(r=>r.event_id===e.id)?.revision||0;
   result.set(e.id+":"+zone,await kitchenPackingReview(e,zone,items,qty,pack,dept,revision,receipt,finance.get(e.id)||{allocations:[],warnings:[]}));
  }
 }
 return result;
}
function warehouseAlertWindow(events,now){
 const day=n=>new Date(now.getTime()+n*86400000).toISOString().slice(0,10),from=day(-7),to=day(21);
 return events.filter(e=>validId(e?.id)&&date(e.date)&&e.date>=from&&e.date<=to);
}
export function warehouseAlertCandidates(events,now=new Date(),receipted=new Set()){
 const stale=e=>Number(String(e.dispatch).startsWith("Needs"));
 return warehouseAlertWindow(events,now).filter(e=>receipted.has(e.id)||["Prepared","Printed","Needs reprint","Needs review"].includes(e.dispatch))
  .sort((a,b)=>stale(b)-stale(a)||a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
}
export async function operationsRoute(request,env,session,csrfOkay,access){
 const db=env.DB,u=new URL(request.url),path=u.pathname,method=request.method;
 if(method!=="GET"&&!csrfOkay(request,session))return fail("CSRF_CHECK_FAILED",403);
 const kitchen=await kitchenMember(db,session);
 if(!access.role&&!kitchen)return fail("ROLE_FORBIDDEN",403);
 if(!access.role&&kitchen&&!permitted(session,"kitchenDashboard"))return fail("ROLE_FORBIDDEN",403);
 if(path==="/api/ops/dispatch-alerts"){
  if(method!=="GET")return fail("METHOD_NOT_ALLOWED",405);
  const planner=["OPM","Planner","GM"].includes(access.role)&&permitted(session,"eventSheets"),kitchenView=kitchen&&permitted(session,"kitchenDashboard");
  if(!planner&&!kitchenView)return fail("ROLE_FORBIDDEN",403);
  const rec=await state(db);
  // Bound the visible operational window. Do not calculate every historical
  // event or fetch supplier mail/task information for a background banner.
  const now=new Date();let events=warehouseAlertWindow(rec.data.events||[],now).filter(e=>allowedEvent(session,access,e,kitchenView));
  if(kitchenView&&!["OPM","GM","Finance","Planner"].includes(access.role)&&events.length){
   const finals=(await db.prepare("SELECT event_id FROM ops_event_sheet WHERE status='Final' AND planner_approved_at IS NOT NULL AND client_approved_at IS NOT NULL AND event_id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(events.map(e=>e.id))).all()).results||[];
   const ids=new Set(finals.map(x=>x.event_id));events=events.filter(e=>ids.has(e.id));
  }
  if(!events.length)return reply({ok:true,alerts:[],more:false});
  const ids=JSON.stringify(events.map(e=>e.id)),[kitchenRows,yellowRows]=await Promise.all([
   db.prepare("SELECT event_id,zone,fingerprint,printed_at AS printedAt FROM ops_dispatch_review_receipts WHERE event_id IN (SELECT value FROM json_each(?))").bind(ids).all(),
   db.prepare("SELECT * FROM ops_yellow_dispatch_receipts WHERE event_id IN (SELECT value FROM json_each(?))").bind(ids).all()
  ]);
  const kitchenReceipts=(kitchenRows.results||[]).filter(r=>["GREEN","PURPLE"].includes(r.zone)),yellowReceipts=new Map((yellowRows.results||[]).map(r=>[r.event_id,r]));
  events=warehouseAlertCandidates(events,now,new Set([...kitchenReceipts.map(r=>r.event_id),...yellowReceipts.keys()]));
  const more=events.length>30,visible=events.slice(0,30),check=visible.filter(e=>["Prepared","Printed"].includes(e.dispatch));
  const selected=new Set(visible.map(e=>e.id)),kitchenSelected=kitchenReceipts.filter(r=>selected.has(r.event_id)),yellowSelected=visible.filter(e=>yellowReceipts.has(e.id));
  const [sources,kitchenResults,yellowResults]=await Promise.all([
   check.length?operationalTaskSources(db,rec,check,{dispatchOnly:true}):new Map(),
   kitchenPackingReviews(db,visible,kitchenSelected),
   yellowSelected.length?yellowAlertBase(db,rec,session,access,yellowSelected).then(base=>yellowDispatchSnapshot(db,base,yellowReceipts)):null
  ]);
  const alerts=[],add=(e,zone,status)=>{if(["Needs reprint","Needs review"].includes(status))alerts.push({eventId:e.id,eventNo:e.no||"",date:e.date,zone,status});};
  for(const e of visible){
   add(e,"BLUE",sources.get(e.id)?.dispatch||e.dispatch);
   for(const zone of ["GREEN","PURPLE"]){
    const review=kitchenResults.get(e.id+":"+zone);
    if(review?.status==="N")add(e,zone,review.needsReprint||kitchenSelected.find(r=>r.event_id===e.id&&r.zone===zone)?.printedAt?"Needs reprint":"Needs review");
   }
   const yellow=yellowResults?.eventStatuses.find(r=>r.id===e.id);
   if(yellow)add(e,"YELLOW",yellow.yellowDispatch);
  }
  return reply({ok:true,alerts,more:more||yellowResults?.incomplete===true});
 }
 const dispatchAlert=path.match(/^\/api\/ops\/dispatch-alert\/([a-z0-9-]{1,64})$/i);
 if(dispatchAlert){
  if(method!=="GET")return fail("METHOD_NOT_ALLOWED",405);
  const planner=["OPM","Planner","GM"].includes(access.role)&&permitted(session,"eventSheets");
  const kitchenView=kitchen&&permitted(session,"kitchenDashboard");
  if(!planner&&!kitchenView)return fail("ROLE_FORBIDDEN",403);
  const found=await eventContext(db,session,access,dispatchAlert[1],kitchenView);
  if(!found)return fail("EVENT_NOT_FOUND",404);
  const original=found.event.dispatch;
  // Only check a fingerprint once a preparation was saved or printed.
  const sources=["Prepared","Printed"].includes(original)?await operationalTaskSources(db,{data:found.data,revision:found.planningRevision},[found.event],{dispatchOnly:true}):null;
  const status=sources?.get(found.event.id)?.dispatch||original||"To prepare";
  return reply({ok:true,eventId:found.event.id,status});
 }
 const cclgQuote=path.match(/^\/api\/ops\/cclg-cost-quote\/([a-z0-9-]{1,64})$/i);
 if(cclgQuote){
  if(!["OPM","Finance"].includes(access.role)||!permitted(session,"supplierCataloguePrices")||!permitted(session,"planning"))return fail("ROLE_FORBIDDEN",403);
  const found=await eventContext(db,session,access,cclgQuote[1],false);
  if(!found)return fail("EVENT_NOT_FOUND",404);
  return cclgCostQuoteRoute(request,db,session,found,permitted(session,"supplierCataloguePrices","edit"));
 }
 if(path==="/api/ops/supplier-catalogue-draft"){
  if(!["OPM","Finance"].includes(access.role)||!permitted(session,"supplierCatalogue","edit")||!permitted(session,"supplierCataloguePrices","edit")||!permitted(session,"supplierCataloguePrices"))return fail("ROLE_FORBIDDEN",403);
  return supplierMatchingDraftRoute(request,db,session.id);
 }
 if(path==="/api/ops/supplier-catalogue"){
  if(!["OPM","Finance"].includes(access.role)||!permitted(session,"supplierCatalogue"))return fail("ROLE_FORBIDDEN",403);
  return supplierCatalogueRoute(request,db,session,permitted(session,"supplierCatalogue","edit"),permitted(session,"supplierCataloguePrices"),permitted(session,"supplierCataloguePrices","edit"));
 }
 if(["/api/ops/finance/periods","/api/ops/finance/po-report","/api/ops/finance/event-cashbook","/api/ops/finance/cashbook-list"].includes(path)){
  if(!["OPM","Finance"].includes(access.role)||!permitted(session,"planning"))return fail("ROLE_FORBIDDEN",403);
  const rec=await state(db),lookup=await loadLookupMasters(db),venues=[...(lookup.venues||[]),...(rec.data.temporaryVenues||[])].map(v=>({...v,...rec.data.venueProfiles?.[v.id]}));
  const events=(rec.data.events||[]).filter(e=>allowedEvent(session,access,e,kitchen)).map(e=>({...e,venue:venues.find(v=>v.id===e.venueId)?.name||e.venueId||""}));
  if(path.endsWith("/periods"))return method==="GET"?reply({ok:true,plans:(rec.data.plans||[]).map(p=>({id:p.id,start:p.start,end:p.end})),events:events.map(e=>({id:e.id,planId:e.planId,date:e.date,venue:e.venue,no:e.no||"",title:e.title||""}))}):fail("METHOD_NOT_ALLOWED",405);
  if(path.endsWith("/po-report")){
   if(!permitted(session,"supplierCataloguePrices"))return fail("ROLE_FORBIDDEN",403);
   return operationalFinanceReport(request,db,session,{data:rec.data,events,revision:rec.revision,editable:permitted(session,"supplierCataloguePrices","edit")});
  }
  if(!permitted(session,"pettyCash"))return fail("ROLE_FORBIDDEN",403);
  if(path.endsWith("/cashbook-list"))return method==="GET"?eventCashbookList(request,db,{data:rec.data,events}):fail("METHOD_NOT_ALLOWED",405);
  return eventCashbookRoute(request,db,session,{data:rec.data,events,revision:rec.revision,editable:permitted(session,"pettyCash","edit")});
 }
 if(path==="/api/ops/petty-cash"){
  if(!["Finance","OPM"].includes(access.role)||!permitted(session,"pettyCash"))return fail("ROLE_FORBIDDEN",403);
  const rec=await state(db);
  return pettyCashRoute(request,db,session,rec.data.events||[],false);
 }
 if(path==="/api/ops/kitchen/mise-en-place"){
  if(!["Kitchen","Admin"].includes(session.policyRole||session.role)||!permitted(session,"kitchenPacking"))return fail("ROLE_FORBIDDEN",403);
  const rec=await state(db),lookup=await loadLookupMasters(db);
  return miseEnPlaceRoute({request,db,session,events:rec.data.events||[],planningRevision:rec.revision,venues:[...(lookup.venues||[]),...(rec.data.temporaryVenues||[])],canEdit:canKitchenEdit(session,access,kitchen),isVisible:(e,sheet)=>allowedEvent(session,access,e,kitchen)&&(!kitchen||["OPM","GM","Finance","Planner"].includes(access.role)||sheet?.status==="Final")});
 }
 if(path==="/api/ops/kitchen/van-schedule"){
  if(!session.generalManager&&!["Kitchen","Admin"].includes(session.policyRole||session.role)||!permitted(session,"kitchenStaffing"))return fail("ROLE_FORBIDDEN",403);
  if(!["GET","POST"].includes(method))return fail("METHOD_NOT_ALLOWED",405);
  const week=u.searchParams.get("week")||"",date=new Date(week+"T12:00:00Z");
  if(!/^\d{4}-\d{2}-\d{2}$/.test(week)||!Number.isFinite(+date)||date.toISOString().slice(0,10)!==week||date.getUTCDay()!==1)return fail("INVALID_WEEK");
  date.setUTCDate(date.getUTCDate()+7);const end=date.toISOString().slice(0,10);
  const canEdit=permitted(session,"kitchenStaffing","edit");
  if(method==="POST"&&!canEdit)return fail("ROLE_FORBIDDEN",403);
  const input=method==="POST"?await body(request):null;
  if(method==="POST"&&(!input||!validId(input.eventId)))return fail("INVALID_VAN_SCHEDULE");
  const rec=await state(db),lookup=await loadLookupMasters(db);
  const venues=[...(lookup.venues||[]),...(rec.data.temporaryVenues||[])],profiles=rec.data.staffRecords||[],teams=rec.data.teams||[];
  const events=(rec.data.events||[]).filter(e=>e.date>=week&&e.date<end&&allowedEvent(session,access,e,kitchen)&&(!input||e.id===input.eventId));
  const rows=[];
  for(let i=0;i<events.length;i+=50){
   const batch=events.slice(i,i+50),ids=batch.map(e=>e.id),q=ids.map(()=>"?").join(",");
   const [sheets,plans,saved]=await Promise.all([
    db.prepare("SELECT event_id,status,revision,payload FROM ops_event_sheet WHERE event_id IN ("+q+")").bind(...ids).all(),
    db.prepare("SELECT event_id,status,revision,payload FROM r22_staffing_plans WHERE department='kitchen' AND event_id IN ("+q+")").bind(...ids).all(),
    db.prepare("SELECT event_id,revision,payload FROM r22_van_schedule WHERE event_id IN ("+q+")").bind(...ids).all()
   ]);
   for(const e of batch){
    const sheet=(sheets.results||[]).find(x=>x.event_id===e.id),plan=(plans.results||[]).find(x=>x.event_id===e.id),prior=(saved.results||[]).find(x=>x.event_id===e.id);
    if(kitchen&&!["OPM","GM","Finance","Planner"].includes(access.role)&&sheet?.status!=="Final")continue;
    const venue=venues.find(v=>v.id===e.venueId),basis=vanEventBasis(e,sheet?sheetData(JSON.parse(sheet.payload)):{},plan?JSON.parse(plan.payload):null,venue,profiles,teams);
    let record=prior?JSON.parse(prior.payload):null,revision=prior?.revision||0;
    if(input){
     if(input.expectedRevision!==revision||input.planningRevision!==rec.revision||input.sheetRevision!==(sheet?.revision||0)||input.kitchenRevision!==(plan?.revision||0))return fail("VAN_SCHEDULE_REVISION_CONFLICT",409);
     let next;try{next=cleanVanInput(input,basis,record);}catch(e){return fail(e.message);}
     const guard="EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND COALESCE((SELECT revision FROM ops_event_sheet WHERE event_id=?),0)=? AND COALESCE((SELECT revision FROM r22_staffing_plans WHERE department='kitchen' AND event_id=?),0)=?";
     const args=[rec.revision,e.id,sheet?.revision||0,e.id,plan?.revision||0],payload=JSON.stringify(next);
     const write=prior?db.prepare("UPDATE r22_van_schedule SET revision=revision+1,payload=?,updated_by=?,updated_at=unixepoch() WHERE event_id=? AND revision=? AND "+guard).bind(payload,session.id,e.id,revision,...args):db.prepare("INSERT OR IGNORE INTO r22_van_schedule(event_id,revision,payload,updated_by) SELECT ?,1,?,? WHERE "+guard).bind(e.id,payload,session.id,...args);
     const [result]=await db.batch([write,db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),e.id,"van-schedule",e.id,"saved",JSON.stringify({before:record,after:next}),session.id)]);
     if(!result.meta?.changes)return fail("VAN_SCHEDULE_REVISION_CONFLICT",409);
     record=next;revision++;
    }
    const {fingerprint,...safeBasis}=basis;
    const publicRecord=record?Object.fromEntries(Object.entries(record).filter(([k])=>k!=="basisFingerprint")):null;
    rows.push({id:e.id,no:e.no||"",date:e.date,venue:venue?.name||e.venueId,...safeBasis,record:publicRecord,revision,planningRevision:rec.revision,sheetRevision:sheet?.revision||0,kitchenRevision:plan?.revision||0,...vanScheduleProjection(basis,record)});
   }
  }
  if(input&&!rows.length)return fail("EVENT_NOT_FOUND",404);
  rows.sort((a,b)=>a.date.localeCompare(b.date)||(a.calculation.departureAt??Infinity)-(b.calculation.departureAt??Infinity)||a.venue.localeCompare(b.venue));
  return reply({ok:true,week,canEdit,events:rows});
 }
 if(path==="/api/ops/kitchen/staffing-week"){
  if(method!=="GET")return fail("METHOD_NOT_ALLOWED",405);
  return kitchenStaffingWeek(db,session,access,kitchen,new URL(request.url).searchParams.get("week")||"");
 }
 if(path==="/api/ops/finance/labour-week"){
  if(method!=="GET")return fail("METHOD_NOT_ALLOWED",405);
  if(!["Finance","OPM"].includes(access.role)||!permitted(session,"financeStaffing")||!permitted(session,"planning"))return fail("ROLE_FORBIDDEN",403);
  const params=new URL(request.url).searchParams,{data}=await state(db);let week=params.get("week")||"",end,period=null;
  if(params.has("planId")||params.has("month")){try{period=financePeriod(data.plans||[],Object.fromEntries(params));}catch{return fail("INVALID_FINANCE_PERIOD");}week=period.start;const d=new Date(period.end+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+1);end=d.toISOString().slice(0,10);}
  else{const d=new Date(week+"T12:00:00Z");if(!/^\d{4}-\d{2}-\d{2}$/.test(week)||!Number.isFinite(+d)||d.toISOString().slice(0,10)!==week||d.getUTCDay()!==1)return fail("INVALID_WEEK");d.setUTCDate(d.getUTCDate()+7);end=d.toISOString().slice(0,10);}
  const lookup=await loadLookupMasters(db),venues=[...(lookup.venues||[]),...(data.temporaryVenues||[])],people=lookup.contacts||[];
  const events=(data.events||[]).filter(e=>(period?.mode==="plan"?e.planId===period.id:e.date>=week&&e.date<end)&&allowedEvent(session,access,e,false));
  const reports=[];
  for(let i=0;i<events.length;i+=50){
   const batch=events.slice(i,i+50),ids=batch.map(e=>e.id),q=ids.map(()=>"?").join(",");
   const [plans,records,extras]=await Promise.all([
    db.prepare("SELECT event_id,revision,status,payload FROM r22_staffing_plans WHERE department='kitchen' AND event_id IN ("+q+")").bind(...ids).all(),
    db.prepare("SELECT event_id,revision,status,basis,payload FROM r22_finance_labour WHERE event_id IN ("+q+")").bind(...ids).all(),
    db.prepare("SELECT event_id,id,operational_key,operational_target,description,quantity,units,client_status,revision FROM ops_finance_extras WHERE operational_key<>'' AND event_id IN ("+q+")").bind(...ids).all()
   ]);
   for(const e of batch){
    const p=(plans.results||[]).find(r=>r.event_id===e.id),s=(records.results||[]).find(r=>r.event_id===e.id);
    const plan=p?{...JSON.parse(p.payload),revision:p.revision,status:p.status}:null;
    const demand=projectExtraDemand((extras.results||[]).filter(r=>r.event_id===e.id));
    const {labour}=financeLabourView(e,plan,data.teams||[],data.staffRecords||[],people,demand);
    const basis=await labourBasis(e,labour,plan?.revision||0);
    const record=s?{...JSON.parse(s.payload),status:s.status,revision:s.revision,stale:s.basis!==basis}:null;
    const m=evMeta(e,venues,people);reports.push({id:e.id,date:e.date,title:m.title,venue:m.venue,labour,record});
   }
  }
  return reply({ok:true,week,...(period?{period}:{}),...weeklyLabourReport(reports)});
 }
 const kitchenMail=path.match(/^\/api\/ops\/department-staffing\/([a-z0-9-]{1,64})\/kitchen\/mail$/i);
 if(kitchenMail){
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  if(!["Kitchen","Admin"].includes(session.policyRole||session.role)||!permitted(session,"kitchenStaffing","edit"))return fail("ROLE_FORBIDDEN",403);
  const found=await eventContext(db,session,access,kitchenMail[1],kitchen);
  if(!found)return fail("EVENT_NOT_FOUND",404);
  const stored=await db.prepare("SELECT status,payload FROM r22_staffing_plans WHERE event_id=? AND department='kitchen'").bind(found.event.id).first();
  const plan=stored?{...JSON.parse(stored.payload),status:stored.status}:null;
  const masters=await loadLookupMasters(db),venues=[...masters.venues,...(found.data.temporaryVenues||[])].map(v=>({...v,...found.data.venueProfiles?.[v.id]}));
  return planningMailRoute(request,env,session,{...found.data,events:[found.event],kitchenPlan:plan},venues,masters,{onlyKind:"staffing",department:"kitchen"});
 }
 const agencyBillMatch=path.match(/^\/api\/ops\/agency-bills\/([a-z0-9-]{1,64})$/i);
 if(agencyBillMatch){
  if(!["Finance","OPM"].includes(access.role)||!permitted(session,"financeStaffing")||!permitted(session,"planning"))return fail("ROLE_FORBIDDEN",403);
  const eventId=agencyBillMatch[1],found=await eventContext(db,session,access,eventId,false);
  if(!found)return fail("EVENT_NOT_FOUND",404);
  const kitchenRow=await db.prepare("SELECT revision,status,payload FROM r22_staffing_plans WHERE event_id=? AND department='kitchen'").bind(eventId).first();
  const plan=kitchenRow?{...JSON.parse(kitchenRow.payload),revision:kitchenRow.revision,status:kitchenRow.status}:null;
  const demand=await readOperationalExtras(db,eventId);
  const {labour}=financeLabourView(found.event,plan,found.data.teams||[],found.data.staffRecords||[],(await loadLookupMasters(db)).contacts||[],demand,true);
  const records=(await db.prepare("SELECT agency_id,revision,payload,updated_at FROM r22_event_agency_bills WHERE event_id=?").bind(eventId).all()).results||[];
  const teams=found.data.teams||[];
  const agencies=teams.filter(t=>labour.rows.some(r=>r.agencyId===t.id)||records.some(r=>r.agency_id===t.id)).map(t=>{
   const rows=labour.rows.filter(r=>r.agencyId===t.id),record=records.find(r=>r.agency_id===t.id);
   const latestEstimatePence=rows.length&&rows.every(r=>r.totalPence!=null)?rows.reduce((sum,r)=>sum+r.totalPence,0):null;
   const saved=record?JSON.parse(record.payload):null;
   return {id:t.id,name:t.name,rows,latestEstimatePence,record:saved?{...saved,latestEstimatePence,latestVariancePence:latestEstimatePence===null?null:saved.netPence-latestEstimatePence,revision:record.revision,updatedAt:record.updated_at}:null};
  });
  const editable=permitted(session,"financeStaffing","edit");
  if(method==="GET")return reply({ok:true,eventId,agencies,editable,planningRevision:found.planningRevision,kitchenRevision:plan?.revision||0});
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  if(!editable)return fail("ROLE_FORBIDDEN",403);
  const input=await body(request),agency=agencies.find(a=>a.id===input?.agencyId);
  if(!agency)return fail("AGENCY_NOT_ALLOCATED");
  if(["manual-review","manual-sent","manual-acknowledged"].includes(input.action)){
   const recipient=teams.find(t=>t.id===agency.id),whatsapp=normalizeWhatsApp(recipient?.whatsapp);
   if(!whatsapp)return fail("WHATSAPP_NUMBER_REQUIRED",422);
   const bill=agency.record;
   const message=["Hello "+agency.name+",","Event: "+(found.event.no||eventId),"Event date: "+found.event.date,
    bill?"Invoice reference: "+bill.invoiceReference:"",
    !bill?"Please send the invoice for this event.":bill.paymentStatus==="Paid"?"Our records show this invoice as paid. Please confirm receipt.":"Please confirm the current status of this invoice.",
    "Thank you, Ragasaan Finance"].filter(Boolean).join("\n");
   const reviewKey=await sha256Hex(JSON.stringify(["manual-whatsapp","finance-agency",eventId,agency.id,bill?.revision||0,whatsapp,message]));
   const route={kind:"finance-agency",id:agency.id,eventIds:[eventId],whatsapp,reviewKey};
   if(input.action==="manual-review")return reply({ok:true,body:message,whatsapp,reviewKey,manualStatus:await readManualStatus(db,reviewKey)});
   if(input.reviewKey!==reviewKey)return fail("MANUAL_MESSAGE_CHANGED_REFRESH",409);
   try{return reply({ok:true,manualStatus:await recordManualStatus(db,route,session.id,input.action)});}catch(e){return fail(e.message,409);}
  }
  if(input.expectedRevision!==(agency.record?.revision||0)||input.planningRevision!==found.planningRevision||input.kitchenRevision!==(plan?.revision||0))return fail("AGENCY_BILL_REVISION_CONFLICT",409);
  let bill;
  try{bill=reconcileEventAgencyBill({...input,eventId,originalEstimatePence:agency.record?agency.record.originalEstimatePence:agency.latestEstimatePence,latestEstimatePence:agency.latestEstimatePence});}catch(e){return fail(e.message);}
  // Uniqueness prevents one supplier invoice from being counted on two events.
  const duplicate=await db.prepare("SELECT event_id FROM r22_event_agency_bills WHERE agency_id=? AND invoice_reference=? COLLATE NOCASE AND event_id<>?").bind(agency.id,bill.invoiceReference,eventId).first();
  if(duplicate)return fail("AGENCY_INVOICE_ALREADY_ALLOCATED",409);
  const payload=JSON.stringify(bill),old=records.find(r=>r.agency_id===agency.id);
  const guard="EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND COALESCE((SELECT revision FROM r22_staffing_plans WHERE event_id=? AND department='kitchen'),0)=?";
  const args=[found.planningRevision,eventId,plan?.revision||0];
  const write=old?db.prepare("UPDATE r22_event_agency_bills SET invoice_reference=?,revision=revision+1,payload=?,updated_by=?,updated_at=unixepoch() WHERE event_id=? AND agency_id=? AND revision=? AND "+guard).bind(bill.invoiceReference,payload,session.id,eventId,agency.id,old.revision,...args):db.prepare("INSERT OR IGNORE INTO r22_event_agency_bills(event_id,agency_id,invoice_reference,revision,payload,updated_by) SELECT ?,?,?,1,?,? WHERE "+guard).bind(eventId,agency.id,bill.invoiceReference,payload,session.id,...args);
  const nextRevision=(old?.revision||0)+1;
  const history=db.prepare("INSERT INTO r22_event_agency_bill_history(event_id,agency_id,revision,payload,updated_by,updated_at) SELECT event_id,agency_id,revision,payload,updated_by,updated_at FROM r22_event_agency_bills WHERE event_id=? AND agency_id=? AND revision=? AND changes()=1").bind(eventId,agency.id,nextRevision);
  let result;try{result=await db.batch([write,history]);}catch(e){if(/unique constraint/i.test(String(e.message)))return fail("AGENCY_INVOICE_ALREADY_ALLOCATED",409);throw e;}
  if(!result[0]?.meta?.changes)return fail("AGENCY_BILL_REVISION_CONFLICT",409);
  return reply({ok:true,eventId,record:{...bill,revision:nextRevision}});
 }
 const departmental=path.match(/^\/api\/ops\/department-staffing\/([a-z0-9-]{1,64})\/(kitchen|finance)$/i);
 if(departmental){
  const [_,eventId,department]=departmental;
  const kitchenView=department==="kitchen"&&["Kitchen","Admin"].includes(session.policyRole||session.role)&&permitted(session,"kitchenStaffing");
  const financeView=department==="finance"&&["Finance","OPM"].includes(access.role)&&permitted(session,"financeStaffing")&&permitted(session,"planning");
  if(!kitchenView&&!financeView)return fail("ROLE_FORBIDDEN",403);
  const found=await eventContext(db,session,access,eventId,kitchenView&&kitchen);
  if(!found)return fail("EVENT_NOT_FOUND",404);
  const row=await db.prepare("SELECT revision,status,payload FROM r22_staffing_plans WHERE event_id=? AND department='kitchen'").bind(eventId).first();
  const plan=row?{...JSON.parse(row.payload),revision:row.revision,status:row.status}:null;
  const legacy=legacyKitchenStaffing(found.event);
  const financeDemand=await readOperationalExtras(db,eventId),financeKitchenDemand=kitchenExtraDemand(financeDemand);
  if(financeView){
   const view=financeLabourView(found.event,plan,found.data.teams||[],found.data.staffRecords||[],(await loadLookupMasters(db)).contacts||[],financeDemand);
   const basis=await labourBasis(found.event,view.labour,plan?.revision||0);
   const stored=await db.prepare("SELECT revision,status,basis,payload FROM r22_finance_labour WHERE event_id=?").bind(eventId).first();
   const record=stored?{revision:stored.revision,status:stored.status,stale:stored.basis!==basis,...JSON.parse(stored.payload)}:null;
   const editable=permitted(session,"financeStaffing","edit")&&stored?.status!=="finalised";
   if(method==="GET")return reply({ok:true,eventId,...view,basis,record,editable});
   if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
   if(!editable)return fail(stored?.status==="finalised"?"FINANCE_LABOUR_FINALISED":"ROLE_FORBIDDEN",stored?.status==="finalised"?409:403);
   const input=await body(request);
   if(!input||!["draft","finalise"].includes(input.action)||input.basis!==basis||input.expectedRevision!==(stored?.revision||0))return fail("LABOUR_REVISION_CONFLICT",409);
   const finalise=input.action==="finalise";
   let actual;try{actual=actualLabour(view.labour,input.actual,finalise);}catch(e){return fail(e.message);}
   const payload=JSON.stringify({actual,planned:view.labour}),status=finalise?"finalised":"draft";
   const guard="EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND COALESCE((SELECT revision FROM r22_staffing_plans WHERE event_id=? AND department='kitchen'),0)=?";
   const stamp=found.planningRevision,krev=plan?.revision||0;
   const write=stored?
    db.prepare("UPDATE r22_finance_labour SET revision=revision+1,status=?,basis=?,payload=?,updated_by=?,updated_at=unixepoch() WHERE event_id=? AND revision=? AND status='draft' AND "+guard).bind(status,basis,payload,session.id,eventId,stored.revision,stamp,eventId,krev):
    db.prepare("INSERT OR IGNORE INTO r22_finance_labour(event_id,revision,status,basis,payload,updated_by) SELECT ?,1,?,?,?,? WHERE "+guard).bind(eventId,status,basis,payload,session.id,stamp,eventId,krev);
   const result=await db.batch([write,db.prepare("INSERT INTO r22_audit(id,actor_id,record_type,record_id,action) SELECT ?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),session.id,"finance_labour",eventId,finalise?"finalised":"draft_saved")]);
   if(!result[0]?.meta?.changes)return fail("LABOUR_REVISION_CONFLICT",409);
   return reply({ok:true,eventId,...view,basis,editable:!finalise,record:{revision:(stored?.revision||0)+1,status,stale:false,...JSON.parse(payload)}});
  }
  if(method==="GET"){
   return reply({ok:true,eventId,planningRevision:found.planningRevision,plan,legacy,suggestedPayShift:defaultPayShift(found.event),financeExtraDemand:financeKitchenDemand,agencies:kitchenAgencyOptions(found.data.teams||[],plan?.rows||[]),chefs:chefProfiles(found.data.staffRecords||[],plan?.rows||[]),porters:porterProfiles(found.data.staffRecords||[],plan?.rows||[]),editable:permitted(session,"kitchenStaffing","edit")&&plan?.status!=="finance_finalised",legacyReviewRequired:hasLegacyKitchenStaffing(legacy)&&!plan?.legacyAcknowledged});
  }
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  if(!kitchenView||!permitted(session,"kitchenStaffing","edit"))return fail("ROLE_FORBIDDEN",403);
  if(row?.status==="finance_finalised")return fail("STAFFING_FINANCE_FINALISED",409);
  const input=await body(request);
  if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision!==(row?.revision||0)||input.planningRevision!==found.planningRevision)return fail("REVISION_CONFLICT",409);
  let cleaned;try{cleaned=cleanKitchenStaffing(input,found.data.teams||[],found.data.staffRecords||[],plan?.rows||[]);validateKitchenExtraAllocations(cleaned.rows,plan?.rows,financeKitchenDemand,cleaned.status);}catch(e){return fail(e.message);}
  const legacyAcknowledged=hasLegacyKitchenStaffing(legacy)?input.legacyAcknowledged===true:false;
  if(hasLegacyKitchenStaffing(legacy)&&!legacyAcknowledged&&cleaned.status==="confirmed")return fail("LEGACY_KITCHEN_REVIEW_REQUIRED",409);
  const payload=JSON.stringify({rows:cleaned.rows,legacyAcknowledged});
  const stamp=found.planningRevision;
  const write=row?
   db.prepare("UPDATE r22_staffing_plans SET payload=?,status=?,revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE event_id=? AND department='kitchen' AND revision=? AND status<>'finance_finalised' AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?)").bind(payload,cleaned.status,session.id,eventId,row.revision,stamp):
   db.prepare("INSERT OR IGNORE INTO r22_staffing_plans(event_id,department,revision,status,payload,updated_by) SELECT ?,'kitchen',1,?,?,? WHERE EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?)").bind(eventId,cleaned.status,payload,session.id,stamp);
  const result=await db.batch([write,db.prepare("INSERT INTO r22_audit(id,actor_id,record_type,record_id,action) SELECT ?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),session.id,"staffing",eventId,"kitchen_saved")]);
  if(!result[0]?.meta?.changes)return fail("REVISION_CONFLICT",409);
  const savedPlan={...JSON.parse(payload),revision:(row?.revision||0)+1,status:cleaned.status};
  let mailOutcomes=[];
  if(savedPlan.status==="confirmed"&&(plan?.status!=="confirmed"||JSON.stringify(plan?.rows||[])!==JSON.stringify(savedPlan.rows)))try{
   const masters=await loadLookupMasters(db),venues=[...masters.venues,...(found.data.temporaryVenues||[])].map(v=>({...v,...found.data.venueProfiles?.[v.id]}));
   const stillCurrent=async()=>{const r=await db.prepare("SELECT revision,status FROM r22_staffing_plans WHERE event_id=? AND department='kitchen'").bind(eventId).first();return r?.revision===savedPlan.revision&&r.status==="confirmed"&&Number((await db.prepare("SELECT revision FROM weekly_planning_state WHERE singleton=1").first())?.revision)===stamp;};
   mailOutcomes=await notifyKitchenAmendments(env,session,found.event,savedPlan,found.data,venues,masters,stillCurrent);
  }catch(e){mailOutcomes=[{status:"Not sent",message:e.message||"MAIL_REVIEW_REQUIRED"}];}
  return reply({ok:true,eventId,plan:savedPlan,planningRevision:stamp,financeExtraDemand:financeKitchenDemand,mailOutcomes});
 }
 if(path==="/api/ops/event-queue"&&method==="GET")return eventQueue(db,session,access,kitchen);
 if(path==="/api/ops/events"&&method==="GET")return overview(db,session,access,kitchen);
 if(path==="/api/ops/task-email-reminders"){
  if(session.role!=="Admin"||access.role!=="OPM"||!permitted(session,"planning"))return fail("ADMIN_REQUIRED",403);
  if(method!=="GET"&&method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  if(method==="GET"&&u.searchParams.get("targets")==="1"){
   const users=(await db.prepare("SELECT u.id,u.username FROM auth_users u WHERE u.must_reset=0 AND NOT EXISTS(SELECT 1 FROM auth_user_deletions d WHERE d.user_id=u.id) ORDER BY u.username").all()).results||[];
   return reply({ok:true,users,mailEnabled:reminderMailEnabled(env)});
  }
  const input=method==="POST"?cleanReminderInput(await body(request)):null;
  if(method==="POST"&&!input)return fail("INVALID_REMINDER_SETTINGS");
  const userId=input?.userId??u.searchParams.get("userId"),view=input?.view??u.searchParams.get("view");
  if(typeof userId!=="string"||!userId||userId.length>128||!["planner","finance"].includes(view))return fail("INVALID_REMINDER_TARGET");
  const account=await reminderAccount(db,userId,view);
  if(!account)return fail("REMINDER_TARGET_NOT_AUTHORISED",403);
  if(method==="GET"&&u.searchParams.get("preview")==="1"){
   try{return reply({ok:true,...await reminderDigest(account,view,(a,v,p,range)=>reminderTaskPage(env,a,v,p,range))});}
   catch{return fail("REMINDER_PREVIEW_INCOMPLETE",409);}
  }
  if(method==="GET")return reply({ok:true,...await readReminder(db,userId,view,account.binding),mailEnabled:reminderMailEnabled(env)});
  const result=await saveReminder(db,input,account.binding,session.id);return reply(result,result.ok?200:result.status||422);
 }
 if(path==="/api/ops/finance-custom-deadlines"){
  if(session.role!=="Admin"||access.role!=="OPM"||!permitted(session,"planning"))return fail("ADMIN_REQUIRED",403);
  if(method!=="GET"&&method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  const owners=await financeTaskOwners(db);
  if(method==="GET"&&u.searchParams.get("targets")==="1")return reply({ok:true,owners});
  const input=method==="POST"?cleanFinanceDeadlineRule(await body(request)):null;
  if(method==="POST"&&!input)return fail("INVALID_FINANCE_DEADLINE_RULE");
  const scope=input?.scope??u.searchParams.get("scope"),subject=input?.subject??u.searchParams.get("subject");
  if(!(scope==="team"&&subject==="Finance"||scope==="user"&&owners.some(o=>o.id===subject)))return fail("INVALID_FINANCE_DEADLINE_TARGET");
  if(method==="GET")return reply({ok:true,...await readFinanceDeadlineRule(db,scope,subject)});
  const result=await saveFinanceDeadlineRule(db,input,session.id);return reply(result,result.ok?200:result.status||422);
 }
 if(path==="/api/ops/finance-extra-owner-rules"){
  if(session.role!=="Admin"||access.role!=="OPM"||!permitted(session,"planning"))return fail("ADMIN_REQUIRED",403);
  if(method!=="GET"&&method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  const owners=await financeTaskOwners(db);
  const input=method==="POST"?cleanFinanceExtraRules(await body(request)):null;
  if(method==="POST"&&!input)return fail("INVALID_FINANCE_EXTRA_RULE");
  const userId=input?.userId??u.searchParams.get("userId");
  if(!owners.some(o=>o.id===userId))return fail("INVALID_FINANCE_OWNER",403);
  if(method==="GET")return reply({ok:true,...await readFinanceExtraRule(db,userId),keys:["extra-review","extra-invoice"]});
  const result=await saveFinanceExtraRule(db,input,session.id);return reply(result,result.ok?200:result.status||422);
 }
 const extraTaskPath=path.match(/^\/api\/ops\/finance-extra-task\/([a-z0-9-]{1,64})$/i);
 if(extraTaskPath){
  if(!isFinance(access)||!permitted(session,"planning"))return fail("FINANCE_ROLE_REQUIRED",403);
  const found=await eventContext(db,session,access,extraTaskPath[1],false);
  if(!found)return fail("EVENT_NOT_FOUND",404);
  if(method==="GET"){const [owners,tasks]=await Promise.all([financeTaskOwners(db),readFinanceExtraTasks(db,[extraTaskPath[1]])]);return reply({ok:true,owners,tasks:tasks.map(t=>({id:t.id,extraRevision:t.revision,taskRevision:t.task_revision||0,phase:financeExtraPhase(t),...financeOwnerView(t,owners)}))});}
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  const result=await assignFinanceExtra(db,{eventId:extraTaskPath[1],input:await body(request),planningRevision:found.planningRevision,actor:session.id});return reply(result,result.ok?200:result.status||422);
 }
 if(path==="/api/ops/task-owner-deadlines"){
  if(session.role!=="Admin"||access.role!=="OPM"||!permitted(session,"planning"))return fail("ADMIN_REQUIRED",403);
  if(method!=="GET"&&method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  const lookup=await loadLookupMasters(db);
  if(method==="GET"&&u.searchParams.get("targets")==="1")return reply({ok:true,planners:lookup.contacts.map(p=>({id:String(p.id),name:p.name})),roles:["Planner","Finance"],financeOwners:await financeTaskOwners(db)});
  const input=method==="POST"?cleanOwnerDeadline(await body(request)):null;
  if(method==="POST"&&!input)return fail("INVALID_OWNER_DEADLINE");
  const scope=input?.scope??u.searchParams.get("scope"),subject=input?.subject??u.searchParams.get("subject"),keys=ownerDeadlineKeys(scope,subject);
  if(!keys||scope==="planner"&&!lookup.contacts.some(p=>String(p.id)===subject))return fail("INVALID_OWNER_DEADLINE_TARGET");
  if(method==="GET")return reply({ok:true,...await readOwnerDeadline(db,scope,subject),keys});
  const result=await writeOwnerDeadline(db,input,session.id);return reply(result,result.ok?200:result.status||422);
 }
 if(path==="/api/ops/task-view-preferences"){
  if(session.role!=="Admin"||access.role!=="OPM"||!permitted(session,"planning"))return fail("ADMIN_REQUIRED",403);
  if(method==="GET"&&u.searchParams.get("targets")==="1"){
   const users=(await db.prepare("SELECT id,username FROM auth_users u WHERE NOT EXISTS(SELECT 1 FROM auth_user_deletions d WHERE d.user_id=u.id) ORDER BY username").all()).results||[];
   return reply({ok:true,roles:TASK_VIEW_ROLES,users,categories:TASK_VIEW_CATEGORIES});
  }
  if(method!=="GET"&&method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  const input=method==="POST"?cleanTaskViewPreference(await body(request)):null;
  if(method==="POST"&&!input)return fail("INVALID_TASK_VIEW_PREFERENCE");
  const scope=input?.scope??u.searchParams.get("scope"),subject=input?.subject??u.searchParams.get("subject"),view=input?.view??u.searchParams.get("view");
  if(!validPreferenceTarget(scope,subject,view))return fail("INVALID_TASK_VIEW_TARGET");
  if(scope==="user"&&!await db.prepare("SELECT id FROM auth_users u WHERE id=? AND NOT EXISTS(SELECT 1 FROM auth_user_deletions d WHERE d.user_id=u.id)").bind(subject).first())return fail("USER_NOT_FOUND",404);
  if(method==="GET")return reply({ok:true,...await readTaskViewPreference(db,scope,subject,view)});
  const result=await writeTaskViewPreference(db,input,session.id);return reply(result,result.ok?200:result.status||422);
 }
 if(path==="/api/ops/arrangement-templates"){
  if(session.role!=="Admin"||access.role!=="OPM"||!permitted(session,"planning"))return fail("ADMIN_REQUIRED",403);
  if(method==="GET")return reply({ok:true,...await readArrangementTemplates(db)});
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  const input=await body(request),templates=validateArrangements(input?.templates,{templates:true});
  if(!templates||!Number.isSafeInteger(input?.revision)||input.revision<1)return fail("INVALID_ARRANGEMENT_TEMPLATES",422);
  const update=db.prepare("UPDATE ops_arrangement_templates SET templates=?,revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE singleton=1 AND revision=?").bind(JSON.stringify(templates),session.id,input.revision);
  const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),"","arrangement-templates","global","updated",JSON.stringify({revision:input.revision+1,count:templates.length}),session.id);
  const [result]=await db.batch([update,audit]);
  if(result.meta?.changes!==1)return fail("ARRANGEMENT_TEMPLATE_REVISION_CONFLICT",409);
  return reply({ok:true,revision:input.revision+1,templates});
 }
 if(path==="/api/ops/task-deadlines"){
  if(session.role!=="Admin"||access.role!=="OPM"||!permitted(session,"planning"))return fail("ADMIN_REQUIRED",403);
  if(method==="GET")return reply({ok:true,...await readTaskDeadlines(db)});
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  const result=await writeTaskDeadlines(db,await body(request),session.id);return reply(result,result.ok?200:result.status||422);
 }
 const supplierConfirmationPath=path.match(/^\/api\/ops\/supplier-confirmation\/([a-z0-9-]{1,64})$/i);
 if(supplierConfirmationPath){
  const id=supplierConfirmationPath[1],found=await eventContext(db,session,access,id,false);
  if(!found||!permitted(session,"planning")||!permitted(session,"eventSheets")||!["Planner","OPM","GM"].includes(access.role)||!taskEventScope([found.event],access.role,session).length)return fail("ROLE_FORBIDDEN",403);
  const canEdit=canPlannerEdit(session,access,found.event);
  if(method!=="GET"&&method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  if(method==="POST"&&!canEdit)return fail("ROLE_FORBIDDEN",403);
  const lookup=await loadLookupMasters(db),venue=[...lookup.venues,...(found.data.temporaryVenues||[])].map(v=>({...v,...found.data.venueProfiles?.[v.id]})).find(v=>v.id===found.event.venueId);
  const orders=await currentSupplierOrders(found.event,venue,lookup.vendors);
  if(method==="GET")return reply({ok:true,canEdit,orders:await supplierConfirmationView(db,id,orders)});
  const result=await saveSupplierConfirmation(db,{eventId:id,orders,input:await body(request),planningRevision:found.planningRevision,actor:session.id});
  return reply(result,result.ok?200:result.status||422);
 }
 const venueVisitPath=path.match(/^\/api\/ops\/venue-visit\/([a-z0-9-]{1,64})$/i);
 if(venueVisitPath){
  const id=venueVisitPath[1],found=await eventContext(db,session,access,id,false);
  if(!found||!permitted(session,"planning")||!permitted(session,"eventSheets")||!["Planner","OPM","GM"].includes(access.role)||!taskEventScope([found.event],access.role,session).length)return fail("ROLE_FORBIDDEN",403);
  const canEdit=canPlannerEdit(session,access,found.event);
  if(method==="GET")return reply({ok:true,canEdit,venueId:found.event.venueId,visit:(await readVenueVisits(db,[id])).get(id)||null});
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  if(!canEdit)return fail("ROLE_FORBIDDEN",403);
  const result=await saveVenueVisit(db,{event:found.event,planningRevision:found.planningRevision,input:await body(request),actor:session.id});
  return reply(result,result.ok?200:result.status||422);
 }
 const financeCustomTaskPath=path.match(/^\/api\/ops\/finance-custom-tasks\/([a-z0-9-]{1,64})$/i);
 if(financeCustomTaskPath){
  if(!isFinance(access)||!permitted(session,"planning"))return fail("FINANCE_ROLE_REQUIRED",403);
  const id=financeCustomTaskPath[1],found=await eventContext(db,session,access,id,false);
  if(!found)return fail("EVENT_NOT_FOUND",404);
  if(method==="GET"){const [owners,tasks,rules]=await Promise.all([financeTaskOwners(db),readCustomTasks(db,[id],{includeCompleted:true,scope:"finance"}),readFinanceDeadlineRules(db)]);return reply({ok:true,canEdit:true,owners,tasks:tasks.map(t=>({...t,...financeOwnerView(t,owners),effectiveDueDate:t.status==="pending"?financeCustomDueDate(t,rules,owners):t.due_date}))});}
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  const input=await body(request);
  const result=input?.action==="assign"?await assignFinanceTask(db,{eventId:id,input,planningRevision:found.planningRevision,actor:session.id}):input?.action==="deadline-mode"?await setFinanceDeadlineMode(db,{eventId:id,input,planningRevision:found.planningRevision,actor:session.id}):await saveCustomTask(db,{eventId:id,input,planningRevision:found.planningRevision,actor:session.id,scope:"finance"});
  return reply(result,result.ok?200:result.status||422);
 }
 const followupPath=path.match(/^\/api\/ops\/followup-calendar\/([a-z0-9-]{1,64})$/i);
 if(followupPath){
  const id=followupPath[1],found=await eventContext(db,session,access,id,false);
  if(!found||!permitted(session,"planning")||!permitted(session,"eventSheets")||!["Planner","OPM","GM"].includes(access.role)||!taskEventScope([found.event],access.role,session).length)return fail("ROLE_FORBIDDEN",403);
  const canEdit=canPlannerEdit(session,access,found.event);
  const linked=(await db.prepare("SELECT id FROM sales_cases WHERE event_id=? AND stage='Confirmed' LIMIT 2").bind(id).all()).results||[];
  const keys=followupKeys(id,linked.length===1?linked[0].id:null);
  if(method==="GET")return reply({ok:true,canEdit,tasks:await readFollowups(db,keys)});
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  if(!canEdit)return fail("ROLE_FORBIDDEN",403);
  const result=await writeFollowup(db,{keys,actor:session.id,input:await body(request)});
  return reply(result,result.ok?200:result.status||422);
 }
 const customTaskPath=path.match(/^\/api\/ops\/custom-tasks\/([a-z0-9-]{1,64})$/i);
 if(customTaskPath){
  const id=customTaskPath[1],found=await eventContext(db,session,access,id,false);
  if(!found||!permitted(session,"planning")||!permitted(session,"eventSheets")||!["Planner","OPM","GM"].includes(access.role)||!taskEventScope([found.event],access.role,session).length)return fail("ROLE_FORBIDDEN",403);
  const canEdit=canPlannerEdit(session,access,found.event);
  if(method==="GET")return reply({ok:true,canEdit,tasks:await readCustomTasks(db,[id],{includeCompleted:true})});
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  if(!canEdit)return fail("ROLE_FORBIDDEN",403);
  const result=await saveCustomTask(db,{eventId:id,input:await body(request),planningRevision:found.planningRevision,actor:session.id});
  return reply(result,result.ok?200:result.status||422);
 }
 const deadlineOverridePath=path.match(/^\/api\/ops\/task-deadline-override\/([a-z0-9-]{1,64})$/i);
 if(deadlineOverridePath){
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  const id=deadlineOverridePath[1],found=await eventContext(db,session,access,id,false);
  if(!found||!permitted(session,"planning")||!permitted(session,"eventSheets")||!canPlannerEdit(session,access,found.event)||!taskEventScope([found.event],access.role,session).length)return fail("ROLE_FORBIDDEN",403);
  const input=cleanDeadlineOverride(await body(request));if(!input)return fail("INVALID_TASK_DEADLINE_OVERRIDE");
  const maps=await readSectionRows(db,[id]),sheet=maps.sheets.get(id),models=sheet?await sectionModels(found.event,sheet,maps.drafts.get(id),maps.releases.filter(r=>r.event_id===id)):[];
  const operational=await operationalTaskSources(db,{data:found.data,revision:found.planningRevision},[found.event]);
  const tasks=[...projectEventTasks(found.event,sheet,models,[],{includePlanner:true}),...projectOperationalTasks(found.event,operational.get(id))];
  if(tasks.filter(t=>t.key===input.key).length!==1)return fail("TASK_NOT_CURRENT",409);
  const result=await saveDeadlineOverride(db,{eventId:id,input,planningRevision:found.planningRevision,actor:session.id});
  return reply(result,result.ok?200:result.status||422);
 }
 if(path==="/api/ops/tasks"){
  if(method!=="GET")return fail("METHOD_NOT_ALLOWED",405);
  const view=u.searchParams.get("view")||"planner";
  const plannerView=view==="planner",financeView=view==="finance";
  if(!permitted(session,"planning")||!(plannerView&&["Planner","OPM","GM"].includes(access.role)&&session.policyRole!=="Bartenders"&&permitted(session,"eventSheets")||financeView&&isFinance(access)))return fail("ROLE_FORBIDDEN",403);
  const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const range=taskDateRange(today,u.searchParams.get("from"),u.searchParams.get("to"));
  const pageRaw=u.searchParams.get("page")||"0";
  if(!range||!/^\d{1,6}$/.test(pageRaw))return fail("INVALID_TASK_RANGE");
  const page=Number(pageRaw),rec=await state(db),pageSize=40;
  const events=taskEventScope(rec.data.events,access.role,session).filter(e=>typeof e.date==="string"&&e.date>=range.from&&e.date<=range.to).sort((a,b)=>a.date.localeCompare(b.date)||String(a.no||a.id).localeCompare(String(b.no||b.id))||a.id.localeCompare(b.id));
  const visible=events.slice(page*pageSize,(page+1)*pageSize),ids=visible.map(e=>e.id);
  const maps=plannerView?await readSectionRows(db,ids):null;
  const extras=financeView?await readFinanceExtraTasks(db,ids):[];
  const drinksReceivables=financeView?await allDrinksReceivables(db,ids):[];
  const settings=await readTaskDeadlines(db);
  const ownerRevisionBefore=await db.prepare("SELECT COUNT(*) AS n,COALESCE(SUM(revision),0) AS rev FROM ops_task_owner_deadline").first();
  const ownerRules=await readOwnerDeadlines(db,plannerView?visible.map(e=>e.plannerId):[]);
  const ownerRevisionAfter=await db.prepare("SELECT COUNT(*) AS n,COALESCE(SUM(revision),0) AS rev FROM ops_task_owner_deadline").first();
  if(ownerRevisionBefore.n!==ownerRevisionAfter.n||ownerRevisionBefore.rev!==ownerRevisionAfter.rev)return fail("TASK_OWNER_RULES_CHANGED",409);
  const operational=plannerView?await operationalTaskSources(db,rec,visible):new Map();
  const overrides=plannerView?await readDeadlineOverrides(db,ids):new Map();
  const custom=plannerView?await readCustomTasks(db,ids):[];
  const followups=plannerView?await plannerFollowupTasks(db,visible,today):[];
  const financeCustom=financeView?await readCustomTasks(db,ids,{scope:"finance"}):[];
  const financeOwners=financeView?await financeTaskOwners(db):[];
  const financeExtraRules=financeView?await readFinanceExtraRules(db,extras.map(x=>x.assignee_user_id)):new Map();
  const financeDeadlineRules=financeView?await readFinanceDeadlineRules(db):null;
  const visits=plannerView?await readVenueVisits(db,ids):new Map();
  const appointments=plannerView?await calendarAppointments(db):null,clock=tastingNow();
  const tasks=(await Promise.all(visible.map(async e=>{
   const sheet=maps?.sheets.get(e.id)||null,models=plannerView&&sheet?await sectionModels(e,sheet,maps.drafts.get(e.id),maps.releases.filter(r=>r.event_id===e.id)):[];
   const plan=(rec.data.plans||[]).find(p=>p.id===e.planId);
   const rules=effectiveOwnerDeadlines(settings.rules,ownerRules.get(JSON.stringify(["role",financeView?"Finance":"Planner"])),plannerView?ownerRules.get(JSON.stringify(["planner",e.plannerId])):null,financeView?"Finance":"Planner");
   const automatic=[...projectEventTasks(e,sheet,models,extras,{includePlanner:plannerView,includeFinance:financeView}),...projectOperationalTasks(e,operational.get(e.id))].map(task=>financeView?financeExtraProjection(task,extras.find(x=>task.key==="extra-review:"+x.id||task.key==="extra-invoice:"+x.id),rules,financeExtraRules,financeOwners,today):applyDeadlineOverride(taskDeadline(task,rules,today,{operationalWeekStart:plan?.start}),overrides.get(task.id),today,plannerView&&canPlannerEdit(session,access,e)));
   return [...automatic,...followups.filter(t=>t.eventId===e.id),...(financeView?projectDrinksPaymentTasks(e,drinksReceivables):[]),...projectCustomTasks(e,custom,today,plannerView&&canPlannerEdit(session,access,e)),...(financeView?projectCustomTasks(e,financeCustom,today,true,"finance").map(t=>{const row=financeCustom.find(r=>r.event_id===e.id&&r.id===t.customId)||{};return {...financeCustomDeadlineProjection(t,row,financeDeadlineRules,financeOwners,today),...financeOwnerView(row,financeOwners)};}):[]),...(plannerView?projectAppointmentTasks(e,sheet,visits.get(e.id),today,appointments?tastingStatus(appointments.get(e.id)||[],clock):null):[])];
  }))).flat();
  const overviewMeta={ok:true,view,scope:access.role==="Planner"?"assigned":"management",range,page,pageSize,totalEvents:events.length,hasMore:(page+1)*pageSize<events.length,today,planningRevision:rec.revision,deadlineRevision:settings.revision,ownerDeadlineRevision:ownerRevisionAfter.n+":"+ownerRevisionAfter.rev,readOnly:true};
  if(u.searchParams.get("notifications")==="1")return reply({...overviewMeta,alerts:taskAlertPage(tasks,{view,role:access.role,userId:session.id,today,upcoming:u.searchParams.get("upcoming")==="1"})});
  if(u.searchParams.get("summary")==="1")return reply({...overviewMeta,summary:summariseTaskPage(tasks)});
  const [rolePreference,userPreference]=await Promise.all([readTaskViewPreference(db,"role",access.role,view),readTaskViewPreference(db,"user",session.id,view)]);
  return reply({...overviewMeta,tasks,overdueOnPage:tasks.filter(t=>t.overdue).length,summary:summariseTaskPage(tasks),viewPreference:effectiveTaskView(rolePreference,userPreference),canConfigureDeadlines:session.role==="Admin"&&access.role==="OPM"});
 }

 const venueMailPath=path.match(/^\/api\/ops\/venue-handover-mail\/([a-z0-9-]{1,64})\/([1-9][0-9]{0,9})$/i);
 if(venueMailPath){
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  const [,id,rev]=venueMailPath,found=await eventContext(db,session,access,id,kitchen);
  if(!found||!canPlannerEdit(session,access,found.event)||!departmentScope(session,access,kitchen,permitted).includes("Venue"))return fail("ROLE_FORBIDDEN",403);
  if(!venueSharingEnabled(env,u.origin))return fail("VENUE_SHARING_DISABLED",403);
  const input=await body(request);
  if(!validVenueMailInput(input))return fail("INVALID_VENUE_MAIL");
  const maps=await readSectionRows(db,[id]),sheet=maps.sheets.get(id);
  if(!sheet||sheet.status!=="Final"||!sheet.planner_approved_at||!sheet.client_approved_at||sheet.revision!==Number(rev))return fail("HANDOVER_REVISION_NOT_CURRENT",409);
  const p=await progressForEvent(found.event,sheet,maps.drafts.get(id),maps.releases,["Venue"],false);
  const [current]=await attachHandoverNotices(db,[p]),snapshot=await venueReviewSnapshot(id,current);
  const recipient=await readVenueRecipient(db,id);
  const grant=await db.prepare("SELECT event_id,revision,recipient_revision,sheet_revision,snapshot_hash,token_hash,expires_at,revoked_at FROM ops_venue_handover_grant WHERE event_id=?").bind(id).first();
  const context={eventId:id,eventDate:found.event.date,sheet,recipient,snapshot,grant,planningRevision:found.planningRevision,releaseRows:maps.releases,actor:session.id,origin:u.origin};
  const result=input.action==="send"?await submitVenueMail(env,context,input):await venueMailReview(env,context,input);
  return reply(result,result.ok?200:result.status||422);
 }
 const venueGrantPath=path.match(/^\/api\/ops\/venue-handover-grant\/([a-z0-9-]{1,64})\/([1-9][0-9]{0,9})$/i);
 if(venueGrantPath){
  if(!["GET","POST"].includes(method))return fail("METHOD_NOT_ALLOWED",405);
  const [,id,rev]=venueGrantPath,found=await eventContext(db,session,access,id,kitchen);
  if(!found||!canPlannerEdit(session,access,found.event)||!departmentScope(session,access,kitchen,permitted).includes("Venue"))return fail("ROLE_FORBIDDEN",403);
  const input=method==="POST"?await body(request):null;
  if(input?.action==="revoke"){
   if(!validVenueGrantRevocation(input))return fail("INVALID_VENUE_GRANT_REVOCATION");
   const result=await revokeVenueGrant(db,{eventId:id,expectedGrantRevision:input.expectedGrantRevision,actor:session.id});return reply(result,result.ok?200:result.status||422);
  }
  const enabled=venueSharingEnabled(env,u.origin);
  if(method==="POST"&&!enabled)return fail("VENUE_SHARING_DISABLED",403);
  const maps=await readSectionRows(db,[id]),sheet=maps.sheets.get(id);
  let snapshot=null;
  if(sheet?.status==="Final"&&sheet.planner_approved_at&&sheet.client_approved_at&&sheet.revision===Number(rev)){
   const p=await progressForEvent(found.event,sheet,maps.drafts.get(id),maps.releases,["Venue"],false);
   const [current]=await attachHandoverNotices(db,[p]);snapshot=await venueReviewSnapshot(id,current);
  }
  const recipient=await readVenueRecipient(db,id),context={eventId:id,sheet,recipient,snapshot,eventDate:found.event.date};
  if(method==="GET")return reply({ok:true,...venueGrantManagementView(await readVenueGrant(db,id),context,enabled)});
  if(!snapshot)return fail("HANDOVER_REVISION_NOT_CURRENT",409);
  const result=await issueVenueGrant(env,{...context,input,planningRevision:found.planningRevision,releaseRows:maps.releases,actor:session.id,origin:u.origin});
  if(!result.ok)return reply(result,result.status||422);
  return reply({ok:true,revision:result.revision,expiresAt:result.expiresAt,url:u.origin+"/venue-handover#"+result.token,accessCode:result.accessCode});
 }
 const venueRecipientPath=path.match(/^\/api\/ops\/venue-handover-recipient\/([a-z0-9-]{1,64})\/([1-9][0-9]{0,9})$/i);
 if(venueRecipientPath){
  if(!["GET","POST"].includes(method))return fail("METHOD_NOT_ALLOWED",405);
  const [,id,rev]=venueRecipientPath,found=await eventContext(db,session,access,id,kitchen);
  if(!found||!canPlannerEdit(session,access,found.event)||!departmentScope(session,access,kitchen,permitted).includes("Venue"))return fail("ROLE_FORBIDDEN",403);
  const input=method==="POST"?await body(request):null;
  if(input?.action==="revoke"){const result=await revokeVenueRecipient(db,{eventId:id,input,actor:session.id});return reply(result,result.ok?200:result.status||422);}
  const maps=await readSectionRows(db,[id]),sheet=maps.sheets.get(id);
  let snapshot=null;
  if(sheet?.status==="Final"&&sheet.planner_approved_at&&sheet.client_approved_at&&sheet.revision===Number(rev)){
   const p=await progressForEvent(found.event,sheet,maps.drafts.get(id),maps.releases,["Venue"],false);
   const [current]=await attachHandoverNotices(db,[p]);
   snapshot=await venueReviewSnapshot(id,current);
  }
  if(method==="GET")return reply({ok:true,...venueRecipientView(await readVenueRecipient(db,id),snapshot,sheet?.revision)});
  if(!snapshot)return fail("HANDOVER_REVISION_NOT_CURRENT",409);
  const result=await saveVenueRecipient(db,{eventId:id,input,sheet,planningRevision:found.planningRevision,snapshot,releaseRows:maps.releases,actor:session.id});
  return reply(result,result.ok?200:result.status||422);
 }
 const venueHandoverPreviewPath=path.match(/^\/api\/ops\/venue-handover-preview\/([a-z0-9-]{1,64})\/([1-9][0-9]{0,9})$/i);
 if(venueHandoverPreviewPath){
  if(method!=="GET")return fail("METHOD_NOT_ALLOWED",405);
  const [,id,rev]=venueHandoverPreviewPath,found=await eventContext(db,session,access,id,kitchen);
  if(!found||!canPlannerEdit(session,access,found.event)||!departmentScope(session,access,kitchen,permitted).includes("Venue"))return fail("ROLE_FORBIDDEN",403);
  const maps=await readSectionRows(db,[id]),sheet=maps.sheets.get(id);
  if(!sheet||sheet.status!=="Final"||!sheet.planner_approved_at||!sheet.client_approved_at||sheet.revision!==Number(rev))return fail("HANDOVER_REVISION_NOT_CURRENT",409);
  const p=await progressForEvent(found.event,sheet,maps.drafts.get(id),maps.releases,["Venue"],false);
  const [current]=await attachHandoverNotices(db,[p]);
  return venueExternalPreviewDocument(current)||fail("HANDOVER_NOT_RELEASED",409);
 }
 const handoverPath=path.match(/^\/api\/ops\/(handover-document|handover-email-preview|handover-email-send)\/([a-z0-9-]{1,64})\/([1-9][0-9]{0,9})(?:\/([A-Za-z]+))?$/i);
 if(handoverPath){
  const sending=handoverPath[1]==="handover-email-send";
  if(method!==(sending?"POST":"GET"))return fail("METHOD_NOT_ALLOWED",405);
  const [,kind,id,rev,department]=handoverPath,found=await eventContext(db,session,access,id,kitchen);
  if(!found)return fail("EVENT_NOT_FOUND",404);
  const scope=departmentScope(session,access,kitchen,permitted),preview=kind!=="handover-document";
  if(preview?department||!canPlannerEdit(session,access,found.event):!HANDOVER_DEPARTMENTS.includes(department)||!scope.includes(department))return fail("ROLE_FORBIDDEN",403);
  const maps=await readSectionRows(db,[id]),sheet=maps.sheets.get(id);
  if(!sheet||sheet.status!=="Final"||!sheet.planner_approved_at||!sheet.client_approved_at||sheet.revision!==Number(rev))return fail("HANDOVER_REVISION_NOT_CURRENT",409);
  const p=await progressForEvent(found.event,sheet,maps.drafts.get(id),maps.releases,preview?scope:[department],false);
  const [current]=await attachHandoverNotices(db,[p]);
  if(!current.handoverNotice)return fail("HANDOVER_NOT_RELEASED",409);
  if(!preview)return handoverDocument(current,department)||fail("HANDOVER_NOT_RELEASED",409);
  const settings=await readHandoverSettings(db);
  const context={progress:current,settings,origin:u.origin,planningRevision:found.planningRevision,releaseRows:maps.releases};
  const drafts=await reviewedHandoverEmails(env,context);
  if(sending){const result=await submitHandoverEmail(env,{...context,input:await body(request),eventId:id,sheet,drafts,actor:session.id});return reply(result,result.status||200);}
  return reply({ok:true,revision:sheet.revision,drafts,previewOnly:true});
 }
 const reviewTimingPath=path.match(/^\/api\/ops\/timing-review\/([a-z0-9-]{1,64})$/i);
 if(reviewTimingPath){
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  const rec=await state(db),event=(rec.data.events||[]).find(e=>e.id===reviewTimingPath[1]);
  if(!event||!canPlannerEdit(session,access,event))return fail("ROLE_FORBIDDEN",403);
  const result=await recordTimingReview(db,event.id,rec.revision,await body(request),session.id);
  return reply(result,result.status||200);
 }
 async function notifyReleasedAmendment(release,eventId){
  if(!release?.released)return;
  try{
   const settings=await readHandoverSettings(db),affected=release.handover?.affectedDepartments||[];
   const enabled=settings.automaticDepartments.filter(d=>affected.includes(d));
   if(!enabled.length){release.email={enabled:0,submitted:0,review:0};return;}
   const latest=await eventContext(db,session,access,eventId,false),maps=await readSectionRows(db,[eventId]),sheet=maps.sheets.get(eventId);
   if(!latest||!canPlannerEdit(session,access,latest.event)||latest.planningRevision!==release.planningRevision||sheet?.revision!==release.sheetRevision||sheet.status!=="Final"){
    release.email={enabled:enabled.length,submitted:0,review:enabled.length,reason:"HANDOVER_CHANGED_REVIEW_REQUIRED"};return;
   }
   const p=await progressForEvent(latest.event,sheet,maps.drafts.get(eventId),maps.releases,departmentScope(session,access,kitchen,permitted),false);
   const [current]=await attachHandoverNotices(db,[p]);
   if(current.handoverNotice?.kind!=="amendment"||current.handoverNotice.revision!==sheet.revision){
    release.email={enabled:enabled.length,submitted:0,review:enabled.length,reason:"HANDOVER_CHANGED_REVIEW_REQUIRED"};return;
   }
   release.email=await automaticHandoverEmails(env,{eventId,sheet,planningRevision:latest.planningRevision,settings:{...settings,automaticDepartments:enabled},releaseRows:maps.releases,progress:current,actor:session.id,origin:u.origin});
  }catch{release.email={reason:"HANDOVER_EMAIL_REVIEW_REQUIRED"};}
 }
 const amendmentRetryPath=path.match(/^\/api\/ops\/event-amendment-release-retry\/([a-z0-9-]{1,64})$/i);
 if(amendmentRetryPath){
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  const found=await eventContext(db,session,access,amendmentRetryPath[1],false);
  if(!found||!canPlannerEdit(session,access,found.event))return fail("ROLE_FORBIDDEN",403);
  const input=await body(request);
  if(!obj(input)||Object.keys(input).length!==2||!positive(input.baseRevision,100000)||!positive(input.expectedRevision,100000))return fail("INVALID_AMENDMENT_REVISION");
  const release=await tryReleaseAmendment(db,found.event,found.planningRevision,input.baseRevision,input.expectedRevision,session.id,{allowTiming:permitted(session,"planning","edit")&&permitted(session,"staffTiming","edit"),planningData:found.data});
  await notifyReleasedAmendment(release,found.event.id);
  return reply({ok:true,release,message:release.released?"Approved amendment automatically released.":"Existing release retained: "+release.reason});
 }
 const amendmentApprovalPath=path.match(/^\/api\/ops\/event-amendment-approval\/([a-z0-9-]{1,64})$/i);
 if(amendmentApprovalPath){
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  const found=await eventContext(db,session,access,amendmentApprovalPath[1],false);
  if(!found||!canPlannerEdit(session,access,found.event))return fail("ROLE_FORBIDDEN",403);
  const input=await body(request);
  const result=await recordAmendmentApproval(db,found.event.id,input,session.id,found.planningRevision);
  if(result.ok&&result.approvals.bothRecorded){
   // Approval receipt is durable even if the release attempt fails; never claim release without success.
   try{result.release=await tryReleaseAmendment(db,found.event,found.planningRevision,input.baseRevision,input.expectedRevision,session.id,{allowTiming:permitted(session,"planning","edit")&&permitted(session,"staffTiming","edit"),planningData:found.data});}
   catch{result.release={released:false,reason:"RELEASE_VALIDATION_UNAVAILABLE"};}
   await notifyReleasedAmendment(result.release,found.event.id);
   result.message=result.release.released?"Approved amendment automatically released. Review affected staffing and issued documents before reissue.":"Both approvals recorded. Existing release retained: "+result.release.reason;
  }
  return reply(result,result.status||200);
 }
 const amendmentPath=path.match(/^\/api\/ops\/event-amendment\/([a-z0-9-]{1,64})$/i);
 if(amendmentPath){
  if(method!=="GET"&&method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  const found=await eventContext(db,session,access,amendmentPath[1],false);
  if(!found||!canPlannerEdit(session,access,found.event))return fail("ROLE_FORBIDDEN",403);
  if(method==="GET"){
   const base=await db.prepare("SELECT revision,status,payload,planner_approved_at,client_approved_at FROM ops_event_sheet WHERE event_id=?").bind(found.event.id).first();
   return reply({ok:true,amendment:await readAmendment(db,found.event.id,base)});
  }
  const result=await saveAmendment(db,found.event.id,await body(request),session.id,found.planningRevision);
  if(result.ok){
   const base=await db.prepare("SELECT revision,payload FROM ops_event_sheet WHERE event_id=?").bind(found.event.id).first();
   if(base?.revision===result.amendment.baseRevision)result.amendment.timingPreview=previewAmendmentTiming(found.event,JSON.parse(base.payload),result.amendment);
  }
  return reply(result,result.status||200);
 }
 const documentPrintPath=path.match(/^\/api\/ops\/event-document-print\/([a-z0-9-]{1,64})\/(planner|client|venue|operations|staffing)$/i);
 if(documentPrintPath){
  const [,id,kind]=documentPrintPath,found=await eventContext(db,session,access,id,false);
  if(!found||!canPlannerEdit(session,access,found.event))return fail("ROLE_FORBIDDEN",403);
  const sheet=await db.prepare("SELECT * FROM ops_event_sheet WHERE event_id=?").bind(id).first();
  const doc=await finalEventDocument(kind,found.event,await details(db,found.event,true),sheet);
  if(!doc)return fail("FINAL_EVENT_APPROVAL_REQUIRED",409);
  const previous=await db.prepare("SELECT fingerprint,document_revision AS documentRevision,sheet_revision AS sheetRevision,printed_at AS printedAt FROM ops_event_document_prints WHERE event_id=? AND kind=?").bind(id,kind).first();
  const nextVersion=previous?previous.documentRevision+(previous.fingerprint===doc.fingerprint?0:1):1;
  if(method==="GET")return reply({ok:true,...doc,documentRevision:nextVersion,printStatus:printDocumentStatus(previous,doc),printedAt:previous?.printedAt||null});
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  const x=await body(request);
  if(["manual-review","manual-sent","manual-acknowledged"].includes(x?.action)){
   if(x.fingerprint!==doc.fingerprint||x.sheetRevision!==sheet.revision)return fail("REVISION_CONFLICT",409);
   const message=["Ragasaan · "+kind.charAt(0).toUpperCase()+kind.slice(1)+" Event Sheet","Event: "+(found.event.no||id),"Date: "+found.event.date,"Event revision: "+sheet.revision,"Please find the approved document attached. Please confirm receipt."].join("\n");
   try{return reply(await manualDocumentReview(db,{kind:"event-sheet-"+kind,eventId:id,revision:doc.fingerprint,message,number:x.number,action:x.action,reviewKey:x.reviewKey},session.id));}catch(e){return fail(e.message,409);}
  }
  if(x?.action!=="printed"||x.fingerprint!==doc.fingerprint||x.sheetRevision!==sheet.revision)return fail("REVISION_CONFLICT",409);
  const write=await db.prepare("INSERT INTO ops_event_document_prints(event_id,kind,fingerprint,sheet_revision,document_revision,printed_at,printed_by) SELECT ?,?,?,?,1,unixepoch(),? WHERE EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=? AND revision=? AND payload=? AND status='Final') AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) ON CONFLICT(event_id,kind) DO UPDATE SET document_revision=ops_event_document_prints.document_revision+CASE WHEN ops_event_document_prints.fingerprint<>excluded.fingerprint THEN 1 ELSE 0 END,fingerprint=excluded.fingerprint,sheet_revision=excluded.sheet_revision,printed_at=excluded.printed_at,printed_by=excluded.printed_by").bind(id,kind,doc.fingerprint,sheet.revision,session.id,id,sheet.revision,sheet.payload,found.planningRevision).run();
  if(!write.meta?.changes)return fail("REVISION_CONFLICT",409);
  return reply({ok:true});
 }
 const releaseHistoryPath=path.match(/^\/api\/ops\/event-release-history\/([a-z0-9-]{1,64})(?:\/([1-9][0-9]{0,9}))?$/i);
 if(releaseHistoryPath){
  if(method!=="GET")return fail("METHOD_NOT_ALLOWED",405);
  const found=await eventContext(db,session,access,releaseHistoryPath[1],false);
  if(!found||!canPlannerEdit(session,access,found.event))return fail("ROLE_FORBIDDEN",403);
  if(!releaseHistoryPath[2])return reply({ok:true,...await listEventReleases(db,found.event.id)});
  const archived=await readEventRelease(db,found.event.id,Number(releaseHistoryPath[2]));
  return archived?reply({ok:true,...archived}):fail("RELEASE_NOT_FOUND",404);
 }
 const timingPath=path.match(/^\/api\/ops\/shared-timing\/([a-z0-9-]{1,64})$/i);
 if(timingPath){
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  const rec=await state(db),event=(rec.data.events||[]).find(e=>e.id===timingPath[1]);
  if(!event||!canPlannerEdit(session,access,event)||!permitted(session,"planning","edit")||!permitted(session,"staffTiming","edit"))return fail("ROLE_FORBIDDEN",403);
  const prior=await db.prepare("SELECT revision,status,payload,planner_approved_at,client_approved_at FROM ops_event_sheet WHERE event_id=?").bind(event.id).first();
  const result=await saveDraftMealTiming(db,rec,event,prior,await body(request),session.id);
  return reply(result,result.status||200);
 }
 const sectionMatch=path.match(/^\/api\/ops\/event-sections(?:\/([a-z0-9-]{1,64}))?$/i);
 if(sectionMatch){
  const scope=departmentScope(session,access,kitchen,permitted);
  if(!scope.length)return fail("ROLE_FORBIDDEN",403);
  const rec=await state(db),id=sectionMatch[1];
  const visible=(rec.data.events||[]).filter(e=>allowedEvent(session,access,e,kitchen)&&(!id||e.id===id));
  if(id&&!visible.length)return fail("EVENT_NOT_FOUND",404);
  // Kitchen receives only explicit departmental releases; production remains final-only.
  const maps=await readSectionRows(db,visible.map(e=>e.id));
  if(method==="GET"){
   const events=await Promise.all(visible.map(e=>progressForEvent(e,maps.sheets.get(e.id),maps.drafts.get(e.id),maps.releases.filter(r=>r.event_id===e.id),scope,canPlannerEdit(session,access,e))));
   const permittedEvents=events.filter(e=>!(kitchen&&!access.role)||e.final||e.sections.some(s=>s.releasedAt||s.units.some(u=>u.releasedAt)));
   const departments=allergenPrintDepartments(session,access,kitchen,permitted);
   const notices=await attachHandoverNotices(db,permittedEvents);
   let eventsWithPrints=notices;try{eventsWithPrints=await attachAllergenReprints(db,notices,maps,departments);}catch{if(departments.length)return reply({ok:true,events:notices,allergenPrintReviewUnavailable:true});}
   const editors=new Set(permittedEvents.filter(e=>e.canEdit).map(e=>e.id)),receipts=[];
   const ids=[...editors];
   for(let i=0;i<ids.length;i+=40){const chunk=ids.slice(i,i+40),q=chunk.map(()=>"?").join(",");const r=await db.prepare("SELECT event_id,kind,fingerprint,document_revision,printed_at FROM ops_event_document_prints WHERE event_id IN ("+q+")").bind(...chunk).all();receipts.push(...(r.results||[]));}
   const byEvent=new Map(visible.map(e=>[e.id,e]));
   const refs=receipts.length?await loadLookupMasters(db):null;
   const venues=[...refs?.venues||[],...rec.data.temporaryVenues||[]];
   const codes=await bookingReferences(db,visible.filter(e=>receipts.some(r=>r.event_id===e.id)),venues);
   const documents=await Promise.all(eventsWithPrints.map(async p=>{
    const printed=receipts.filter(r=>r.event_id===p.id);if(!printed.length)return p;
    const event=byEvent.get(p.id),meta={...evMeta(event,venues,refs.contacts||[]),bookingCode:codes.get(event.id)},sheet=maps.sheets.get(p.id);
    const documentPrints=await Promise.all(printed.filter(r=>eventDocumentKinds.includes(r.kind)).map(async r=>{
     const doc=await finalEventDocument(r.kind,event,meta,sheet);
     return {kind:r.kind,status:printDocumentStatus(r,doc),documentRevision:r.document_revision,printedAt:r.printed_at};
    }));
    return {...p,documentPrints};
   }));
   return reply({ok:true,events:await attachMenuChangeNotices(db,documents,maps)});
  }
  if(method!=="POST"||!id)return fail("METHOD_NOT_ALLOWED",405);
  const event=visible[0];if(!canPlannerEdit(session,access,event))return fail("ROLE_FORBIDDEN",403);
  const x=await body(request),sheet=maps.sheets.get(id);
  if(!sheet||x?.expectedRevision!==sheet.revision)return fail("SAVE_SECTION_FIRST_OR_REVISION_CONFLICT",409);
  if(sheet.status!=="Final"){const issues=operationalTimingIssues(event,JSON.parse(sheet.payload||"{}"));if(issues.length)return fail("OPERATIONAL_TIMINGS_REQUIRED: "+issues.join(" · "),409);}
  const section=(await sectionModels(event,sheet,maps.drafts.get(id),maps.releases.filter(r=>r.event_id===id))).find(s=>s.id===x.section);
  // One explicit release action covers all meal/general units. Keep the
  // individual fingerprints and the existing preliminary/final approval rules.
  if(x.allUnits===true){
   if(!section||x.unitKey||section.hash!==x.expectedHash||!section.units.length)return fail("SECTION_CHANGED_RELOAD",409);
   if(!Array.isArray(x.expectedUnits)||x.expectedUnits.length!==section.units.length||section.units.some(u=>!x.expectedUnits.some(v=>v.key===u.key&&v.hash===u.hash)))return fail("SECTION_CHANGED_RELOAD",409);
   const targets=section.units.filter(u=>u.status!=="Complete"),reason=text(x.reason||"",500);
   if(section.blocked||targets.some(u=>u.blocked))return fail("CURRENT_MENU_ALLERGEN_SUMMARY_REQUIRED");
   if(reason===null||targets.some(u=>!u.contentPresent)&&!reason)return fail("REVIEW_REASON_REQUIRED");
   if(!targets.length)return reply({ok:true,section:section.id,status:"Complete"});
   const menuDraft=maps.drafts.get(id);
   const menuGuard=x.section==="food"?(menuDraft?" AND EXISTS(SELECT 1 FROM ms_events WHERE id=? AND revision=? AND event_json=?)":" AND NOT EXISTS(SELECT 1 FROM ms_events WHERE id=?)"):"";
   const menuArgs=x.section==="food"?(menuDraft?["unified-draft:"+id,menuDraft.revision,menuDraft.event_json]:["unified-draft:"+id]):[];
   const rows=JSON.stringify(targets.map(u=>({key:u.key,hash:u.hash,reason:u.contentPresent?"":reason})));
   const result=await db.prepare("INSERT INTO ops_event_section_release(event_id,section_id,fingerprint,state,reason,updated_by) SELECT ?,json_extract(value,'$.key'),json_extract(value,'$.hash'),'released',json_extract(value,'$.reason'),? FROM json_each(?) WHERE EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=? AND revision=?) AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?)"+menuGuard+" ON CONFLICT(event_id,section_id) DO UPDATE SET fingerprint=excluded.fingerprint,state='released',reason=excluded.reason,updated_by=excluded.updated_by,updated_at=unixepoch()").bind(id,session.id,rows,id,sheet.revision,rec.revision,...menuArgs).run();
   if(result.meta?.changes!==targets.length)return fail("REVISION_CONFLICT",409);
   return reply({ok:true,section:section.id,status:"Complete",released:targets.length});
  }
  const model=x.unitKey?section?.units.find(u=>u.key===x.unitKey):section;
  if(!model||model.hash!==x.expectedHash)return fail("SECTION_CHANGED_RELOAD",409);
  if(!x.unitKey&&section.units.length)return fail("COMPLETE_EACH_SESSION",409);
  const reason=text(x.reason||"",500);
  if(reason===null||model.blocked||(!model.contentPresent&&!reason))return fail(model.blocked?"CURRENT_MENU_ALLERGEN_SUMMARY_REQUIRED":"REVIEW_REASON_REQUIRED");
  const menuDraft=maps.drafts.get(id);
  const menuGuard=x.section==="food"?(menuDraft?" AND EXISTS(SELECT 1 FROM ms_events WHERE id=? AND revision=? AND event_json=?)":" AND NOT EXISTS(SELECT 1 FROM ms_events WHERE id=?)"):"";
  const menuArgs=x.section==="food"?(menuDraft?["unified-draft:"+id,menuDraft.revision,menuDraft.event_json]:["unified-draft:"+id]):[];
  const r=await db.prepare("INSERT INTO ops_event_section_release(event_id,section_id,fingerprint,state,reason,updated_by) SELECT ?,?,?,'released',?,? WHERE EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=? AND revision=?) AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?)"+menuGuard+" ON CONFLICT(event_id,section_id) DO UPDATE SET fingerprint=excluded.fingerprint,state='released',reason=excluded.reason,updated_by=excluded.updated_by,updated_at=unixepoch()").bind(id,model.key||model.id,model.hash,reason,session.id,id,sheet.revision,rec.revision,...menuArgs).run();
  if(!r.meta?.changes)return fail("REVISION_CONFLICT",409);
  return reply({ok:true,section:model.id,status:"Complete"});
 }
 if(path==="/api/ops/zone-settings"){
  if(access.role!=="OPM")return fail("ROLE_FORBIDDEN",403);
  if(method==="GET"){
   const zone=u.searchParams.get("zone");
   if(!Object.hasOwn(ZONE_GUIDES,zone||""))return fail("INVALID_ZONE");
   const rows=await db.prepare("SELECT zone,department,routing_note AS routingNote,packing_note AS packingNote,printing_note AS printingNote,revision,updated_at AS updatedAt FROM ops_zone_guidance WHERE zone=? ORDER BY department").bind(zone).all();
   return reply({ok:true,zone,guide:ZONE_GUIDES[zone],settings:rows.results||[]});
  }
  if(method==="POST"){
   const x=await body(request);
   if(!obj(x)||!Object.hasOwn(ZONE_GUIDES,x.zone||"")||
      typeof x.department!=="string"||x.department.length>90||
      text(x.department,90)===null||!whole(x.expectedRevision,1000000)||
      text(x.routingNote,600)===null||text(x.packingNote,600)===null||
      text(x.printingNote,600)===null)return fail("INVALID_ZONE_SETTINGS");
   const result=await db.prepare(
    "INSERT INTO ops_zone_guidance(zone,department,routing_note,packing_note,printing_note,revision,updated_by) VALUES(?,?,?,?,?,1,?) "+
    "ON CONFLICT(zone,department) DO UPDATE SET routing_note=excluded.routing_note,packing_note=excluded.packing_note,"+
    "printing_note=excluded.printing_note,revision=ops_zone_guidance.revision+1,updated_by=excluded.updated_by,updated_at=unixepoch() "+
    "WHERE ops_zone_guidance.revision=?"
   ).bind(x.zone,x.department.trim(),x.routingNote.trim(),x.packingNote.trim(),x.printingNote.trim(),session.id,x.expectedRevision).run();
   if(!result.meta?.changes)return fail("REVISION_CONFLICT",409);
   await audit(db,"","zone-guidance",x.zone+":"+x.department,"saved",session.id,{revision:x.expectedRevision+1});
   return reply({ok:true,revision:x.expectedRevision+1});
  }
  return fail("METHOD_NOT_ALLOWED",405);
 }
 const requirements=path.match(/^\/api\/ops\/kitchen-requirements\/([a-z0-9-]{1,64})$/i);
 if(requirements){
  const found=await eventContext(db,session,access,requirements[1],kitchen);
  if(!found)return fail("EVENT_NOT_FOUND",404);
  const planner=permitted(session,"eventSheets")&&["OPM","Planner"].includes(access.role);
  const kitchenView=kitchen&&permitted(session,"kitchenDashboard");
  const warehouse=access.role==="OPM"&&permitted(session,"planning");
  if(!planner&&!kitchenView&&!warehouse)return fail("ROLE_FORBIDDEN",403);
  const kitchenEdit=kitchenView&&permitted(session,"kitchenPacking","edit");
  const plannerEdit=!kitchenEdit&&planner&&canPlannerEdit(session,access,found.event);
  return kitchenRequirementsRoute({db,request,found,session,canEdit:kitchenEdit||plannerEdit,plannerEdit});
 }
 if(path==="/api/ops/warehouse/finance-extras"&&["GET","POST"].includes(method)){
  const x=method==="POST"?await body(request):null,id=x?.eventId||u.searchParams.get("eventId"),zone=x?.zone||u.searchParams.get("zone");
  if(access.role!=="OPM"||!permitted(session,"planning"))return fail("ROLE_FORBIDDEN",403);
  if(!["BLUE","YELLOW","PURPLE","GREEN"].includes(zone))return fail("INVALID_ZONE");
  const found=await eventContext(db,session,access,id,kitchen);if(!found)return fail("EVENT_NOT_FOUND",404);
  if(method==="GET")return reply({ok:true,...await warehouseExtraReview(db,found.event,zone),editable:permitted(session,"planning","edit")});
  if(!permitted(session,"planning","edit"))return fail("ROLE_FORBIDDEN",403);
  try{if(x?.action&&!['save','cancel'].includes(x.action))return fail('INVALID_ACTION');return reply(await (x?.action==='cancel'?cancelWarehouseExtraReview:saveWarehouseExtraReview)(db,found.event,zone,x,session.id));}catch(error){return fail(error.message,409);}
 }
 if(path==="/api/ops/blue-zone"){
  if(method==="GET"){
   const result=await blueZoneDispatchView(db,session,access,u.searchParams.get("week")||"");
   return reply(result,result.status||200);
  }
  if(method==="POST"){
   const x=await body(request);
   if(!obj(x))return fail("INVALID_BLUE_ACTION");
   const result=await blueZoneDispatchView(db,session,access,u.searchParams.get("week")||"",x);
   return reply(result,result.status||200);
  }
  return fail("METHOD_NOT_ALLOWED",405);
 }
  if(path.startsWith("/api/ops/yellow/"))
   return yellowRoute({request,db,session,access,kitchen,
    eventContext:id=>eventContext(db,session,access,id,kitchen),
    canKitchenEdit,audit,
    blueView:week=>blueZoneDispatchView(db,session,access,week)});
 const itemPath=path.match(/^\/api\/ops\/kitchen\/event\/([a-z0-9-]{1,64})$/i);
 if(path==="/api/ops/kitchen/catalog"&&method==="GET"){
  const r=await db.prepare("SELECT item_id AS id,zone,department,item_name AS name,unit,product_sku AS productSku,active FROM ops_kitchen_items WHERE active=1 AND item_id NOT IN (SELECT source_kitchen_item_id FROM ops_blue_accessories WHERE source_kitchen_item_id IS NOT NULL) ORDER BY zone,department,item_id").all();
  return reply({ok:true,items:r.results||[],canAddEventItem:!!canKitchenEdit(session,access,kitchen),canManage:access.role==="OPM"&&permitted(session,"eventSheets","edit")});
 }
 if(path==="/api/ops/kitchen/event-item"&&method==="POST"){
  if(!canKitchenEdit(session,access,kitchen))return fail("ROLE_FORBIDDEN",403);
  const x=await body(request);
  if(!validId(x?.eventId)||!["GREEN","PURPLE"].includes(x.zone)||!whole(x.quantity,1000000))return fail("INVALID_QUANTITY");
  const found=await eventContext(db,session,access,x.eventId,kitchen);
  if(!found)return fail("EVENT_NOT_FOUND",404);
  let id=x.id;
  if(x.action==="create"){
   if(!x.quantity||!text(x.name,160)||!x.name.trim()||!text(x.unit,32)||!x.unit.trim()||!text(x.department,100))return fail("INVALID_KITCHEN_ITEM");
   id="KTE-"+crypto.randomUUID();
   // Inactive catalogue entries are excluded from all shared product feeds.
   // Only the matching event packing row grants access to this item.
   const results=await db.batch([
    db.prepare("INSERT INTO ops_kitchen_items(item_id,zone,department,item_name,unit,active) SELECT ?,?,?,?,?,0 WHERE EXISTS(SELECT 1 FROM ops_kitchen_items WHERE zone=? AND department=? AND active=1) AND NOT EXISTS(SELECT 1 FROM ops_kitchen_items i LEFT JOIN ops_kitchen_event_packing p ON i.item_id=p.item_id AND p.event_id=? WHERE i.zone=? AND i.department=? AND lower(trim(i.item_name))=lower(?) AND (i.active=1 OR (i.item_id LIKE 'KTE-%' AND p.event_id IS NOT NULL)))").bind(id,x.zone,x.department,x.name.trim(),x.unit.trim(),x.zone,x.department,x.eventId,x.zone,x.department,x.name.trim()),
    db.prepare("INSERT INTO ops_kitchen_event_packing(event_id,item_id,prepare_qty,updated_by) SELECT ?,item_id,?,? FROM ops_kitchen_items WHERE item_id=? AND active=0").bind(x.eventId,x.quantity,session.id,id)
   ]);
   if(!results[1].meta?.changes)return fail("DUPLICATE_OR_UNKNOWN_DEPARTMENT",409);
  }else if(x.action==="quantity"&&/^KTE-[a-f0-9-]{36}$/i.test(id)&&whole(x.previous,1000000)){
   const r=await db.prepare("UPDATE ops_kitchen_event_packing SET prepare_qty=?,updated_by=?,updated_at=unixepoch() WHERE event_id=? AND item_id=? AND prepare_qty=? AND EXISTS(SELECT 1 FROM ops_kitchen_items WHERE item_id=? AND zone=? AND active=0)").bind(x.quantity,session.id,x.eventId,id,x.previous,id,x.zone).run();
   if(!r.meta?.changes)return fail("REVISION_CONFLICT",409);
  }else return fail("INVALID_KITCHEN_ITEM");
  await audit(db,x.eventId,"kitchen",id,"event-item",session.id,{zone:x.zone,quantity:x.quantity});
  return reply({ok:true,itemId:id});
 }
 if(path==="/api/ops/kitchen/catalog-item"&&method==="POST"){
  if(access.role!=="OPM"||!permitted(session,"eventSheets","edit"))return fail("ROLE_FORBIDDEN",403);
  const x=await body(request),id=x?.id||"",action=x?.action;
  if(!["create","update","archive"].includes(action)||!["GREEN","PURPLE"].includes(x?.zone)||action!=="create"&&!/^KCU-[a-f0-9-]{36}$/i.test(id))return fail("INVALID_KITCHEN_ITEM");
  const inUse="NOT EXISTS(SELECT 1 FROM ops_kitchen_session_qty WHERE item_id=ops_kitchen_items.item_id) AND NOT EXISTS(SELECT 1 FROM ops_kitchen_event_packing WHERE item_id=ops_kitchen_items.item_id)";
  let result,itemId=id;
  if(action==="archive"){
   result=await db.prepare("UPDATE ops_kitchen_items SET active=0,updated_at=unixepoch() WHERE item_id=? AND zone=? AND active=1 AND "+inUse).bind(id,x.zone).run();
  }else{
   if(!text(x.name,160)||!x.name.trim()||!text(x.unit,32)||!x.unit.trim()||!text(x.department,100)||!x.department.trim())return fail("INVALID_KITCHEN_ITEM");
   const department=await db.prepare("SELECT department FROM ops_kitchen_items WHERE zone=? AND department=? AND active=1 LIMIT 1").bind(x.zone,x.department).first();
   if(!department)return fail("INVALID_KITCHEN_DEPARTMENT");
   const name=x.name.trim(),unit=x.unit.trim();
   if(action==="create"){
    itemId="KCU-"+crypto.randomUUID();
    result=await db.prepare("INSERT INTO ops_kitchen_items(item_id,zone,department,item_name,unit) SELECT ?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM ops_kitchen_items WHERE zone=? AND department=? AND lower(trim(item_name))=lower(?) AND active=1)").bind(itemId,x.zone,x.department,name,unit,x.zone,x.department,name).run();
   }else{
    result=await db.prepare("UPDATE ops_kitchen_items SET item_name=?,unit=?,updated_at=unixepoch() WHERE item_id=? AND zone=? AND department=? AND active=1 AND (unit=? OR ("+inUse+")) AND NOT EXISTS(SELECT 1 FROM ops_kitchen_items other WHERE other.zone=? AND other.department=? AND lower(trim(other.item_name))=lower(?) AND other.active=1 AND other.item_id<>?)").bind(name,unit,id,x.zone,x.department,unit,x.zone,x.department,name,id).run();
   }
  }
  if(!result.meta?.changes)return fail("KITCHEN_ITEM_IN_USE_OR_DUPLICATE",409);
  await audit(db,"","kitchen-catalog",itemId,action,session.id,{zone:x.zone,department:x.department||"",name:x.name||"",unit:x.unit||""});
  return reply({ok:true,itemId},action==="create"?201:200);
 }
 const reviewPath=path.match(/^\/api\/ops\/kitchen\/zone-review\/([a-z0-9-]{1,64})$/i);
 if(reviewPath){
  const id=reviewPath[1],zone=u.searchParams.get("zone"),found=await eventContext(db,session,access,id,kitchen);
  if(!found)return fail("EVENT_NOT_FOUND",404);
  if(!canKitchenEdit(session,access,kitchen))return fail("ROLE_FORBIDDEN",403);
  if(!["GREEN","PURPLE"].includes(zone))return fail("INVALID_ZONE");
  const receipt=await db.prepare("SELECT fingerprint,printed_at AS printedAt FROM ops_dispatch_review_receipts WHERE event_id=? AND zone=?").bind(id,zone).first();
  const review=(await kitchenPackingReviews(db,[found.event],[{event_id:id,zone,...receipt}])).get(id+":"+zone);
  const {status,fingerprint,missing,conflict,finance,current,ready,needsReprint}=review;
  if(method==="GET")return reply({ok:true,status,fingerprint,missing,conflict,finance,needsReprint});
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  const x=await body(request);
  if(!["save","printed"].includes(x?.action)||x.fingerprint!==fingerprint)return fail("REVISION_CONFLICT",409);
  if(!ready)return fail("DISPATCH_REVIEW_REQUIRED",409);
  if(x.action==="printed"){
   if(!current)return fail("DISPATCH_REVIEW_REQUIRED",409);
   await db.prepare("UPDATE ops_dispatch_review_receipts SET printed_at=unixepoch(),printed_by=? WHERE event_id=? AND zone=? AND fingerprint=?").bind(session.id,id,zone,fingerprint).run();
  }else await db.prepare("INSERT INTO ops_dispatch_review_receipts(event_id,zone,fingerprint,prepared_at,prepared_by) VALUES(?,?,?,unixepoch(),?) ON CONFLICT(event_id,zone) DO UPDATE SET fingerprint=excluded.fingerprint,prepared_at=excluded.prepared_at,prepared_by=excluded.prepared_by,printed_at=CASE WHEN fingerprint=excluded.fingerprint THEN printed_at ELSE NULL END,printed_by=CASE WHEN fingerprint=excluded.fingerprint THEN printed_by ELSE NULL END").bind(id,zone,fingerprint,session.id).run();
  return reply({ok:true});
 }
 if(itemPath&&method==="GET"){
  const found=await eventContext(db,session,access,itemPath[1],kitchen);
  if(!found)return fail("EVENT_NOT_FOUND",404);
  const [quantities,sections,packs,sheet]=await Promise.all([
   db.prepare("SELECT item_id AS itemId,session_name AS session,quantity,revision FROM ops_kitchen_session_qty WHERE event_id=?").bind(itemPath[1]).all(),
   db.prepare("SELECT zone,department,required,reviewed_at AS reviewedAt,reviewed_by AS reviewedBy FROM ops_kitchen_section_review WHERE event_id=?").bind(itemPath[1]).all(),
   db.prepare("SELECT item_id AS itemId,required,prepare_qty AS prepareQty,override_reason AS reason FROM ops_kitchen_event_packing WHERE event_id=?").bind(itemPath[1]).all(),
   db.prepare("SELECT status,revision FROM ops_event_sheet WHERE event_id=?").bind(itemPath[1]).first()
  ]);
  const financeDispatch={};
  for(const zone of ["GREEN","PURPLE"])financeDispatch[zone]=(await readWarehouseDispatchExtras(db,[found.event],zone)).get(itemPath[1])||{allocations:[],warnings:[]};
  return reply({ok:true,temporaryItems:await eventPackingItems(db,[itemPath[1]]),financeDispatch,event:await details(db,found.event),sheetStatus:sheet?.status||"Not started",
   quantities:quantities.results||[],sections:sections.results||[],packs:packs.results||[]});
 }
 if(path==="/api/ops/kitchen/quantity"&&method==="POST"){
  const x=await body(request),id=x?.eventId,found=await eventContext(db,session,access,id,kitchen);
  if(!found)return fail("EVENT_NOT_FOUND",404);
  if(!canKitchenEdit(session,access,kitchen))return fail("ROLE_FORBIDDEN",403);
  if(!validId(x.itemId)||!text(x.session,48)||x.session.length>48||x.session.startsWith("__")||
   (x.quantity!==null&&!whole(x.quantity,1000000))||!whole(x.expectedRevision,1000000))return fail("INVALID_QUANTITY");
  if(!(found.event.sessions||[]).some(s=>s.name===x.session))return fail("UNKNOWN_SESSION");
  const item=await db.prepare("SELECT item_id FROM ops_kitchen_items WHERE item_id=? AND active=1").bind(x.itemId).first();
  if(!item)return fail("UNKNOWN_KITCHEN_ITEM",404);
  const result=await db.prepare(
   "INSERT INTO ops_kitchen_session_qty(event_id,item_id,session_name,quantity,revision,updated_by) VALUES(?,?,?,?,1,?) "+
   "ON CONFLICT(event_id,item_id,session_name) DO UPDATE SET quantity=excluded.quantity,revision=revision+1,updated_by=excluded.updated_by,updated_at=unixepoch() WHERE revision=?"
  ).bind(id,x.itemId,x.session,x.quantity,session.id,x.expectedRevision).run();
  if(!result.meta?.changes)return fail("REVISION_CONFLICT",409);
  await audit(db,id,"kitchen",x.itemId,"quantity",session.id,{session:x.session,quantity:x.quantity});
  return reply({ok:true,revision:x.expectedRevision+1});
 }
 if(path==="/api/ops/kitchen/packing"&&method==="POST"){
  const x=await body(request),found=await eventContext(db,session,access,x?.eventId,kitchen);
  if(!found)return fail("EVENT_NOT_FOUND",404);
  if(!canKitchenEdit(session,access,kitchen))return fail("ROLE_FORBIDDEN",403);
  const row=await db.prepare("SELECT zone FROM ops_kitchen_items WHERE item_id=? AND active=1").bind(x.itemId||"").first();
  if(!row||![true,false,null].includes(x.required)||!([null].includes(x.prepareQty)||whole(x.prepareQty,1000000))||text(x.reason||"",250)===null)return fail("INVALID_PACKING");
  if(x.prepareQty!==null&&row.zone!=="PURPLE")return fail("OVERRIDE_ONLY_FOR_PURPLE");
  if(x.prepareQty!==null&&!x.reason?.trim())return fail("OVERRIDE_REASON_REQUIRED");
  await db.prepare("INSERT INTO ops_kitchen_event_packing(event_id,item_id,required,prepare_qty,override_reason,updated_by) VALUES(?,?,?,?,?,?) "+
    "ON CONFLICT(event_id,item_id) DO UPDATE SET required=excluded.required,prepare_qty=excluded.prepare_qty,override_reason=excluded.override_reason,updated_by=excluded.updated_by,updated_at=unixepoch()")
   .bind(x.eventId,x.itemId,x.required===null?null:Number(x.required),x.prepareQty,x.reason||"",session.id).run();
  await audit(db,x.eventId,"kitchen",x.itemId,"packing",session.id,{required:x.required,prepareQty:x.prepareQty});
  return reply({ok:true});
 }
 if(path==="/api/ops/kitchen/section"&&method==="POST"){
  const x=await body(request),found=await eventContext(db,session,access,x?.eventId,kitchen);
  if(!found)return fail("EVENT_NOT_FOUND",404);
  if(!canKitchenEdit(session,access,kitchen))return fail("ROLE_FORBIDDEN",403);
  if(!["PURPLE","GREEN"].includes(x.zone)||!text(x.department,90)||![true,false,null].includes(x.required)||typeof x.reviewed!=="boolean")return fail("INVALID_SECTION");
  const exists=await db.prepare("SELECT 1 FROM ops_kitchen_items WHERE zone=? AND department=? AND active=1").bind(x.zone,x.department).first();
  if(!exists)return fail("UNKNOWN_SECTION");
  await db.prepare("INSERT INTO ops_kitchen_section_review(event_id,zone,department,required,reviewed_at,reviewed_by) VALUES(?,?,?,?,?,?) "+
  "ON CONFLICT(event_id,zone,department) DO UPDATE SET required=excluded.required,reviewed_at=excluded.reviewed_at,reviewed_by=excluded.reviewed_by")
   .bind(x.eventId,x.zone,x.department,x.required===null?null:Number(x.required),x.reviewed?Math.floor(Date.now()/1000):null,x.reviewed?session.id:null).run();
  await audit(db,x.eventId,"kitchen-section",x.zone+":"+x.department,"review",session.id,{required:x.required,reviewed:x.reviewed});
  return reply({ok:true});
 }

  // Independent Basic Menu Studio preview: explicit permission, local QA only.
  const historical=path.match(/^\/api\/ops\/menu\/historical-link\/([a-zA-Z0-9:_-]{1,128})$/);
  if(historical){
   if(!["GET","POST"].includes(method))return fail("METHOD_NOT_ALLOWED",405);
   if((session.policyRole||session.role)!=="Admin"||!permitted(session,"menuAdmin")||!permitted(session,"planning")||method==="POST"&&(!permitted(session,"menuAdmin","edit")||env.MENU_STUDIO_WRITE_ENABLED==="false"))return fail("ROLE_FORBIDDEN",403);
   const id=historical[1],row=await db.prepare("SELECT id,name,event_date,venue,party_no,status,revision,planning_event_id FROM ms_events WHERE id=? AND COALESCE(json_extract(event_json,'$.kind'),'') <> 'po-raga-unified-designer-draft-v1'").bind(id).first();
   if(!row||row.status==="archived")return fail("MENU_EVENT_NOT_FOUND",404);
   const rec=await state(db),lookup=await loadLookupMasters(db),venues=[...(lookup.venues||[]),...(rec.data.temporaryVenues||[])];
   const candidates=historicalMenuCandidates(row,(rec.data.events||[]).map(e=>evMeta(e,venues,lookup.contacts||[])));
   if(method==="GET")return reply({ok:true,revision:row.revision,planningRevision:rec.revision,linkedEventId:row.planning_event_id||"",candidates});
   const input=await body(request);
   if(!input||input.confirm!==true||input.expectedRevision!==row.revision||input.planningRevision!==rec.revision||row.planning_event_id||!candidates.some(e=>e.id===input.eventId)||typeof input.evidence!=="string"||input.evidence.trim().length<10||input.evidence.length>500)return fail("HISTORICAL_MENU_REVIEW_REQUIRED",409);
   const result=await linkHistoricalMenu(db,row,input,session.id);
   return reply(result,result.ok?200:409);
  }
  if(path==="/api/ops/menu/temporary"){
   if(!serverMenuOriginAllowed(u.origin,env)||!["OPM","Planner"].includes(access.role)||!permitted(session,"eventSheets","edit"))return fail("ROLE_FORBIDDEN",403);
   return temporaryMenuRoute(request,db,session.id);
  }
  if(path==="/api/ops/menu/basic-catalog"&&method==="GET"){
   if(!serverMenuOriginAllowed(u.origin,env)||!["OPM","Planner"].includes(access.role)||!(permitted(session,"menuEvents","add")||permitted(session,"eventSheets","edit")))return fail("ROLE_FORBIDDEN",403);
   const result=await db.prepare("SELECT id,name,category,subcategory,data_json FROM ms_dishes WHERE archived=0 ORDER BY id LIMIT 5001").all();
   const rows=result.results||[];if(rows.length>5000)return fail("MENU_MASTER_REVIEW_REQUIRED",409);
   const masters=rows.map(r=>{let d;try{d=JSON.parse(r.data_json||"{}");}catch{d={};}return {...(d&&typeof d==="object"?d:{}),id:r.id,name:r.name,category:r.category,subcategory:r.subcategory,archived:false};});
   return reply({ok:true,...buildDraftCatalog(masters)});
  }
  // Authenticated event-local designer drafts, never an approval or master edit.
  // Event objects require an explicitly enabled, environment-specific private bucket.
  if(path==="/api/ops/menu/event-logo"){
   if(!eventArtworkStorageEnabled(u.origin,env))return fail("EVENT_LOGO_STORAGE_NOT_CONFIGURED",503);
   const eventId=u.searchParams.get("eventId")||"";
   const found=await eventContext(db,session,access,eventId,false);
   if(!found||!canPlannerEdit(session,access,found.event))return fail("EVENT_NOT_FOUND",404);
   const sheet=await db.prepare("SELECT revision,status,payload,planner_approved_at,client_approved_at FROM ops_event_sheet WHERE event_id=?").bind(eventId).first();
   if(!sheet)return fail("SAVE_EVENT_SHEET_FIRST",409);
   return logoRequest(request,env.EVENT_LOGOS,eventId,sheet,()=>readEditableMenuDraft(db,eventId,sheet));
  }
  if(path==="/api/ops/menu/event-artwork"||path==="/api/ops/menu/ai-artwork"){
   if(!eventArtworkStorageEnabled(u.origin,env))return fail("AI_DESIGN_NOT_CONFIGURED",503);
   const eventId=u.searchParams.get("eventId")||"";
   const found=await eventContext(db,session,access,eventId,false);
   if(!found||!canPlannerEdit(session,access,found.event))return fail("EVENT_NOT_FOUND",404);
   const sheet=await db.prepare("SELECT revision,status,payload,planner_approved_at,client_approved_at FROM ops_event_sheet WHERE event_id=?").bind(eventId).first();
   if(!sheet)return fail("SAVE_EVENT_SHEET_FIRST",409);
   const readDraft=()=>readEditableMenuDraft(db,eventId,sheet);
   return path==="/api/ops/menu/event-artwork"?artworkRequest(request,env.EVENT_LOGOS,eventId,sheet,readDraft):generateArtwork(request,env,db,session.id,sheet,readDraft);
  }
  if(path==="/api/ops/menu/saved-draft"&&(method==="GET"||method==="POST")){
   const eventId=u.searchParams.get("eventId")||"";
   const found=await eventContext(db,session,access,eventId,false);
   if(!found||!canPlannerEdit(session,access,found.event))return fail("EVENT_NOT_FOUND",404);
   const sheet=await db.prepare("SELECT revision,status,payload,planner_approved_at,client_approved_at FROM ops_event_sheet WHERE event_id=?").bind(eventId).first();
   if(!sheet||!whole(sheet.revision)||sheet.revision<1)return fail("SAVE_EVENT_SHEET_FIRST",409);
   if(method==="GET"){
    try{
     const recover=u.searchParams.get('recover')==='1';
     if(u.searchParams.get('working')==='1')return reply({...await readEditableMenuDraft(db,eventId,sheet,{recover}),...(u.searchParams.get("presentation")==="1"?{presentation:await readWorkingMenuPresentation(db)}:{}),workingPrintReady:productionPrintEnabled(u.origin,env),hostWelcomeNote:String(JSON.parse(sheet.payload||"{}").welcomeNote||"").slice(0,1800)});
     const locked=lockedSummary(JSON.parse(sheet.payload||"{}"),sheet);return reply(locked||await readMenuDraft(db,eventId,sheet.revision,{recover}));
    }
    catch(e){if(e.message==="MENU_DRAFT_RECORD_PROTECTED")return fail(e.message,409);throw e;}
   }
   if((sheet.status==="Final"||sheet.planner_approved_at||sheet.client_approved_at)&&u.searchParams.get("working")!=="1")return fail("PRO_MENU_APPROVAL_LOCKED",409);
   const raw=await request.text();if(raw.length>1000000)return fail("MENU_DRAFT_TOO_LARGE",413);
   let x;try{x=JSON.parse(raw);}catch{return fail("INVALID_MENU_DRAFT");}
   if(!obj(x)||!whole(x.expectedRevision,1000000)||!whole(x.sourceRevision,1000000)||x.draft?.sourceRevision!==x.sourceRevision)return fail("INVALID_MENU_DRAFT");
   if(x.sourceRevision!==sheet.revision)return fail("MENU_DRAFT_REVISION_CONFLICT",409);
   if(!await checkLogoReferences(eventArtworkStorageEnabled(u.origin,env)?env.EVENT_LOGOS:null,eventId,x.draft.designs))return fail("EVENT_LOGO_REFERENCE_INVALID",422);
   if(!await checkArtworkReferences(eventArtworkStorageEnabled(u.origin,env)?env.EVENT_LOGOS:null,eventId,x.draft.designs))return fail("EVENT_ARTWORK_REFERENCE_INVALID",422);
   const event=await details(db,found.event);
   let result;
   try{result=await writeMenuDraft(db,event,session.id,x.sourceRevision,x.expectedRevision,x.draft,x.syncItinerary===true||x.mealInstructionChanges!==undefined?{timingSheet:sheet,validateItinerary:validEventSheetLogistics,mealInstructionChanges:x.mealInstructionChanges}:undefined);}
   catch(e){if(e.message==="MEAL_INSTRUCTIONS_LOCKED")return fail(e.message,409);if(/^(Invalid|Missing|Unsupported|Only an unapproved|MENU_DRAFT_TOO_LARGE)/.test(String(e.message)))return fail("INVALID_MENU_DRAFT");throw e;}
   return result.ok?reply(result):fail(result.error,409);
  }

  // Unified Menu Studio: authenticated, read-only designer handoff.
  if(path==="/api/ops/menu/designer-handoff"&&method==="GET"){
   const eventId=u.searchParams.get("eventId")||"";
   const found=await eventContext(db,session,access,eventId,false);

   if(!found||!canPlannerEdit(session,access,found.event))
    return fail("EVENT_NOT_FOUND",404);

   const row=await db.prepare(
    "SELECT revision,status,payload FROM ops_event_sheet WHERE event_id=?"
   ).bind(eventId).first();

   const data=row?JSON.parse(row.payload||"{}"):{};
   const event=await details(db,found.event);
   const str=v=>typeof v==="string"?v:"";

   const menus=(Array.isArray(data.menus)?data.menus:[])
    .filter(m=>obj(m))
    .map(m=>({
     session:str(m.session),
     course:str(m.course),
     servingType:str(m.servingType),
     time:str(m.time),
     dishes:Array.isArray(m.dishes)
      ?m.dishes.filter(v=>typeof v==="string"):[]
    }));

   const handoff={
    ok:true,
    event:{
     id:event.id,
     no:event.no,
     date:event.date,
     title:event.title,
     venue:event.venue,
     sessions:Array.isArray(data.eventInfo?.sessions)?data.eventInfo.sessions:event.sessions
    },
    source:{
     saved:!!row,
     revision:row?.revision||0,
     status:row?.status||"Not started"
    },
    menu:{
     brideName:str(data.brideName??event.brideName),
     groomName:str(data.groomName??event.groomName),
     welcomeNote:str(data.welcomeNote),
     logoUrl:str(data.logoUrl),
     printWording:str(data.printWording),
     specialRequests:str(data.specialRequests),
     menus
    }
   };
   if(u.searchParams.get("format")==="designer-draft"){
    const result=await db.prepare("SELECT id,name,category,subcategory,data_json FROM ms_dishes WHERE archived=0 ORDER BY id LIMIT 5001").all();
    const rows=result.results||[];
    if(rows.length>5000)return fail("MENU_MASTER_REVIEW_REQUIRED",409);
    const masters=rows.map(r=>{let d;try{d=JSON.parse(r.data_json||"{}");}catch{d={};}return {...(d&&typeof d==="object"?d:{}),id:r.id,name:r.name,category:r.category,subcategory:r.subcategory,archived:false};});
    const draft=buildDesignerDraft(handoff,masters);
    if(u.searchParams.get("catalog")==="1")return reply({...draft,catalog:{...buildDraftCatalog(masters),defaults:await readMealDefaults(db)}});
    return reply(draft);
   }
   return reply(handoff);
  }

 // Read-only Menu Studio data for an explicitly assigned Planning event.
 // Never equate a legacy approved menu with verified client acceptance.
 if(path==="/api/ops/menu/dishes"&&method==="GET"){
  const eventId=u.searchParams.get("eventId")||"";
  const found=await eventContext(db,session,access,eventId,false);
  if(!found||!canPlannerEdit(session,access,found.event))return fail("EVENT_NOT_FOUND",404);
  try{
   const rows=await db.prepare("SELECT id,name,category,subcategory FROM ms_dishes WHERE archived=0 ORDER BY name LIMIT 1500").all();
   return reply({ok:true,available:true,items:rows.results||[]});
  }catch(e){
   if(!/no such table/i.test(String(e.message)))throw e;
   return reply({ok:true,available:false,items:[]});
  }
 }
 if(path==="/api/ops/menu/linked"&&method==="GET"){
  const eventId=u.searchParams.get("eventId")||"";
  const found=await eventContext(db,session,access,eventId,false);
  if(!found||!canPlannerEdit(session,access,found.event))return fail("EVENT_NOT_FOUND",404);
  try{
   const rec=await db.prepare("SELECT id,name,status,event_json FROM ms_events WHERE planning_event_id=? AND status='approved' ORDER BY updated_at DESC LIMIT 1").bind(eventId).first();
   if(!rec)return reply({ok:true,linked:false,menus:[],message:"No explicitly mapped approved Menu Studio event. Legacy client-link choices are not synchronized."});
   const data=JSON.parse(rec.event_json||"{}");
   // Only already-structured event meals are eligible for draft import.
   const menus=(Array.isArray(data.menus)?data.menus:[]).slice(0,100)
    .filter(m=>obj(m)&&typeof m.session==="string"&&typeof m.course==="string")
    .map(m=>({session:text(m.session,80)||"",course:text(m.course,80)||"",
      servingType:text(m.servingType||"Buffet",60)||"Buffet",time:text(m.time||"",12)||"",
      dishes:Array.isArray(m.dishes)?m.dishes.filter(x=>typeof x==="string").slice(0,100).map(x=>x.slice(0,180)):[]}));
   return reply({ok:true,linked:true,sourceId:rec.id,sourceName:rec.name,menus,
    message:menus.length?"Linked approved Menu Studio event available for draft import. Client acceptance must be verified separately.":"Linked approved legacy event has no compatible structured menu courses; original designer is still needed."});
  }catch(e){
   if(!/no such table/i.test(String(e.message)))throw e;
   return reply({ok:true,linked:false,menus:[],message:"Menu Studio archive is not available in this database."});
  }
 }
 // Event Sheet creation needs no pre-existing Planning event; it creates one
 // canonical Planning record, not an unlinked parallel event.
 if(path==="/api/ops/event-sheet/create/options"&&method==="GET"){
  const result=await eventSheetCreationOptions(db,session,access);
  return reply(result,result.status||200);
 }
 if(path==="/api/ops/event-sheet/duplicate-check"&&method==="POST"){
  const input=await body(request);
  let excludeId="";
  if(validId(input?.excludeId)){
   const found=await eventContext(db,session,access,input.excludeId,false);
   if(found&&canPlannerEdit(session,access,found.event))excludeId=input.excludeId;
  }
  const result=await checkEventSheetDuplicate(db,session,access,input||{},{excludeId});
  return reply(result,result.status||200);
 }
 if(path==="/api/ops/event-sheet/sync"&&method==="POST"){
  const input=await body(request);
  const result=await syncPlanningEventFromSheet(db,session,access,input||{});
  return reply(result,result.status||200);
 }
 if(path==="/api/ops/event-sheet/create"&&method==="POST"){
  const input=await body(request);
  const result=await createPlanningEventFromSheet(db,session,access,input||{});
  return reply(result,result.status||201);
 }
 if(path==="/api/ops/event-sheet/copy-sources"&&method==="GET"){
  if(!["Planner","OPM"].includes(access.role)||!permitted(session,"eventSheets","edit"))return fail("ROLE_FORBIDDEN",403);
  const rec=await state(db),events=new Map((rec.data.events||[]).map(e=>[e.id,e]));
  const lookup=await loadLookupMasters(db),venues=new Map((lookup.venues||[]).map(v=>[v.id,v.name]));
  for(const v of rec.data.temporaryVenues||[])venues.set(v.id,v.name);
  const q=String(u.searchParams.get("q")||"").trim().toLowerCase().slice(0,100);
  const exclude=u.searchParams.get("exclude")||"";
  const target=events.get(exclude);
  if(!target||!canPlannerEdit(session,access,target))return fail("ROLE_FORBIDDEN",403);
  const normal=v=>String(v||"").trim().toLowerCase();
  const profile=e=>new Set((e?.sessions||[]).map(s=>normal(s.name)).filter(Boolean));
  const targetSessions=profile(target);
  const rows=(await db.prepare("SELECT event_id,revision,status FROM ops_event_sheet ORDER BY updated_at DESC LIMIT 1300").all()).results||[];
  const matches=rows.flatMap(row=>{
   const e=events.get(row.event_id);
   if(!e||e.id===exclude||!e.date||target.date&&e.date>=target.date)return [];
   const venue=venues.get(e.venueId)||"";
   const own=canPlannerEdit(session,access,e);
   const label=[own?e.no:"",own?e.title:"",e.date,venue,e.eventType,...(e.sessions||[]).map(s=>s.name)].join(" ").toLowerCase();
   if(q&&!label.includes(q))return [];
   const candidateSessions=profile(e),overlap=[...candidateSessions].filter(n=>targetSessions.has(n)).length;
   const sameType=!!normal(target?.eventType)&&normal(target.eventType)===normal(e.eventType);
   const sameVenue=!!target?.venueId&&target.venueId===e.venueId;
   const sameSessions=overlap>0&&overlap===targetSessions.size&&overlap===candidateSessions.size;
   const matchReasons=[sameType?"Same event type":"",sameVenue?"Same venue":"",sameSessions?"Same meal sessions":overlap?overlap+" matching meal(s)":""].filter(Boolean);
   const matchScore=(sameVenue?100:0)+(sameType?5:0)+(sameSessions?3:overlap?1:0);
   const mealNames=(e.sessions||[]).map(s=>String(s.name||"")).filter(n=>/^(breakfast|lunch|reception|dinner|hi[ -]?tea|late night snacks?|brunch|canapés)$/i.test(n));
   return [{eventId:e.id,eventNo:own?e.no||"":"",date:e.date,title:own?e.title||"":"Shared event template",
    eventType:e.eventType||"",venue,status:row.status,revision:row.revision,matchScore,matchReasons,sharedTemplate:!own,
    profileKey:JSON.stringify([e.venueId||"",normal(e.eventType),[...candidateSessions].sort()]),mealNames,sameVenue}];
  });
  matches.sort((a,b)=>b.matchScore-a.matchScore||String(b.date).localeCompare(String(a.date)));
  // Build venue profiles from saved past records on demand. No extra database
  // records, cross-planner edits or new approval state are introduced.
  const grouped=new Map();
  for(const m of matches){
   if(!m.profileKey)continue;
   const previous=grouped.get(m.profileKey);
   if(!previous){grouped.set(m.profileKey,{...m,recordCount:1});continue;}
   const count=previous.recordCount+1;
   if(m.status==="Final"&&previous.status!=="Final")grouped.set(m.profileKey,{...m,recordCount:count});
   else previous.recordCount=count;
  }
  const sources=q?matches:[...grouped.values()].map(m=>({...m,venueProfile:true,title:"Venue template"}));
  return reply({ok:true,sources:sources.slice(0,100).map(({profileKey,...m})=>m)});
 }
 const copyPath=path.match(/^\/api\/ops\/event-sheet\/copy-source\/([a-z0-9-]{1,64})$/i);
 if(copyPath&&method==="GET"){
  if(!["Planner","OPM"].includes(access.role)||!permitted(session,"eventSheets","edit"))return fail("ROLE_FORBIDDEN",403);
  const rec=await state(db),target=(rec.data.events||[]).find(e=>e.id===u.searchParams.get("target")),sourceEvent=(rec.data.events||[]).find(e=>e.id===copyPath[1]);
  if(!target||!canPlannerEdit(session,access,target))return fail("ROLE_FORBIDDEN",403);
  if(!sourceEvent||sourceEvent.id===target.id||!sourceEvent.date||target.date&&sourceEvent.date>=target.date)return fail("EVENT_NOT_FOUND",404);
  const row=await db.prepare("SELECT payload,revision,status FROM ops_event_sheet WHERE event_id=?").bind(copyPath[1]).first();
  if(!row)return fail("SOURCE_EVENT_SHEET_NOT_FOUND",404);
  const own=canPlannerEdit(session,access,sourceEvent);
  const original=JSON.parse(row.payload||"{}");
  // Shared templates expose only structural, non-personal information.
  const shared=sharedEventTemplate(original,sourceEvent);
  const isProfile=u.searchParams.get("profile")==="1";
  const safe=reuseEventSheetSections(own&&!isProfile?original:shared,{},REUSABLE_SHEET_SECTIONS.map(x=>x.key));
  return reply({ok:true,source:{eventId:copyPath[1],eventNo:own?sourceEvent.no||"":"",
   date:sourceEvent.date,title:isProfile?"Venue template":own?sourceEvent.title||"":"Shared event template",status:row.status,sharedTemplate:!own||isProfile},
   sections:own&&!isProfile?REUSABLE_SHEET_SECTIONS:REUSABLE_SHEET_SECTIONS.filter(x=>x.key!=="notes"&&Array.isArray(safe[x.key])&&safe[x.key].length),data:safe});
 }
 // Client collaboration uses a dedicated environment capability, assigned-event
 // authorization and the existing CSRF gate above. No automatic approval.
 const portalCoverPath=path.match(/^\/api\/ops\/client-portal-cover\/([a-z0-9][a-z0-9-]{0,63})$/i);
 if(portalCoverPath){
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  if(!clientCollaborationEnabled(u.origin,env)||!eventArtworkStorageEnabled(u.origin,env))return fail("PORTAL_COVER_STORAGE_UNAVAILABLE",503);
  const found=await eventContext(db,session,access,portalCoverPath[1],false);
  if(!found||!canPlannerEdit(session,access,found.event)||!permitted(session,"planning","edit"))return fail("EVENT_NOT_FOUND",404);
  try{const image=await readLogoUpload(request),ref=await putEventLogo(env.EVENT_LOGOS,"portal-cover:"+found.event.id,image);return reply({ok:true,ref});}
  catch(e){return fail(e.message==="INVALID_LOGO_IMAGE"?"INVALID_PORTAL_COVER":e.message,e.status||422);}
 }
 const clientReviewPath=path.match(/^\/api\/ops\/client-review\/([a-z0-9][a-z0-9-]{0,63})$/i);
 if(clientReviewPath){
  if(!clientCollaborationEnabled(u.origin,env))return fail("CLIENT_REVIEW_DISABLED",403);
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  const found=await eventContext(db,session,access,clientReviewPath[1],false);
  if(!found||!canPlannerEdit(session,access,found.event))return fail("EVENT_NOT_FOUND",404);
  return manageClientReview(request,db,clientReviewPath[1],session.id,{releaseEnv:env,canEditPlanning:permitted(session,"planning","edit"),authorizedPlanningRevision:found.planningRevision,artworkBucket:eventArtworkStorageEnabled(u.origin,env)?env.EVENT_LOGOS:null});
 }
 // A final menu change is a revision-scoped proposal; only existing assigned editors may record approval or verified client acceptance.
 const menuChangePath=path.match(/^\/api\/ops\/menu-change\/([a-z0-9][a-z0-9-]{0,63})$/i);
 if(menuChangePath){
  const found=await eventContext(db,session,access,menuChangePath[1],false);
  if(!found||!canPlannerEdit(session,access,found.event))return fail("EVENT_NOT_FOUND",404);
  const result=await menuChangeRoute(request,db,{event:found.event,planningRevision:found.planningRevision,actor:session.id});
  return reply(result,result.status||200);
 }
 // Current allergen document is independent of approval. No broadening of event access.
 const currentAllergens=path.match(/^\/api\/ops\/menu-allergens\/([a-z0-9][a-z0-9-]{0,63})$/i);
 if(currentAllergens){
  if(!serverMenuOriginAllowed(u.origin,env))return fail("ROLE_FORBIDDEN",403);
  const department=u.searchParams.get("department")||"";
  const kitchenAccess=kitchen&&permitted(session,"kitchenDashboard");
  const opsAccess=["OPM","GM"].includes(access.role)&&permitted(session,"eventSheets")&&!["Planner","Standard user"].includes(session.policyRole);
  const plannerAccess=access.role==="Planner"&&permitted(session,"eventSheets");
  if(department&&!allergenPrintDepartments(session,access,kitchen,permitted).includes(department)||!department&&!(kitchenAccess||opsAccess||plannerAccess))return fail("ROLE_FORBIDDEN",403);
  if(!await eventContext(db,session,access,currentAllergens[1],kitchen))return fail("EVENT_NOT_FOUND",404);
  return currentAllergenRoute(request,db,currentAllergens[1],session.id,department);
 }
 // Local authenticated handover export; production renderer stays disabled.
 const menuExport=path.match(/^\/api\/ops\/menu-summary-export\/([a-z0-9][a-z0-9-]{0,63})\/(html|docx|print-review)$/i);
 if(menuExport){
  if(access.role==="Planner"&&!permitted(session,"eventSheets")&&!permitted(session,"eventSheets","edit"))return fail("ROLE_FORBIDDEN",403);
  return menuExportResponse(request,db,session,access,kitchen,menuExport[1],menuExport[2],eventContext,env);
 }
 // Floor-plan attachments live in the existing private event-assets bucket, under a separate prefix.
 // A document is downloadable only after its exact event sheet reference is saved.
 const floorAsset=path.match(/^\/api\/ops\/floor-attachment\/([a-z0-9-]{1,64})(?:\/([a-f0-9-]{36}))?$/i);
 if(floorAsset){
  if(!eventArtworkStorageEnabled(u.origin,env))return fail("FLOOR_ATTACHMENT_STORAGE_UNAVAILABLE",503);
  const [,id,assetId]=floorAsset,found=await eventContext(db,session,access,id,kitchen);
  if(!found||!canPlannerEdit(session,access,found.event))return fail("EVENT_NOT_FOUND",404);
  const sheet=await db.prepare("SELECT revision,status,payload FROM ops_event_sheet WHERE event_id=?").bind(id).first();
  const key=asset=>"floor-plans/"+id+"/"+asset;
  if(method==="GET"&&assetId){
   const ref=(JSON.parse(sheet?.payload||"{}").floorAttachments||[]).find(a=>a.id===assetId);
   if(!ref)return fail("FLOOR_ATTACHMENT_NOT_FOUND",404);
   const file=await env.EVENT_LOGOS.get(key(assetId));if(!file)return fail("FLOOR_ATTACHMENT_NOT_FOUND",404);
   if(u.searchParams.get("preview")==="1"){
    if(!isFloorImageName(ref.name)||file.size>5242880)return fail("FLOOR_IMAGE_PREVIEW_UNAVAILABLE",415);
    const bytes=new Uint8Array(await file.arrayBuffer()),info=floorImageInfo(bytes);
    if(!info||(/\.png$/i.test(ref.name)?info.mime!=="image/png":info.mime!=="image/jpeg"))return fail("FLOOR_IMAGE_PREVIEW_UNAVAILABLE",415);
    return new Response(bytes,{headers:{"Content-Type":info.mime,"Content-Disposition":"inline","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; sandbox"}});
   }
   return new Response(file.body,{headers:{"Content-Type":"application/octet-stream","Content-Disposition":"attachment; filename*=UTF-8''"+encodeURIComponent(ref.name).replace(/[!\x27()*]/g,c=>"%"+c.charCodeAt(0).toString(16)),"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; sandbox"}});
  }
  if(method!=="POST"||assetId)return fail("METHOD_NOT_ALLOWED",405);
  if(sheet?.status==="Final")return fail("FINAL_EVENT_LOCKED",409);
  if(Number(request.headers.get("Content-Length"))>7100000)return fail("FLOOR_ATTACHMENT_TOO_LARGE",413);
  const raw=await request.text();if(raw.length>7100000)return fail("FLOOR_ATTACHMENT_TOO_LARGE",413);
  let x;try{x=JSON.parse(raw)}catch{return fail("INVALID_FLOOR_ATTACHMENT")}
  const issue=floorAttachmentRequestError(x,found.event,sheet?.revision||0);
  if(issue)return fail(issue,issue==="FLOOR_ATTACHMENT_SCOPE_CHANGED"||issue==="FLOOR_ATTACHMENT_REVISION_CONFLICT"?409:issue==="FLOOR_ATTACHMENT_TOO_LARGE"?413:400);
  const name=x.name.trim();
  let bytes;try{bytes=Uint8Array.from(atob(x.base64),c=>c.charCodeAt(0))}catch{return fail("INVALID_FLOOR_ATTACHMENT")}
  if(!bytes.length||bytes.length>5242880)return fail("FLOOR_ATTACHMENT_TOO_LARGE",413);
  const pdf=name.toLowerCase().endsWith(".pdf")&&[37,80,68,70,45].every((v,i)=>bytes[i]===v);
  const png=name.toLowerCase().endsWith(".png")&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
  const jpg=/\.jpe?g$/i.test(name)&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
  if(!pdf&&!png&&!jpg)return fail("FLOOR_ATTACHMENT_TYPE_INVALID",415);
  const ref={id:crypto.randomUUID(),name,session:x.session,hall:x.hall,size:bytes.length};
  await env.EVENT_LOGOS.put(key(ref.id),bytes,{httpMetadata:{contentType:"application/octet-stream"},customMetadata:{eventId:id,name,session:x.session,hall:x.hall,size:String(bytes.length)}});
  return reply({ok:true,attachment:ref});
 }
 const es=path.match(/^\/api\/ops\/event-sheet\/([a-z0-9-]{1,64})$/i);
 if(es){
  const found=await eventContext(db,session,access,es[1],kitchen);if(!found)return fail("EVENT_NOT_FOUND",404);
  const prev=await db.prepare("SELECT revision,status,payload,planner_approved_at,client_approved_at,updated_at FROM ops_event_sheet WHERE event_id=?").bind(es[1]).first();
  if(method==="GET"&&u.searchParams.has("history")){
   if(!canPlannerEdit(session,access,found.event))return fail("PLANNER_REQUIRED",403);
   const rev=Number(u.searchParams.get("history"));
   if(rev){
    const version=await db.prepare("SELECT payload FROM ops_sheet_history WHERE event_id=? AND revision=?").bind(es[1],rev).first();
    if(!version)return fail("VERSION_NOT_FOUND",404);
    return reply({ok:true,data:sheetData(JSON.parse(version.payload))});
   }
   const {results}=await db.prepare("SELECT h.revision,h.status,h.updated_at,h.planner_approved_at,h.client_approved_at,COALESCE(a.username,'Portal or system') AS author FROM ops_sheet_history h LEFT JOIN auth_users a ON a.id=h.updated_by WHERE h.event_id=? ORDER BY h.revision DESC").bind(es[1]).all();
   return reply({ok:true,versions:results});
  }
  if(method==="GET"){
   const raw=prev?JSON.parse(prev.payload):{};
   let menuReview=null;
   try{menuReview=lockedSummary(raw,prev);}catch{return fail("PRO_MENU_REVIEW_REQUIRED",409);}
   if(kitchen&&!["OPM","GM","Finance","Planner"].includes(access.role)){
    const {menus=[],mealSetup={},courses=[],specialRequests="",mealInstructions=[],seating=[]}=raw;
    if(prev&&prev.status!=="Final")return fail("FINAL_EVENT_APPROVAL_REQUIRED",403);
    return reply({ok:true,event:await details(db,found.event,true),sheet:prev?{revision:prev.revision,updatedAt:prev.updated_at,status:prev.status,data:{menus,mealSetup,courses,specialRequests,mealInstructions,seating:withoutGuestNames(seating)},menuReview:menuReview?.approvalStatus==="Final"?menuReview:null}:null});
   }
   const projected=prev?.status==="Draft"&&!prev.planner_approved_at&&!prev.client_approved_at?
    alignHalls(sheetData(raw),raw,found.event):{...sheetData(raw)};
   if(found.event.approvedDrinksPackages)projected.approvedDrinksPackages=approvedPackageSummary(found.event.approvedDrinksPackages);
   if(!canPlannerEdit(session,access,found.event)){
    delete projected.floorAttachments;
    delete projected.plannerArrangeNote;delete projected.plannerArrangeRich;delete projected.plannerArrangeHidden;delete projected.arrangements;
    if(projected.eventInfo){const {venueContactName,venueContactPhone,clientContactName,clientContactPhone,clientContactEmail,...publicInfo}=projected.eventInfo;projected.eventInfo=publicInfo;}
    if(access.role==="GM"&&prev?.status==="Final")projected.seating=withoutGuestNames(projected.seating||[]);else delete projected.seating;
   }
   let source=null;
   if(canPlannerEdit(session,access,found.event)){
    source=sheetPlanningSource(found);
    source.arrangementTemplates=(await readArrangementTemplates(db)).templates;
    source.serviceCatalogue=await readSessionServiceCatalogue(db);
    source.clientPortalSettings=eventPortalSettings(found.event);
    source.canEditPortalSettings=permitted(session,"planning","edit");
    source.portalCoverAvailable=eventArtworkStorageEnabled(u.origin,env);
    if(permitted(session,"staffTiming"))source.staffing=await eventStaffingSummary(db,found,raw);else delete source.staffing;
    source.staffLogistics=found.event.approvedDrinksPackages?.staffLogistics||null;
    source.sharedTiming=projectSharedTimings(found.event,raw);
    const timingReleased=prev?await db.prepare("SELECT 1 FROM ops_event_section_release WHERE event_id=? AND state='released' LIMIT 1").bind(found.event.id).first():null;
    source.sharedTiming.planningRevision=found.planningRevision;
    source.sharedTiming.menuDraftRevision=(await draftRow(db,found.event.id))?.revision??null;
    source.timingReview=await pendingTimingAlerts(db,found.event.id);
    source.releaseHistory=await listEventReleases(db,found.event.id);
    source.amendment=await readAmendment(db,found.event.id,prev);
    if(source.amendment&&!source.amendment.stale)source.amendment.timingPreview=previewAmendmentTiming(found.event,raw,source.amendment);
    source.sharedTiming.canSave=!!prev&&prev.status==="Draft"&&prev.planner_approved_at==null&&prev.client_approved_at==null&&!raw[PIN]&&!timingReleased&&permitted(session,"planning","edit")&&permitted(session,"staffTiming","edit");
    const lookup=await loadLookupMasters(db);
    const clean=(v,max)=>String(v??"").replace(/[\x00-\x1f]/g," ").trim().slice(0,max);
    const venue=(lookup.venues||[]).find(v=>v.id===found.event.venueId);
    const iceVenue=[...(lookup.venues||[]),...(found.data.temporaryVenues||[])].find(v=>v.id===found.event.venueId);
    source.iceReview=globalThis.WeeklyPlanning.iceAvailabilityReview(found.event,iceVenue?{...iceVenue,...found.data.venueProfiles?.[iceVenue.id]}:null);
    source.venueContactName=clean(venue?.contactName,80);source.venueContactPhone=clean(venue?.contactPhone,35);
    source.clientContactName=clean(found.event.clientContactName,80);source.clientContactPhone=clean(found.event.clientContactPhone,35);
    source.supplierDirectory=eventSupplierDirectory(lookup,found.data,{includeAgencyEmail:session.role==="Admin"});
   }
   return reply({ok:true,event:await details(db,found.event,true),source,sheet:prev?{revision:prev.revision,updatedAt:prev.updated_at,status:prev.status,data:projected,plannerApproved:!!prev.planner_approved_at,clientApproved:!!prev.client_approved_at,menuReview}:null});
  }
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  if(!canPlannerEdit(session,access,found.event))return fail("ROLE_FORBIDDEN",403);
  const x=await body(request);
  if(prev?.status==="Final")return fail("FINAL_EVENT_LOCKED",409);
  if(!obj(x?.data)||!whole(x.expectedRevision,100000)||x.expectedRevision!==(prev?.revision||0)||
    JSON.stringify(x.data).length>80000)return fail("INVALID_EVENT_SHEET_OR_REVISION",409);
  // Derived package data is never stored from the browser.
  delete x.data.approvedDrinksPackages;
  if(x.sectionSave!==undefined){try{x.data=mergeSection(sheetData(JSON.parse(prev?.payload||"{}")),x.data,x.sectionSave,x.sessionSave,found.event);}catch{return fail("INVALID_SECTION_SAVE");}if(x.plannerApproved===true||x.clientApproved===true)return fail("SECTION_SAVE_CANNOT_APPROVE");}
  const allowed=["barChoices","welcomeRich","signageRich","plannerArrangeRich","specialRequestsRich","runSheetRich","seatingNotesRich","venueNotesRich","packageNotesRich","supplierNotesRich","arrangements","brideName","groomName","welcomeNote","signageNote","plannerArrangeNote","plannerArrangeHidden","mealInstructions","printWording","logoUrl","mealSetup","courses","menus","specialRequests","floorPlanRef","runSheet","hallSetup","supplierNotes","financeNotes","clientApprovalEvidence","tasting","clientMenu","eventType","itinerary","seatingPlanRef","seatingNotes","venueNotes","supplierPlan","packageNotes","staffingBriefing","staffingNotes","eventInfo","seating","floorFixtures","floorAttachments"];
  if(Object.keys(x.data).some(k=>!allowed.includes(k)))return fail("UNSUPPORTED_EVENT_SHEET_FIELDS");
  if(x.data.eventInfo!==undefined){
   const info=x.data.eventInfo;
   if(!obj(info)||Object.keys(info).some(k=>!["date","title","eventNo","venueId","venueName","hall","arrivalTime","dayName","dayPhone","venueContactName","venueContactPhone","clientContactName","clientContactPhone","clientContactEmail","sessions"].includes(k))||
    !date(info.date)||text(info.title||"",100)===null||text(info.eventNo||"",48)===null||
    text(info.venueId||"",64)===null||text(info.venueName||"",150)===null||
    text(info.hall||"",65)===null||text(info.arrivalTime||"",5)===null||
    text(info.dayName||"",80)===null||text(info.dayPhone||"",35)===null||
    text(info.venueContactName||"",80)===null||text(info.venueContactPhone||"",35)===null||
    text(info.clientContactName||"",80)===null||text(info.clientContactPhone||"",35)===null||text(info.clientContactEmail||"",240)===null||
    !Array.isArray(info.sessions)||info.sessions.length>20||
    info.sessions.some(s=>!obj(s)||Object.keys(s).some(k=>!["name","pax","children","drinksPax","hall","pack","style","courseSelection","counters","thali"].includes(k))||
     (counterServiceKind(s.style,s.courseSelection)&&s.counters!==undefined&&(!Number.isSafeInteger(s.counters)||s.counters<1||s.counters>1000))||
     (s.children!==undefined&&(!whole(s.children,100000)||s.children>s.pax))||(s.drinksPax!==undefined&&!whole(s.drinksPax,100000))||text(s.name,48)===null||!s.name||!whole(Number(s.pax),100000)||
     text(s.hall||"",65)===null||!normalizeSessionService(s)||!["Full","Table drinks","Reception","No drinks"].includes(s.pack)))
    return fail("INVALID_EVENT_INFO");
   // Discard counters from ineligible styles, including stale legacy values.
   info.sessions=info.sessions.map(s=>{const {counters,thali,...session}=s;return {...session,...normalizeSessionService(s),...(counterServiceKind(s.style,s.courseSelection)?{counters:1}:{}),...counterFields(s)};});
  }
  if(x.data.eventType!==undefined&&!["",...EVENT_TYPES].includes(x.data.eventType))return fail("INVALID_EVENT_TYPE");
  if(!validEventSheetLogistics(x.data))return fail("INVALID_EVENT_SHEET_LOGISTICS");
  const safeNote=(value,max)=>typeof value==="string"&&value.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value);
  for(const key of ["signageNote","plannerArrangeNote"])if(x.data[key]!==undefined&&!safeNote(x.data[key],4000))return fail("INVALID_EVENT_NOTE");
  for(const [key,plain,max] of [["welcomeRich","welcomeNote",1800],["signageRich","signageNote",4000],["plannerArrangeRich","plannerArrangeNote",4000],["specialRequestsRich","specialRequests",4000],["runSheetRich","runSheet",4000],["seatingNotesRich","seatingNotes",1800],["venueNotesRich","venueNotes",1800],["packageNotesRich","packageNotes",1800],["supplierNotesRich","supplierNotes",1800]])if(x.data[key]!==undefined&&(!validRichNote(x.data[key],max)||x.data[key]&&x.data[key].text!==x.data[plain]))return fail("INVALID_RICH_INSTRUCTIONS",422);
  if(x.data.barChoices!==undefined&&(!obj(x.data.barChoices)||Object.keys(x.data.barChoices).length>20||Object.entries(x.data.barChoices).some(([k,v])=>!safeNote(k,80)||!["","yes","no"].includes(v))))return fail("INVALID_BAR_APPLICABILITY",422);
  if(x.data.plannerArrangeHidden!==undefined&&typeof x.data.plannerArrangeHidden!=="boolean")return fail("INVALID_EVENT_NOTE_VISIBILITY");
  if(x.data.mealInstructions!==undefined){
   const notes=x.data.mealInstructions;
   if(!Array.isArray(notes)||notes.length>40||notes.some(n=>!obj(n)||Object.keys(n).some(k=>!["session","note","rich"].includes(k))||!safeNote(n.session,80)||!n.session.trim()||!safeNote(n.note,4000)||n.rich!==undefined&&(!validRichNote(n.rich)||n.rich&&n.rich.text!==n.note))||new Set(notes.map(n=>n.session)).size!==notes.length)return fail("INVALID_MEAL_INSTRUCTIONS");
  }
  if(Array.isArray(x.data.supplierPlan)){
   const prior=JSON.parse(prev?.payload||"{}").supplierPlan||[];
   const changed=x.data.supplierPlan.filter(row=>row.supplierId&&!prior.some(old=>old.kind===row.kind&&old.supplierId===row.supplierId));
   if(changed.length){
    const directory=eventSupplierDirectory(await loadLookupMasters(db),found.data);
    if(changed.some(row=>!directory.some(v=>v.id===row.supplierId&&v.categories.includes(row.kind))))return fail("SUPPLIER_CATEGORY_MISMATCH",409);
   }
  }
  const roomEdit=!prev?.planner_approved_at&&!prev?.client_approved_at&&!x.plannerApproved&&!x.clientApproved&&
   (x.sectionSave===undefined||["sessions","information","itinerary","setup"].includes(x.sectionSave));
  if(roomEdit){
   x.data=alignHalls(x.data,JSON.parse(prev?.payload||"{}"),found.event);
   if(JSON.stringify(x.data).length>80000)return fail("INVALID_EVENT_SHEET_OR_REVISION",409);
  }
  const layoutSource=roomEdit&&x.data.eventInfo?.sessions?x.data.eventInfo:found.event;
  if(!validateSeating(x.data.seating,layoutSource.sessions||[],layoutSource.hall??found.event.hall??""))return fail("INVALID_SEATING_REQUIREMENTS");
  if(!validateFloorFixtures(x.data.floorFixtures,layoutSource.sessions||[],layoutSource.hall??found.event.hall??""))return fail("INVALID_FLOOR_FIXTURES");
  if(prev&&JSON.parse(prev.payload||"{}").floorFixtures?.length&&x.data.floorFixtures===undefined)return fail("FLOOR_FIXTURES_MISSING");
  if(prev&&JSON.parse(prev.payload||"{}").seating?.length&&x.data.seating===undefined)return fail("SEATING_DATA_MISSING");
  const priorAttachments=JSON.parse(prev?.payload||"{}").floorAttachments||[];
  if(x.data.floorAttachments===undefined&&priorAttachments.length)x.data.floorAttachments=priorAttachments;
  if(x.data.floorAttachments!==undefined){
   const list=x.data.floorAttachments;
   if(!Array.isArray(list)||list.length>20||new Set(list.map(a=>a?.id)).size!==list.length)return fail("INVALID_FLOOR_ATTACHMENTS");
   for(const a of list){
    if(!obj(a)||Object.keys(a).some(k=>!["id","name","session","hall","size","calibration"].includes(k))||typeof a.id!=="string"||! /^[a-f0-9-]{36}$/i.test(a.id)||text(a.name,150)===null||!whole(a.size,5242880)||!floorAttachmentScopes(found.event).some(([session,hall])=>session===a.session&&hall===a.hall))return fail("INVALID_FLOOR_ATTACHMENTS");
    if(a.calibration!==undefined&&(!isFloorImageName(a.name)||!floorMeasurements(a.calibration)))return fail("INVALID_FLOOR_CALIBRATION",422);
    if(priorAttachments.some(b=>JSON.stringify(a)===JSON.stringify(b)))continue;
    if(!eventArtworkStorageEnabled(u.origin,env))return fail("FLOOR_ATTACHMENT_STORAGE_UNAVAILABLE",503);
    const file=await env.EVENT_LOGOS.head("floor-plans/"+es[1]+"/"+a.id),m=file?.customMetadata;
    if(!m||m.eventId!==es[1]||m.name!==a.name||m.session!==a.session||m.hall!==a.hall||Number(m.size)!==a.size)return fail("INVALID_FLOOR_ATTACHMENT_REFERENCE");
   }
  }
  const t=x.data.tasting,c=x.data.clientMenu;
  const limited=(v,max)=>v===undefined||typeof v==="string"&&v.length<=max;
  if(t!==undefined&&(!obj(t)||Object.keys(t).some(k=>!["status","date","time","venue","clientNotes","followupDate","followupNote","finalisedDate"].includes(k))||
    !["Not booked","Requested","Booked","Completed","Follow-up","Finalised"].includes(t.status)||
    !limited(t.date,10)||!limited(t.time,5)||!limited(t.venue,180)||!limited(t.clientNotes,2000)||!limited(t.followupDate,10)||!limited(t.followupNote,1200)||!limited(t.finalisedDate,10)))return fail("INVALID_TASTING_DETAILS");
  if(c!==undefined&&(!obj(c)||Object.keys(c).some(k=>!["status","reference","notes","sourceId"].includes(k))||
    !["Awaiting selection","Received - review","Planner verified","Finalised"].includes(c.status)||
    !limited(c.reference,300)||!limited(c.notes,1500)||!limited(c.sourceId,100)))return fail("INVALID_CLIENT_MENU_REFERENCE");
  const previousRaw=JSON.parse(prev?.payload||"{}");
  if(x.data.arrangements===undefined&&previousRaw.arrangements!==undefined)x.data.arrangements=previousRaw.arrangements;
  if(x.data.arrangements!==undefined){const arrangements=validateArrangements(x.data.arrangements);if(!arrangements)return fail("INVALID_EVENT_ARRANGEMENTS",422);x.data.arrangements=arrangements;}
  const previousData=sheetData(previousRaw);
  if((x.plannerApproved===true||x.clientApproved===true)&&(JSON.stringify(previousData.seating||[])!==JSON.stringify(x.data.seating||[])||JSON.stringify(previousData.floorFixtures||[])!==JSON.stringify(x.data.floorFixtures||[])||JSON.stringify(previousData.floorAttachments||[])!==JSON.stringify(x.data.floorAttachments||[])))return fail("SAVE_SEATING_BEFORE_APPROVAL",409);
  const materialData=data=>{const {clientApprovalEvidence,...material}=data;return JSON.stringify(material);};
  const revised=materialData(previousData)!==materialData(x.data);
  const approving=x.plannerApproved===true||x.clientApproved===true;
  if(approving){const pendingDrinks=await db.prepare("SELECT 1 FROM ops_drinks_package_requests WHERE event_id=? AND json_extract(payload,'$.classificationPending')=1").bind(es[1]).first();if(pendingDrinks)return fail("DRINKS_CLASSIFICATION_REQUIRED",409);
   // Approving either side locks the draft and would strand the Planner's quote.
   if(await db.prepare(provisionalDrinksSQL).bind(es[1]).first())return fail("DRINKS_APPROVAL_REQUIRED",409);
   const serviceIssues=sessionServiceIssues(x.data.eventInfo?.sessions||found.event.sessions,await readSessionServiceCatalogue(db));if(serviceIssues.length)return fail("MEAL_SERVICE_REQUIRED: "+serviceIssues.join(" · "),409);const issues=operationalTimingIssues(found.event,x.data);if(issues.length)return fail("OPERATIONAL_TIMINGS_REQUIRED: "+issues.join(" · "),409);}
  if(x.sectionSave!==undefined&&prev&&!revised)return reply({ok:true,revision:prev.revision,status:prev.status});
  let portalReceipt=null;
  if(x.portalReceiptId!==undefined){
   if(x.clientApproved!==true||x.plannerApproved!==true||revised||!prev||!clientCollaborationEnabled(u.origin,env))return fail("CLIENT_PORTAL_ACCEPTANCE_STALE",409);
   try{portalReceipt=await verifyPortalAcceptance(db,es[1],x.portalReceiptId,prev.revision,x.expectedMenuRevision,found.event);}
   catch{return fail("CLIENT_PORTAL_ACCEPTANCE_STALE",409);}
   x.data.clientApprovalEvidence=portalReceipt.evidence;
  }
  const clientEvidence=text(x.data.clientApprovalEvidence||"",500);
  const acceptance=validateClientAcceptance({approved:x.clientApproved===true,previous:prev,revised,evidence:clientEvidence,canEdit:canPlannerEdit(session,access,found.event)});
  if(acceptance)return fail(acceptance.error,acceptance.status);
  if(x.clientApproved===true)x.data.clientApprovalEvidence=clientEvidence;
  if(previousRaw[PIN]&&x.clientApproved!==true&&(x.data.clientApprovalEvidence||"")!==(previousData.clientApprovalEvidence||"")&&!revised)return fail("CLIENT_APPROVAL_EVIDENCE_REQUIRED",403);
  let pin=previousRaw[PIN]&&!revised?previousRaw[PIN]:null,guard={sql:"",args:[]},newPin=false;
  if(approving){
   try{
    const row=await draftRow(db,es[1]);
    if(row&&(revised||!prev))return fail("SAVE_EVENT_SHEET_BEFORE_MENU_APPROVAL",409);
    const resolved=resolveApproval({eventId:es[1],row,previous:prev,revision:prev?.revision||0,expectedMenuRevision:x.expectedMenuRevision,existingPin:pin});
    newPin=!!resolved.pin&&resolved.pin!==pin;pin=resolved.pin;guard=resolved.guard;
   }catch(e){if(e.message==="PRO_MENU_REVIEW_REQUIRED"||/^(Invalid|Missing|Unsupported|Only an unapproved)/.test(String(e.message)))return fail("PRO_MENU_REVIEW_REQUIRED",409);throw e;}
  }
  if(portalReceipt)guard={sql:guard.sql+portalReceipt.guard.sql,args:[...guard.args,...portalReceipt.guard.args]};
  // Check before INSERT as well as on conflict, including a first-time approval.
  const drinksGuard=approving?drinksApprovalWhere:"";
  // Material edits reset the two approvals. First-time Pro pinning never inherits
  // an old legacy approval, even if the Event Sheet was previously reviewed.
  const plannerApproved=x.plannerApproved===true||(!revised&&!newPin&&!!prev?.planner_approved_at);
  const clientApproved=x.clientApproved===true||(!revised&&!newPin&&!!prev?.client_approved_at);
  const status=clientApproved&&plannerApproved?"Final":plannerApproved?"Planner Reviewed":"Draft";
  const payload=pin?{...x.data,menus:canonicalMenus(pin),[PIN]:pin}:{...x.data};
  // Snapshot is server-generated; the 80 KB client-input limit still applies.
  if(JSON.stringify(payload).length>1150000||JSON.stringify(sheetData(payload)).length>80000)return fail("PRO_MENU_SNAPSHOT_TOO_LARGE",413);
  const rev=(prev?.revision||0)+1;
  let timingSync=null;
  if((x.sectionSave==="itinerary"||x.sectionSave===undefined&&JSON.stringify(previousData.itinerary||[])!==JSON.stringify(x.data.itinerary||[]))&&revised&&!approving&&status==="Draft"){
   try{const prepare=x.sectionSave==="itinerary"?prepareItineraryMenuSync:prepareWholeSheetItinerarySync;timingSync=prepare({eventId:es[1],previous:prev,raw:previousRaw,next:x.data,row:await draftRow(db,es[1]),expectedMenuRevision:x.expectedMenuRevision});}
   catch(e){if(e.message==="MENU_DRAFT_TOO_LARGE")return fail(e.message,413);if(e.message==="SAVE_ITINERARY_BEFORE_OTHER_CHANGES")return fail(e.message,409);return fail("MENU_DRAFT_REVISION_CONFLICT",409);}
   if(timingSync)guard={sql:guard.sql+timingSync.guard.sql,args:[...guard.args,...timingSync.guard.args]};
  }
  // A Final handover must be built from exactly the Planning snapshot being approved.
  if(status==="Final"){guard={sql:guard.sql+" AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?)",args:[...guard.args,found.planningRevision]};}
  const write=db.prepare("INSERT INTO ops_event_sheet(event_id,revision,status,payload,planner_approved_at,client_approved_at,updated_by) SELECT ?,?,?,?,?,?,?"+drinksGuard+" "+
    "ON CONFLICT(event_id) DO UPDATE SET revision=excluded.revision,status=excluded.status,payload=excluded.payload,planner_approved_at=excluded.planner_approved_at,client_approved_at=excluded.client_approved_at,updated_by=excluded.updated_by,updated_at=unixepoch() WHERE ops_event_sheet.revision=?"+guard.sql)
   .bind(es[1],rev,status,JSON.stringify(payload),plannerApproved?Math.floor(Date.now()/1000):null,clientApproved?Math.floor(Date.now()/1000):null,session.id,...(approving?[es[1],es[1]]:[]),x.expectedRevision,...guard.args);
  let result,handover=null;
  if(status==="Final"){
   const prepared=await finalDepartmentStatements(db,{event:found.event,sheet:{event_id:es[1],revision:rev,status,payload:JSON.stringify(payload),planner_approved_at:1,client_approved_at:1},planningRevision:found.planningRevision,actor:session.id});
   [result]=await db.batch([write,...prepared.statements]);handover=prepared.summary;
  }else if(revised&&prev){
   const rows=await readSectionRows(db,[es[1]]),old=await sectionModels(found.event,prev,rows.drafts.get(es[1]),[]),next=await sectionModels(found.event,{...prev,revision:rev,status,payload:JSON.stringify(payload),planner_approved_at:plannerApproved?1:null,client_approved_at:clientApproved?1:null},timingSync?.row||rows.drafts.get(es[1]),[]);
   const flatten=xs=>xs.flatMap(m=>m.units.length?m.units.map(u=>({id:u.key,hash:u.hash})):[m]);
   const nextKeys=flatten(next);const changed=flatten(old).filter(m=>nextKeys.find(n=>n.id===m.id)?.hash!==m.hash).map(m=>m.id);
   const guards=changed.map(section=>db.prepare("UPDATE ops_event_section_release SET state='review',updated_at=unixepoch() WHERE event_id=? AND section_id=? AND EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=? AND revision=? AND payload=?)").bind(es[1],section,es[1],rev,JSON.stringify(payload)));
   const timingWrites=timingSync?[itineraryMenuWrite(db,es[1],timingSync,rev,JSON.stringify(payload))]:[];
   [result]=await db.batch([write,...timingWrites,...guards]);
  }else result=await write.run();
  if(!result.meta?.changes)return fail("REVISION_CONFLICT",409);
  await audit(db,es[1],"event-sheet",es[1],"revision",session.id,{revision:rev,status,...(x.clientApproved===true?{clientAcceptanceVerified:true,acceptedMaterialRevision:prev.revision,...(portalReceipt?{portalReceiptId:x.portalReceiptId}:{})}:{}),...(pin?{proMenuRevision:pin.revision,proMenuSourceRevision:pin.sourceRevision}:{})});
  if(handover){
   // Approval is already durably committed. Email errors must never undo or disguise it.
   try{
    const settings=await readHandoverSettings(db);
    if(settings.automaticDepartments.length){
     const latest=await eventContext(db,session,access,es[1],false),maps=await readSectionRows(db,[es[1]]),sheet=maps.sheets.get(es[1]);
     if(latest&&latest.planningRevision===found.planningRevision&&sheet?.revision===rev&&sheet.status==="Final"){
      const progress=await progressForEvent(latest.event,sheet,maps.drafts.get(es[1]),maps.releases,departmentScope(session,access,kitchen,permitted),false);
      const [current]=await attachHandoverNotices(db,[progress]);
      handover.email=await automaticHandoverEmails(env,{eventId:es[1],sheet,planningRevision:latest.planningRevision,settings,releaseRows:maps.releases,progress:current,actor:session.id,origin:u.origin});
     }else handover.email={review:settings.automaticDepartments.length,reason:"HANDOVER_CHANGED_REVIEW_REQUIRED"};
    }
   }catch{handover.email={reason:"HANDOVER_EMAIL_REVIEW_REQUIRED"};}
  }
  return reply({ok:true,revision:rev,status,...(handover?{handover}:{})});
 }
 const venuePath=path.match(/^\/api\/ops\/venue-prep\/([a-z0-9-]{1,64})$/i);
 if(venuePath){
  if(kitchen&&!access.role)return fail("ROLE_FORBIDDEN",403);
  const found=await eventContext(db,session,access,venuePath[1],kitchen);if(!found)return fail("EVENT_NOT_FOUND",404);
  const prev=await db.prepare("SELECT * FROM ops_venue_miseenplace WHERE event_id=?").bind(venuePath[1]).first();
  if(!["GET","POST"].includes(method))return fail("METHOD_NOT_ALLOWED",405);
  if(method==="POST"&&!canPlannerEdit(session,access,found.event))return fail("ROLE_FORBIDDEN",403);
  const rec=await state(db),masters=await loadLookupMasters(db);
  const base=[...(masters.venues||[]),...(rec.data.temporaryVenues||[])].find(v=>v.id===found.event.venueId)||{};
   const venue={...base,...(rec.data.venueProfiles?.[found.event.venueId]||{})};
   const smartRoutingRules=(await db.prepare("SELECT product_sku,venue_id,hire_type,source,priority FROM ops_routing_rules WHERE enabled=1 ORDER BY priority DESC").all()).results||[];
   const eventSheet=await db.prepare("SELECT * FROM ops_event_sheet WHERE event_id=?").bind(found.event.id).first();
   const floorBasis=eventSheet?floorSessionBasis(found.event,JSON.parse(eventSheet.payload||"{}")):null;
   const proposed=proposeVenueMiseenplace({...found.event,smartRoutingRules,cclgInputs:{...found.event.cclgInputs,...(floorBasis?{floorBasis}:{})}},venue,rec.data.cclgRules||{});
   const basis=await sha256Hex(JSON.stringify([found.event.date,found.event.title,found.event.venueId,venue.name,venue.hire||venue.hireType,found.event.sessions,proposed]));
   const payload=prev?JSON.parse(prev.payload):null;
   const canIssue=!!(prev&&prev.status==="Reviewed"&&payload?.basis===basis&&eventSheet?.status==="Final"&&eventSheet.planner_approved_at&&eventSheet.client_approved_at&&payload?.eventRevision===eventSheet.revision&&(venue.hire||venue.hireType)==="Full Hire");
   const context={eventId:found.event.id,event:{...found.event,venue:venue.name},prev,payload,eventSheet,planningRevision:rec.revision,canIssue,actor:session.id,origin:u.origin};
   if(method==="GET"){
   const format=new URL(request.url).searchParams.get("format");
   if(format==="docx"){
    if(!prev||String(prev.revision)!==new URL(request.url).searchParams.get("revision"))return fail("REVISION_CONFLICT",409);
    if(!canPlannerEdit(session,access,found.event))return fail("ROLE_FORBIDDEN",403);
    const data=JSON.parse(prev.payload);
    return new Response(venuePrepDocx({...found.event,venue:venue.name},prev.revision,data.lines||[]),{headers:{"Content-Type":"application/vnd.openxmlformats-officedocument.wordprocessingml.document","Content-Disposition":'attachment; filename="Venue-Mis-en-place-DRAFT-r'+prev.revision+'.docx"',"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
   }
   return reply({ok:true,event:await details(db,found.event,true),canIssue,canEdit:canPlannerEdit(session,access,found.event),fullHire:(venue.hire||venue.hireType)==="Full Hire",
    calculated:proposed,sheet:prev?{revision:prev.revision,data:JSON.parse(prev.payload),status:prev.status,recipient:prev.recipient_email,sentAt:prev.sent_at}:null,
    canSend:false});
  }
  if(method!=="POST"||!canPlannerEdit(session,access,found.event))return fail("ROLE_FORBIDDEN",403);
  const x=await body(request);
  if(x?.action==="preview-mail"||x?.action==="send-mail"){
   if(!canIssue||!cleanVenueRecipient(prev?.recipient_email)||x.expectedRevision!==prev?.revision)return fail("VENUE_PREP_REVIEW_REQUIRED",409);
   const result=x.action==="send-mail"?await submitVenuePrepMail(env,context,x):await reviewVenuePrepMail(env,context);
   return reply(result,result.ok?200:result.status||422);
  }
  if(!whole(x?.expectedRevision,100000)||x.expectedRevision!==(prev?.revision||0)||!Array.isArray(x.lines)||x.lines.length>600||
     !x.lines.every(l=>text(l.item,180)&&whole(l.quantity,1000000)&&text(l.hall||"",100)!==null&&text(l.note||"",500)!==null)||
     !["Draft","Reviewed"].includes(x.status)||text(x.recipient||"",180)===null)return fail("INVALID_VENUE_PREP");
  let cleaned;try{cleaned=cleanVenuePrepLines(x.lines);}catch{return fail("INVALID_VENUE_PREP");}
  const rev=(prev?.revision||0)+1;
  const result=await db.prepare("INSERT INTO ops_venue_miseenplace(event_id,revision,payload,status,recipient_email,updated_by) VALUES(?,?,?,?,?,?) "+
   "ON CONFLICT(event_id) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,status=excluded.status,recipient_email=excluded.recipient_email,updated_by=excluded.updated_by,updated_at=unixepoch() WHERE ops_venue_miseenplace.revision=?")
   .bind(venuePath[1],rev,JSON.stringify({lines:cleaned,basis,eventRevision:eventSheet?.revision||0}),x.status,x.recipient||"",session.id,x.expectedRevision).run();
  if(!result.meta?.changes)return fail("REVISION_CONFLICT",409);
  await audit(db,venuePath[1],"venue-prep",venuePath[1],"revision",session.id,{revision:rev,status:x.status});
  return reply({ok:true,revision:rev,status:x.status,sendEnabled:false});
 }
 // Use the same ordered commercial snapshot for preview and guarded release.
 // Client status and billing changes do not alter the amount being handed over.
 const extraSnapshotSQL="SELECT COALESCE(json_group_array(json(CASE WHEN operational_key=\'\' THEN json_array(id,category,description,quantity,units,unit_cost_pence,unit_sale_pence,vat_basis_points) ELSE json_array(id,category,description,quantity,units,unit_cost_pence,unit_sale_pence,vat_basis_points,operational_key,operational_target) END)), \'[]\') FROM (SELECT * FROM ops_finance_extras WHERE event_id=? ORDER BY id)";
 if(path==="/api/ops/finance/extras-release"&&method==="POST"){
  const x=await body(request),id=x?.eventId,found=await eventContext(db,session,access,id,kitchen);
  if(!found||!canPlannerEdit(session,access,found.event))return fail("ROLE_FORBIDDEN",403);
  if(x.confirm!==true||typeof x.expectedFingerprint!=="string"||x.expectedFingerprint.length>1000000||x.expectedFingerprint==="[]")return fail("EXTRA_RELEASE_REVIEW_REQUIRED");
  const beerIds=(await readBeerKegs(db)).filter(k=>k.id).map(k=>"product:"+k.id);
  if(beerIds.length){
   const count=await db.prepare("SELECT coalesce(sum(quantity),0) AS qty FROM ops_finance_extras WHERE event_id=? AND client_status<>'Rejected' AND operational_key IN (SELECT value FROM json_each(?))").bind(id,JSON.stringify(beerIds)).first();
   if(count.qty>0&&count.qty<3)return fail("BEER_KEG_MINIMUM_THREE",422);
  }
  const result=await db.prepare("INSERT INTO r22_extra_charge_releases(event_id,fingerprint,released_by) SELECT ?,?,? WHERE ("+extraSnapshotSQL+")=? AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) ON CONFLICT(event_id) DO UPDATE SET fingerprint=excluded.fingerprint,released_by=excluded.released_by,released_at=unixepoch()").bind(id,x.expectedFingerprint,session.id,id,x.expectedFingerprint,found.planningRevision).run();
  if(!result.meta?.changes)return fail("REVISION_CONFLICT",409);
  return reply({ok:true,status:"Released to Finance"});
 }
 if(path==="/api/ops/finance/beer-keg-proposal"&&["GET","POST"].includes(method)){
  const x=method==="POST"?await body(request):null,id=method==="GET"?u.searchParams.get("eventId"):x?.eventId;
  const found=await eventContext(db,session,access,id,kitchen);
  if(!found||!canPlannerEdit(session,access,found.event))return fail("ROLE_FORBIDDEN",403);
  const cases=(await db.prepare("SELECT id,rev,data FROM sales_cases WHERE event_id=? AND stage='Confirmed' LIMIT 2").bind(id).all()).results||[];
  if(cases.length!==1)return method==="GET"?reply({ok:true,items:[]}):fail("PROPOSAL_LINK_REVIEW_REQUIRED",409);
  const proposal=cases[0],doc=JSON.parse(proposal.data);
  if((doc.planningIds||[]).length>1)return method==="GET"?reply({ok:true,items:[]}):fail("MULTI_EVENT_PROPOSAL_REVIEW_REQUIRED",409);
  const kegs=await readBeerKegs(db);
  const existing=(await db.prepare("SELECT operational_key FROM ops_finance_extras WHERE event_id=? AND client_status<>'Rejected'").bind(id).all()).results||[];
  const requested=new Set((doc.requests||[]).flatMap(r=>r.choices||[]));
  const items=(doc.lines||[]).flatMap((l,index)=>{
   const keg=kegs.find(k=>k.sku===l.beerKegSku&&k.status==="Ready"),key=keg&&"product:"+keg.id;
   if(!keg||!l.extra||!requested.has(l.title)||existing.some(e=>e.operational_key===key)||
      ![0,500,2000].includes(l.beerKegVat)||l.price!==Math.round(keg.salePence*(10000+l.beerKegVat)/10000))return [];
   return [{index,name:keg.name,sku:keg.sku,key,quantity:l.qty,costPence:keg.costPence,salePence:keg.salePence,vat:l.beerKegVat}];
  });
  if(method==="GET")return reply({ok:true,items,proposalRevision:proposal.rev});
  if(x.confirm!==true||x.proposalRevision!==proposal.rev||!Number.isSafeInteger(x.index))return fail("PROPOSAL_LINK_REVIEW_REQUIRED",409);
  const item=items.find(i=>i.index===x.index);
  if(!item)return fail("BEER_KEG_ALREADY_LINKED_OR_CHANGED",409);
  const rid=crypto.randomUUID();
  const result=await db.prepare("INSERT INTO ops_finance_extras(id,event_id,category,description,quantity,units,unit_cost_pence,unit_sale_pence,vat_basis_points,note,created_by,updated_by,operational_key,operational_target) SELECT ?,?,'Drinks',?,?,1,?,?,?,?,?,?,?,'Drinks' WHERE EXISTS(SELECT 1 FROM sales_cases WHERE id=? AND rev=? AND event_id=? AND stage='Confirmed') AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND NOT EXISTS(SELECT 1 FROM ops_finance_extras WHERE event_id=? AND operational_key=? AND client_status<>'Rejected')")
   .bind(rid,id,item.name,item.quantity,item.costPence,item.salePence,item.vat,"Requested proposal add-on · "+proposal.id+" · SKU "+item.sku+" · Review client agreement before billing.",session.id,session.id,item.key,proposal.id,proposal.rev,id,found.planningRevision,id,item.key).run();
  if(!result.meta?.changes)return fail("BEER_KEG_ALREADY_LINKED_OR_CHANGED",409);
  await audit(db,id,"finance-extra",rid,"proposal-beer-draft",session.id,{proposalId:proposal.id,sku:item.sku});
  return reply({ok:true,id:rid,status:"Draft"},201);
 }
 if(path==="/api/ops/finance/extras"&&["GET","POST"].includes(method)){
  const id=method==="GET"?u.searchParams.get("eventId"):(await request.clone().json().catch(()=>({}))).eventId;
  const found=await eventContext(db,session,access,id,kitchen);
  if(!found||!(isFinance(access)||canPlannerEdit(session,access,found.event)))return fail("EVENT_NOT_FOUND",404);
  if(method==="GET"){
   const rows=await db.prepare("SELECT e.*,(EXISTS(SELECT 1 FROM ops_drinks_commercial_finance_link l WHERE l.extra_id=e.id) OR EXISTS(SELECT 1 FROM ops_mixer_upgrade_draft m WHERE m.finance_extra_id=e.id)) AS drinks_managed FROM ops_finance_extras e WHERE event_id=? ORDER BY created_at DESC,id").bind(id).all();
   const list=rows.results||[],managedIceId=await iceChargeId(id),fingerprint=JSON.stringify([...list].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0).map(e=>[e.id,e.category,e.description,e.quantity,e.units,e.unit_cost_pence,e.unit_sale_pence,e.vat_basis_points,...(e.operational_key?[e.operational_key,e.operational_target]:[])]));
   const saved=await db.prepare("SELECT fingerprint,released_at FROM r22_extra_charge_releases WHERE event_id=?").bind(id).first();
   const release={fingerprint,status:saved?saved.fingerprint===fingerprint?"Released to Finance":"Needs review":list.length?"Draft / not released":"No extras",releasedAt:saved?.released_at||null,canRelease:canPlannerEdit(session,access,found.event)&&list.length>0};
   return reply({ok:true,extras:list.map(x=>({...x,iceChargeManaged:x.id===managedIceId,guestApplication:(found.event.appliedGuestExtras||[]).find(a=>a.extraId===x.id)||null,drinksApplication:(found.event.appliedDrinksExtras||[]).find(a=>a.extraId===x.id)||null})),release,catalog:canPlannerEdit(session,access,found.event)?await financeExtraCatalog(db):[],operationalDemand:projectExtraDemand(list),customCategories:customExtraCategories});
  }
  if(!canPlannerEdit(session,access,found.event))return fail("ROLE_FORBIDDEN",403);
  const x=await body(request),extra=cleanExtra(x);if(!extra)return fail("INVALID_ADDITION");
  let link;try{link=resolveExtraLink(x.operationalKey,x.operationalKey?await financeExtraCatalog(db):[]);}catch(error){return fail(error.message);}
  if(link?.key?.startsWith("product:")){
   const keg=(await readBeerKegs(db)).find(k=>k.id===link.key.slice(8));
   if(keg&&(keg.status!=="Ready"||extra.category!=="Drinks"||extra.units!==1||extra.unitCostPence!==keg.costPence||extra.unitSalePence!==keg.salePence))
    return fail("CHECK_BEER_KEG_PRODUCT_AND_PRICES",422);
  }
  const managedIceId=await iceChargeId(id);
  if(x.iceCharge===true){
   try{validateIceCharge(extra);if(link)throw Error("ICE_CHARGE_MUST_BE_FINANCE_ONLY");}catch(e){return fail(e.message,422);}
   const result=await db.prepare("INSERT OR IGNORE INTO ops_finance_extras(id,event_id,category,description,quantity,units,unit_cost_pence,unit_sale_pence,vat_basis_points,note,created_by,updated_by,operational_key,operational_target) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,'','' WHERE EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND NOT EXISTS(SELECT 1 FROM ops_finance_extras WHERE event_id=? AND category='Ice' AND client_status<>'Rejected')").bind(managedIceId,id,extra.category,extra.description,extra.quantity,extra.units,extra.unitCostPence,extra.unitSalePence,extra.vatBasisPoints,extra.note,session.id,session.id,found.planningRevision,id).run();
   if(!result.meta?.changes)return fail("ICE_CHARGE_EXISTS_OR_EVENT_CHANGED",409);
   await audit(db,id,"finance-extra",managedIceId,"ice-charge-created",session.id,{category:"Ice"});
   return reply({ok:true,id:managedIceId,status:"Draft"},201);
  }
  const rid=crypto.randomUUID();
  const insert=await db.prepare("INSERT INTO ops_finance_extras(id,event_id,category,description,quantity,units,unit_cost_pence,unit_sale_pence,vat_basis_points,note,created_by,updated_by,operational_key,operational_target) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE ?<>'Ice' OR NOT EXISTS(SELECT 1 FROM ops_finance_extras WHERE id=? AND event_id=? AND client_status<>'Rejected')")
   .bind(rid,id,extra.category,extra.description,extra.quantity,extra.units,extra.unitCostPence,extra.unitSalePence,extra.vatBasisPoints,extra.note,session.id,session.id,link?.key||"",link?.target||"",extra.category,managedIceId,id).run();
  if(!insert.meta?.changes)return fail("ICE_CHARGE_EXISTS",409);
  await audit(db,id,"finance-extra",rid,"created",session.id,{category:extra.category,description:extra.description});
  return reply({ok:true,id:rid,status:"Draft"},201);
 }
 const guestApply=path.match(/^\/api\/ops\/finance\/extras\/([a-f0-9-]{36})\/apply-guests$/i);
 if(guestApply&&method==="POST"){
  const extra=await db.prepare("SELECT * FROM ops_finance_extras WHERE id=?").bind(guestApply[1]).first();
  if(!extra)return fail("ADDITION_NOT_FOUND",404);
  const found=await eventContext(db,session,access,extra.event_id,kitchen);
  if(!found||!canPlannerEdit(session,access,found.event)||!permitted(session,"planning","edit"))return fail("ROLE_FORBIDDEN",403);
  const x=await body(request);
  if(!x||x.confirm!==true||x.expectedExtraRevision!==extra.revision||x.expectedPlanningRevision!==found.planningRevision)return fail("REVISION_CONFLICT",409);
  const prior=await db.prepare("SELECT revision,status,payload,planner_approved_at,client_approved_at FROM ops_event_sheet WHERE event_id=?").bind(extra.event_id).first();
  if(!prior||prior.status!=="Draft"||prior.planner_approved_at!=null||prior.client_approved_at!=null)return fail("REOPEN_EVENT_SHEET_FIRST",409);
  if(x.expectedSheetRevision!==prior.revision)return fail("REVISION_CONFLICT",409);
  const raw=JSON.parse(prior.payload);
  if(raw[PIN])return fail("REOPEN_EVENT_SHEET_FIRST",409);
  let plan;try{plan=guestExtraPlan(found.event,extra,x.sessions,raw);}catch(error){return fail(error.message,409);}
  const data={...found.data,events:found.data.events.map(e=>e.id===extra.event_id?plan.event:e)},payload=JSON.stringify(data),sheetPayload=JSON.stringify(plan.sheet),sheetRev=prior.revision+1,planningRev=found.planningRevision+1;
  if(sheetPayload.length>80000)return fail("EVENT_SHEET_TOO_LARGE",413);
  // Both revisions and the accepted extra must still match when this transaction begins.
  // Conditional dependent statements never run after a failed planning compare-and-swap.
  const write=db.prepare("UPDATE weekly_planning_state SET payload=?,revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE singleton=1 AND revision=? AND EXISTS(SELECT 1 FROM ops_finance_extras WHERE id=? AND event_id=? AND revision=? AND client_status='Accepted' AND category='Guests' AND units=1) AND EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=? AND revision=? AND status='Draft' AND planner_approved_at IS NULL AND client_approved_at IS NULL AND payload=?)")
   .bind(payload,session.id,found.planningRevision,extra.id,extra.event_id,extra.revision,extra.event_id,prior.revision,prior.payload);
  const sheetWrite=db.prepare("UPDATE ops_event_sheet SET payload=?,revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE event_id=? AND revision=? AND changes()=1")
   .bind(sheetPayload,session.id,extra.event_id,prior.revision);
  const guard=" AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=? AND payload=?) AND EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=? AND revision=? AND payload=?)";
  const guardArgs=[planningRev,payload,extra.event_id,sheetRev,sheetPayload];
  const review=db.prepare("UPDATE ops_event_section_release SET state='review',updated_at=unixepoch() WHERE event_id=? AND state='released'"+guard).bind(extra.event_id,...guardArgs);
  const auditWrite=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE 1=1"+guard)
   .bind(crypto.randomUUID(),extra.event_id,"finance-extra",extra.id,"guest-allocation-applied",JSON.stringify(plan.application),session.id,...guardArgs);
  const result=await db.batch([write,sheetWrite,review,auditWrite]);
  if(!result[0]?.meta?.changes||!result[1]?.meta?.changes)return fail("REVISION_CONFLICT",409);
  return reply({ok:true,application:plan.application,planningRevision:planningRev,sheetRevision:sheetRev,ordersNeedReview:true});
 }
 const extraPath=path.match(/^\/api\/ops\/finance\/extras\/([a-f0-9-]{36})$/i);
 if(extraPath&&method==="PATCH"){
  const old=await db.prepare("SELECT * FROM ops_finance_extras WHERE id=?").bind(extraPath[1]).first();
  if(!old)return fail("ADDITION_NOT_FOUND",404);
  const found=await eventContext(db,session,access,old.event_id,kitchen);
  if(!found||!canPlannerEdit(session,access,found.event)&&!isFinance(access))return fail("ROLE_FORBIDDEN",403);
  if(await db.prepare("SELECT 1 FROM ops_drinks_commercial_finance_link WHERE extra_id=? UNION ALL SELECT 1 FROM ops_mixer_upgrade_draft WHERE finance_extra_id=?").bind(old.id,old.id).first())return fail("DRINKS_MANAGED_EXTRA",409);
  const x=await body(request);
  if(!whole(x?.expectedRevision,100000)||x.expectedRevision!==old.revision)return fail("REVISION_CONFLICT",409);
  const managedIceId=await iceChargeId(old.event_id),managedIce=old.id===managedIceId;
  if(x.plannerIceConfirmation===true){
   if(!managedIce)return fail("ICE_CHARGE_REVIEW_REQUIRED",409);
   let evidence;try{evidence=validatePlannerIceConfirmation(old,{authorised:canPlannerEdit(session,access,found.event),confirmed:x.confirm,evidence:x.evidence});}catch(e){return fail(e.message,e.message==="ROLE_FORBIDDEN"?403:409);}
   const res=await db.prepare("UPDATE ops_finance_extras SET client_status='Accepted',note=note||?,revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE id=? AND revision=? AND billing_status='Unbilled' AND client_status IN ('Draft','Sent') AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?)").bind("\nPlanner-authorised client agreement: "+evidence,session.id,old.id,old.revision,found.planningRevision).run();
   if(!res.meta?.changes)return fail("REVISION_CONFLICT",409);
   await audit(db,old.event_id,"finance-extra",old.id,"ice-charge-confirmed",session.id,{revision:old.revision+1});
   return reply({ok:true,revision:old.revision+1});
  }
  const changingValues=x.values!==undefined;
  if(managedIce&&!changingValues)return fail("USE_PLANNER_ICE_CONFIRMATION_OR_FINANCE_AMENDMENT",409);
  if(changingValues){
   if(!canPlannerEdit(session,access,found.event)||old.client_status==="Accepted"||old.billing_status!=="Unbilled")return fail("APPROVED_EXTRA_LOCKED",409);
   const v=cleanExtra(x.values);if(!v)return fail("INVALID_ADDITION");
   const priorKeg=old.operational_key?.startsWith("product:")?(await readBeerKegs(db)).find(k=>k.id===old.operational_key.slice(8)):null;
   if(priorKeg&&(priorKeg.status!=="Ready"||v.category!=="Drinks"||v.units!==1||v.unitCostPence!==priorKeg.costPence||v.unitSalePence!==priorKeg.salePence||Object.hasOwn(x.values,"operationalKey")&&x.values.operationalKey!==old.operational_key))
    return fail("CHECK_BEER_KEG_PRODUCT_AND_PRICES",422);
   if(managedIce){try{validateIceCharge(v);if(x.values.operationalKey)throw Error("ICE_CHARGE_MUST_BE_FINANCE_ONLY");}catch(e){return fail(e.message,422);}}
   let link={key:old.operational_key,target:old.operational_target};if(Object.hasOwn(x.values,"operationalKey"))try{link=resolveExtraLink(x.values.operationalKey,x.values.operationalKey?await financeExtraCatalog(db):[]);}catch(error){return fail(error.message);}
   const res=await db.prepare("UPDATE ops_finance_extras SET category=?,description=?,quantity=?,units=?,unit_cost_pence=?,unit_sale_pence=?,vat_basis_points=?,note=?,operational_key=?,operational_target=?,client_status='Draft',revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE id=? AND revision=? AND (?<>'Ice' OR id=? OR NOT EXISTS(SELECT 1 FROM ops_finance_extras WHERE id=? AND client_status<>'Rejected'))")
    .bind(v.category,v.description,v.quantity,v.units,v.unitCostPence,v.unitSalePence,v.vatBasisPoints,v.note,link?.key||"",link?.target||"",session.id,old.id,old.revision,v.category,managedIceId,managedIceId).run();
   if(!res.meta?.changes)return fail("REVISION_CONFLICT",409);
  }else{
   if(!isFinance(access))return fail("FINANCE_APPROVAL_REQUIRED",403);
   const status=x.clientStatus;
   if(!["Sent","Accepted","Rejected"].includes(status))return fail("INVALID_APPROVAL");
   if(status!=="Accepted"&&(found.event.appliedGuestExtras||[]).some(a=>a.extraId===old.id))return fail("APPLIED_GUEST_EXTRA_REQUIRES_AMENDMENT",409);
   if(status!=="Accepted"&&(found.event.appliedDrinksExtras||[]).some(a=>a.extraId===old.id))return fail("APPLIED_DRINKS_EXTRA_REQUIRES_AMENDMENT",409);
   const evidence=text(x.evidence||"",500);
   if(["Accepted","Rejected"].includes(status)&&!evidence)return fail("CLIENT_EVIDENCE_REQUIRED");
   const res=await db.prepare("UPDATE ops_finance_extras SET client_status=?,note=note||?,revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE id=? AND revision=? AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?)")
    .bind(status,evidence?"\nClient evidence: "+evidence:"",session.id,old.id,old.revision,found.planningRevision).run();
   if(!res.meta?.changes)return fail("REVISION_CONFLICT",409);
  }
  await audit(db,old.event_id,"finance-extra",old.id,"revised",session.id,{revision:old.revision+1,clientStatus:x.clientStatus||"Draft"});
  return reply({ok:true,revision:old.revision+1});
 }
 if(path==="/api/ops/finance/drinks-discounts"&&["GET","POST"].includes(method)){
  if(!isFinance(access)||!["Finance","OPM"].includes(access.role))return fail("FINANCE_ROLE_REQUIRED",403);
  const x=method==="POST"?await body(request):null,id=method==="GET"?u.searchParams.get("eventId"):x?.eventId;
  const found=await eventContext(db,session,access,id,kitchen);if(!found)return fail("EVENT_NOT_FOUND",404);
  const draft=await db.prepare("SELECT payload,revision FROM ops_drinks_package_requests WHERE event_id=?").bind(id).first();
  const records=(await db.prepare("SELECT * FROM ops_drinks_commercial WHERE event_id=?").bind(id).all()).results||[];
  if(method==="GET")return reply({ok:true,draftRevision:draft?.revision||0,rows:records.filter(r=>r.status!=="Cancelled").map(r=>{const p=JSON.parse(r.payload);return {id:r.id,revision:r.revision,name:p.labels.package,status:r.status,discount:p.terms.discount||null,wine:p.terms.wine?{discount:p.terms.wine.discount||null}:null};})});
  if(x.action==="settle-service"){
   try{await settleDrinks(db,id,x,{id:session.id,role:access.role,canCancelOrder:permitted(session,"orders","delete")});return reply({ok:true});}
   catch(e){if(/DRINKS_|SERVICE_|MIXER_/.test(e.message))return fail("DRINKS_SETTLEMENT_REVIEW_REQUIRED",409);throw e;}
  }
  if(!draft||draft.revision!==x.expectedDraftRevision)return fail("DRINKS_COMMERCIAL_REVISION_CONFLICT",409);
  try{
   const quote=await clientCommercialQuote(db,id,draft);if(!quote||quote.planningRevision!==found.planningRevision)return fail("DRINKS_COMMERCIAL_STALE_CONTEXT",409);
   const next=prepareCommercialDiscountWrite({draft,records,commercialId:x.commercialId,expectedRevision:x.expectedRevision,discount:x.discount??null,wineDiscount:x.wineDiscount??null,reason:x.reason,actor:{id:session.id,role:access.role},planningRevision:found.planningRevision});
   const result=await db.prepare("UPDATE ops_drinks_package_requests SET payload=?,revision=revision+1,updated_by=? WHERE event_id=? AND revision=? AND payload=?").bind(JSON.stringify(next),session.id,id,draft.revision,draft.payload).run();
   if(!result.meta?.changes)return fail("DRINKS_COMMERCIAL_REVISION_CONFLICT",409);
   return reply({ok:true,draftRevision:draft.revision+1});
  }catch(e){const code=String(e.message||"").match(/DRINKS_[A-Z_]+|INVALID_DRINKS_COMMERCIAL_INPUT/)?.[0];if(code)return fail(code,code.includes("CONFLICT")||code.includes("STALE")?409:422);throw e;}
 }
 if(path==="/api/ops/finance/drinks-payments"&&["GET","POST"].includes(method)){
  if(!isFinance(access))return fail("FINANCE_ROLE_REQUIRED",403);
  const x=method==="POST"?await body(request):null;
  const id=method==="GET"?u.searchParams.get("eventId"):x?.eventId;
  const found=await eventContext(db,session,access,id,kitchen);if(!found)return fail("EVENT_NOT_FOUND",404);
  if(method==="POST"){
   try{
    const input={eventId:id,commercialId:x.commercialId,expectedRevision:x.expectedRevision,amountPence:x.amountPence,entryDate:x.entryDate,reference:x.reference,actor:{id:session.id,role:access.role}};
    if(x.action==="invoice")await recordMixerInvoice(db,{...input,confirm:x.confirm});
    else if(x.action==="credit")await recordMixerCredit(db,{...input,netPence:x.netPence,vatPence:x.vatPence,reason:x.reason,evidence:x.evidence,confirm:x.confirm});
    else if(x.action==="refund"){if(isMixerReceivable(x.commercialId))await recordMixerRefund(db,{...input,ledgerId:x.ledgerId,reason:x.reason});else await recordDrinksRefund(db,{...input,ledgerId:x.ledgerId,reason:x.reason});}
    else if(x.action===undefined||x.action==="payment"){if(isMixerReceivable(x.commercialId))await recordMixerPayment(db,input);else await recordDrinksPayment(db,input);}
    else return fail("INVALID_DRINKS_PAYMENT");
   }
   catch(e){const message=String(e.message||"");if(message.includes("MIXER_INVOICE_CONFLICT")||message.includes("ops_mixer_invoice.event_id"))return fail("MIXER_INVOICE_CONFLICT",409);if(message.includes("MIXER_CREDIT_CONFLICT"))return fail("MIXER_CREDIT_CONFLICT",409);if(message==="INVALID_MIXER_INVOICE"||message==="INVALID_MIXER_CREDIT")return fail(message);if(message.includes("DRINKS_PAYMENT_CONFLICT_OR_EXCESS"))return fail("DRINKS_PAYMENT_CONFLICT_OR_EXCESS",409);if(message.includes("DRINKS_COMMERCIAL_PAX_REVIEW_REQUIRED"))return fail("DRINKS_COMMERCIAL_PAX_REVIEW_REQUIRED",409);if(message.includes("DRINKS_REFUND_CONFLICT_OR_EXCESS")||message.includes("ops_drinks_payment_refund.reference")||message.includes("ops_mixer_refund.reference"))return fail("DRINKS_REFUND_CONFLICT_OR_EXCESS",409);if(message==="INVALID_DRINKS_PAYMENT"||message==="INVALID_DRINKS_REFUND")return fail(message);throw e;}
  }
  const receivables=await allDrinksReceivables(db,[id]);
  const payments=await db.prepare("SELECT l.id,l.entry_date,l.reference,l.amount_pence,a.commercial_id FROM ops_drinks_payment_allocation a JOIN ops_finance_ledger l ON l.id=a.ledger_id WHERE l.event_id=? ORDER BY l.entry_date DESC,l.created_at DESC,l.id").bind(id).all();
  const refunds=await db.prepare("SELECT r.id,r.ledger_id,r.entry_date,r.reference,r.amount_pence,r.reason,a.commercial_id FROM ops_drinks_payment_refund r JOIN ops_drinks_payment_allocation a ON a.ledger_id=r.ledger_id JOIN ops_finance_ledger l ON l.id=a.ledger_id WHERE l.event_id=? ORDER BY r.entry_date DESC,r.recorded_at DESC,r.id").bind(id).all();
  return reply({ok:true,receivables,settlements:await pendingDrinkSettlements(db,id,permitted(session,"orders","delete")),payments:[...(payments.results||[]),...await readMixerPayments(db,id)].sort((a,b)=>b.entry_date.localeCompare(a.entry_date)||a.id.localeCompare(b.id)),refunds:[...(refunds.results||[]),...await readMixerRefunds(db,id)].sort((a,b)=>b.entry_date.localeCompare(a.entry_date)||a.id.localeCompare(b.id)),credits:await readMixerCredits(db,id)});
 }
 if(path==="/api/ops/finance/ledger"&&["GET","POST"].includes(method)){
  if(!isFinance(access))return fail("FINANCE_ROLE_REQUIRED",403);
  if(method==="GET"){
   const id=u.searchParams.get("eventId");const found=await eventContext(db,session,access,id,kitchen);if(!found)return fail("EVENT_NOT_FOUND",404);
   const [rows,contract]=await Promise.all([
    db.prepare("SELECT * FROM ops_finance_ledger WHERE event_id=? ORDER BY entry_date DESC,created_at DESC").bind(id).all(),
    db.prepare("SELECT * FROM ops_finance_contracts WHERE event_id=?").bind(id).first()
   ]);
   return reply({ok:true,entries:rows.results||[],contract:contract||null});
  }
  return fail("LEGACY_LEDGER_READ_ONLY",410);
 }
 if(path==="/api/ops/finance/contract"&&method==="POST"){
  if(!isFinance(access))return fail("FINANCE_ROLE_REQUIRED",403);
  return fail("LEGACY_CONTRACT_READ_ONLY",410);
 }

 if(path==="/api/ops/finance/schedule"&&method==="GET"){
  if(!isFinance(access)||!permitted(session,"planning"))return fail("FINANCE_ROLE_REQUIRED",403);
  const today=localDay(new Date()),end=new Date(today+"T12:00:00Z");end.setUTCDate(end.getUTCDate()+30);
  const through=end.toISOString().slice(0,10);
  const rows=await eventAccounts(db,session,access.role,"",false,true);
  return reply({ok:true,today,through,rows:scheduledPayments(rows,today,through)});
 }
 if(path==="/api/ops/kitchen/exceptions"&&method==="GET"){
  if(!permitted(session,"kitchenDashboard")||!kitchen&&!["OPM","GM","Planner"].includes(access.role))return fail("ROLE_FORBIDDEN",403);
  const rec=await state(db),today=localDay(new Date()),start=new Date(today+"T12:00:00Z");
  start.setUTCDate(start.getUTCDate()-((start.getUTCDay()+6)%7));
  const end=new Date(start);end.setUTCDate(end.getUTCDate()+14);
  const from=start.toISOString().slice(0,10),through=end.toISOString().slice(0,10);
  let events=(rec.data.events||[]).filter(e=>e.date>=from&&e.date<through&&allowedEvent(session,access,e,kitchen));
  const sheets=(await db.prepare("SELECT event_id,status,planner_approved_at,client_approved_at FROM ops_event_sheet WHERE event_id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(events.map(e=>e.id))).all()).results||[];
  const sheetMap=new Map(sheets.map(x=>[x.event_id,x]));
  if(!["OPM","GM","Planner"].includes(access.role))events=events.filter(e=>{const s=sheetMap.get(e.id);return s?.status==="Final"&&s.planner_approved_at!=null&&s.client_approved_at!=null;});
  if(events.length>100)return reply({ok:true,incomplete:true,rows:[]});
  const stock=await kitchenStockExceptions(db,rec,events,from,through);
  const rows=events.filter(e=>sheetMap.get(e.id)?.status!=="Final").map(e=>({kind:"sheet",eventId:e.id,no:e.no||"",date:e.date,label:"Event Sheet not final"}));
  return reply({ok:true,from,through,rows:[...rows,...stock.rows],incomplete:stock.incomplete});
 }
 if(path==="/api/ops/finance/overview"&&method==="GET"){
  if(!isFinance(access))return fail("FINANCE_ROLE_REQUIRED",403);
  const events=await (await overview(db,session,access,kitchen)).json();
  const [extras,ledger,contracts]=await Promise.all([
   db.prepare("SELECT event_id,client_status,quantity,units,unit_cost_pence,unit_sale_pence FROM ops_finance_extras").all(),
   db.prepare("SELECT event_id,entry_type,amount_pence,entry_date,reference,created_at FROM ops_finance_ledger").all(),
   db.prepare("SELECT event_id,original_sale_pence,original_cost_pence FROM ops_finance_contracts").all()
  ]);
  const drinksByEvent=new Map();
  for(let i=0;i<events.events.length;i+=40){const ids=events.events.slice(i,i+40).map(e=>e.id);for(const row of await allDrinksReceivables(db,ids)){const list=drinksByEvent.get(row.eventId)||[];list.push(row);drinksByEvent.set(row.eventId,list);}}
  const calc=events.events.map(e=>{
   const drinks=drinksByEvent.get(e.id)||[],drinksSum=k=>drinks.reduce((n,r)=>n+r[k],0);
   const ex=(extras.results||[]).filter(x=>x.event_id===e.id),entries=(ledger.results||[]).filter(x=>x.event_id===e.id),contract=(contracts.results||[]).find(x=>x.event_id===e.id);
   const accepted=ex.filter(x=>x.client_status==="Accepted").reduce((n,x)=>n+x.quantity*x.units*x.unit_sale_pence,0)-drinks.reduce((n,r)=>n+(r.creditNetPence||0),0);
   const pending=ex.filter(x=>x.client_status!=="Accepted"&&x.client_status!=="Rejected").reduce((n,x)=>n+x.quantity*x.units*x.unit_sale_pence,0);
   const sum=t=>entries.filter(x=>x.entry_type===t).reduce((n,x)=>n+x.amount_pence,0);
   return {...e,originalSalePence:contract?.original_sale_pence??null,acceptedExtrasPence:accepted,pendingExtrasPence:pending,
     revisedSalePence:(contract?.original_sale_pence||0)+accepted,
     invoicePence:sum("Invoice"),paymentsPence:sum("Payment")-drinksSum("refundedPence"),creditsPence:sum("Credit"),
     outstandingPence:sum("Invoice")-sum("Payment")+drinksSum("refundedPence")-sum("Credit"),
     supplierBillsPence:sum("Supplier Bill"),supplierPaidPence:sum("Supplier Payment"),drinksProvisionalPence:drinksSum("provisionalPence"),drinksReceivedPence:drinksSum("paidPence"),drinksRefundedPence:drinksSum("refundedPence"),drinksOutstandingPence:drinksSum("outstandingPence"),drinksOverpaidPence:drinksSum("overpaidPence")};
  });
  const allowed=new Set(calc.map(e=>e.id));
  const recent=(ledger.results||[]).filter(r=>allowed.has(r.event_id)).sort((a,b)=>b.created_at-a.created_at||b.entry_date.localeCompare(a.entry_date)).slice(0,20);
  const tasks=(await db.prepare("SELECT event_id,title,due_date FROM ops_finance_custom_task WHERE status='pending' AND due_date IS NOT NULL ORDER BY due_date").all()).results||[];
  const due=tasks.filter(t=>allowed.has(t.event_id)).slice(0,50);
  return reply({ok:true,events:calc,recent,due});
 }
 if((path==="/api/ops/routing"&&["GET","POST"].includes(method))||(path==="/api/ops/routing/options"&&method==="GET")){
  if(!isManager(access))return fail("ADMIN_REQUIRED",403);
  if(path==="/api/ops/routing/options")return reply({ok:true,...await routingMasterOptions(db)});
  if(method==="GET"){
   const r=await db.prepare("SELECT * FROM ops_routing_rules ORDER BY priority DESC,updated_at DESC").all();
   return reply({ok:true,rules:r.results||[]});
  }
  const x=await body(request);
  const action=x?.action||"add";
  if(!["add","update","delete"].includes(action))return fail("INVALID_ROUTING_ACTION");
  let previous=null;
  if(action!=="add"){
   if(!validId(x.id)||!obj(x.expected))return fail("INVALID_ROUTING_REVISION");
   previous=await db.prepare("SELECT * FROM ops_routing_rules WHERE id=?").bind(x.id).first();
   if(!previous)return fail("ROUTING_RULE_NOT_FOUND",404);
   const keys=["product_sku","venue_id","hire_type","source","priority","enabled","updated_at"];
   if(keys.some(k=>x.expected[k]!==previous[k]))return fail("ROUTING_RULE_CHANGED",409);
   if(action==="delete"){
    const result=await db.prepare("DELETE FROM ops_routing_rules WHERE id=? AND product_sku=? AND venue_id=? AND hire_type=? AND source=? AND priority=? AND enabled=? AND updated_at=?")
     .bind(previous.id,...keys.map(k=>previous[k])).run();
    if(!result.meta?.changes)return fail("ROUTING_RULE_CHANGED",409);
    await audit(db,"","routing",previous.id,"deleted",session.id,{previous});
    return reply({ok:true,id:previous.id});
   }
  }
  if(!validId(x?.productSku)||text(x.venueId||"",64)===null||text(x.hireType||"",80)===null||
   !["Warehouse","Warehouse-ALC","Venue provided"].includes(x.source)&&!/^Supplier: [^\x00-\x1f]{1,120}$/.test(x.source||"")||
   !whole(x.priority,10000)||typeof x.enabled!=="boolean")return fail("INVALID_ROUTING_RULE");
  const choices=await routingMasterOptions(db);
  if(!choices.products.some(p=>p.id===x.productSku))return fail("UNKNOWN_PRODUCT_SKU_OR_CCLG",422);
  if(x.venueId&&!choices.venues.some(v=>v.id===x.venueId))return fail("UNKNOWN_VENUE_ID",422);
  if(action==="update"){
   const result=await db.prepare("UPDATE ops_routing_rules SET product_sku=?,venue_id=?,hire_type=?,source=?,priority=?,enabled=?,updated_by=?,updated_at=unixepoch() WHERE id=? AND product_sku=? AND venue_id=? AND hire_type=? AND source=? AND priority=? AND enabled=? AND updated_at=?")
    .bind(x.productSku,x.venueId||"",x.hireType||"",x.source,x.priority,Number(x.enabled),session.id,previous.id,previous.product_sku,previous.venue_id,previous.hire_type,previous.source,previous.priority,previous.enabled,previous.updated_at).run();
   if(!result.meta?.changes)return fail("ROUTING_RULE_CHANGED",409);
   await audit(db,"","routing",previous.id,"updated",session.id,{previous,productSku:x.productSku,source:x.source,venueId:x.venueId});
   return reply({ok:true,id:previous.id});
  }
  const id=crypto.randomUUID();
  await db.prepare("INSERT INTO ops_routing_rules(id,product_sku,venue_id,hire_type,source,priority,enabled,updated_by) VALUES(?,?,?,?,?,?,?,?)")
   .bind(id,x.productSku,x.venueId||"",x.hireType||"",x.source,x.priority,Number(x.enabled),session.id).run();
  await audit(db,"","routing",id,"created",session.id,{productSku:x.productSku,source:x.source,venueId:x.venueId});
  return reply({ok:true,id},201);
 }
 if(path==="/api/ops/kitchen/team"&&method==="POST"){
  if(!isManager(access))return fail("ADMIN_REQUIRED",403);
  const x=await body(request);
  if(!validId(x?.userId)||typeof x.enabled!=="boolean")return fail("INVALID_TEAM_ACCESS");
  const account=await db.prepare("SELECT id FROM auth_users WHERE id=?").bind(x.userId).first();
  if(!account)return fail("USER_NOT_FOUND",404);
  if(x.enabled)await db.prepare("INSERT INTO ops_team_access(user_id,team_role,granted_by) VALUES(?,'Kitchen',?) ON CONFLICT(user_id) DO UPDATE SET team_role='Kitchen',granted_by=excluded.granted_by,granted_at=unixepoch()").bind(x.userId,session.id).run();
  else await db.prepare("DELETE FROM ops_team_access WHERE user_id=?").bind(x.userId).run();
  await audit(db,"","team",x.userId,"access",session.id,{enabled:x.enabled});
  return reply({ok:true});
 }
 return fail("NOT_FOUND",404);
}

// Internal read-only task projection for reminder previews and scheduled runs.
// The account is resolved server-side from current role policy; never supplied by a browser.
export async function reminderTaskPage(env,account,view,page,range){
 const url=new URL("https://ragasaan-po-live.arunkumarnkl.workers.dev/api/ops/tasks");
 url.searchParams.set("view",view);url.searchParams.set("page",String(page));url.searchParams.set("notifications","1");
 if(range){url.searchParams.set("from",range.from);url.searchParams.set("to",range.to);}
 const result=await operationsRoute(new Request(url),env,account.session,()=>false,account.access);
 if(!result.ok)throw Error("REMINDER_TASK_SCOPE_UNAVAILABLE");
 return result.json();
}

