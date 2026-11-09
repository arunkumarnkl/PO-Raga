// Hybrid purchasing rules: guest, table, fixed, or directly controlled guest bands.
// Every output is UNROUNDED individual items/bottles; standard consolidated rounding applies later.
export const HYBRID_METHODS=Object.freeze(["per_guest","per_table","fixed","guest_band"]);
export const HYBRID_GUEST_BANDS=Object.freeze([100,200,300,400,500,600,700]);
const finite=value=>typeof value==="number"&&Number.isFinite(value);
const normId=x=>String(x??"").trim().replace(/\.0+$/,"");
const numeric=(x,max)=>{const value=Number(x);return x!==""&&x!==null&&x!==undefined&&Number.isFinite(value)&&value>=0&&value<=max;};
export function normalizeHybridGuide(raw,ingredients){
 if(!raw||typeof raw!=="object")throw Error("INVALID_HYBRID_RULE");
 const ingredient_id=normId(raw.ingredient_id),meal=String(raw.meal||""),method=String(raw.method||"");
 if(!/^\d{1,8}$/.test(ingredient_id)||!ingredients[ingredient_id])throw Error("INVALID_HYBRID_INGREDIENT");
 if(!["Breakfast","Lunch","Dinner"].includes(meal)||!HYBRID_METHODS.includes(method))throw Error("INVALID_HYBRID_METHOD");
 const rate=numeric(raw.rate??0,100000)?Number(raw.rate??0):NaN;
 const fixed_units=numeric(raw.fixed_units??0,1000000)?Number(raw.fixed_units??0):NaN;
 if(!finite(rate)||!finite(fixed_units))throw Error("INVALID_HYBRID_RATE");
 let bands={};
 if(method==="guest_band"){
  let source=raw.bands;
  if(source===undefined)source=raw.bands_json;
  if(typeof source==="string"){try{source=JSON.parse(source);}catch{throw Error("INVALID_HYBRID_BANDS");}}
  if(!source||typeof source!=="object"||Array.isArray(source))throw Error("INVALID_HYBRID_BANDS");
  if(Object.keys(source).some(key=>!HYBRID_GUEST_BANDS.includes(Number(key))))throw Error("INVALID_HYBRID_BANDS");
  for(const guests of HYBRID_GUEST_BANDS){
   if(!numeric(source[guests],1000000))throw Error("INCOMPLETE_HYBRID_BANDS");
   bands[guests]=Number(source[guests]);
  }
 }
 const active=raw.active===undefined?true:[true,1,"1"].includes(raw.active);
 return {ingredient_id,meal,method,rate,fixed_units,bands,active};
}
export function hybridQuantity(guide,guests,tables){
 const g=Math.max(0,Number(guests)||0),t=Math.max(0,Number(tables)||0);
 if(!g||!guide.active)return 0;
 if(guide.method==="per_guest")return g*Number(guide.rate);
 if(guide.method==="per_table")return t*Number(guide.rate);
 if(guide.method==="fixed")return Number(guide.fixed_units);
 if(guide.method!=="guest_band")throw Error("INVALID_HYBRID_METHOD");
 const bands=typeof guide.bands_json==="string"?JSON.parse(guide.bands_json):guide.bands||{};
 const values=HYBRID_GUEST_BANDS.map(x=>[x,Number(bands[x])]);
 if(values.some(([,v])=>!finite(v)||v<0))throw Error("INVALID_HYBRID_BANDS");
 if(g<=100)return values[0][1]*g/100;
 if(g>=700)return values[6][1]*g/700;
 for(let i=0;i<values.length-1;i++){
  const [a,va]=values[i],[b,vb]=values[i+1];
  if(g>=a&&g<=b)return va+(vb-va)*(g-a)/(b-a);
 }
 return 0;
}
const alcoholCategory=cat=>{
 const v=String(cat||"").toLowerCase();
 return ["wine","prosecco","sparkling","champagne","beer","vodka","whisky","gin","rum","tequila","brandy","bourbon","cognac","liqueur","appretif"].some(c=>v.includes(c));
};
export function mergeHybridMealDetails(baseDetails,guides,masters,input,packFactor,purchaseUnit){
 const eligible=(guides||[]).filter(g=>[true,1,"1"].includes(g.active)&&masters[normId(g.ingredient_id)]);
 const active=eligible.filter(g=>input.alcoholPackage===true||!alcoholCategory(masters[normId(g.ingredient_id)]?.category));
 const overrideSet=new Set(active.map(g=>normId(g.ingredient_id)+"|"+g.meal));
 const details=baseDetails.filter(row=>!overrideSet.has(normId(row.id)+"|"+row.meal));
 const issues=[];
 for(const guide of active){
  const ingredient_id=normId(guide.ingredient_id),master=masters[ingredient_id],guest=Number(input.guests?.[guide.meal]||0);
  const tables=Number(input.tables?.[guide.meal]||0),pack=packFactor(master);
  if(pack<=0){issues.push("Invalid case factor for "+master.item);continue;}
  let baseUnits;
  try{baseUnits=hybridQuantity(guide,guest,tables);}catch(e){issues.push("Invalid hybrid rule "+ingredient_id+" "+guide.meal);continue;}
  if(!finite(baseUnits)||baseUnits<0||baseUnits>100000000){issues.push("Hybrid rule too large: "+ingredient_id);continue;}
  if(guest===0)continue;
  details.push({key:"HYBRID:"+guide.meal+":"+ingredient_id,id:ingredient_id,meal:guide.meal,group:"Hybrid",ingredient:String(master.item),formula:"hybrid:"+guide.method,calculated:baseUnits/pack,unit:purchaseUnit(master),packFactor:pack,baseUnits});
 }
 return {details,issues};
}
