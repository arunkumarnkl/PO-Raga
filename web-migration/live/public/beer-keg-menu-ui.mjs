export async function mountBeerMenu({host,call}){
 const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 host.replaceChildren(make("p","Loading Beer Keg Menu…"));
 const menu=await call("/api/admin/studio/beer-menu");
 if(host.hidden||!host.isConnected)return;
 const sheet=make("article",undefined,"beer-menu-sheet"),head=make("header",undefined,"beer-menu-heading");
 head.append(make("small","RAGASAAN · DRINKS"),make("h2","Draught Beer Keg Menu"),make("p","Selling prices per keg · excluding VAT"));
 const print=make("button","Print / Save PDF");print.type="button";
 print.onclick=()=>{document.body.classList.add("beer-menu-print");try{window.print();}finally{document.body.classList.remove("beer-menu-print");}};
 head.append(print);sheet.append(head);
 const grid=make("div",undefined,"beer-menu-grid"),money=new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"});
 for(const item of menu.items){
  const card=make("section",undefined,"beer-menu-card");
  card.append(make("h3",item.name),make("strong",money.format(item.salePence/100)),make("small","per keg · ex VAT"));grid.append(card);
 }
 sheet.append(grid);
 if(menu.terms){const terms=make("section",undefined,"beer-menu-terms");terms.append(make("h3","Terms"),make("p",menu.terms));sheet.append(terms);}
 const note=make("p","Clients can request kegs alongside their drinks packages. Sales confirms the quote and links the product cost and SKU in Products before procurement.","ops-work-note");
 host.replaceChildren(sheet,note);
}
