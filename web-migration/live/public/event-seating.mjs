import {mealServiceMatches} from "./run-sheet-model.mjs";
import {counterServiceKind,counterFields} from "./session-service.mjs";
/* Event-scoped seating and dietary requirements. Seat 0 denotes whole-table instructions. */
export function validateSeating(value,sessions=[],defaultHall=""){
 if(value===undefined)return true;
 if(!Array.isArray(value)||value.length>250)return false;
 const scopes=new Set(sessions.map(s=>JSON.stringify([s.name,s.hall||defaultHall||""])));
 const ids=new Set(),numbers=new Set();
 const str=(v,max,nonempty=false)=>typeof v==="string"&&v.length<=max&&!/[\x00-\x1f]/.test(v)&&(!nonempty||v.trim().length>0);
 const shape=(v,keys)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k));
 for(const t of value){
  if(!shape(t,["id","session","hall","number","capacity","requirements","layout"])||!str(t.id,64,true)||!/^[a-z0-9-]+$/i.test(t.id)||ids.has(t.id)||!str(t.session,80,true)||!str(t.hall,100)||!scopes.has(JSON.stringify([t.session,t.hall]))||!str(t.number,20,true)||!Number.isInteger(t.capacity)||t.capacity<1||t.capacity>100||!Array.isArray(t.requirements)||t.requirements.length>t.capacity+1)return false;
  if(t.layout!==undefined&&(!shape(t.layout,["x","y","rotation","shape"])||!["x","y","rotation"].every(k=>Number.isInteger(t.layout[k]))||t.layout.x<40||t.layout.x>960||t.layout.y<40||t.layout.y>960||t.layout.rotation<0||t.layout.rotation>=360||!["round","rectangle","cabaret","theatre"].includes(t.layout.shape)))return false;
  const key=JSON.stringify([t.session,t.hall,t.number.trim().toLowerCase()]);if(numbers.has(key))return false;ids.add(t.id);numbers.add(key);
  const seats=new Set();
  for(const r of t.requirements){
   if(!shape(r,["seat","diet","allergy","notes","guestName"])||!Number.isInteger(r.seat)||r.seat<0||r.seat>t.capacity||seats.has(r.seat)||!str(r.diet,120)||!str(r.allergy,180)||!str(r.notes,240)||(r.guestName!==undefined&&(!str(r.guestName,100)||(r.seat===0&&r.guestName.trim())))||![r.diet,r.allergy,r.notes].some(s=>s.trim()))return false;
   seats.add(r.seat);
  }
 }
 return true;
}
export function seatingReport(tables=[]){
 return tables.map(t=>({...t,requirements:[...t.requirements].sort((a,b)=>a.seat-b.seat),affected:affectedSeats(t)})).sort((a,b)=>a.session.localeCompare(b.session)||a.hall.localeCompare(b.hall)||a.number.localeCompare(b.number,undefined,{numeric:true}));
}

export function activeRequirements(t){return (t.requirements||[]).filter(r=>[r.diet,r.allergy,r.notes].some(s=>typeof s==="string"&&s.trim())&&Number.isInteger(r.seat)&&r.seat>=0&&r.seat<=t.capacity);}
export function affectedSeats(t){const rows=activeRequirements(t);return rows.some(r=>r.seat===0)?Math.max(0,Number(t.capacity)||0):new Set(rows.map(r=>r.seat)).size;}
export function dietaryTotals(tables){
 const totals=new Map();
 for(const t of tables){
  const rows=activeRequirements(t),categories=new Map();
  for(const r of rows)for(const category of String(r.diet||"").split(/[,;]+/).map(s=>s.trim()).filter(Boolean)){
   const key=category.toLowerCase();if(!categories.has(key))categories.set(key,{label:category,seats:new Set()});
   const seats=categories.get(key).seats;
   if(r.seat===0)for(let i=1;i<=t.capacity;i++)seats.add(i);else seats.add(r.seat);
  }
  for(const [key,{label,seats}] of categories){const v=totals.get(key)||{label,count:0};v.count+=seats.size;totals.set(key,v);}
 }
 return [...totals.values()].sort((a,b)=>a.label.localeCompare(b.label));
}
export function defaultLayout(index,count){
 const cols=Math.max(1,Math.ceil(Math.sqrt(count||1))),rows=Math.max(1,Math.ceil((count||1)/cols));
 return {x:Math.round(70+860*((index%cols)+0.5)/cols),y:Math.round(70+860*(Math.floor(index/cols)+0.5)/rows),rotation:0,shape:"round"};
}
export function withoutGuestNames(tables=[]){return tables.map(t=>({...t,requirements:(t.requirements||[]).map(({guestName,...r})=>r)}));}

