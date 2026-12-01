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
  const synced=(!info.length||!!source&&Number(source.pax)===pax&&(source.hall||data.eventInfo?.hall||event.hall||"")===hall);
  const types=[...new Set(menus.filter(m=>m.session===s.name&&m.servingType&&!["Drinks","Canapés","Canapé"].includes(m.course)).map(m=>String(m.servingType)))];
  const mapped=[...new Set(types.map(t=>["Plated Service","Plated","Table service"].includes(t)?"Table service":t))];
  const explicit=s.style||"";
  const style=explicit?["Plated Service","Plated","Table service"].includes(explicit)?"Table service":explicit:mapped.length===1?mapped[0]:mapped.length>1?"Mixed":"";
  const layout=(data.seating||[]).filter(t=>t.session===s.name&&t.hall===hall),chairs=layout.reduce((n,t)=>n+t.capacity,0),dining=layout.filter(t=>t.layout?.shape!=="theatre");
  const row=setup.find(r=>r.session===s.name&&(r.hall||hall)===hall);
  return {session:s.name,hall,pax,style,synced,chairs,tables:dining.length,roundTables:dining.filter(t=>!t.layout?.shape||["round","cabaret"].includes(t.layout.shape)).length,rectangularTables:dining.filter(t=>t.layout?.shape==="rectangle").length,configuredTables:Number(row?.tables)||0,guestsPerTable:dining.length?Math.ceil(dining.reduce((n,t)=>n+t.capacity,0)/dining.length):0,complete:synced&&pax>0&&chairs===pax,hasLayout:layout.length>0};
 });
}

// Three plain-text setup notes per meal. Structured legacy fields stay intact
// for floor/CCLG calculations; never infer quantities from free text.
export const SETUP_NOTE_KEYS=["venueSetupText","tableSetupText","barSetupText"];
export function setupNoteValues(records=[]){
 const rows=Array.isArray(records)?records:[],join=values=>[...new Set(values.filter(v=>v!==undefined&&v!==null&&String(v).trim()).map(String))].join("\n");
 const legacy=[
  r=>join([r.activity,r.equipment,r.notes==="Suggested arrangement · verify venue facilities and final client requirements"?"":r.notes]),
  r=>join([r.tables!==undefined&&r.tables!==""?r.tables+" tables":"",r.layout,r.seating]),
  r=>String(r.stage||"")
 ];
 return Object.fromEntries(SETUP_NOTE_KEYS.map((key,i)=>[key,rows.some(r=>Object.hasOwn(r,key))?join(rows.filter(r=>Object.hasOwn(r,key)).map(r=>r[key])):join(rows.map(legacy[i]))]));
}
export function saveSetupNoteValues(records,session,hall,values){
 const rows=Array.isArray(records)?records:[],before=setupNoteValues(rows);
 if(SETUP_NOTE_KEYS.every(key=>String(values[key]||"")===before[key]))return rows;
 if(!rows.length&&!SETUP_NOTE_KEYS.some(key=>String(values[key]||"").trim()))return [];
 const updated=rows.length?rows.map(r=>({...r})):[{session,hall,tables:""}];
 for(const key of SETUP_NOTE_KEYS){for(const r of updated)delete r[key];updated[0][key]=String(values[key]||"");}
 return updated;
}
