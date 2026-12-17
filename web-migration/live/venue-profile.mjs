export const VENUE_FACILITIES=Object.freeze({
 cclg:"CCLG",ice:"Ice",linen:"Linen",cutlery:"Cutlery",crockery:"Crockery",glassware:"Glassware",
 cloakroom:"Cloakroom",furniture:"Furniture",chairs:"Chairs",tables:"Tables",hot_water:"Hot water"
});
export const VENUE_HIRE_TYPES=Object.freeze(["Dry Hire","Full Hire","Only Linen","Limited Availability"]);
const prefix="facility:";
const norm=x=>String(x??"").trim().replace(/\s+/g," ");
const key=x=>norm(x).toLowerCase().replace(/[^a-z0-9]+/g,"");
const unknown=/^(?:32(?:\.0+)?|0(?:\.0+)?|\?+|unknown|n\/?a|null|none|-)?$/i;
export function venueMatrix(rows){
 const header=rows[0].map(String);
 for(const field of ["hire_type",...Object.keys(VENUE_FACILITIES)])if(!header.includes(field))header.push(field);
 return [header,...rows.slice(1).map(row=>header.map((column,i)=>row[i]??(column==="hire_type"?venueProfile(Object.fromEntries(rows[0].map((k,j)=>[k,row[j]]))).hireType:"")))];
}
export function appendVenueFacility(matrix,raw){
 const label=norm(raw);
 if(label.length<2||label.length>48||!/^[A-Za-z0-9][A-Za-z0-9 &()/_-]*$/.test(label))throw Error("INVALID_VENUE_FACILITY");
 const rows=venueMatrix(matrix),header=rows[0],field=prefix+label;
 if(header.filter(x=>x.startsWith(prefix)).length>=25)throw Error("VENUE_FACILITY_LIMIT");
 if(header.some(x=>key(x.startsWith(prefix)?x.slice(prefix.length):x)===key(label))||Object.values(VENUE_FACILITIES).some(x=>key(x)===key(label)))throw Error("DUPLICATE_VENUE_FACILITY");
 header.push(field);
 for(const row of rows.slice(1))row.push("");
 return {rows,recordKey:field,before:null,after:{field,label}};
}
export function facilityState(value){
 const s=norm(value);
 if(unknown.test(s))return {status:"unknown"};
 if(/^(venue|yes|available|provided|venue provides|included)$/i.test(s))return {status:"provided"};
 if(/^limited\b/i.test(s))return {status:"limited",detail:s.slice(0,120)};
 if(/^(?:no|not provided|not available|unavailable|raga|ragasaan|ragasaan to arrange|to order)$/i.test(s))return {status:"arrange"};
 return {status:"check",detail:s.slice(0,120)};
}
export function venueProfile(record){
 const stored=norm(record.hire_type);
 const hireType=VENUE_HIRE_TYPES.find(t=>key(t)===key(stored))||(!stored&&/\bdry[ -]hire\b/i.test(norm(record.remarks))?"Dry Hire":"");
 const fields=[...Object.entries(VENUE_FACILITIES),...Object.keys(record).filter(k=>k.startsWith(prefix)).map(k=>[k,k.slice(prefix.length)])];
 const facilities=fields.map(([id,label])=>{
  const state=facilityState(record[id]);
  return {id,label,...(id==="linen"&&hireType==="Only Linen"&&state.status==="unknown"?{status:"provided"}:state)};
 });
 return {hireType,cclgToOrder:["Dry Hire","Only Linen"].includes(hireType)||facilities[0].status==="arrange",facilities};
}

// The original venue master used hall_name for its two venue profiles.
// Map only exact legacy labels, not real hall names or newer profiles.
export function legacyVenuePlanningFields(record,duplicateId=false){
 const raw=String(record?.hall_name??"").trim(),label=raw.toLowerCase();
 const band=label==="premium"?"Regular":label==="elite"?"Premium":"";
 return {band:duplicateId?"":band,halls:band?[]:raw.split(/[,;|]/).map(x=>x.trim()).filter(x=>!unknown.test(x))};
}

// Single profile overlay shared by both the existing PO venue picker and Planning.
export async function loadVenueOverlays(db){
 try{
  const row=await db.prepare("SELECT payload FROM weekly_planning_state WHERE singleton=1").first();
  return row?JSON.parse(row.payload)?.venueProfiles||{}:{};
 }catch(e){if(/no such table: weekly_planning_state/i.test(e.message))return {};throw e;}
}