export function generateSessionTables(existing,sessions,session,hall,capacity,shape,idFactory,defaultHall=""){
 const source=sessions.find(s=>s.name===session&&(s.hall||defaultHall||"")===hall);
 if(!source||!Number.isInteger(Number(source.pax))||Number(source.pax)<1)throw Error("Set the session guest count before generating tables.");
 if(!Number.isInteger(capacity)||capacity<1||capacity>20||!["round","rectangle","cabaret","theatre"].includes(shape))throw Error("Choose a seating type and 1–20 guests per table.");
 const scoped=existing.filter(t=>t.session===session&&t.hall===hall),covered=scoped.reduce((n,t)=>n+t.capacity,0),needed=Math.max(0,Number(source.pax)-covered),count=Math.ceil(needed/capacity);
 if(existing.length+count>250)throw Error("This event exceeds the current 250-table limit.");
 const used=new Set(scoped.map(t=>t.number.toLowerCase())),next=[...existing];let n=1;
 for(let i=0;i<count;i++){while(used.has(String(n)))n++;const number=String(n++);used.add(number);const layout={...(shape==="theatre"?{x:500,y:Math.round(70+860*(scoped.length+i+0.5)/(scoped.length+count)),rotation:0}:defaultLayout(scoped.length+i,scoped.length+count)),shape};next.push({id:idFactory(),session,hall,number,capacity:Math.min(capacity,needed-i*capacity),requirements:[],layout});}
 return next;
}

export const FLOOR_FIXTURE_TYPES=["Stage","Buffet table","Bar","Live counter","Dance floor","Entrance","DJ / AV","Cake table","Service station"];
export function validateFloorFixtures(value,sessions=[],defaultHall=""){
 if(value===undefined)return true;
 if(!Array.isArray(value)||value.length>120)return false;
 const scopes=new Set(sessions.map(s=>JSON.stringify([s.name,s.hall||defaultHall||""])));
 const ids=new Set();
 return value.every(o=>{
  if(!o||typeof o!=="object"||Array.isArray(o)||Object.keys(o).some(k=>!["id","session","hall","type","label","x","y","width","height","rotation"].includes(k)))return false;
  if(typeof o.id!=="string"||! /^[a-z0-9-]{1,64}$/i.test(o.id)||ids.has(o.id)||!scopes.has(JSON.stringify([o.session,o.hall]))||!FLOOR_FIXTURE_TYPES.includes(o.type)||typeof o.label!=="string"||o.label.length>80||/[\x00-\x1f]/.test(o.label))return false;
  if(!["x","y","width","height","rotation"].every(k=>Number.isInteger(o[k]))||o.x<40||o.x>960||o.y<40||o.y>960||o.width<20||o.width>900||o.height<20||o.height>900||o.rotation<0||o.rotation>=360)return false;
  ids.add(o.id);return true;
 });
}

// Read-only operational projection; never alters a saved PO or shift.
export function floorSessionBasis(event,data={}){
 const info=data.eventInfo?.sessions||[],menus=Array.isArray(data.menus)?data.menus:[],setup=Array.isArray(data.hallSetup)?data.hallSetup:[];
 return (event.sessions||[]).map(s=>{
  const hall=s.hall||event.hall||"",pax=Number(s.pax)||0,source=info.find(x=>x.name===s.name);
  const synced=(!info.length||!!source&&Number(source.pax)===pax&&(source.hall||data.eventInfo?.hall||event.hall||"")===hall&&(!s.style||source.style==null||source.style===s.style)&&(!(s.counters&&source.counters)||s.counters===source.counters));
  const types=[...new Set(menus.filter(m=>m.session===s.name&&m.servingType&&!["Drinks","Canapés","Canapé"].includes(m.course)).map(m=>String(m.servingType)))];
  const mapped=[...new Set(types.map(t=>["Plated Service","Plated","Table service"].includes(t)?"Table service":t))];
  const selected=source?.style??s.style??"";
  // Explicit counter service selections take precedence over inferred menu groups.
  const kind=counterServiceKind(selected,source?.courseSelection??s.courseSelection);
  const mode=kind?(selected==="Other"?"Buffet":selected):mapped.length===1?mapped[0]:mapped.length>1?"Mixed":selected;
  const style=mode==="Buffet Multi"?"Buffet":mode==="Plated Service"?"Table service":mode;
  const layout=(data.seating||[]).filter(t=>t.session===s.name&&t.hall===hall),chairs=layout.reduce((n,t)=>n+t.capacity,0),dining=layout.filter(t=>t.layout?.shape!=="theatre");
  const row=setup.find(r=>r.session===s.name&&(r.hall||hall)===hall);
  const timings=(data.itinerary||[]).filter(r=>mealServiceMatches(r,s.name));
  const window=timings.length===1&&/^([01]\d|2[0-3]):[0-5]\d$/.test(timings[0].start)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(timings[0].end)?{serviceStart:timings[0].start,serviceEnd:timings[0].end}:{};

  return {session:s.name,hall,pax,style,...(selected||source?.style===""?{counterKind:kind}:{}),...(counterFields(source??s,s)||{}),...(counterServiceKind(selected)==="live"?window:{}),synced,chairs,tables:dining.length,roundTables:dining.filter(t=>!t.layout?.shape||["round","cabaret"].includes(t.layout.shape)).length,rectangularTables:dining.filter(t=>t.layout?.shape==="rectangle").length,configuredTables:Number(row?.tables)||0,guestsPerTable:dining.length?Math.ceil(dining.reduce((n,t)=>n+t.capacity,0)/dining.length):0,complete:synced&&pax>0&&chairs===pax,hasLayout:layout.length>0};
 });
}

