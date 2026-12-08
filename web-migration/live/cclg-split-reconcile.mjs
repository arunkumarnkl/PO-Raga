import {items,venueRoute,unitRoute,isDryHire,suggestedRoute,cclgQuantity,glassCrateSize,deliveryRows,hallRouteDecision,routedHallDeliveries,reuseWithinHall,compareSplitDeliveries} from "./public/cclg-engine.mjs";
import "./public/planning-engine.mjs";
const E=globalThis.WeeklyPlanning;
export const hasSplitRoutes=order=>[...Object.values(order?.lines||{}),...(order?.extraLines||[])].some(l=>l.hallRoutes?.length);
export function reconcileNewSplitCCLG(event,order,venue,{rules={},routingRules=[],ingredients={}}={}){
 if(!event||!venue||!order?.finalised||!hasSplitRoutes(order))return ["Invalid split order."];
 if(!Array.isArray(event.sessions)||!event.sessions.length)return ["Missing Planning sessions."];
 if(Object.keys(order.sessions||{}).length!==event.sessions.length||event.sessions.some(s=>!Object.hasOwn(order.sessions,s.name)))return ["Order meal sessions differ from Planning."];
 const context={...event,smartRoutingRules:routingRules,cclgInputs:{}};
 const errors=[],expected=[];
 const entries=[...Object.entries(order.lines||{}).map(([id,saved])=>({id,saved,lineKey:""})),...(order.extraLines||[]).filter(l=>l.baseId).map(saved=>({id:saved.baseId,saved,lineKey:saved.key}))];
 for(const {id,saved,lineKey} of entries){
  if(!Object.hasOwn(items,id)){errors.push("Unknown item.");continue;}
  const cells=event.sessions.map(s=>{
   const settings=order.sessions[s.name],hall=settings.hall||s.hall||event.hall||venue.name||"";
   const qty=lineKey?(saved.qty?.[s.name]||0):(settings.qty?.[id]??cclgQuantity(id,s,settings,rules).quantity);
   return {hall,qty};
  });
  const routeForHall=hall=>{
   const profile=E.hallVenue(venue,hall);
   const category=items[id][0];
   if(!saved.autoRoute){
    if(saved.source===venueRoute&&category!=="Ice"&&(isDryHire(venue)||isDryHire(profile)))errors.push("Dry Hire cannot supply "+id+" / "+hall);
    return saved.source;
   }
   const suggested=suggestedRoute(id,context,profile,saved);
   if(suggested===venueRoute&&(category==="Ice"||!isDryHire(venue)&&!isDryHire(profile)))return venueRoute;
   if(id==="BOWLFORK")return unitRoute;
   if(order.defaultSupplier)return order.defaultSupplier;
   return suggested===venueRoute&&(isDryHire(venue)||isDryHire(profile))?unitRoute:suggested||event.bookings?.CCG?.supplier||unitRoute;
  };
  const d=hallRouteDecision(cells,routeForHall),hallRoutes=d.mixed&&saved.autoRoute?d.routes:[];
  if(d.routes.some(r=>!r.hall||!r.source))errors.push("Missing hall or source: "+id);
  const sku=saved.sku||(lineKey?order.lines[id]?.sku:"")||"";
  const product=ingredients[sku],pack=items[id][0]==="Glass Ware"&&product?Math.max(1,glassCrateSize(product)):1;
  const deliveries=routedHallDeliveries(cells,pack,reuseWithinHall(id,saved,order),routeForHall);
  expected.push({id,lineKey,saved,hallRoutes,deliveries});
 }
 return [...errors,...compareSplitDeliveries(order,expected)];
}
