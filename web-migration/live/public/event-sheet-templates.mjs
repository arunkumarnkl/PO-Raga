/* Draft-only Event Sheet suggestions. No supplier bookings, PO quantities or
   confirmed times are invented here. Planning always owns event master details. */
export const EVENT_TYPES=Object.freeze([
 "Wedding","Wedding reception","Sangeet","Gala Dinner","Corporate Event","Corporate dinner","Birthday","Birthday Party",
 "Business Lunch","House Party","Engagement","Awards Ceremony",
 "Anniversary","Private Dining","Festival / Cultural Event","Other"
]);
const patterns={
 "Wedding":{
  layout:"Round tables",stage:"Ceremony / speeches / dance floor – confirm requirements",
  schedule:["Crew access and set-up","Guest welcome / arrival","Ceremony (if applicable)","Reception / canapés","Wedding breakfast / dining","Speeches / toasts","Entertainment / first dance","Bar close / breakdown"]
 },
 "Sangeet":{
  layout:"Mixed",stage:"Performance stage, dance floor, DJ / sound – confirm",
  schedule:["Crew access / stage and sound check","Guest arrival / welcome","Welcome refreshments","Family performances","Dancing / entertainment","Food service","Bar close / breakdown"]
 },
 "Gala Dinner":{
  layout:"Banquet",stage:"Stage / lectern / AV and awards – confirm",
  schedule:["Set-up / technical rehearsal","Guest registration","Drinks reception","Guests seated","Formal dinner service","Speeches / presentations","Awards / entertainment (if booked)","Closing / clear-down"]
 },
 "Corporate Event":{
  layout:"Theatre",stage:"Lectern / screens / microphones – confirm",
  schedule:["Venue access / AV set-up","Registration / arrivals","Opening remarks / keynote","Presentation / workshop","Refreshment break","Lunch / networking","Closing remarks","Breakdown"]
 },
 "Birthday Party":{
  layout:"Mixed",stage:"Cake table / entertainment area – confirm",
  schedule:["Set-up / decoration","Guest arrival","Welcome drinks / canapés","Games / entertainment","Cake cutting","Meal service","Music / closing","Breakdown"]
 },
 "Business Lunch":{
  layout:"Long tables",stage:"Presentation / meeting equipment if required",
  schedule:["Room set / staff briefing","Guest arrival","Welcome / introductions","Lunch service","Meeting / networking","Close / clear-down"]
 },
 "House Party":{
  layout:"Mixed",stage:"Music / lounge / bar position – confirm",
  schedule:["Access and house protection / set-up","Guest welcome","Canapés / drinks","Food service","Music / entertainment","Last orders / finish","Breakdown / cleaning"]
 },
 "Engagement":{
  layout:"Round tables",stage:"Couple backdrop / ceremony area – confirm",
  schedule:["Set-up","Guest arrival","Welcome refreshments","Ceremony / ring exchange","Photographs / speeches","Meal service","Entertainment / closing"]
 },
 "Awards Ceremony":{
  layout:"Banquet",stage:"Stage / AV / award presentation – confirm",
  schedule:["Production / AV sound check","Registration","Welcome reception","Meal service","Awards presentation","Entertainment","Close / breakdown"]
 },
 "Anniversary":{
  layout:"Round tables",stage:"Celebration backdrop / cake / AV – confirm",
  schedule:["Set-up","Guest welcome","Drinks reception","Meal service","Speeches / celebration","Entertainment / closing"]
 },
 "Private Dining":{
  layout:"Long tables",stage:"No stage assumed",
  schedule:["Dining room / service set-up","Guest arrival / welcome","Starter service","Main course service","Dessert / tea and coffee","Close / clear-down"]
 },
 "Festival / Cultural Event":{
  layout:"Mixed",stage:"Cultural stage / AV / food stations – confirm",
  schedule:["Access / stage and food set-up","Guest welcome","Ceremony / cultural programme","Food stations / meal service","Performances / activities","Close / clear-down"]
 },
 "Other":{
  layout:"",stage:"",
  schedule:["Crew access / set-up","Guest arrival","Food and beverage service","Programme / entertainment","Event close / clear-down"]
 }
};
patterns["Wedding reception"]={layout:"Round tables",stage:"Speeches and dancing – confirm requirements",schedule:["Crew access and set-up","Guest welcome / reception","Dinner service","Speeches and entertainment","Event close / clear-down"]};
patterns["Corporate dinner"]={layout:"Banquet",stage:"Confirm speaker and AV requirements",schedule:["Crew access and set-up","Guest reception","Dinner service","Speeches / networking","Event close / clear-down"]};
patterns.Birthday=patterns["Birthday Party"];
export function knownEventType(value){return EVENT_TYPES.includes(value)?value:"Other";}
export function eventTypeDescription(type){
 return type==="Wedding reception"?"Guest reception, dining, speeches and entertainment":
  type==="Corporate dinner"?"Guest reception, dinner and networking":
  type==="Wedding"?"Ceremony, reception, dinner, speeches and entertainment":
  type==="Sangeet"?"Stage, performances, DJ and food service":
  type==="Gala Dinner"?"Reception, formal dining, speeches and awards":
  type==="Corporate Event"?"Registration, presentations, breaks and networking":
  (type==="Birthday Party"||type==="Birthday")?"Decorations, entertainment, cake and dining":
  type==="Business Lunch"?"Meeting setup, lunch service and close":
  type==="House Party"?"Access, protection, bar, food and entertainment":
  "Suggested activities are editable and should be confirmed";
}
export function suggestEventSheet(type,sessions=[],arrivalTime="",defaultHall=""){
 const profile=patterns[knownEventType(type)];
 const meals=Array.isArray(sessions)?sessions.filter(s=>s&&typeof s.name==="string").slice(0,20):[];
 const mainHall=defaultHall||meals[0]?.hall||"";
 const itinerary=[];
 const seen=new Set();
 const add=(activity,session="",hall=mainHall,team="",start="",notes="")=>{
  const key=activity.trim().toLowerCase();
  if(!key||seen.has(key)||itinerary.length>=75)return;
  seen.add(key);
  itinerary.push({start,end:"",activity,session,hall,team,notes});
 };
 if(/^([01]\d|2[0-3]):[0-5]\d$/.test(arrivalTime))
  add("Event arrival / start (from Planning)","",mainHall,"",arrivalTime,
   "Time copied from Planning · confirm whether guest or crew arrival");
 for(const label of profile.schedule){
  add(label,"",mainHall);
 }
 for(const s of meals){
  const exact=itinerary.some(r=>r.activity.trim().toLowerCase()===s.name.trim().toLowerCase());
  if(!exact)add(s.name+" service",s.name,s.hall||mainHall,"");
 }
 const isStanding=s=>/reception|canap[ée]s|cocktail/i.test(s.name);
 const hallSetup=meals.map(s=>({
  session:s.name,hall:s.hall||mainHall,tables:Number.isSafeInteger(s.tables)&&s.tables>0?s.tables:"",
  layout:isStanding(s)?"Standing":profile.layout,
  seating:"",stage:profile.stage.slice(0,140),equipment:"",notes:"Suggested arrangement · verify venue facilities and final client requirements"
 }));
 return {eventType:knownEventType(type),itinerary,hallSetup};
}

