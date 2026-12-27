import {courseControls,courseNames,courseServiceModes,requiresCourseSelection,defaultCourseSelection} from './public/session-service.mjs';
import {canonicalServiceStyle} from './public/session-course-plan.mjs';
import {menuCourseGroups,menuAllergenLegend} from './public/menu-event-summary.mjs';

export const menuStyle=`
.proposalMeals{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(330px,100%),1fr));align-items:start;gap:12px;margin:10px 0}
.reference-menu-column{min-width:0;border:1px solid #b9aa8b;background:white;overflow-wrap:anywhere}
.reference-menu-column :is(h4,h5){background:#d5c5a0;color:#222;padding:6px 9px;margin:0;break-after:avoid;font:600 15px/1.4 system-ui}
.reference-menu-column h5{background:#e9dec4;color:#513d20;font-size:13px}
.reference-menu-dish,.proposalTotals{padding:5px 9px;break-inside:avoid;border-bottom:1px solid #eee;font-size:14px}
.reference-menu-dish b{color:#28603c;font-size:12px}
.ops-allergen-line,.proposalTotals{font-size:12px;line-height:1.45}
.ops-menu-declared{color:#a00000}.ops-menu-may{color:#805500}
.courseRules label{display:grid;grid-template-columns:auto minmax(85px,1fr) minmax(95px,2fr) minmax(60px,1fr);align-items:center;gap:6px;margin:4px 0;font-size:13px}
.courseRules label :is(input,select){min-width:0;margin:0;padding:6px}
.courseRules label input[type=checkbox]{width:16px}
@media(max-width:520px){.courseRules label{grid-template-columns:auto 1fr 65px}.courseRules label select{grid-column:2}.courseRules label span{grid-column:2/4}}
@media print{.proposalMeals{grid-template-columns:repeat(2,minmax(0,1fr))}.reference-menu-column{print-color-adjust:exact}}
`;
// Ship the same controls and course ordering inside the nonce-protected portal.
export const menuCode='const canonicalServiceStyle='+canonicalServiceStyle.toString()+',buildCourses='+courseControls.toString()+',groupCourses='+menuCourseGroups.toString()+
 ',needsCourses='+requiresCourseSelection.toString()+',menuConfig='+JSON.stringify({courseNames,courseServiceModes,menuAllergenLegend,defaults:Object.fromEntries(['Mixed','Other','Plated Service','Buffet Multi'].map(s=>[s,defaultCourseSelection(s)]))})+';'+String.raw`
function menuSummary(root,d){
 for(const l of d.lines||[])if(l.menuSetup){
  const {kind,session,confirmed}=l.menuSetup;
  const name=kind==='Dessert'?'Dessert · Buffet':kind;
  el(root,'div',session+' · '+name+' · '+(confirmed?'Agreed':kind==='Late Night Snack'?'Pending · planner to enter guests and service':'Pending · awaiting agreement'),confirmed?'proposalTotals':'costAlert')
 }
 const {food=[],drinks=[],plans=[]}=d.menu||{};
 if(!food.length&&!drinks.length&&!plans.length)return;
 el(root,'h3','Included food & drinks');
 if(food.length)el(root,'small',menuConfig.menuAllergenLegend+' Proposal only. Check the approved menu before service.');
 const wrap=el(root,'div',null,'proposalMeals');
 for(const session of new Set([...plans,...food,...drinks].map(x=>x.session))){
  const plan=plans.find(p=>p.session===session),courses=plan?.courses||[];
  const box=el(wrap,'div',null,'reference-menu-column');
  el(box,'h4',[session,plan?.packageName,plan?.style].filter(Boolean).join(' · '));
  if(plan?.itemsLater)el(box,'strong','Package only · choose dishes and drinks later in Event Sheet planning.');
  const dishes=food.filter(x=>x.session===session);
  const rows=[...dishes,...courses.filter(c=>!dishes.some(x=>x.course===c.course)).map(c=>({course:c.course}))];
  for(const group of groupCourses({dishes:rows.map(x=>({...x,service:courses.find(c=>c.course===x.course)?.style}))})){
   const rule=courses.find(c=>c.course===group.course);
   const items=group.dishes.filter(x=>x.name);
   el(box,'h5',group.heading+(rule?.limit?' · '+items.length+' of '+rule.limit+' dishes':''));
   if(!items.length)el(box,'div','To be selected','reference-menu-dish');
   for(const x of items){
    const line=el(box,'div',null,'reference-menu-dish');
    if(x.id&&typeof Image!=='undefined'){
     const img=new Image();img.alt='';img.width=80;img.height=60;
     img.onload=()=>{line.prepend(img);if(img.dataset.ai==='yes')el(line,'small','Illustrative image')};
     const ref=String(x.id);
     const photos=window.ragaApprovedFoodPhotos??=fetch('/api/studio-library/photos?published=1').then(r=>r.ok?r.json():{}).catch(()=>({}));
     photos.then(v=>{if(v.photos?.[ref]){img.dataset.ai=v.ai?.includes(ref)?'yes':'no';img.src=v.photos[ref]}});
    }
    el(line,'strong',x.name);el(line,'b',x.dietary==='vegan'?'  VG':x.dietary==='vegetarian'?'  V':'');
    const allergens=el(line,'div',null,'ops-allergen-line');
    const mark=el(allergens,x.declared?.length?'span':'small',x.declared?.join(', ')||'⚠','ops-menu-declared');if(!x.declared?.length)mark.title='Missing allergen declaration';
    if(x.may?.length)el(allergens,'span',' · MC: '+x.may.join(', '),'ops-menu-may');
   }
  }
  if(dishes.length){
   const total=el(box,'div',null,'proposalTotals');
   el(total,'strong','Meal-wise consolidated declarations');
   for(const [k,title,cls] of [['declared','Declared','declared'],['may','May contain','may']])
    el(total,'div',title+': '+([...new Set(dishes.flatMap(x=>x[k]||[]))].sort().join(', ')||(k==='may'?'-':'⚠')),'ops-menu-'+cls)
  }
  const packs=drinks.filter(x=>x.session===session);
  if(packs.length)el(box,'h5','Drinks packages');
  for(const x of packs)el(box,'div',[x.name,...(x.items.length?x.items:['Package selected · items to confirm'])].join(' · '),'reference-menu-dish');
 }
}
function configureMeal(root,d,c,filter,course,editing,refresh){
 const plans=d.menu?.plans||[],session=filter.session;
 const plan=plans.find(p=>p.session===session);
 root.replaceChildren();
 const options=plan?plan.courses.map(x=>x.course):['Starter','Main Course','Dessert','Canapés','Live Station','Other'];
 course.replaceChildren(...options.map(v=>new Option(v,v)));
 course.value=filter.course=options.includes(filter.course)?filter.course:options[0]||'';
 if(!editing)return;
 const service=field(root,'Meal service',{style:plan?.style||''},'style','select',[['','Select service'],...c.services.map(x=>[x.id,x.label])]);
 const rules=el(root,'div',null,'courseRules');
 function show(saved){
  const style=service.value;
  rules.replaceChildren();
  if(!style)return;
  const multi=needsCourses(style),names=multi?menuConfig.courseNames:[['Canapé','Live Station'].includes(style)?style:'Single Menu'];
  el(rules,'small','Include course · Service · Maximum dishes per course · required for new catering proposals');
  const controls=buildCourses((tag,text)=>{const node=document.createElement(tag);node.textContent=text||'';return node},rules,saved,style,names,menuConfig.courseServiceModes);
  for(const x of controls){
   const limit=document.createElement('input');limit.type='number';limit.min=1;limit.max=100;limit.placeholder='Max';
   limit.setAttribute('aria-label',x.name+' dish limit');limit.value=saved.find(v=>v.course===x.name)?.limit??'';
   x.select.after(limit);x.limit=limit;
   if(!multi){x.check.disabled=true;x.select.disabled=true}
   limit.disabled=!x.check.checked;
   x.check.addEventListener('change',()=>{limit.disabled=!x.check.checked});
  }
  function update(){
   const courses=controls.filter(x=>x.check.checked).map(x=>({course:x.name,style:x.select.value,...(x.limit.value?{limit:Number(x.limit.value)}:{})}));
   refresh({session,style,courses,packageName:plan?.packageName});
  }
  rules.oninput=update;
 }
 service.onchange=()=>{
  const style=service.value;
  const courses=structuredClone(menuConfig.defaults[style]||[{course:['Canapé','Live Station'].includes(style)?style:'Single Menu',style}]);
  for(const row of courses)row.limit=plan?.courses.find(x=>x.course===row.course)?.limit;
  refresh(style?{session,style,courses,packageName:plan?.packageName}:null,true);
 };
 show(plan?.courses||[]);
}
`;
