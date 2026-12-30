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
