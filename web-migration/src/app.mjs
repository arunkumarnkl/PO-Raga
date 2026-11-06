import {orderFromDemand} from "./calculations.mjs";
const titles={dashboard:"Purchase Order Dashboard",calculator:"PO Calculator",recipes:"Recipe Book",orders:"Purchase Orders",admin:"Admin & Database"};
for(const b of document.querySelectorAll("[data-tab]"))b.addEventListener("click",()=>{
 const tab=b.dataset.tab;
 for(const x of document.querySelectorAll("[data-tab]"))x.classList.toggle("active",x===b);
 for(const x of document.querySelectorAll(".page"))x.classList.toggle("active",x.id===tab);
 document.querySelector("#page-title").textContent=titles[tab];
});
document.querySelector("#calc").addEventListener("click",()=>{
 const b=Math.max(0,Number(document.querySelector("#breakfast").value)||0);
 const l=Math.max(0,Number(document.querySelector("#lunch").value)||0);
 const d=Math.max(0,Number(document.querySelector("#dinner").value)||0);
 // Deliberately synthetic: no production PO_Rules read or applied.
 const ingredients={W:{item:"Demo bottled water",Source:"Supplier",category:"Water",unit:"ml","case size":12,unit_price:6},
   S:{item:"Demo mixer bottles",Source:"Supplier",category:"Mixers",unit:"ml","case size":24,unit_price:18}};
 const meal=[{"Ingredient ID":"W",base_units:(b+l+d)/10},{"Ingredient ID":"S",base_units:d/8}];
 const {rows}=orderFromDemand(meal,{},{},ingredients);
 const out=document.querySelector("#calc-results");out.replaceChildren();
 for(const row of rows){
   const p=document.createElement("div");p.className="resultrow";
   const label=document.createElement("span");label.textContent=row.Ingredient;
   const value=document.createElement("strong");value.textContent=row.Quantity+" "+row.Unit+(row.Quantity===1?"":"s");
   p.append(label,value);out.append(p);
 }
});
document.querySelector("#calc").click();
