import test from "node:test";
import assert from "node:assert/strict";
import {portalEventDetails,normalizePortalRequests,normalizePortalPermissions,projectPortalPermissions,portalCanRequest,eventPortalSettings,updateEventPortalSettings,normalizePortalBranding,updateEventPortalBranding} from "../client-portal-model.mjs";
test("Client portal projects only explicitly allowed event fields",()=>{
 const raw={eventInfo:{clientContactName:"Client",clientContactPhone:"0123",venueContactName:"Private venue contact",dayPhone:"internal"},brideName:"Bride",welcomeNote:"Welcome",staffingNotes:"private",financeNotes:"costs",supplierPlan:[{supplier:"secret"}],itinerary:[{activity:"Reception",start:"17:00",end:"18:30",hall:"A",team:"internal",notes:"secret"}],hallSetup:[{session:"Dinner",tables:30,layout:"Round",equipment:"private",notes:"secret"}]};
 const result=portalEventDetails(raw);
 assert.deepEqual(result.clientContact,{name:"Client",phone:"0123"});
 assert.equal(result.itinerary[0].start,"17:00");assert.equal(result.hallSetup[0].tables,30);
 assert.ok(!/private|secret|internal|costs/.test(JSON.stringify(result)));
});
test("Client portal requests require explicit share permission and reject unknown fields",()=>{
 assert.throws(()=>normalizePortalRequests({contactName:"New"},{}),/INVALID_PORTAL_REQUEST/);
 const model={portal:{}};
 assert.deepEqual(normalizePortalRequests({contactName:" New ",dietary:"Table 3: vegan"},model),{contactName:"New",dietary:"Table 3: vegan"});
 assert.equal(normalizePortalRequests({contactName:" "},model),null);
 for(const input of [{staffing:"x"},{finance:"x"},{contactName:4},{dietary:"x".repeat(401)}])assert.throws(()=>normalizePortalRequests(input,model),/INVALID_PORTAL_REQUEST/);
});

test("Invitation permissions inherit approved defaults and cannot grant internal access or elevate review to edit",()=>{
 const defaults=normalizePortalPermissions();
 assert.equal(defaults.contact,"edit");assert.equal(defaults.guests,"review");assert.equal(defaults.eventDetails,"view");
 for(const input of [{staffing:"view"},{finance:"edit"},{guests:"edit"},{eventDetails:"hidden"},{food:"unknown"}])assert.throws(()=>normalizePortalPermissions(input),/INVALID_PORTAL_PERMISSIONS/);
 assert.equal(normalizePortalPermissions({food:"view"}).food,"view");
});
test("Hidden client sections are removed from the projection and view-only requests are rejected",()=>{
 const model={event:{title:"Event",sessions:[{name:"Dinner",guests:300,hall:"A"}]},portal:portalEventDetails({eventInfo:{clientContactName:"Client"},itinerary:[{activity:"Dinner"}],hallSetup:[{hall:"A"}]}),menu:[{name:"Dinner"}],catalogue:[{id:"dish"}],drinks:{packages:[{name:"Gold"}]}};
 const p=projectPortalPermissions(model,{contact:"hidden",guests:"hidden",hallSetup:"hidden",food:"hidden",drinks:"view",dietary:"view"});
 assert.equal(p.portal.clientContact,undefined);assert.equal(p.portal.hallSetup,undefined);
 assert.equal(p.event.sessions[0].guests,null);assert.equal(p.event.sessions[0].hall,"");
 assert.deepEqual(p.menu,[]);assert.equal(p.catalogue,undefined);assert.equal(p.drinks.packages[0].name,"Gold");
 assert.equal(portalCanRequest(p,"drinks"),false);
 assert.throws(()=>normalizePortalRequests({contactName:"New"},p),/PORTAL_SECTION_FORBIDDEN/);
 assert.throws(()=>normalizePortalRequests({dietary:"New"},p),/PORTAL_SECTION_FORBIDDEN/);
 assert.deepEqual(normalizePortalRequests({itinerary:"Change time"},p),{itinerary:"Change time"});
});

test("Event portal settings inherit defaults, preserve operational fields and increment only on change",()=>{
 const event={id:"event",sessions:[{name:"Dinner",pax:200}],staffing:{status:"Planned"},approvedDrinksPackages:{scopes:[]}};
 const initial=eventPortalSettings(event);
 assert.equal(initial.revision,0);assert.equal(initial.permissions.dietary,"edit");
 const first=updateEventPortalSettings(event,0,{food:"view",dietary:"hidden"});
 assert.equal(first.changed,true);assert.equal(first.settings.revision,1);assert.equal(first.settings.permissions.food,"view");
 assert.equal(first.settings.permissions.dietary,"hidden");assert.deepEqual(first.event.sessions,event.sessions);
 assert.deepEqual(first.event.staffing,event.staffing);assert.deepEqual(first.event.approvedDrinksPackages,event.approvedDrinksPackages);
 assert.equal(event.clientPortalSettings,undefined);
 assert.equal(updateEventPortalSettings(first.event,1,first.settings.permissions).changed,false);
 assert.throws(()=>updateEventPortalSettings(first.event,0,{food:"edit"}),/PORTAL_SETTINGS_CONFLICT/);
 assert.throws(()=>updateEventPortalSettings(first.event,1,{staffing:"view"}),/INVALID_PORTAL_PERMISSIONS/);
});

test("Branding preserves permissions and event data and rejects remote artwork or stale revisions",()=>{
 const event={id:"event",sessions:[{name:"Dinner",pax:100}]};
 const first=updateEventPortalSettings(event,0,{food:"view"});
 const saved=updateEventPortalBranding(first.event,1,{welcome:" Welcome to our reception ",coverRef:"a".repeat(64),showCompanyLogo:false});
 assert.equal(saved.settings.revision,2);assert.equal(saved.settings.branding.welcome,"Welcome to our reception");
 assert.equal(saved.settings.permissions.food,"view");assert.deepEqual(saved.event.sessions,event.sessions);
 const permissions=updateEventPortalSettings(saved.event,2,{food:"hidden"});
 assert.deepEqual(permissions.settings.branding,saved.settings.branding);
 assert.equal(updateEventPortalBranding(saved.event,2,saved.settings.branding).changed,false);
 assert.throws(()=>updateEventPortalBranding(saved.event,1,{}),/PORTAL_SETTINGS_CONFLICT/);
 for(const value of [{coverRef:"https://example.com/photo.png"},{welcome:"x".repeat(301)},{showCompanyLogo:"true"},{privateImage:"x"}])assert.throws(()=>normalizePortalBranding(value),/INVALID_PORTAL_BRANDING/);
});
