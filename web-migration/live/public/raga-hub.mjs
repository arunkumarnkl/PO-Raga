// Presentation only. All destinations use the existing workspace and access controls.
// The existing dashboard is the daily Hub. Keep workspaces in the sidebar.
export function renderRagaHub(home, profile) {
 if(!home)return;
 home.toggleAttribute("data-raga-hub",!!profile);
 home.querySelector("#raga-hub")?.remove();
}

export const eventGroups = [
 ["overview","Overview"],["details","Details"],["menu","Menu & Client"],
 ["operations","Operations"],["finance","Finance"]
];
// The same mapping drives section visibility, deep links and progress summaries.
export const eventSectionGroups = Object.freeze({
 "hub-overview":"overview", overview:"overview", prints:"overview", "approval-department-handover":"overview", other:"overview",
 details:"details", information:"details", sessions:"details", itinerary:"details", setup:"details", floor:"details",
 menu:"menu", food:"menu", summary:"menu", allergens:"menu", drinks:"menu", instructions:"menu",
 personalisation:"menu", client:"menu", tasting:"menu", "client-portal":"menu", dietary:"menu",
 operations:"operations", staffing:"operations", orders:"operations", kitchen:"operations",
 suppliers:"operations", arrangements:"operations", "venue-mis-en-place":"operations",
 finance:"finance"
});
export function eventGroupFor(key) {
 return eventSectionGroups[key]||"operations";
}
export function eventSectionCompletion(group,sections=[],readiness=[]) {
 const relevant=sections.filter(s=>eventGroupFor(s.id)===group&&s.status!=="Not applicable");
 const assessed=relevant.filter(s=>s.status==="Complete").length;
 return relevant.length?{complete:assessed,total:relevant.length,label:assessed+"/"+relevant.length+" complete"}:
  {complete:0,total:0,label:"Not assessed"};
}

// Keep the shared event heading consistent across Planning and Operations records.
export function eventWorkspaceSummary(event={}, sheetEvent={}, sheet={}) {
 const e={...event,...Object.fromEntries(Object.entries(sheetEvent||{}).filter(([,v])=>v!==null&&v!==undefined&&v!==""))};
 const sessions=Array.isArray(e.sessions)?e.sessions:[];
 const counts=sessions.map(s=>Number(s.pax)).filter(n=>Number.isFinite(n)&&n>0);
 return {
  title:e.title||e.eventName||e.name||e.venue||"Event",
  number:e.bookingCode||e.no||e.id||"Not assigned",
  date:e.date||"Not set", venue:e.venueName||e.venue||"Not assigned",
  guests:e.guests||e.pax||(counts.length?Math.max(...counts)+" peak":"Not set"),
  planner:e.planner||"Not assigned", status:sheet?.status||e.sheetStatus||e.status||"Not started",
  sessions:[...new Set(sessions.map(s=>s.name).filter(Boolean))]
 };
}
