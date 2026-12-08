// Compare only quantities recorded at confirmed print time; never infer a legacy baseline.
export function dispatchQuantitySnapshot(rows,eventId){
 return (rows||[]).flatMap(r=>{
  const line=r.events?.[eventId];
  if(line?.qty==null||!Number.isFinite(Number(line.qty)))return [];
  return [{key:JSON.stringify([r.source||"",String(r.id)]),name:String(r.name||r.id),unit:String(r.unit||""),qty:Number(line.qty)}];
 }).sort((a,b)=>a.key.localeCompare(b.key));
}
export function dispatchQuantityChanges(previous,current){
 if(!Array.isArray(previous))return null;
 const before=new Map(previous.map(r=>[r.key,r])),after=new Map(current.map(r=>[r.key,r]));
 return [...new Set([...before.keys(),...after.keys()])].flatMap(key=>{
  const a=before.get(key),b=after.get(key),printed=a?.qty??0,quantity=b?.qty??0;
  if(printed===quantity&&(!a||!b||a.unit===b.unit))return [];
  return [{key,name:b?.name||a?.name||key,unit:b?.unit||a?.unit||"",printedUnit:a?.unit||"",printed,current:quantity,change:a&&b&&a.unit!==b.unit?null:quantity-printed}];
 });
}
