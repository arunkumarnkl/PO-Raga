// Preserve current unaffected releases; do not turn unapproved or empty content into a release.
const units=models=>models.flatMap(s=>(s.units?.length?s.units:[s]).map(u=>({id:u.key||s.id,section:s.id,hash:u.hash,status:u.status,contentPresent:u.contentPresent,blocked:!!(s.blocked||u.blocked),departments:s.departments})));
export function amendmentHandoverPlan(models,previousModels,{structured=false,promoteSections=["itinerary"]}={}){
 const previous=new Map(units(previousModels).map(u=>[u.id,u]));
 const release=[],withheld=[],promote=[],withdraw=[],affected=new Set();
 for(const u of units(models)){
  const before=previous.get(u.id);
  const changed=!before||before.hash!==u.hash;
  const canPromote=promoteSections.includes(u.section)&&changed&&u.contentPresent&&!u.blocked;
  if(canPromote){release.push(u);promote.push(u);u.departments.forEach(d=>affected.add(d));continue;}
  if(promoteSections.includes(u.section)&&!u.contentPresent){withheld.push({...u,reason:before?.status==="Complete"?"REVIEW_REQUIRED":"NO_CONTENT"});if(before?.status==="Complete"){withdraw.push(u);u.departments.forEach(d=>affected.add(d));}continue;}
  if(structured&&u.section==="staffing"){
   withheld.push({...u,reason:"REVIEW_REQUIRED"});withdraw.push(u);u.departments.forEach(d=>affected.add(d));continue;
  }
  if(!changed&&u.status==="Complete"&&u.contentPresent&&!u.blocked){release.push(u);continue;}
  if(u.status==="Complete"||u.status==="Needs review"||before?.status==="Complete"||u.blocked){
   withheld.push({...u,reason:"REVIEW_REQUIRED"});withdraw.push(u);u.departments.forEach(d=>affected.add(d));
  }else withheld.push({...u,reason:"NO_CONTENT"});
 }
 return {release,withheld,promote,withdraw,affectedDepartments:[...affected].sort()};
}
export function amendmentHandoverProof(plan,{revision,baseRevision,planningRevision}){
 return {revision,baseRevision,planningRevision,kind:"amendment",affectedDepartments:plan.affectedDepartments,sections:plan.release.map(r=>({id:r.id,departments:r.departments})),withheld:plan.withheld.map(r=>({id:r.id,reason:r.reason})),documentsReissued:false,emailSent:false};
}
