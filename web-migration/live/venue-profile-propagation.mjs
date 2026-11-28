function canonicalVenueValue(v){return Array.isArray(v)?v.map(canonicalVenueValue):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonicalVenueValue(v[k])])):v}
function sameVenueValue(a,b){return JSON.stringify(canonicalVenueValue(a??null))===JSON.stringify(canonicalVenueValue(b??null))}
export function changedVenueProfiles(before,after){return [...new Set([...Object.keys(before||{}),...Object.keys(after||{})])].filter(id=>!sameVenueValue(before?.[id],after?.[id]))}
export function refreshVenueBookingDefaults(previous,event,{today,locked=false,linked=false,oldDefault,newDefault}){
 const unchanged=reason=>({event,changes:[],reason});
 if(!previous||previous.venueId!==event.venueId||previous.date!==event.date||!sameVenueValue(previous.sessions,event.sessions)||previous.hall!==event.hall)return unchanged("EVENT_DETAILS_CHANGED");
 if(!event.date||event.date<today)return unchanged("HISTORICAL_EVENT");
 if(locked||linked||["Prepared","Printed","Needs reprint","Needs review"].includes(previous.dispatch)||previous.readyRevision||["Ready","Issued","Confirmed","Ordered","Sent"].includes(previous.drinkOrder)||["cclg","linen","furniture","ice"].some(k=>previous[k]||event[k]))return unchanged("OPERATIONAL_RECORD_EXISTS");
 if(!sameVenueValue(previous.staffing,event.staffing))return unchanged("STAFFING_CHANGED");
 const bookings={...event.bookings},changes=[];
 for(const kind of ["CCG","Linen","Furniture","Ice"]){
  const old=previous.bookings?.[kind],current=event.bookings?.[kind];
  if(!old||!current||old.userSet||current.userSet||old.supplier||current.supplier||old.supplierOverridden||current.supplierOverridden||old.unitQty||current.unitQty||!sameVenueValue(old,current))continue;
  const a=oldDefault(kind),b=newDefault(kind);
  if(!["Not required","To assign","Check availability"].includes(a)||!["Not required","To assign","Check availability"].includes(b)||old.status!==a||a===b)continue;
  bookings[kind]={...current,status:b};changes.push({kind,before:a,after:b});
 }
 return changes.length?{event:{...event,bookings},changes,reason:"UPDATED"}:unchanged("NO_ELIGIBLE_DEFAULT_CHANGE");
}
