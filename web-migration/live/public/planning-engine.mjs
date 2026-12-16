(function (root) {
  "use strict";

  const STAFF = ["Floor waiter","Hostess","Butler","Wine waiter","Cloakroom attendant","Crew meal staff","Bar staff","Mixologist","Flairtender","Kitchen Porter","Chef","Event Manager"];
  const LEGACY_STAFF = ["Cloakroom attendant"];
  const ROLE_ALIASES = {"Floor waiter":["Floor staff","Waiter","Porter"],"Event Manager":["Floor manager","Manager","Supervisor"],"Bar staff":["Bartender","Bar Back"],"Flairtender":["Flair Bartender"]};
  const roleKeys = role => [role,...(Object.hasOwn(ROLE_ALIASES,role)?ROLE_ALIASES[role]:[])];
  const canonicalStaffRole=role=>role==="Bartender"?"Bar staff":role;
  const staffCount = (staff,role) => {
    const canonical=canonicalStaffRole(role),counts=staff?.counts||{};
    if(canonical==="Bar staff")return Math.max(0,Number(counts["Bar staff"]||0))+Math.max(0,Number(counts.Bartender||0))+(!Object.hasOwn(counts,"Bar staff")&&!Object.hasOwn(counts,"Bartender")?Math.max(0,Number(counts["Bar Back"]||0)):0);
    return Math.max(0,Number(roleKeys(canonical).map(k=>counts[k]).find(v=>v!==undefined)||0));
  };
  const staffAssignment = (staff,role) => roleKeys(canonicalStaffRole(role)).map(k=>staff?.assignments?.[k]).find(Boolean)||"";
  const staffRoles = staff => [...new Set([...STAFF,...LEGACY_STAFF.filter(k=>staffCount(staff,k)||staffAssignment(staff,k))])];
  const DRINKS = ["Water", "Juice", "Fizzy drinks", "Mixers", "Alcohol", "Garnishes", "Syrups and purées", "Other drinks"];
  const ACCESSORIES = "Accessories and equipment";
  // Equipment, ice and garnishes: no stock counts. Mixers: soft-drink stock.
  const STOCK_CATEGORIES = new Set(["Water","Juice","Fizzy drinks","Mixers","Alcohol","Syrups and purées"]);
  const countsStock = item => STOCK_CATEGORIES.has(typeof item==="string"?item:item?.category);
  const CATEGORIES = [...DRINKS, ACCESSORIES];
  const PACKAGES = ["Full", "Table drinks", "Reception", "No drinks"];
  const HIRE = ["", "Dry Hire", "Full Hire", "Only Linen", "Limited Availability"];
  const FACILITY_STATES = ["Unknown", "Provided", "Limited", "Not provided"];
  const FACILITIES = ["CCLG", "Ice", "Linen", "Cutlery", "Crockery", "Glassware", "Cloakroom", "Furniture", "Chairs", "Tables", "Hot water", "Ramekins", "Jugs"];
  const CCLG_COVERED = new Set(["CCLG","Linen","Cutlery","Crockery","Glassware","Furniture","Chairs","Tables","Hot water","Ramekins","Jugs","Bowls","Trays","Trolleys","Thali","Katori","Chilling tubs"]);
  const isCCLGCovered=name=>CCLG_COVERED.has(name);
  const BOOKING_TYPES = ["CCG", "Linen", "Ice", "Furniture"];
  const BOOKING_STATES = ["Not required", "Check availability", "To assign", "Supplier assigned", "Order sent", "Confirmed"];
  const STAFF_STATES = ["To plan", "Planned", "Awaiting confirmation", "Confirmed", "Not required"];
  const ORDER_STATES = ["To order", "Order sent", "Confirmed", "Not required"];
  const ROUTES = ["Direct to venue", "Whole PO from unit", "Selected categories"];
  const own = (o, k) => Object.hasOwn(o || {}, k);
  const quantity = n => Math.min(1000000, Math.max(0, Math.floor(Number(n) || 0)));
  const clone = x => JSON.parse(JSON.stringify(x));
  const actions = {
    OPM: ["plan:view", "plan:edit", "plan:manage", "po:view", "po:create", "po:edit", "unit:manage", "venue:manage"],
    GM: ["plan:view", "plan:edit"],
    Planner: ["plan:view"], Finance:["plan:view"]
  };
  const can = (role, action) => (actions[role] || []).includes(action);
  function parseDay(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return null;
    const d = new Date(value + "T12:00:00Z");
    return Number.isFinite(+d) && d.toISOString().slice(0, 10) === value ? d : null;
  }
  function addDays(value, n) {
    const d = parseDay(value);
    if (!d) throw Error("Enter a valid date.");
    d.setUTCDate(d.getUTCDate() + Number(n));
    return d.toISOString().slice(0, 10);
  }
  function periodLength(start, end) {
    const a = parseDay(start), b = parseDay(end);
    return a && b && b >= a ? Math.round((b - a) / 86400000) + 1 : 0;
  }
  function periodRange(mode, start) {
    const d = parseDay(start);
    if (!d) throw Error("Enter a valid starting date.");
    if (mode === "Custom dates") return { start };
    if (mode === "Mon–Mon") {const first=addDays(start,-((d.getUTCDay()+6)%7));return {start:first,end:addDays(first,7)};}
    const rule = { "Mon–Sun": [1, 7], "Wed–Tue": [3, 7], "Fri–next Mon": [5, 4] }[mode];
    if (!rule) throw Error("Choose a planning period.");
    const first = addDays(start, -((d.getUTCDay() - rule[0] + 7) % 7));
    return { start: first, end: addDays(first, rule[1] - 1) };
  }
  const contains = (p, date) => date >= p.start && date <= p.end;
  const planForDate=(plans,date)=>[...plans].filter(p=>contains(p,date)).sort((a,b)=>b.start.localeCompare(a.start))[0];
  function autoRange(start, events=[]){
    const d=parseDay(start);
    if(!d)throw Error("Enter a valid starting date.");
    const sunday=addDays(start,(7-d.getUTCDay())%7),monday=addDays(sunday,1);
    return {start,end:events.some(e=>(typeof e==="string"?e:e.date)===monday)?monday:sunday};
  }
  function nextPeriod(plans,current,events){
    const start=addDays(current.end,1);
    const next=[...plans].filter(p=>p.id!==current.id&&p.start>current.start).sort((a,b)=>a.start.localeCompare(b.start))[0];
    const range=autoRange(start,events);
    return {next,...range};
  }
  function datePlan(state,date,dates,makeId){
    const existing=planForDate(state.plans,date);
    const previous=[...state.plans].filter(p=>p.end<date).sort((a,b)=>b.end.localeCompare(a.end))[0];
    const isAuto=p=>p?.mode==="Auto"||(p?.id==="current"&&p.mode==="Mon–Sun"&&!p.fixed);
    if(parseDay(date)?.getUTCDay()===1&&previous?.end===addDays(date,-1)&&isAuto(previous)&&(!existing||isAuto(existing)&&existing.start===date&&!state.plans.some(p=>p.start===addDays(date,1)))){
      previous.end=date;previous.mode="Auto";
      const after=addDays(date,1),following=[...state.plans].filter(p=>p.start>=after).sort((a,b)=>a.start.localeCompare(b.start))[0];
      const range=autoRange(after,dates);
      if(following&&range.end>=following.start)range.end=addDays(following.start,-1);
      if(existing){
        Object.assign(existing,range);
        for(const e of state.events)if(e.planId===existing.id&&e.date===date)moveEvent(state,e.id,previous.id);
      }else if(range.end>=range.start)state.plans.push({id:makeId("plan-"),mode:"Auto",...range});
      return previous;
    }
    if(existing)return existing;
    let start=periodRange("Mon–Sun",date).start;
    if(previous&&previous.end>=start)start=addDays(previous.end,1);
    let range=autoRange(start,dates);
    const next=[...state.plans].filter(p=>p.start>date).sort((a,b)=>a.start.localeCompare(b.start))[0];
    if(next&&range.end>=next.start)range.end=addDays(next.start,-1);
    const plan={id:makeId("plan-"),mode:"Auto",...range};
    state.plans.push(plan);return plan;
  }
  // Calendar navigation is independent of assigned operational planning periods.
  function fiveWeekGroups(plans,anchor){
    const start=periodRange("Mon–Sun",anchor).start;
    const weeks=Array.from({length:5},(_,i)=>({start:addDays(start,i*7),end:addDays(start,i*7+6),plans:[]}));
    for(const p of [...plans].sort((a,b)=>a.start.localeCompare(b.start)||a.id.localeCompare(b.id))){
      const group=weeks.find(w=>p.start>=w.start&&p.start<=w.end)||(p.start<start&&p.end>=start?weeks[0]:null);
      if(group)group.plans.push(p);
    }
    return weeks;
  }
  const sortedEvents = list => [...list].sort((a, b) => a.date.localeCompare(b.date) || String(a.no||"").localeCompare(String(b.no||""), undefined, { numeric: true }));
  const eventList = (state, plan, browseDates = false) => sortedEvents(state.events.filter(e => browseDates ? contains(plan, e.date) : e.planId === plan.id));
  const blankPO = () => ({ status: "Draft", route: "", categories: [], lines: {}, orderStatus: "To order" });
  const workflows = { staffing: STAFF_STATES, booking: BOOKING_STATES, order: ORDER_STATES };
  const tones = ["grey","blue","amber","green","red"];
  function workflowRows(config, group) {
    return config?.[group] || workflows[group].map(id=>({id,label:id,color:taskTone(id),enabled:true,next:[],initial:false}));
  }
  function statusDefault(config,group,fallback) {
    const rows=workflowRows(config,group);
    return (rows.find(r=>r.enabled&&r.initial)||rows.find(r=>r.enabled&&r.id===fallback)||rows.find(r=>r.enabled)).id;
  }
  function availableStatuses(config,group,current) {
    const rows=workflowRows(config,group),from=rows.find(r=>r.id===current);
    return rows.filter(r=>r.id===current||(r.enabled&&(!from?.next.length||from.next.includes(r.id))));
  }
  function blankEvent(id, planId, date, config) {
    return { id, planId, date, no: "", manualNo:false, title: "", eventType:"", venueId: "", plannerId: "", dayContactId: "", dayName: "", dayPhone: "",
      hall: "", sessions: [], extras: [], ccgUnit:[], staffing: { teamId: "", managerId: "", status: statusDefault(config,"staffing","To plan"), counts: {}, assignments:{} }, bookings: Object.fromEntries(BOOKING_TYPES.map(k => [k, { status: "Not required", supplier: "" }])), po: null, drinkOrder:statusDefault(config,"order","To order"), dispatch: "To prepare" };
  }
  function deliveryBeforeArrival(date,arrival) {
    if(!parseDay(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(arrival||""))return null;
    const minutes=Number(arrival.slice(0,2))*60+Number(arrival.slice(3))-30,t=(minutes+1440)%1440;
    return {date:minutes<0?addDays(date,-1):date,time:[Math.floor(t/60),t%60].map(n=>String(n).padStart(2,"0")).join(":")};
  }
  function markChange(event, affectsPO) {
    if (affectsPO && event.po && ["Ready", "Issued"].includes(event.po.status)) event.po.status = "Needs review";
    if (event.dispatch === "Printed") event.dispatch = "Needs reprint";
    if (event.dispatch === "Prepared") event.dispatch = "Needs review";
  }
  function moveEvent(state, eventId, planId) {
    const event = state.events.find(e => e.id === eventId);
    if (!event || !state.plans.some(p => p.id === planId)) throw Error("Choose an existing event and plan.");
    if (event.planId === planId) return event;
    const old = event.planId;
    event.planId = planId;
    for (const e of state.events.filter(e => [old, planId].includes(e.planId))) markChange(e, e.id === eventId);
    return event;
  }
  const itemList = state => state.customItems;
  const venueFor = (state, event) => state.venues.find(v => v.id === event.venueId);
  // Hide columns only; retain calculation data.
  function venueDisplayFields(fields) {
    return fields.filter(name => {
      const labels=String(name).trim().toLowerCase().split(/[\s,/&+-]+/).filter(Boolean);
      return !labels.length || !labels.every(label => /^(?:thalis?|katoris?|trolleys?|trollys?)$/.test(label));
    });
  }
  function hallVenue(v,hall){
 const norm=x=>String(x||"").trim().toLowerCase().replace(/\s+/g," "),m=(v?.hallProfiles||[]).filter(h=>norm(h.name)===norm(hall));
 if(!hall||m.length!==1)return v;
 const h=m[0];return {...v,hire:h.hire||v.hire,band:h.band||v.band,facilities:{...v.facilities,...h.facilities}};
}
  function facilityProfile(venue, fields = FACILITIES) {
    if (!venue) return { hire: "", cclgToOrder: false, facilities: [] };
    const hire = venue.hire || "";
    const noCCLG=venue.facilities?.CCLG?.status==="Not provided";
    const facilities = fields.map(name => {
      const value = venue.facilities?.[name] || {};
      const status=hire==="Dry Hire"&&isCCLGCovered(name)?"Not provided":
       value.status&&value.status!=="Unknown"?value.status:
       noCCLG&&isCCLGCovered(name)?"Not provided":
       name==="Linen"&&hire==="Only Linen"?"Provided":"Unknown";
      return { name, status, amount: hire==="Dry Hire"&&isCCLGCovered(name)?"":value.amount ?? "", note: value.note || "" };
    });
    return { hire, cclgToOrder: ["Dry Hire", "Only Linen"].includes(hire) || facilities.some(x => x.name === "CCLG" && x.status === "Not provided"), facilities };
  }
  // Venue ice review is advisory. Never infer bag quantities, suppliers,
  // chargeable extras or approval from a venue availability flag.
  function iceAvailabilityReview(event,venue){
    const scopes=event?.approvedDrinksPackages?.scopes;
    const booking=event?.bookings?.Ice||{};
    const active=(event?.sessions||[]).filter(s=>{
      if(!(Number(s.pax)>0))return false;
      if(Array.isArray(scopes))return scopes.some(p=>p.sessions?.includes(s.name)&&!["no-drinks","table-only"].includes(p.packageId)&&!["None","TableOnly"].includes(p.calculationMode));
      return !["","no drinks","none","table drinks","table only","table drink package"].includes(String(s.pack||"").trim().toLowerCase());
    });
    const manualOrder=!!event?.ice?.deliveries?.length||Number(booking.unitQty)>0||!!booking.supplier;
    const groups=new Map();
    for(const s of active.length?active:manualOrder?[{name:"Ice order",hall:event?.hall||""}]:[]){
      const hall=String(s.hall||event?.hall||"").trim();
      const key=hall.toLowerCase().replace(/\s+/g," ");
      if(!groups.has(key))groups.set(key,{hall,sessions:[]});
      groups.get(key).sessions.push(s.name);
    }
    const halls=[...groups.values()].map(group=>{
      const profile=hallVenue(venue,group.hall),record=profile?.facilities?.Ice;
      const override=profile?.itemExceptions?.IC10;
      const status=["Provided","Not provided","Limited"].includes(override)?override:["Provided","Not provided","Limited"].includes(record?.status)?record.status:"Unknown";
      return {...group,status,exception:!!override,action:status==="Not provided"?"Arrange Ice PO":status==="Provided"?"Confirm sufficient ice":"Confirm venue availability and any shortage"};
    });
    const needsOrder=halls.some(h=>h.status==="Not provided");
    const needsCheck=halls.some(h=>h.status==="Limited"||h.status==="Unknown");
    const ordered=!!event?.ice?.finalised&&!!event?.ice?.deliveries?.length;
    const label=!halls.length?"":needsOrder?"Ice order required":needsCheck?"Ice availability review":"Venue ice provided — confirm sufficient quantity";
    return {halls,needsOrder,needsCheck,ordered,manualOrder,label};
  }
  function drinkLines(state, event) {
    return event.po?.lines || [];
  }
  const cclgWarehouse=source=>["warehouse","warehouseunit","warehousealc","ragasaanunit"].includes(String(source||"").toLowerCase().replace(/[^a-z]/g,""));
  const cclgUnitLines=event=>[...(event.cclg?.deliveries||[]),...(event.linen?.deliveries||[]),...(event.furniture?.deliveries||[]),...(event.ice?.deliveries||[])].filter(d=>cclgWarehouse(d.source)&&d.order>0);
  function weeklyAllocation(state, plan, { readyOnly = false } = {}) {
    const events = eventList(state, plan), counts = state.stock[plan.id] || {}, rows = new Map(), items = itemList(state);
    const ensure = item => {
      if (!rows.has(item.id)) {
        const stock = countsStock(item) && own(counts, item.id) ? quantity(counts[item.id]) : null;
        rows.set(item.id, { item, stock, remaining: stock, required: 0, unit: 0, direct: 0, picked: 0, topup: 0, by: {}, eventNeeds: {}, sourceNeeds: {} });
      }
      return rows.get(item.id);
    };
    const add = (item, event, amount, toUnit, hall = "", actual=null) => {
      if (!amount) return;
      const r = ensure(item);
      r.required += amount;
      const need=r.eventNeeds[event.id]||={qty:0,unit:0,direct:0};
      if(actual){
        const source=r.sourceNeeds[event.id]||={};
        const key=actual.source+"|"+actual.pack+"|"+actual.unit;
        (source[key]||={...actual,qty:0}).qty+=actual.qty;
      }
      need.qty+=amount;
      if (!toUnit) { r.direct += amount;need.direct+=amount;return; }
      need.unit+=amount;
      const line = r.by[event.id] ||= { qty: 0, picked: 0, topup: r.stock === null ? null : 0, halls: [] };
      r.unit += amount;
      line.qty += amount;
      if (hall) line.halls.push({ hall, qty: amount });
      if (!countsStock(item) || r.stock === null) return;
      const picked = Math.min(r.remaining, amount);
      r.remaining -= picked; r.picked += picked; line.picked += picked;
      r.topup += amount - picked; line.topup += amount - picked;
    };
    for (const event of events) {
      // A saved Drinks PO is already a source for the internal Blue Zone queue.
      // Drafts remain editable; the existing Prepare/Print gates still govern dispatch.
      if (!readyOnly || ["Draft", "Ready", "Issued"].includes(event.po?.status)) {
        for (const line of drinkLines(state, event)) {
          if(line.recipeGlass&&line.toUnit&&event.cclg?.linkedGlassSkus?.includes(String(line.productId)))continue;
          if(readyOnly&&line.toUnit&&!line.recipeGlass&&ccgCoversGlassware(event)&&/\b(?:mocktail|cocktail)\b.*\bglass/i.test(line.item.name))continue;
          const item=line.warehouseItem||line.item;
          const ratio=(line.factor||line.item.pack||1)/(item.pack||1);
          const actual=qty=>({source:line.source||(line.toUnit?"Unit":"Supplier"),qty,unit:line.item.unit,pack:line.item.pack||1});
          if(line.halls?.length && line.halls.reduce((sum,x)=>sum+x.qty,0)===line.qty){
            for(const h of line.halls)add(item,event,h.qty*ratio,line.toUnit,h.hall,actual(h.qty));
          }else add(item,event,line.qty*ratio,line.toUnit,"",actual(line.qty));
        }
      }
      for(const d of cclgUnitLines(event)){
        const alc=/alc/i.test(d.source);
        const order=event.cclg?.deliveries?.includes(d)?event.cclg:event.linen?.deliveries?.includes(d)?event.linen:event.furniture?.deliveries?.includes(d)?event.furniture:event.ice;
        const line=d.lineKey?order?.extraLines?.find(x=>x.key===d.lineKey):order?.lines?.[d.id];
        const sku=line?.sku||d.id,unit=d.pack>1?"crate":"each";
        const variant=String(d.variety||"").trim();
        const slug=variant.toLowerCase().replace(/[^a-z0-9]+/g,"-").slice(0,40);
        const item={id:"cclg-"+sku+"-"+unit+"-"+d.pack+(slug?"-var-"+slug:"")+(alc?"-alc":""),category:ACCESSORIES,unit,pack:d.pack,name:d.name+(variant?" · "+variant:"")+(alc?" · Warehouse-ALC":"")};
        add(item,event,d.order,true,d.hall);
      }
      const ice=event.bookings?.Ice;
      if(!event.ice?.deliveries?.length&&ice?.supplier==="Warehouse / Unit"&&ice.status!=="Not required"&&quantity(ice.unitQty)>0){
        const item={id:"unit-ice-bags",category:ACCESSORIES,unit:"bag",pack:1,name:"Ice (bags)"};
        add(item,event,quantity(ice.unitQty),true,event.hall||"");
      }
      // Office additions are explicit extra demand, not another PO copy.
      // Match the exact catalogue ID/pack so base PO and Office draw one stock balance.
      const officeKeys=new Set();
      for(const x of event.officeBlueDemand||[]){
        const item=x?.item;
        if(!x?.key||officeKeys.has(x.key)||!item?.id||!item.category||!Number.isSafeInteger(x.qty)||x.qty<=0||!Number.isSafeInteger(item.pack)||item.pack<1)continue;
        officeKeys.add(x.key);
        const r=ensure(item);
        add(item,event,x.qty,true,x.hall||"");
        const line=r.by[event.id];
        line.officeQty=(line.officeQty||0)+x.qty;
        (line.officeKeys||=[]).push(x.key);
      }
      for (const x of [...event.extras,...(event.cclg?.finalised||event.cclg?.deliveries?.length?[]:event.ccgUnit||[])]) {
        const item = items.find(i => i.id === x.itemId && i.category === ACCESSORIES);
        if (item) {
          const variant=String(x.variant||"").trim();
          const named=variant?{...item,id:item.id+"-variant-"+variant.toLowerCase().replace(/[^a-z0-9]+/g,"-").slice(0,55),name:item.name+" · "+variant}:item;
          add(named,event,quantity(x.qty),true,x.hall);
         }
      }
    }
    return [...rows.values()].sort((a, b) => CATEGORIES.indexOf(a.item.category) - CATEGORIES.indexOf(b.item.category) || a.item.name.localeCompare(b.item.name));
  }
  function ccgCoversGlassware(e){
    const b=e.bookings?.CCG;
    return !!b?.supplier&&["Supplier assigned","Order sent","Confirmed"].includes(b.status);
  }
  const shortageRows=rows=>rows.filter(r=>countsStock(r.item)&&r.unit&&(r.stock===null||r.topup>0));
  // Compare unit equipment only where an Admin entered an inventory quantity.
  // Inventory is in individual pieces: a crate of 24 glasses consumes 24.
  // No product inventory record means no alert, not zero stock.
  function unitInventoryAlerts(state,plan,{readyOnly=true}={}){
   const inventory=state?.unitInventory||{},entries=Object.entries(inventory).filter(([,x])=>Number.isSafeInteger(x?.qty)&&x.qty>=0);
   if(!entries.length)return [];
   const clean=name=>String(name||"").toLowerCase().replace(/\s*·\s*warehouse-alc$/i,"").replace(/[^a-z0-9]+/g," ").trim();
   const byName=new Map();
   for(const [id,x] of entries){
    const key=clean(x.name),list=byName.get(key)||[];list.push(id);byName.set(key,list);
   }
   const totals=new Map();
   for(const r of weeklyAllocation(state,plan,{readyOnly})){
    if(r.item.category!==ACCESSORIES||!r.unit)continue;
    const matched=/^(?:stock|cclg)-(\d+)-(?:each|crate|case|bottle|unit)-/.exec(String(r.item.id));
    let id=matched?.[1]||"";
    if(!Object.hasOwn(inventory,id)){
     const candidates=byName.get(clean(r.item.name))||[];
     id=candidates.length===1?candidates[0]:"";
    }
    if(!id||!Object.hasOwn(inventory,id))continue;
    const product=inventory[id],needed=r.unit*Math.max(1,Number(r.item.pack)||1);
    const current=totals.get(id)||{id,name:product.name,available:product.qty,required:0,byEvent:{}};
    current.required+=needed;
    for(const [eventId,line] of Object.entries(r.by||{}))current.byEvent[eventId]=(current.byEvent[eventId]||0)+line.qty*Math.max(1,Number(r.item.pack)||1);
    totals.set(id,current);
   }
   // Finance additions already reviewed for dispatch contribute once, using
   // exact product ID and piece quantity. Do not use description matching.
   const eventIds=new Set(eventList(state,plan).map(e=>e.id)),seenExtras=new Set();
   for(const x of state.financeInventory?.demand||[]){
    if(!eventIds.has(x.eventId)||!Object.hasOwn(inventory,x.productId)||!Number.isSafeInteger(x.quantity)||x.quantity<=0||seenExtras.has(x.extraId))continue;
    seenExtras.add(x.extraId);
    const p=inventory[x.productId],current=totals.get(x.productId)||{id:x.productId,name:p.name,available:p.qty,required:0,byEvent:{}};
    current.required+=x.quantity;current.financeRequired=(current.financeRequired||0)+x.quantity;
    current.byEvent[x.eventId]=(current.byEvent[x.eventId]||0)+x.quantity;
    totals.set(x.productId,current);
   }
   return [...totals.values()].filter(x=>x.required>x.available).map(x=>({...x,shortage:x.required-x.available})).sort((a,b)=>a.name.localeCompare(b.name));
  }
  const stockCategory=category=>({
    "Garnishes":"Garnishes","Syrups and purées":"Purées & syrups",
    [ACCESSORIES]:"CCLG & equipment","Alcohol":"Drinks · alcohol"
  })[category]||"Drinks · "+category.toLowerCase();
  function routeRows(event){
    const found=new Map();
    for(const line of event.po?.lines||[]){
      if(!line.productId||!countsStock(line.item)||event.po.lines.some(x=>x.productId===line.productId&&(x.source==="warehouse-alc"||String(x.source).startsWith("vendor:"))))continue;
      const p=line.packs||{Unit:{factor:line.factor||1,unit:line.item.unit},Supplier:{factor:line.factor||1,unit:line.item.unit},Majestics:{factor:line.factor||1,unit:line.item.unit}};
      if(!p.Unit.factor)continue;
      const r=found.get(line.productId)||{id:line.productId,item:line.warehouseItem||line.item,group:stockCategory(line.item.category),packs:p,totalBase:0,warehouseQty:0,directSource:line.directSource||"Supplier",halls:new Map()};
      r.totalBase+=line.qty*(line.factor||1);
      if(line.toUnit)r.warehouseQty+=line.qty;
      else r.directSource=line.source==="Majestics"?"Majestics":"Supplier";
      for(const h of line.halls||[])r.halls.set(h.hall,(r.halls.get(h.hall)||0)+h.qty*(line.factor||1));
      found.set(line.productId,r);
    }
    return [...found.values()].sort((a,b)=>a.group.localeCompare(b.group)||a.item.name.localeCompare(b.item.name));
  }
  function canRoute(r,warehouseQty,directSource){
    const w=r.packs.Unit.factor,d=r.packs[directSource]?.factor,unit=warehouseQty*w,direct=r.totalBase-unit;
    if(!Number.isSafeInteger(warehouseQty)||warehouseQty<0||!w||!d||direct<0||direct%d)return false;
    if(r.halls.size<2)return true;
    if(!unit)return [...r.halls.values()].every(n=>n%d===0);
    if(!direct)return [...r.halls.values()].every(n=>n%w===0);
    return w===d&&[...r.halls.values()].every(n=>n%w===0);
  }
  function stockMatch(state,plan){
    const stock=state.stock[plan.id]||{},week=new Map(weeklyAllocation(state,plan).map(r=>[r.item.id,r]));
    const matches=[];
    for(const event of eventList(state,plan)){
      if(!event.po||["Deleted","Needs review"].includes(event.po.status))continue;
      const rows=routeRows(event);
      const notes=rows.map(r=>{
        const key=r.item.id,row=week.get(key),count=own(stock,key)?quantity(stock[key]):null;
        const reserved=Math.max(0,(row?.unit||0)-(row?.by?.[event.id]?.qty||0));
        const available=count===null?null:Math.max(0,Math.floor(count-reserved));
        const factor=r.packs.Unit.factor,max=available===null?0:Math.min(available,Math.floor(r.totalBase/factor));
        let suggested=0;
        // The repeating pack compatibility period is at most the direct pack size.
        const floor=Math.max(r.warehouseQty+1,max-(r.packs[r.directSource]?.factor||1));
        for(let x=max;x>=floor;x--)if(canRoute(r,x,r.directSource)){suggested=x;break;}
        if(!suggested&&max>=r.warehouseQty&&canRoute(r,r.warehouseQty,r.directSource))suggested=r.warehouseQty;
        return {line:r,available,covered:Math.min(1,Math.max(suggested,Math.min(max,r.warehouseQty))*factor/r.totalBase),suggested,canMove:suggested>r.warehouseQty};
      });
      const groups=[["All drinks PO items",notes],...[...new Set(notes.map(n=>n.line.group))].map(g=>[g,notes.filter(n=>n.line.group===g)])];
      for(const [scope,items] of groups){
        if(!items.length||!items.some(i=>i.canMove))continue;
        const score=items.reduce((s,n)=>s+n.covered,0)/items.length;
        matches.push({event,scope,score,lines:items.length,known:items.filter(n=>n.available!==null).length,movable:items.filter(n=>n.canMove).length,
          changes:Object.fromEntries(items.filter(n=>n.canMove).map(n=>[n.line.id,n.suggested]))});
      }
    }
    return matches.sort((a,b)=>b.score-a.score||b.movable-a.movable||a.event.date.localeCompare(b.event.date));
  }
  // Presentation only: keep all underlying workflow/approval/routing states intact.
  function completionCode(complete,dispatched=false,applicable=true){return !applicable?"—":!complete?"N":dispatched?"PE":"Y";}
  function staffingCompletion(e){
   const s=e.staffing||{},counts=s.counts||{};
   if(!Object.values(counts).some(n=>Number(n)>0))return completionCode(false,false,s.status!=="Not required");
   const shifts=[...(e.waiterShifts||[]).map(r=>({...r,role:r.role||"Floor waiter"})),...(e.barShifts||[]).map(r=>({...r,role:r.role||"Bar staff"})),...(e.specialShifts||[])];
   const canonical=k=>canonicalStaffRole(k);
   const matches=(k,r)=>canonical(r.role||"Floor waiter")===canonical(k);
   const ready=Object.entries(counts).every(([k,n])=>{
    if(!Number(n))return true;
    if(k==="Event Manager")return Number(n)===(s.managerId?1:0)+(s.managerAssignments||[]).length;
    if(k==="Chef")return Number(n)===(s.chefAssignments||[]).reduce((sum,r)=>sum+Number(r.count||0),0)&&(s.chefAssignments||[]).every(r=>r.agencyId||s.teamId);
    const actual=shifts.filter(r=>matches(k,r));
    return actual.length>0&&actual.reduce((sum,r)=>sum+Number(r.count||0),0)===Number(n)&&actual.every(r=>r.start&&r.end&&(r.agencyId||s.roleAgencies?.[canonical(k)]||s.teamId));
   });
   return completionCode(ready);
  }
  function orderCompletion(e,kind){
   const key=({CCLG:"cclg",Linen:"linen",Furniture:"furniture",Ice:"ice"})[kind];
   const po=kind==="Drinks"?e.po:e[key],booking=e.bookings?.[kind==="CCLG"?"CCG":kind];
   if(!po)return completionCode(false,false,booking?.status!=="Not required");
   const complete=kind==="Drinks"?["Draft","Ready","Issued"].includes(po.status):!!po.finalised&&!(po.routingUpdates||[]).length;
   // Legacy booking flags do not constitute a successful print or mail receipt.
   return completionCode(complete);
  }
  function dispatchCompletion(e){return completionCode(["Prepared","Printed"].includes(e.dispatch),e.dispatch==="Printed",!!e.hasUnit||!!e.blueItemCount||!!e.manualCount);}
  function taskTone(label) {
    if(label==="N")return "red";
    if(label==="Y")return "green";
    if(label==="PE")return "blue";
    if(label==="—")return "grey";
    if (/overdue|reprint|resend|redistribute|reapproval/i.test(label)) return "red";
    if (/review|approval pending/i.test(label)) return "amber";
    if (["Not required", "Not recorded"].includes(label)) return "grey";
    if (["Confirmed", "Ready", "Issued", "Printed", "Supplier assigned"].includes(label)) return "green";
    if (/awaiting|sent|prepared|planned|draft/i.test(label)) return "blue";
    return "amber";
  }
  function dueLabel(plan, work, status, now) {
    if (["Not required", "Confirmed", "Ready", "Printed", "Issued"].includes(status)) return status;
    const monday = periodRange("Mon–Sun", plan.start).start;
    const day = { staffing: addDays(monday, -3), order: monday, unit: addDays(monday, 1) }[work];
    if (day && now > day && /^(To plan|To order|To prepare|Not printed)$/.test(status)) return status + " · Overdue";
    return status;
  }
  const api = { workflows,tones,workflowRows,statusDefault,availableStatuses, STAFF, LEGACY_STAFF, canonicalStaffRole, roleKeys, staffCount, staffAssignment, staffRoles, autoRange, nextPeriod, datePlan, planForDate, fiveWeekGroups, DRINKS, ACCESSORIES, CATEGORIES, PACKAGES, HIRE, FACILITY_STATES, BOOKING_TYPES, BOOKING_STATES, STAFF_STATES, ORDER_STATES, ROUTES,
    own, quantity, clone, can, parseDay, addDays, deliveryBeforeArrival, periodLength, periodRange, contains, eventList, blankPO, blankEvent, markChange, moveEvent,
    itemList, venueFor, hallVenue, facilityProfile, venueDisplayFields, iceAvailabilityReview, drinkLines, cclgUnitLines, weeklyAllocation, ccgCoversGlassware, countsStock, shortageRows, unitInventoryAlerts, stockCategory, routeRows, canRoute, stockMatch, taskTone, dueLabel,completionCode,staffingCompletion,orderCompletion,dispatchCompletion };
  root.WeeklyPlanning = api;
})(globalThis);
