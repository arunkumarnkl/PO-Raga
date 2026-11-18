(function (root) {
  "use strict";

  const STAFF = ["Floor waiter","Bar staff","Bartender","Flairtender","Hostess","Butler","Wine waiter","Mixologist","Event Manager"];
  const LEGACY_STAFF = ["Cloakroom attendant"];
  const ROLE_ALIASES = {"Floor waiter":["Floor staff","Waiter","Porter"],"Event Manager":["Floor manager","Manager","Supervisor"],"Bar staff":["Bar Back"],"Flairtender":["Flair Bartender"]};
  const roleKeys = role => [role,...(Object.hasOwn(ROLE_ALIASES,role)?ROLE_ALIASES[role]:[])];
  const staffCount = (staff,role) => Math.max(0,Number(roleKeys(role).map(k=>staff?.counts?.[k]).find(v=>v!==undefined)||0));
  const staffAssignment = (staff,role) => roleKeys(role).map(k=>staff?.assignments?.[k]).find(Boolean)||"";
  const staffRoles = staff => [...STAFF,...LEGACY_STAFF.filter(k=>staffCount(staff,k)||staffAssignment(staff,k))];
  const DRINKS = ["Water", "Juice", "Fizzy drinks", "Mixers", "Alcohol", "Garnishes", "Syrups and purées", "Other drinks"];
  const ACCESSORIES = "Accessories and equipment";
  const CATEGORIES = [...DRINKS, ACCESSORIES];
  const PACKAGES = ["Full", "Table drinks", "Reception", "No drinks"];
  const HIRE = ["", "Dry Hire", "Full Hire", "Only Linen", "Limited Availability"];
  const FACILITY_STATES = ["Unknown", "Provided", "Limited", "Not provided"];
  const FACILITIES = ["CCLG", "Ice", "Linen", "Cutlery", "Crockery", "Glassware", "Cloakroom", "Furniture", "Chairs", "Tables", "Hot water", "Ramekins", "Jugs"];
  const BOOKING_TYPES = ["CCG", "Linen", "Ice"];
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
    Planner: ["plan:view"]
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
  const sortedEvents = list => [...list].sort((a, b) => a.date.localeCompare(b.date) || String(a.no||"").localeCompare(String(b.no||""), undefined, { numeric: true }));
  const eventList = (state, plan, browseDates = false) => sortedEvents(state.events.filter(e => browseDates ? contains(plan, e.date) : e.planId === plan.id));
  const blankPO = () => ({ status: "Draft", route: "", categories: [], lines: {}, orderStatus: "To order" });
  function blankEvent(id, planId, date) {
    return { id, planId, date, no: "", manualNo:false, title: "", venueId: "", plannerId: "", dayContactId: "", dayName: "", dayPhone: "",
      hall: "", sessions: [], extras: [], ccgUnit:[], staffing: { teamId: "", managerId: "", status: "To plan", counts: {}, assignments:{} }, bookings: Object.fromEntries(BOOKING_TYPES.map(k => [k, { status: "Not required", supplier: "" }])), po: null, dispatch: "To prepare" };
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
  function facilityProfile(venue, fields = FACILITIES) {
    if (!venue) return { hire: "", cclgToOrder: false, facilities: [] };
    const hire = venue.hire || "";
    const facilities = fields.map(name => {
      const value = venue.facilities?.[name] || {};
      const status = value.status && value.status !== "Unknown" ? value.status : hire === "Dry Hire" ? "Not provided" : name === "Linen" && hire === "Only Linen" ? "Provided" : "Unknown";
      return { name, status, amount: value.amount ?? "", note: value.note || "" };
    });
    return { hire, cclgToOrder: ["Dry Hire", "Only Linen"].includes(hire) || facilities.some(x => x.name === "CCLG" && x.status === "Not provided"), facilities };
  }
  function drinkLines(state, event) {
    return event.po?.lines || [];
  }
  function weeklyAllocation(state, plan, { readyOnly = false } = {}) {
    const events = eventList(state, plan), counts = state.stock[plan.id] || {}, rows = new Map(), items = itemList(state);
    const ensure = item => {
      if (!rows.has(item.id)) {
        const stock = own(counts, item.id) ? quantity(counts[item.id]) : null;
        rows.set(item.id, { item, stock, remaining: stock, required: 0, unit: 0, direct: 0, picked: 0, topup: 0, by: {}, eventNeeds: {} });
      }
      return rows.get(item.id);
    };
    const add = (item, event, amount, toUnit, hall = "") => {
      if (!amount) return;
      const r = ensure(item);
      r.required += amount;
      const need=r.eventNeeds[event.id]||={qty:0,unit:0,direct:0};
      need.qty+=amount;
      if (!toUnit) { r.direct += amount;need.direct+=amount;return; }
      need.unit+=amount;
      const line = r.by[event.id] ||= { qty: 0, picked: 0, topup: r.stock === null ? null : 0, halls: [] };
      r.unit += amount;
      line.qty += amount;
      if (hall) line.halls.push({ hall, qty: amount });
      if (r.stock === null) return;
      const picked = Math.min(r.remaining, amount);
      r.remaining -= picked; r.picked += picked; line.picked += picked;
      r.topup += amount - picked; line.topup += amount - picked;
    };
    for (const event of events) {
      if (!readyOnly || ["Ready", "Issued"].includes(event.po?.status)) {
        for (const line of drinkLines(state, event)) {
          if(line.toUnit&&ccgCoversGlassware(event)&&/\b(?:mocktail|cocktail)\b.*\bglass/i.test(line.item.name))continue;
          if(line.halls?.length && line.halls.reduce((sum,x)=>sum+x.qty,0)===line.qty){for(const h of line.halls)add(line.item,event,h.qty,line.toUnit,h.hall);}else add(line.item, event, line.qty, line.toUnit);
        }
      }
      for (const x of [...event.extras,...(event.ccgUnit||[])]) {
        const item = items.find(i => i.id === x.itemId && i.category === ACCESSORIES);
        if (item) add(item, event, quantity(x.qty), true, x.hall);
      }
    }
    return [...rows.values()].sort((a, b) => CATEGORIES.indexOf(a.item.category) - CATEGORIES.indexOf(b.item.category) || a.item.name.localeCompare(b.item.name));
  }
  function ccgCoversGlassware(e){
    const b=e.bookings?.CCG;
    return !!b?.supplier&&["Supplier assigned","Order sent","Confirmed"].includes(b.status);
  }
  function stockMatch(state, plan) {
    const stock = state.stock[plan.id] || {};
    return eventList(state, plan).flatMap(event => {
      const by=new Map();
      for(const x of drinkLines(state,event)){if(ccgCoversGlassware(event)&&/\b(?:mocktail|cocktail)\b.*\bglass/i.test(x.item.name))continue;by.set(x.item.id,(by.get(x.item.id)||0)+x.qty);}
      const lines=[...by].map(([id,qty])=>({item:{id},qty}));
      if (!lines.length || lines.some(x => !own(stock, x.item.id))) return [];
      const score = lines.reduce((s, x) => s + Math.min(1, stock[x.item.id] / x.qty), 0) / lines.length;
      return [{ event, score, lines: lines.length }];
    }).sort((a, b) => b.score - a.score || a.event.date.localeCompare(b.event.date));
  }
  function taskTone(label) {
    if (/overdue/i.test(label)) return "red";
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
  const api = { STAFF, LEGACY_STAFF, roleKeys, staffCount, staffAssignment, staffRoles, autoRange, nextPeriod, datePlan, planForDate, DRINKS, ACCESSORIES, CATEGORIES, PACKAGES, HIRE, FACILITY_STATES, BOOKING_TYPES, BOOKING_STATES, STAFF_STATES, ORDER_STATES, ROUTES,
    own, quantity, clone, can, parseDay, addDays, periodLength, periodRange, contains, eventList, blankPO, blankEvent, markChange, moveEvent,
    itemList, venueFor, facilityProfile, drinkLines, weeklyAllocation, ccgCoversGlassware, stockMatch, taskTone, dueLabel };
  root.WeeklyPlanning = api;
})(globalThis);
