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
export function eventGroupFor(key) {
 if(["hub-overview","prints","approval-department-handover","other"].includes(key))return "overview";
 if(["details","itinerary","setup","floor"].includes(key))return "details";
 if(["menu","summary","drinks","personalisation","client","tasting","client-portal"].includes(key))return "menu";
 if(key==="finance")return "finance";
 return "operations";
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
