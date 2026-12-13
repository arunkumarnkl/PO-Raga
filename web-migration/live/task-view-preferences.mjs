export const TASK_VIEW_ROLES=["Planner","GM","OPM","Finance"];
export const TASK_VIEW_CATEGORIES={planner:["event-sheet","information","sessions","itinerary","setup","food","drinks","staffing","suppliers","instructions","approval","drinks-po","cclg-po","linen-po","furniture-po","ice-po","unit-list","supplier-send","supplier-confirmation","custom","tasting-book","tasting-attend","tasting-followup","venue-visit-book","venue-visit-attend","venue-visit-review"],finance:["extra-review","extra-invoice","drinks-payment","finance-custom"]};
const filters=["all","overdue","today","review","no-deadline"];
export function validPreferenceTarget(scope,subject,view){
 return Object.hasOwn(TASK_VIEW_CATEGORIES,view)&&(scope==="role"?TASK_VIEW_ROLES.includes(subject)&&(view==="finance"?["Finance","OPM"].includes(subject):subject!=="Finance"):scope==="user"&&typeof subject==="string"&&subject.length>0&&subject.length<=128&&!/[\x00-\x1f\x7f]/.test(subject));
}
export function cleanTaskViewPreference(input){
 if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).length!==6||!["scope","subject","view","revision","defaultFilter","categories"].every(k=>Object.hasOwn(input,k)))return null;
 const {scope,subject,view,revision,defaultFilter,categories}=input;
 if(!validPreferenceTarget(scope,subject,view)||!Number.isSafeInteger(revision)||revision<0||revision>=2147483647||!(defaultFilter===null||filters.includes(defaultFilter)))return null;
 if(categories!==null&&(!Array.isArray(categories)||new Set(categories).size!==categories.length||categories.some(k=>!TASK_VIEW_CATEGORIES[view].includes(k))))return null;
 return {scope,subject,view,revision,defaultFilter,categories:categories===null?null:TASK_VIEW_CATEGORIES[view].filter(k=>categories.includes(k))};
}
export function effectiveTaskView(role,user){
 return {defaultFilter:user?.defaultFilter??role?.defaultFilter??"all",categories:user?.categories??role?.categories??null};
}
export async function readTaskViewPreference(db,scope,subject,view){
 if(!validPreferenceTarget(scope,subject,view))throw Error("INVALID_TASK_VIEW_TARGET");
 const row=await db.prepare("SELECT revision,default_filter,categories FROM ops_task_view_preference WHERE scope=? AND subject=? AND view_name=?").bind(scope,subject,view).first();
 const value=cleanTaskViewPreference({scope,subject,view,revision:row?.revision||0,defaultFilter:row?.default_filter??null,categories:row?.categories==null?null:JSON.parse(row.categories)});
 if(!value)throw Error("INVALID_STORED_TASK_VIEW_PREFERENCE");
 return value;
}
export async function writeTaskViewPreference(db,input,actor){
 const v=cleanTaskViewPreference(input);if(!v)return {ok:false,error:"INVALID_TASK_VIEW_PREFERENCE",status:422};
 const next=v.revision+1;
 const write=db.prepare("INSERT INTO ops_task_view_preference(scope,subject,view_name,revision,default_filter,categories,updated_by) SELECT ?,?,?,?,?,?,? WHERE ?=0 OR EXISTS(SELECT 1 FROM ops_task_view_preference WHERE scope=? AND subject=? AND view_name=? AND revision=?) ON CONFLICT(scope,subject,view_name) DO UPDATE SET revision=excluded.revision,default_filter=excluded.default_filter,categories=excluded.categories,updated_by=excluded.updated_by,updated_at=unixepoch() WHERE ops_task_view_preference.revision=?").bind(v.scope,v.subject,v.view,next,v.defaultFilter,v.categories===null?null:JSON.stringify(v.categories),actor,v.revision,v.scope,v.subject,v.view,v.revision,v.revision);
 const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),"","task-view-preference",JSON.stringify([v.scope,v.subject,v.view]),"updated",JSON.stringify({revision:next,defaultFilter:v.defaultFilter,categories:v.categories}),actor);
 const [result]=await db.batch([write,audit]);return result.meta?.changes?{ok:true,revision:next}:{ok:false,error:"REVISION_CONFLICT",status:409};
}
