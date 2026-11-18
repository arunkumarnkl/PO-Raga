// Only distinct products identifiable on the supplied Blue Zone packing sheet.
export const WAREHOUSE_ADDITIONS=[
 {item:"Coke 1.5 L",category:"SoftDrinks Plastic Big",size:1500,unit:"ml",pack:6},
 {item:"Coke Zero 1.5 L",category:"SoftDrinks Plastic Big",size:1500,unit:"ml",pack:6},
 {item:"Lemonade 2 L",category:"SoftDrinks Plastic Big",size:2000,unit:"ml",pack:6},
 {item:"Fanta Orange 2 L",category:"SoftDrinks Plastic Big",size:2000,unit:"ml",pack:6},
 {item:"Elderflower cordial",category:"Syrup",size:1,unit:"Bottle",pack:1},
 ...["Thali","Katori","Ramekins","Bowls","Cocktail glasses","Mocktail glasses","Water jugs","Trays","Trolleys","Table numbers","Tea / coffee flasks","Hot water urn"].map(item=>({item,category:item.includes("glasses")?"Glasses":"Unit List",size:1,unit:"Each",pack:1}))
];
const clean=s=>String(s??"").toLowerCase().replace(/(\d+(?:[.,]\d+)?)\s*(?:millilitres?|ml|litres?|litr|lit|l)\b/g,(piece,amount)=>{
 const n=Number(amount.replace(",","."));
 return (/ml\b|millilitres?\b/.test(piece)?n:n*1000)+"ml";
}).replace(/\b(?:case of|pack of)\s*\d+\b/g,"").replace(/coca[ -]?cola/g,"coke").replace(/\b(?:remikens|ramekin)\b/g,"ramekins").replace(/\b(?:trolley|trolly)\b/g,"trolleys").replace(/[^a-z0-9]/g,"");
export const warehouseRef=item=>clean(item);
export function addMissingWarehouseItems(matrix,matches={}){
 const header=matrix[0].map(String);
 const keys=["id","item","category","Bottle Size","unit","Source","Yield","case size","unit_price","price_basis"];
 if(keys.some(k=>!header.includes(k)))throw Error("INVALID_WAREHOUSE_MASTER");
 const rows=[header,...matrix.slice(1).map(row=>header.map((_,i)=>row[i]??""))];
 const idCol=header.indexOf("id"),nameCol=header.indexOf("item");
 const names=new Set(rows.slice(1).map(row=>clean(row[nameCol]))),ids=new Set(rows.slice(1).map(row=>Number(row[idCol])));
 const added=[];
 for(const item of WAREHOUSE_ADDITIONS){
  if(names.has(clean(item.item))||(Object.hasOwn(matches,warehouseRef(item.item))&&ids.has(Number(matches[warehouseRef(item.item)]))))continue;
  let id=10001;while(ids.has(id))id++;
  const record={id,item:item.item,category:item.category,"Bottle Size":item.size,unit:item.unit,Source:"Unit",
   Yield:item.size,"case size":item.pack,unit_price:"",price_basis:item.pack>1?"Pack":"Single"};
  rows.push(header.map(k=>record[k]??""));added.push(record);ids.add(id);names.add(clean(item.item));
 }
 return {rows,added};
}