/* Safe, selective reuse of a historical Event Sheet into the active draft.
   Identity, approvals, finance, staffing bookings and quantities are never copied.
   Supplier handoff records are explicitly reset to unconfirmed coordination items. */
export const REUSABLE_SHEET_SECTIONS=Object.freeze([
 {key:"itinerary",label:"Itinerary / run sheet"},
 {key:"hallSetup",label:"Hall setup / seating"},
 {key:"menus",label:"Meal / course structure"},
 {key:"supplierPlan",label:"Supplier coordination (reset booking status)"},
 {key:"notes",label:"Generic handover notes"}
]);
export function reuseEventSheetSections(source,active,selected=[]){
 const previous=source&&typeof source==="object"&&!Array.isArray(source)?source:{};
 const current=active&&typeof active==="object"&&!Array.isArray(active)?active:{};
 const allowed=new Set(REUSABLE_SHEET_SECTIONS.map(s=>s.key));
 if(!Array.isArray(selected)||selected.some(x=>!allowed.has(x)))throw Error("INVALID_REUSE_SECTION");
 const result=structuredClone(current);
 const cleanRows=(key,max)=>Array.isArray(previous[key])?structuredClone(previous[key].slice(0,max)):[];
 if(selected.includes("itinerary")){
  result.itinerary=cleanRows("itinerary",80).map(row=>({
   start:"",end:"",activity:String(row.activity||"").slice(0,180),session:String(row.session||"").slice(0,80),
   hall:"",team:String(row.team||"").slice(0,80),notes:"Review for this event"
  }));
 }
 if(selected.includes("hallSetup")){
  result.hallSetup=cleanRows("hallSetup",40).map(row=>({
   session:String(row.session||"").slice(0,80),...(row.activity?{activity:String(row.activity).slice(0,180)}:{}),hall:"",tables:"",layout:String(row.layout||"").slice(0,80),
   seating:"",stage:String(row.stage||"").slice(0,140),equipment:String(row.equipment||"").slice(0,200),
   notes:"Review layout and venue facilities"
  }));
 }
 if(selected.includes("menus")){
  result.menus=cleanRows("menus",100).map(row=>({
   session:String(row.session||"").slice(0,80),course:String(row.course||"Single Menu").slice(0,80),
   servingType:String(row.servingType||"Buffet").slice(0,60),time:"",
   dishes:Array.isArray(row.dishes)?row.dishes.filter(x=>typeof x==="string").slice(0,100):[]
  }));
 }
 if(selected.includes("supplierPlan")){
  result.supplierPlan=cleanRows("supplierPlan",80).map(row=>({
   kind:String(row.kind||"Other").slice(0,80),supplier:"",status:"To confirm",
   arrival:"",collection:"",contact:"",notes:"Confirm supplier, order, delivery and collection"
  }));
 }
 if(selected.includes("notes")){
  for(const key of ["packageNotes","venueNotes","staffingNotes","seatingNotes","runSheet"])
   result[key]=typeof previous[key]==="string"?previous[key].slice(0,1800):"";
 }
 // Source identities/approvals are never copied. Existing destination client
 // review and tasting remain unchanged; a material revision reopens approval.
 return result;
}

