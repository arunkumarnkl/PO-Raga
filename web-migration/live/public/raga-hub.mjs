// Presentation only. All destinations use the existing workspace and access controls.
export const hubGroups = [
 ["Sales & clients", [
  ["Enquiries","sales","Enquiries"],["Proposals","sales","Proposals"],
  ["Client CRM","sales","Client CRM"],["Food tastings","module","tastings"],
  ["Client collaboration · proposals","sales","Proposals"]
 ]],
 ["Planning & delivery", [
  ["Event planning","module","planning"],["Event sheet","module","event"],
  ["Menus & recipes","module","menuGroup"],["Menu Studio","module","menu"],
  ["Staffing","module","staffing"],["Kitchen","module","kitchen"]
 ]],
 ["Purchasing & accounts", [
  ["Purchase orders","module","purchaseGroup"],["Event accounts","module","finance"],
  ["Takeaway orders","module","takeaway"],["Reports","module","reports"]
 ]]
];
export function availableHubLinks(groups, visible) {
 return groups.map(([title,links])=>[title,links.filter(([,kind,key])=>
  visible(kind==="sales"?"proposals":key))]).filter(([,links])=>links.length);
}
export function renderRagaHub(home, profile, doc=document) {
 if(!home)return;
 let panel=home.querySelector("#raga-hub");
 if(!profile){panel?.remove();return;}
 if(!panel){panel=doc.createElement("section");panel.id="raga-hub";panel.className="raga-hub";
  panel.setAttribute("aria-label","Raga Hub");
  const anchor=home.querySelector(".ops-quick-actions");
  if(anchor)anchor.after(panel);else home.prepend(panel);
 }
 const nav=key=>doc.querySelector('.ops-side-nav [data-ops-module="'+key+'"]');
 const visible=key=>{const n=nav(key);return !!n&&!n.closest("[hidden]")&&!n.disabled;};
 const groups=availableHubLinks(hubGroups,visible);
 const expanded=!!panel.querySelector("details[open]");
 panel.replaceChildren();
 const heading=doc.createElement("div");heading.className="raga-hub-shortcuts";
 const title=doc.createElement("strong");title.textContent="Quick access";heading.append(title);
 for(const [label,key] of [["Event planning","planning"],["Event sheet","event"],["My tasks","tasks"],["Purchase orders","purchaseGroup"],["Proposals","proposals"]]){
  if(!visible(key))continue;
  const b=doc.createElement("button");b.type="button";b.textContent=label;
  b.onclick=()=>{if(!visible(key))return;if(key==="proposals")doc.dispatchEvent(new CustomEvent("raga-hub-sales",{detail:"Proposals"}));else nav(key).click();};
  heading.append(b);
 }
 if(heading.children.length>1)panel.append(heading);
 const directory=doc.createElement("details");directory.className="raga-hub-directory";directory.open=expanded;
 const summary=doc.createElement("summary");summary.textContent="All workspaces";directory.append(summary);
 const grid=doc.createElement("div");grid.className="raga-hub-grid";
 for(const [label,links] of groups){
  const section=doc.createElement("div"),heading=doc.createElement("h4"),buttons=doc.createElement("div");
  heading.textContent=label;buttons.className="raga-hub-links";section.append(heading,buttons);
  for(const [name,kind,key] of links){
   const b=doc.createElement("button");b.type="button";b.textContent=name;
   b.addEventListener("click",()=>{
    const target=kind==="sales"?"proposals":key;
    if(!visible(target))return;
    if(kind==="sales")doc.dispatchEvent(new CustomEvent("raga-hub-sales",{detail:key}));
    else nav(key).click();
   });buttons.append(b);
  }
  grid.append(section);
 }
 directory.append(grid);panel.append(directory);panel.hidden=!groups.length;
 if(!doc.querySelector('link[href="./raga-hub.css"]')){
  const link=doc.createElement("link");link.rel="stylesheet";link.href="./raga-hub.css";doc.head.append(link);
 }
}
