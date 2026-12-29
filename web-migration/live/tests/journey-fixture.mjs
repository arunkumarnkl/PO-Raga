import {fixture} from './sales-fixture.mjs';
import {salesRoute} from '../sales.mjs';
import {normalizeSavedDraft} from '../public/menu-saved-draft.mjs';
import {DRAFT_KIND} from '../menu-approval-lock.mjs';
import {manageClientReview} from '../menu-client-review.mjs';
import {PRODUCTION_ORIGIN as origin} from '../public/menu-staging-origin.mjs';

export async function journey(short=false){
 const {env,db,api,data}=fixture();
 if(short)env.AUTH_RATE_SECRET='test-only-'.repeat(5);
 Object.assign(env,{MENU_PRODUCTION_ORIGIN:origin,MENU_PRODUCTION_ENABLED:'yes',MENU_CLIENT_REVIEW_ENABLED:'yes'});
 const date=new Date(Date.now()+3*86400000).toISOString().slice(0,10);
 db.exec(`CREATE TABLE weekly_planning_state(singleton INTEGER PRIMARY KEY,payload TEXT,revision INTEGER);
 CREATE TABLE ops_event_sheet(event_id TEXT PRIMARY KEY,revision INTEGER,status TEXT,payload TEXT,planner_approved_at INTEGER,client_approved_at INTEGER);
 CREATE TABLE ms_events(id TEXT PRIMARY KEY,planning_event_id TEXT,event_date TEXT,status TEXT,event_json TEXT,revision INTEGER);
 CREATE TABLE ms_client_links(id TEXT PRIMARY KEY,menu_event_id TEXT,token_hash TEXT UNIQUE,label TEXT,expires_at TEXT,revoked_at TEXT,legacy_created_by TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
 CREATE TABLE ms_design_submissions(id TEXT PRIMARY KEY,menu_event_id TEXT,client_link_id TEXT,revision INTEGER,design_json TEXT,status TEXT,submitted_at TEXT DEFAULT CURRENT_TIMESTAMP);`);
 const event={id:'e1',clientPortalSettings:{revision:1,permissions:{extras:'hidden',hallSetup:'hidden'}}};
 db.prepare('INSERT INTO weekly_planning_state VALUES(1,?,7)').run(JSON.stringify({events:[event]}));
 const draft=normalizeSavedDraft({sourceRevision:3,snapshot:{format:'ragasaan-event-v2',title:'Wedding',venue:'Manor',date,sessions:[{id:'dinner',name:'Dinner',serviceMode:'Buffet'}],items:[{id:'d1',name:'Paneer',sessionId:'dinner',menuCourse:'Other',allergens:['Milk'],mayContain:['Nuts'],dietaryType:'vegetarian'}]},designs:{}});
 db.prepare('INSERT INTO ops_event_sheet VALUES(?,?,?,?,NULL,NULL)').run('e1',3,'Draft',JSON.stringify({eventInfo:{sessions:[{name:'Dinner',pax:120,hall:'Main'}]},itinerary:[{activity:'Welcome reception',start:'16:00'}],financeNotes:'secret finance',hallSetup:[{hall:'private hall'}]}));
 db.prepare('INSERT INTO ms_events VALUES(?,?,?,?,?,?)').run('unified-draft:e1','e1',date,'draft',JSON.stringify({kind:DRAFT_KIND,draft}),4);
 const {id}=await api({action:'save',data});
 const {link,code}=await api({action:'share',id,rev:1});
 const token=link.split('/').at(-1);
 await api({action:'sign',id,rev:2,token,code,name:data.client,email:data.email,accept:true},{});
 db.prepare("UPDATE sales_cases SET stage='Confirmed',event_id='e1',data=json_set(data,'$.planningIds',json('[\"e1\",\"e2\"]')) WHERE id=?").run(id);
 const manage=(x,canEditPlanning=true)=>manageClientReview(new Request(origin+'/api/ops/client-review/e1',{method:'POST',body:JSON.stringify(x)}),env.DB,'e1','planner',{authorizedPlanningRevision:7,canEditPlanning});
 const created=await (await manage({action:'create',sheetRevision:3,menuRevision:4,sharePortal:true})).json();
 if(!created.proposal)throw Error(created.error||'Missing offer');
 const publish={action:'publish-proposal',binding:created.proposal.binding,token:created.releaseToken||new URL(created.url).hash.slice(1),confirm:true};
 const client=async(extra={})=>salesRoute(new Request(origin+'/proposal',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({action:'eventReview',index:0,review:{action:'view'},id,code,token,...extra})}),env);
 return {client,manage,publish,db,env,code,api,id,link:link.replace('https://example.test',origin)}
}
