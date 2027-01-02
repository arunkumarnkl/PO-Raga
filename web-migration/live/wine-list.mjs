import {can} from "./public/permissions.mjs";
import {applyMasterPatch} from "./admin-studio.mjs";
import {records,indexIngredients,categoryLabel} from "./po-engine.mjs";
import {WINE_IMAGES} from "./wine-list-images.mjs";

export const WINES = [
 ["Red","Pavillon des Trois Arches Merlot","France","Merlot","Plum, cedar and ripe tannins","Velvety, spice, blackcurrant"],
 ["Red","Côtes du Rhône Rouge, L’Enfant Terrible, Maison Sinnae","France","Grenache, Carignan, Syrah, Mourvèdre","Red fruit, flowers and eucalyptus","Red fruits, liquorice, coffee"],
 ["Red","Xavier Milhade ‘XM’ Bordeaux Supérieur","France","Merlot, Cabernet Franc, Cabernet Sauvignon","Raspberry, redcurrant and liquorice","Cherries, raspberries, redcurrants"],
 ["Red","Apericena Appassimento","Italy","Negroamaro, Primitivo","Dark fruit, cherry and fine tannins","Violet, wild berries, velvety"],
 ["Red","Valiano Organic Chianti Classico","Italy","Sangiovese, Merlot","Cherry, violet and wild berries","Cherry, tobacco, spice"],
 ["Red","Pasarisa Malbec","Argentina","Malbec","Raspberry, blueberry and mocha","Rich, soft, structured"],
 ["Red","Catena Appellation La Consulta Malbec","Argentina","Malbec","Dark berries, vanilla and tobacco","Floral, rich, persistent"],
 ["Red","Beronia Rioja Tempranillo Joven","Spain","Tempranillo","Cherry, cinnamon and spice","Fresh, fruit forward"],
 ["Red","The Sacred Oath ‘Promise’ Shiraz","Australia","Shiraz","Dark fruit, chocolate and black pepper","Dark fruits, chocolate, black pepper"],
 ["White","Le Colline di San Giorgio Pinot Grigio delle Venezie","Italy","Pinot Grigio","Citrus, honeysuckle and pear","Crisp, citrus, pear drop"],
 ["White","Baron de Baussac Viognier","France","Viognier","Apricot, peach and grapefruit","Ripe, apricot, peach"],
 ["White","Nicolas Rouzet Touraine Sauvignon Blanc","France","Sauvignon Blanc","Grapefruit, gooseberry and lime","Crisp, lime, flint"],
 ["White","Curious Kiwi Sauvignon Blanc","New Zealand","Sauvignon Blanc","Elderflower, lemon and passion fruit","Elderflower, lemon, passion fruit"],
 ["White","Henri Ehrhart ‘Élément Terre’ Gewurztraminer","France","Gewürztraminer","Lychee, rose and spice","Aromatic, lychee, floral, spicy"],
 ["White","Henri Ehrhart ‘Élément Terre’ Riesling","France","Riesling","Lemon, citrus and minerality","Light, aromatic, citrus"],
 ["White","Cave de Lugny ‘Les Florières’ Mâcon-Villages","France","Chardonnay","Delicate citrus and minerality","Citrus, minerality"],
 ["Rosé","Peyrassol ‘Méditerranée’ Organic Rosé","France","Cinsault, Grenache, Syrah, Caladoc","Red berries and refreshing citrus","Red berries, citrus, fresh"],
 ["Rosé","Henri Ehrhart ‘Ehrh’Art’ Rosé","France","Pinot Noir","Violets, cherries and light fruit","Violets, cherries, vegetal"]
].map(([type,name,country,grapes,notes,flavours],i)=>({id:"WINE-"+String(i+1).padStart(3,"0"),type,name,country,grapes,notes,flavours}));
export const wineKey=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
export function wineMatches(w,products){
 const key=wineKey(w.name);
 return products.filter(p=>categoryLabel(p)==="Wines"&&wineKey(p.item??p.name)===key);
}
export function wineProducts(rows){
 return Object.entries(indexIngredients(records(rows))).filter(([,p])=>categoryLabel(p)==="Wines").map(([id,p])=>({id,name:p.item,sku:String(p.sku||""),category:p.category}));
}
export async function wineState(db){
 const [setting,master]=await Promise.all([
  db.prepare("SELECT value_json FROM ms_settings WHERE key='wine_list_mapping_v1'").first(),
  db.prepare("SELECT payload,revision FROM po_master_snapshots WHERE dataset='ingredients'").first()
 ]);
 if(!master)throw Error("Product master is unavailable.");
 const state=setting?JSON.parse(setting.value_json):{revision:0,mappings:{}};
 const products=wineProducts(JSON.parse(master.payload));
 return {state,master,products};
}
export function wineCard(state,products,{images=true}={}){
 return WINES.map(w=>{
  const mapped=products.find(p=>p.id===state.mappings[w.id]);
  return {...w,productId:mapped?.id||"",sku:mapped?.sku||w.id,status:mapped?"Linked":"Catalogue reference",...(images?{image:WINE_IMAGES[w.id]}:{})};
 });
}
export function releasedWines(release){
 return release?.items?.map(({id,name,type,country,grapes,notes,flavours,productId,sku})=>({id,name,type,country,grapes,notes,flavours,productId,sku,image:WINE_IMAGES[id]}))||[];
}
export function validateWineSelection(release,input){
 if(!release?.items||!Array.isArray(input)||input.length>18)throw Error("Wine menu has not been released or selection is invalid.");
 const seen=new Set();
 return input.map(id=>{
  const item=release.items.find(w=>w.id===id);
  if(!item||seen.has(id))throw Error("Choose only wines from the released menu.");
  seen.add(id);return {id:item.id,name:item.name,productId:item.productId,sku:item.sku};
 });
}
export async function wineListRoute(request,env,session,csrfOkay){
 const reply=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
 const admin=session.role==="Admin";
 if(!admin&&!can(session,"recipeBook")&&!can(session,"eventSheets","edit"))return reply({error:"Access denied"},403);
 if(request.method!=="GET"&&(!admin||!csrfOkay(request,session)))return reply({error:"Administrator access required"},403);
 try{
  const {state,master,products}=await wineState(env.DB);
  if(request.method==="GET")return reply({ok:true,revision:state.revision,masterRevision:master.revision,canManage:admin,products:admin?products:[],items:wineCard(state,products).map(w=>({...w,...(admin?{matches:wineMatches(w,products).map(p=>p.id)}:{})}))});
  if(request.method!=="POST")return reply({error:"Method not allowed"},405);
  const x=await request.json();
  if(x.expectedRevision!==state.revision||x.masterRevision!==master.revision)return reply({error:"Catalogue changed. Reload and review again."},409);
  if(!Array.isArray(x.mappings)||x.mappings.length!==WINES.length)return reply({error:"Review all wine mappings."},422);
  const mappings={},seen=new Set(),creates=[];
  for(const m of x.mappings){
   const w=WINES.find(v=>v.id===m.id);
   if(!w||Object.hasOwn(mappings,m.id))throw Error("Invalid wine mapping.");
   if(m.create){
    if(state.mappings[w.id])throw Error("Already linked. Reload first.");
    if(wineMatches(w,products).length)throw Error("An exact product match exists. Link it instead.");
    const v=m.create;
    if(!["Supplier","Majestics","Unit"].includes(v.source)||!Number.isFinite(v.bottleSize)||v.bottleSize<=0||!Number.isSafeInteger(v.caseSize)||v.caseSize<1||!Number.isFinite(v.price)||v.price<=0||!["Pack","Single"].includes(v.basis))throw Error("Enter source, bottle size, case size and price for new products.");
    creates.push({w,v});mappings[w.id]="";
   }else{
    const id=String(m.productId||"");
    if(id&&(!products.some(p=>p.id===id)||seen.has(id)))throw Error("Choose a unique existing wine product.");
    if(id)seen.add(id);
    mappings[w.id]=id;
   }
  }
  let rows=JSON.parse(master.payload),audit=[];
  for(const {w,v} of creates){
   if(products.some(p=>wineKey(p.name)===wineKey(w.name)))throw Error("A matching product already exists.");
   const changed=applyMasterPatch("ingredients",rows,"add",{values:{item:w.name,category:"Wines",unit:"Bottle","Bottle Size":v.bottleSize,"case size":v.caseSize,Yield:1,Source:v.source,unit_price:v.price,price_basis:v.basis}});
   rows=changed.rows;
   const id=String(rows.at(-1)[rows[0].indexOf("id")]);
   if(seen.has(id))throw Error("Duplicate product.");
   seen.add(id);mappings[w.id]=id;audit.push({id,name:w.name});
  }
  const next={revision:state.revision+1,mappings};
  const db=env.DB,sql=(q,...args)=>db.prepare(q).bind(...args),writes=[];
  if(creates.length){
   writes.push(sql("UPDATE po_master_snapshots SET payload=?,row_count=?,revision=revision+1,imported_at=CURRENT_TIMESTAMP WHERE dataset='ingredients' AND revision=?",JSON.stringify(rows),rows.length-1,master.revision));
   writes.push(sql("SELECT CASE WHEN changes()=1 THEN 1 ELSE json('conflict') END"));
   writes.push(sql("INSERT INTO po_master_audit(audit_id,dataset,operation,record_key,actor_id,before_json,after_json,revision,changed_at) VALUES(?,?,?,?,?,?,?,?,unixepoch())",crypto.randomUUID(),"ingredients","publish:wine-list","wine-list",session.id,"null",JSON.stringify(audit),master.revision+1));
  }
  writes.push(sql("INSERT INTO ms_settings(key,value_json,updated_by_po_user_id) VALUES('wine_list_mapping_v1',?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=CURRENT_TIMESTAMP,updated_by_po_user_id=excluded.updated_by_po_user_id WHERE json_extract(ms_settings.value_json,'$.revision')=?",JSON.stringify(next),session.id,state.revision));
  writes.push(sql("SELECT CASE WHEN changes()=1 THEN 1 ELSE json('conflict') END"));
  try{await db.batch(writes);}catch{ return reply({error:"Catalogue changed or could not be saved. Reload and review again."},409); }
  return reply({ok:true,revision:next.revision,created:audit.length});
 }catch(e){return reply({error:e.message||"Wine catalogue unavailable."},422);}
}
