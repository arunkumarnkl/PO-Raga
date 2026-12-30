// The published menu is the source of selling prices. Product IDs and SKUs
// always come from the existing Ingredients master.
export const BEER_KEGS=Object.freeze([
 ['Fosters',39900],['Stella',40900],['Peroni',44900],['Birra Moretti',44900],
 ['Madri',44900],['Kronenberg 1664',41900],['Cobra',44900],['Carling',42900],
 ['Carlsberg',39900],['Guinness',56900]
].map(([name,salePence])=>Object.freeze({name,salePence})));
export function beerMenuProjection(policies=[]){
 const policy=policies.find(p=>p.id==='beer-keg-terms');
 return {items:BEER_KEGS.map(({name,salePence})=>({name,salePence})),terms:policy?(policy.enabled?policy.text:''):'Minimum purchase: 3 kegs. All prices exclude applicable VAT.'};
}
export function validateBeerRequests(input,menu){
 if(input===undefined)return [];
 if(!Array.isArray(input)||input.length>menu.items.length)throw Error('Check beer keg selections.');
 const seen=new Set(),rows=input.map(v=>{
  const item=menu.items.find(k=>k.name===v?.name);
  if(!item||seen.has(item.name)||!Number.isSafeInteger(v.qty)||v.qty<1||v.qty>10000)throw Error('Check beer keg quantities.');
  seen.add(item.name);return {...item,qty:v.qty};
 });
 if(rows.length&&rows.reduce((n,r)=>n+r.qty,0)<3)throw Error('Draught beer requires at least 3 kegs in total.');
 return rows;
}
export const BEER_TERMS='Minimum purchase: 3 kegs. All prices exclude applicable VAT.';
const norm=v=>String(v??'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
 .replace(/\b(draught|draft|beer|kegs?|lager|stout)\b/g,' ').replace(/\s+/g,' ').trim();
const key=v=>norm(v).replace(/\bkronenbourg\b/g,'kronenberg').replace(/\bfosters\b/g,'fosters');
export function beerKegProducts(matrix){
 if(!Array.isArray(matrix)||!Array.isArray(matrix[0]))return BEER_KEGS.map(b=>({...b,status:'Unlinked'}));
 const rows=matrix.slice(1).filter(Array.isArray).map(r=>Object.fromEntries(matrix[0].map((h,i)=>[h,r[i]??''])));
 return BEER_KEGS.map(b=>{
  const candidates=rows.filter(p=>/beer|lager|stout|keg|draught|draft/i.test(String(p.category)+' '+String(p.item))&&
   (' '+key(p.item)+' ').includes(' '+key(b.name)+' '));
  const matches=candidates.filter(p=>key(p.item)===key(b.name));
  if(candidates.length&&!matches.length)return {...b,status:'Review existing product'};
  if(matches.length!==1)return {...b,status:matches.length?'Ambiguous':'Unlinked'};
  const p=matches[0],id=String(p.id??'').replace(/\.0+$/,''),sku=String(p.sku??'').replace(/\.0+$/,'');
  const cost=Number(p.unit_price),single=p.price_basis==='Single' || p.price_basis==='Pack'&&Number(p['case size'])===1;
  if(!/^\d+$/.test(id)||!/^\d+$/.test(sku)||!single||String(p.unit).toLowerCase()!=='keg')return {...b,status:'Review product unit / SKU',id,sku};
  return {...b,id,sku,status:cost>0&&Number.isFinite(cost)?'Ready':'Cost required',costPence:cost>0&&Number.isFinite(cost)?Math.round(cost*100):null};
 });
}
export async function readBeerKegs(db){
 const row=await db.prepare("SELECT payload FROM po_master_snapshots WHERE dataset='ingredients'").first();
 return beerKegProducts(row?JSON.parse(row.payload):null);
}
export function publicBeerKegs(rows){return rows.map(({name,salePence,sku,id,status})=>({name,salePence,sku,id,status}))}
export function validateBeerOrder(lines){
 const qty=lines.reduce((n,l)=>n+(l.beerKegSku?l.qty:0),0);
 if(qty&&qty<3)throw Error('Draught beer requires a minimum purchase of 3 kegs.');
}
