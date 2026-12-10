import {sha256Hex} from "./auth.mjs";
import {eventSheetPrintDocument} from "./public/event-seating-ui.mjs";
import {sheetData,lockedSummary} from "./menu-approval-lock.mjs";
import {approvedPackageSummary} from "./public/drinks-package-master.mjs";
export const eventDocumentKinds=["planner","client","venue","operations","staffing"];
export function eventDocumentBasis(markup){
 // Ignore revision labels only; preserve recipient-visible content and approval warnings.
 return markup.replace(/ · Revision \d+<\/p>/g,"</p>").replace(/Event Sheet revision \d+ · /g,"Event Sheet · ").replace(/(Final Event Sheet · menu revision )\d+<\/strong>/g,"$1</strong>");
}
export async function finalEventDocument(kind,event,meta,row){
 if(!eventDocumentKinds.includes(kind)||row?.status!=="Final"||!row.planner_approved_at||!row.client_approved_at)return null;
 const raw=JSON.parse(row.payload),data={...sheetData(raw)};
 if(event.approvedDrinksPackages)data.approvedDrinksPackages=approvedPackageSummary(event.approvedDrinksPackages);
 const sheet={revision:row.revision,status:row.status,plannerApproved:true,clientApproved:true,data,menuReview:lockedSummary(raw,row)};
 const officeBookings=kind==="planner"?Object.entries(event.bookings||{}).map(([type,record])=>({type,supplier:String(record?.supplier||""),status:String(record?.status||"")})):[];
 const markup=eventSheetPrintDocument(kind,{...meta,officeBookings},sheet);
 return {markup,fingerprint:await sha256Hex(eventDocumentBasis(markup)),sheetRevision:row.revision};
}
export function printDocumentStatus(receipt,document){
 if(!receipt)return "Not recorded";
 if(!document)return "Review required";
 return receipt.fingerprint===document.fingerprint?"Up to date":"Reprint required";
}
