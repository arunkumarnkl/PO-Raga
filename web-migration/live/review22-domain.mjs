// Review 22: shared domain helpers. No permission grants or database writes.
// API callers must authenticate, authorise event/department scope and persist atomically.
export const MODULES=Object.freeze({
 dashboard:["overview","tasks"], planning:["events","batchAssign","eventAllocation"],
 staffing:["operations","kitchen","actualHours","staffingEmail"],
 purchaseOrders:["drinks","cclg","linen","furniture","ice","standalone","supplierOrders"],
 admin:["email","companyProfile","appearance","audit"],
 usersPortfolio:["users","roles","permissions","portfolio"],
 settings:["formulas","staffingRules","drinkPackageSetup","foodMenuSetup","routing","financeCategories"],
 menuRecipe:["foodMenu","drinkMenu","drinkPackages","recipes","allergens","printStudio"],
 products:["master","availability","supplierCatalogue","supplierPrices","priceHistory"],
 finance:["ledger","agencyProfile","staffingCosts","pettyCash","supplierAccounts"],
 eventSheet:["itinerary","menu","drinks","floorPlan","dietary","approvals","release"],
 kitchen:["packing","staffing"], warehouse:["purple","green","yellow","blue"],
 suppliers:["directory","allocation","commercialTerms"], reports:["operational","financial","exports"],
 clientPortal:["menuSelection","drinkSelection","dietary","approval"], venueOperations:["miseenplace","documents"]
});
export const DEPARTMENTS=Object.freeze(["operations","kitchen"]);
const nonnegative=(n,label)=>{if(!Number.isSafeInteger(n)||n<0)throw Error("INVALID_"+label);return n;};
const positive=(n,label)=>{nonnegative(n,label);if(!n)throw Error("INVALID_"+label);return n;};
const minute=s=>{if(typeof s!=="string"||!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(s))throw Error("INVALID_TIME");const [h,m]=s.split(":").map(Number);return h*60+m;};
export function staffingMinutes(row){
 if(["Chef","Event Manager","Planner"].includes(row.role)||row.payBasis==="shift")throw Error("FIXED_SHIFT_NOT_HOURLY");
 const qty=positive(row.quantity,"QUANTITY"),start=minute(row.start),finish=minute(row.finish);
 const endDay=row.finishDayOffset??(finish<start?1:0);
 if(![0,1].includes(endDay))throw Error("INVALID_DAY_OFFSET");
 const duration=finish+endDay*1440-start;
 const pause=nonnegative(row.breakMinutes??0,"BREAK");
 if(duration<=0||duration>1440||pause>duration)throw Error("INVALID_SHIFT");
 return nonnegative((duration-pause)*qty,"LABOUR_MINUTES");
}
export function staffingSummary(rows){
 const out=Object.fromEntries(DEPARTMENTS.map(d=>[d,{assignments:0,plannedMinutes:0,singleShifts:0,doubleShifts:0}]));
 const ids=new Set();
 for(const row of rows){
  if(!DEPARTMENTS.includes(row.department)||typeof row.id!=="string"||!row.id||ids.has(row.id))throw Error("INVALID_STAFFING_ROW");
  ids.add(row.id);const d=out[row.department];d.assignments=nonnegative(d.assignments+positive(row.quantity,"QUANTITY"),"QUANTITY");
  if(["Chef","Event Manager","Planner"].includes(row.role)||row.payBasis==="shift"){
   if(!["Single","Double"].includes(row.shift))throw Error("PAY_SHIFT_REQUIRED");
   const key=row.shift==="Single"?"singleShifts":"doubleShifts";d[key]=nonnegative(d[key]+row.quantity,"SHIFT_COUNT");
  }else d.plannedMinutes=nonnegative(d.plannedMinutes+staffingMinutes(row),"LABOUR_MINUTES");
 }
 return {...out,total:{assignments:out.operations.assignments+out.kitchen.assignments,plannedMinutes:out.operations.plannedMinutes+out.kitchen.plannedMinutes,singleShifts:out.operations.singleShifts+out.kitchen.singleShifts,doubleShifts:out.operations.doubleShifts+out.kitchen.doubleShifts}};
}
// Assignment counts are not distinct people. Staff reuse must be reconciled in the existing planner.
export function pettyCashSummary(openingPence,entries){
 let balance=nonnegative(openingPence,"OPENING"),cashIn=0,cashOut=0,expense=0;
 const advances=new Map(),ids=new Set();
 for(const e of entries){
  if(typeof e.id!=="string"||!e.id||ids.has(e.id))throw Error("DUPLICATE_OR_MISSING_ENTRY");
  ids.add(e.id);const amount=positive(e.amountPence,"AMOUNT");
  if(["advance_issue","advance_return","advance_expense"].includes(e.kind)){
   if(typeof e.advanceId!=="string"||!e.advanceId)throw Error("INVALID_ADVANCE");
   const previous=advances.get(e.advanceId)??0;
   if(e.kind==="advance_issue"){if(advances.has(e.advanceId))throw Error("DUPLICATE_ADVANCE");advances.set(e.advanceId,amount);}
   else{if(!advances.has(e.advanceId)||amount>previous)throw Error("ADVANCE_OVERSETTLED");advances.set(e.advanceId,previous-amount);}
  }
  switch(e.kind){
   case "top_up":case "advance_return":cashIn+=amount;break;
   case "direct_expense":cashOut+=amount;expense+=amount;break;
   case "advance_issue":cashOut+=amount;break;
   case "advance_expense":expense+=amount;break;
   default:throw Error("INVALID_ENTRY_TYPE");
  }
  balance=openingPence+cashIn-cashOut;
  nonnegative(balance,"CASH_BALANCE");nonnegative(expense,"EXPENSE");
 }
 return {cashIn,cashOut,closingPence:balance,expensePence:expense,outstandingAdvancePence:[...advances.values()].reduce((a,b)=>a+b,0)};
}
export function reconciliation(summary,physicalPence){
 const differencePence=nonnegative(physicalPence,"PHYSICAL_CASH")-nonnegative(summary.closingPence,"CLOSING");
 return {differencePence,balanced:differencePence===0};
}
// Price is per supplier pack; null means unknown and is not a zero-price offer.
export function supplierOrderPreview(quantity,offer){
 positive(quantity,"QUANTITY");const pack=positive(offer.packSize,"PACK_SIZE");
 if(offer.available!==true)throw Error("SUPPLIER_UNAVAILABLE");
 const minimum=nonnegative(offer.minimumQuantity??0,"MINIMUM");
 const packs=Math.ceil(Math.max(quantity,minimum)/pack);
 const orderQuantity=positive(packs*pack,"ORDER_QUANTITY");
 const totalPence=offer.packPricePence==null?null:nonnegative(packs*nonnegative(offer.packPricePence,"PRICE"),"TOTAL");
 return {packs,orderQuantity,totalPence};
}