/* A cross-planner template is a structural projection, never the source sheet.
   Free text may contain client or supplier identities, so do not expose it. */
export function sharedEventTemplate(source,event){
 const standardMeals=["Breakfast","Lunch","Reception","Dinner","Hi-Tea","Hi Tea","Late Night Snack","Late Night Snacks","Brunch","Canapés"];
 const standardCourses=["Single Menu","Canapés","Starter","Main Course","Dessert","Live Station","Hi Tea","Late Night Snack","Drinks","Other"];
 const standardStyles=["Buffet","Table service","Plated","Passed Canapés","Live Station","Thali","Bowl Food","Multi Stations","Others"];
 const layouts=["Banquet","Round tables","Long tables","Theatre","Standing","Mixed","Other"];
 const supplierKinds=["Drinks","CCLG","Linen","Furniture","Ice","Staffing","Food","Production","Transport","DJ","Decor","Musician","Magician","Entertainment","Photographer","Videographer","Florist","Lighting / AV","Cake","Other"];
 const canonical=(list,v)=>list.find(x=>x.toLowerCase()===String(v||"").trim().toLowerCase())||"";
 const rows=v=>Array.isArray(v)?v:[];
 const meals=[...new Set(rows(event?.sessions).map(s=>canonical(standardMeals,s.name)).filter(Boolean))].map(name=>({name}));
 const suggested=suggestEventSheet(event?.eventType,meals);
 // Preserve recognised historical activities in their original order. Unknown
 // free text is replaced by a generic review task, never copied across planners.
 const knownActivities=[...new Set(Object.keys(patterns).flatMap(type=>patterns[type].schedule).concat(meals.map(s=>s.name+" service")))];
 const teamNames=["Operations","Kitchen","Floor","Bar","Venue","Supplier","Client","Other"];
 const itinerary=rows(source?.itinerary).map(r=>({
  activity:canonical(knownActivities,r.activity)||"Event activity — review requirements",
  session:canonical(standardMeals,r.session),team:canonical(teamNames,r.team)||"",
  start:"",end:"",hall:"",notes:""
 })).slice(0,80);
 const hallSetup=rows(source?.hallSetup).flatMap(r=>{
  const session=canonical(standardMeals,r.session),layout=canonical(layouts,r.layout);
  if(!session&&!layout)return [];
  return [{session,layout,activity:"",hall:"",tables:"",seating:"",stage:"",equipment:"",notes:""}];
 }).slice(0,40);
 const menus=rows(source?.menus).flatMap(r=>{
  const session=canonical(standardMeals,r.session),course=canonical(standardCourses,r.course),servingType=canonical(standardStyles,r.servingType);
  return session&&course&&servingType?[{session,course,servingType,dishes:[]}]:[];
 }).slice(0,100);
 const supplierPlan=[...new Set(rows(source?.supplierPlan).map(r=>canonical(supplierKinds,r.kind)).filter(Boolean))].map(kind=>({kind}));
 return {itinerary:itinerary.length?itinerary:suggested.itinerary,hallSetup:hallSetup.length?hallSetup:suggested.hallSetup,menus,supplierPlan};
}
