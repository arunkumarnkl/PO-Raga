const norm=v=>String(v??"").normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ");
const phone=v=>String(v??"").replace(/\D/g,"").replace(/^(?:0044|44)(?=\d{10}$)/,"0");
const role=v=>norm(v).replace(/[-_]/g," ");
export function staffDirectoryRows(data){
 return [...(data.staffRecords||[]).map(p=>({...p,kind:"staff",parent:"",scope:p.agencyId||norm(p.agency)})),...(data.teams||[]).flatMap(t=>[{...t,kind:"agency",parent:"",scope:""},...(t.managerProfiles||[]).map(p=>({...p,role:"Event Manager",kind:"manager",parent:t.id,scope:t.id,agencyName:t.name,active:t.active!==false&&p.active!==false}))])];
}
export const staffIdentity=p=>JSON.stringify([p.kind,p.parent||"",p.id]);
export function duplicateStaffPairs(data){
 const rows=staffDirectoryRows(data).filter(p=>p.active!==false&&norm(p.name)),groups=new Map(),pairs=[];
 for(const p of rows){const key=norm(p.name)+"|"+(p.kind==="agency"?"agency":"person");const list=groups.get(key)||[];list.push(p);groups.set(key,list);}
 for(const group of groups.values())for(let a=0;a<group.length;a++)for(let b=a+1;b<group.length;b++){
  const x=group[a],y=group[b],sameScope=x.kind===y.kind&&x.scope===y.scope&&role(x.role)===role(y.role);
  const contacts=p=>[norm(p.email),norm(p.mailGroup),phone(p.phone),phone(p.whatsapp),p.plannerContactId||""].filter(Boolean);
  const cx=contacts(x),cy=contacts(y),shared=cx.some(c=>cy.includes(c));
  const exact=(sameScope&&(!cx.length&&!cy.length||shared))||x.kind==="agency"&&y.kind==="agency"&&norm(x.name)===norm(y.name);
  pairs.push({key:JSON.stringify([staffIdentity(x),staffIdentity(y)].sort()),name:x.name,confidence:exact?"Likely duplicate":"Review same name",exact,profiles:[x,y].map(p=>({id:p.id,kind:p.kind,parent:p.parent,role:p.role||"Agency",scope:p.agencyName||p.agency||p.scope||"Independent"}))});
 }
 return pairs;
}
export function newDuplicateStaffPairs(before,after){
 const old=new Set(duplicateStaffPairs(before).filter(p=>p.exact).map(p=>p.key));
 return duplicateStaffPairs(after).filter(p=>p.exact&&!old.has(p.key));
}
