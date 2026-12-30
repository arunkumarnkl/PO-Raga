export const POLICY_SECTIONS=Object.freeze([
 ['Event proposals','Contract terms'],['Event proposals','Cancellation policy'],
 ['Event proposals','Payment terms'],['Package cards','Draught beer menu']
]);
const cancellation='Cancellation Policy\nIf the client cancels the booking at any point prior to the event, Ragamama-Ragasaan will charge a cancellation fee on the total package cost based on the cancellation notice set out below.\nOver 240 days — 25%\n239–180 days — 35%\n179–130 days — 50%\n129–90 days — 65%\n89–40 days — 85%\n39 days or less — 95%';
export function policyList(config={}){
 const base=[
  {id:'proposal-contract',module:'Event proposals',section:'Contract terms',title:'Contract terms',text:config.terms||'',enabled:true},
  {id:'proposal-cancellation',module:'Event proposals',section:'Cancellation policy',title:'Cancellation policy',text:cancellation,enabled:true},
  {id:'proposal-payment',module:'Event proposals',section:'Payment terms',title:'Payment terms',text:config.payment||'',enabled:true},
  {id:'beer-keg-terms',module:'Package cards',section:'Draught beer menu',title:'Draught beer terms',text:'Minimum purchase: 3 kegs. All prices exclude applicable VAT.',enabled:true}
 ];
 const saved=Array.isArray(config.policyLibrary)?config.policyLibrary:[];
 return base.map(p=>{
  const v=saved.find(x=>x.id===p.id);
  if(!v)return p;
  if(['proposal-contract','proposal-payment'].includes(p.id))return {...p,title:v.title};
  return {...p,title:v.title,text:v.text,enabled:v.enabled};
 }).concat(saved.filter(p=>!base.some(b=>b.id===p.id)));
}
export function validatePolicies(rows){
 if(!Array.isArray(rows)||rows.length>100)throw Error('Check the policy list.');
 const ids=new Set();
 for(const p of rows){
  if(!p||typeof p.id!=='string'||!(/^[a-z0-9-]{1,80}$/.test(p.id))||ids.has(p.id)||
   !POLICY_SECTIONS.some(([m,s])=>m===p.module&&s===p.section)||
   typeof p.title!=='string'||!p.title.trim()||p.title.length>120||
   typeof p.text!=='string'||(p.id!=='proposal-contract'&&!p.text.trim())||p.text.length>(p.id==='proposal-contract'?18000:p.id==='proposal-payment'?5000:12000)||typeof p.enabled!=='boolean')throw Error('Check policy names, text and destinations.');
  ids.add(p.id);
 }
 for(const id of ['proposal-contract','proposal-cancellation','proposal-payment','beer-keg-terms']){
  const p=rows.find(x=>x.id===id);
  const original=policyList().find(x=>x.id===id);
  if(!p||p.module!==original.module||p.section!==original.section||(['proposal-contract','proposal-payment'].includes(id)&&!p.enabled))
   throw Error('Built-in policies must retain their destination.');
 }
 return rows.map(({id,module,section,title,text,enabled})=>({id,module,section,title:title.trim(),text:text.trim(),enabled}));
}
