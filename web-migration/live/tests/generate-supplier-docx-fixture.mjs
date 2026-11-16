// Creates entirely synthetic Word exports for CI rendering and page-flow verification.
import fs from "node:fs";
import path from "node:path";
import {createSupplierDocx} from "../supplier-docx.mjs";
const companyLogo="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAwAAAAFCAIAAAD+GJp4AAAAxElEQVR4AQG5AEb/AF4thl4thl4thl4thl4thl4thl4thl4thl4thl4thl4thl4thgBeLYZeLYZeLYbEl0LEl0LEl0LEl0LEl0LEl0LEl0LEl0LEl0IAXi2GXi2GXi2GxJdCxJdCxJdCxJdCxJdCxJdCxJdCxJdCxJdCAF4thl4thl4thsSXQsSXQsSXQsSXQsSXQsSXQsSXQsSXQsSXQgBeLYZeLYZeLYbEl0LEl0LEl0LEl0LEl0LEl0LEl0LEl0LEl0KHu1OtCRCxGQAAAABJRU5ErkJggg==";
const dir=process.argv[2]||"/tmp/ragasaan-docx-fixtures";
fs.mkdirSync(dir,{recursive:true});
const order={po_number:"RAG-2026-00042",event_name:"Example Reception",venue:"Sample Hall",revision:2};
const vendor={vendor_name:"Example Catering Supplies",Address:"12 Market Road, London, SW1A 1AA"};
const delivery={deliveryDate:"2026-11-21",deliveryTime:"15:30",deliveryAddress:"Sample Hall, Park Road, London, SW1A 1BB",deliveryContact:"Events Office, 07000 000000"};
const categories=["Water","Juices","Soft Drinks","Mixers","Sparkling Wine / Champagne","Wines","Beer","Spirits","Liqueur","Puree & Syrups","Garnish","Unit List","Glassware"];
const make=(count)=>({order:Array.from({length:count},(_,i)=>({
 id:String(i+100),category:categories[Math.floor(i/10)%categories.length],
 ingredient:"Sample product "+String(i+1).padStart(3,"0")+" for the event",
 source:"Supplier",quantity:i+1,unit:i%3===0?"Bottle":"Case",
 remarks:i%5===0?"For bar service; replenish at 8pm":""
}))});
for(const count of [8,124]){
 const filename=path.join(dir,count===8?"single-page.docx":"multi-page.docx");
 const content=createSupplierDocx({order,snapshot:make(count),source:"Supplier",vendor,delivery});
 fs.writeFileSync(filename,content);
 console.log("DOCX fixture",filename,content.length,"bytes",count,"lines");
}

const halls={Breakfast:"Grand Ballroom",Reception:"Garden Terrace",Dinner:"Grand Ballroom"};
const split=make(8);
split.order=split.order.map((item,i)=>({...item,orderHallQuantities:i===0?
 [{hall:halls.Reception,quantity:1}]:[{hall:halls.Reception,quantity:1},{hall:halls.Dinner,quantity:i}]}));
fs.writeFileSync(path.join(dir,"split-locations.docx"),createSupplierDocx({order,snapshot:split,source:"Supplier",vendor,delivery:{...delivery,halls},companyLogo}));