// Attachment scopes are derived from the persisted Planning event, not pending edits.
export function floorAttachmentScopes(event){
 const scopes=new Map();
 for(const meal of event?.sessions||[]){
  if(typeof meal?.name!=="string"||!meal.name.trim())continue;
  const hall=meal.hall||event.hall||"";
  const scope=[meal.name,hall];
  scopes.set(JSON.stringify(scope),scope);
 }
 return [...scopes.values()];
}
export function floorAttachmentRequestError(input,event,revision=0){
 if(!input||typeof input!=="object"||Array.isArray(input))return "INVALID_FLOOR_ATTACHMENT";
 if(input.expectedRevision!==revision)return "FLOOR_ATTACHMENT_REVISION_CONFLICT";
 if(!floorAttachmentScopes(event).some(([session,hall])=>session===input.session&&hall===input.hall))return "FLOOR_ATTACHMENT_SCOPE_CHANGED";
 const name=typeof input.name==="string"?input.name.trim():"";
 if(!name||name.length>150||/[\\/\x00-\x1f]/.test(name))return "FLOOR_ATTACHMENT_NAME_INVALID";
 if(typeof input.base64!=="string"||!input.base64.length)return "INVALID_FLOOR_ATTACHMENT";
 if(input.base64.length>6990512)return "FLOOR_ATTACHMENT_TOO_LARGE";
 return "";
}

// Reference measurements are estimates from a confirmed real-world span,
// not a venue master update or an assertion that a drawing is to scale.
export const isFloorImageName=name=>typeof name==="string"&&/\.(png|jpe?g)$/i.test(name);
const floorImageSize=(width,height)=>Number.isInteger(width)&&Number.isInteger(height)&&width>0&&height>0&&width<=16000&&height<=16000&&width*height<=40000000;
export function floorImageInfo(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<8||bytes.length>5242880)return null;
 const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if([137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v)){
  if(bytes.length<24||data.getUint32(8)!==13||data.getUint32(12)!==0x49484452)return null;
  const width=data.getUint32(16),height=data.getUint32(20);
  return floorImageSize(width,height)?{mime:"image/png",width,height}:null;
 }
 if(bytes[0]!==255||bytes[1]!==216||bytes[2]!==255)return null;
 // Read bounded JPEG segments up to a supported SOF marker. EXIF rotation
 // is handled by the browser; these header dimensions only bound decoding.
 for(let i=2;i+3<bytes.length;){
  if(bytes[i++]!==255)return null;
  while(bytes[i]===255)i++;
  const marker=bytes[i++];
  if(marker===0xda||marker===0xd9||i+2>bytes.length)return null;
  const length=data.getUint16(i);
  if(length<2||i+length>bytes.length)return null;
  if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)){
   if(length<8)return null;
   const height=data.getUint16(i+3),width=data.getUint16(i+5);
   return floorImageSize(width,height)?{mime:"image/jpeg",width,height}:null;
  }
  i+=length;
 }
 return null;
}
const floorLineLength=(line,w,h)=>Array.isArray(line)&&line.length===4&&line.every(n=>typeof n==="number"&&Number.isFinite(n)&&n>=0&&n<=1)?Math.hypot((line[2]-line[0])*w,(line[3]-line[1])*h):NaN;
export function floorMeasurements(calibration){
 if(!calibration||typeof calibration!=="object"||Array.isArray(calibration)||Object.keys(calibration).some(k=>!["imageWidth","imageHeight","reference","referenceMetres","width","depth"].includes(k)))return null;
 const {imageWidth:w,imageHeight:h,reference,referenceMetres,width,depth}=calibration;
 if(!floorImageSize(w,h)||typeof referenceMetres!=="number"||!Number.isFinite(referenceMetres)||referenceMetres<0.01||referenceMetres>1000)return null;
 const ref=floorLineLength(reference,w,h);
 if(!Number.isFinite(ref)||ref<10)return null;
 const metresPerPixel=referenceMetres/ref;
 const measured=k=>{
  if(k===undefined)return null;
  const length=floorLineLength(k,w,h),metres=length*metresPerPixel;
  return Number.isFinite(metres)&&length>=2&&metres>=0.01&&metres<=1000?metres:NaN;
 };
 const widthM=measured(width),depthM=measured(depth);
 return Number.isNaN(widthM)||Number.isNaN(depthM)?null:{widthM,depthM,metresPerPixel};
}
export function floorAttachmentURL(eventId,assetId,preview=false){
 if(typeof eventId!=="string"||!/^[a-z0-9-]{1,64}$/i.test(eventId)||typeof assetId!=="string"||!/^[a-f0-9-]{36}$/i.test(assetId))return "";
 return "/api/ops/floor-attachment/"+encodeURIComponent(eventId)+"/"+encodeURIComponent(assetId)+(preview?"?preview=1":"");
}
