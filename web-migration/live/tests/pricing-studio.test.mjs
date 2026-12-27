import {fixture} from './sales-fixture.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {priceStudio,studioLine} from '../pricing-studio.mjs';
const item={name:'Dinner',info:'Buffet',price:5000,qty:80,unit:'guest',tax:2000,inc:true,included:false,group:1};
const studio={venueId:'v',guests:80,percent:false,discount:0,items:[item]};
test('integer pricing inclusive, exclusive, mixed, discount, exclusions',()=>{
 const q={...studio,items:[item,{...item,inc:false},{...item,included:true}]};
 assert.equal(priceStudio(q).total,880000);
 assert.equal(priceStudio({...q,percent:true,discount:5000}).total,440000);
 assert.throws(()=>priceStudio({...studio,guests:79}));
 assert.throws(()=>priceStudio({...q,discount:-1}));
});
test('Client sees only the issued venue, approved package and savings',async()=>{
 const {db,staff,data,api}=fixture();
 db.exec("CREATE TABLE auth_users(id,username); INSERT INTO auth_users VALUES('rep','Sales'); CREATE TABLE auth_user_deletions(user_id); CREATE TABLE team_login_links(account,sales)");
 const opts=async()=>({venues:[{id:'v',name:'Manor'},{id:'secret',name:'Private Other Venue'}],eventTypes:['Wedding']});
 const rep={...staff,options:opts,pipeline:true,profileFor:async(db,id)=>id==='rep'?{display_name:'Sales',email:'sales@example.test',phone:''}:null};
 const director={...rep,session:{id:'dir',planningRole:'GM'}},gm={...rep,session:{id:'gm',generalManager:true}};
 for(const venueId of ['v','secret'])assert.ok((await api({action:'saveRates',venueId,capacity:100,mode:'guest',bands:[5500],rev:0},director)).ok);
 const rate={action:'saveStudioLibrary',rev:1,venueId:'v',library:[{...item,cost:1234}]};
 assert.ok((await api(rate,rep)).error);
 assert.ok((await api(rate,gm)).ok);
 assert.equal((await api({action:'rates',venueId:'v'},rep)).library[0].cost,undefined);
 const draft={...data,lead:{source:'Email'},studio,lines:[studioLine(studio,'Manor')]};
 const result=await api({action:'save',data:draft},rep);
 const {id}=result;assert.ok(id,JSON.stringify(result));
 await api({action:'allocate',rows:[{id,rev:1}],owner:'rep'},director);
 const x={action:'journal',id,rev:2,kind:'Requested'};
 assert.ok((await api(x,rep)).ok);
 assert.ok((await api({...x,kind:'Approved'},gm)).error);
 assert.ok((await api({...x,kind:'Approved'},director)).ok);
 const issue=await api({action:'share',id,rev:2},rep);
 assert.ok(issue.link,JSON.stringify(issue));
 const auth={id,token:issue.link.split('/').pop(),code:issue.code};
 const client=await api({...auth,action:'open'},{});
 assert.equal(client.data.packageSummary.total,400000);
 assert.equal(client.data.studio,undefined);
 const req=await api({...auth,action:'request',rev:3,guestCounts:[{name:'Dinner',pax:75}],choices:[],food:[],drinks:[],staff:[],services:[],ratings:[],packageChoices:[],arrangements:[],text:'Can you adjust?',negotiation:{kind:'Negotiate price',item:'Dinner',offer:350000}},{});
 assert.ok(req.ok,JSON.stringify(req));
 const next={...studio,items:[{...item,price:4500}]};
 const save={action:'save',id,rev:4,data:{...draft,studio:next}};
 assert.ok((await api(save,rep)).error);
 save.data.lines=[studioLine(next,'Manor')];
 const saved=await api(save,rep);assert.ok(saved.ok,JSON.stringify(saved));
 const old=await api({...auth,action:'open'},{});
 assert.equal(old.data.packageSummary.total,400000);
 assert.equal(old.stage,'Revision in progress');
 assert.equal(old.data.requests.at(-1).offer,350000);
 assert.equal(old.data.requests.at(-2).kind,'guests');
 assert.ok((await api({...auth,rev:5,action:'sign'},{})).error);
 assert.equal((await api({action:'open',id},rep)).data.packageSummary.total,360000);
})
test('Venue pricing import, manual updates and export are limited to Director and GM',async()=>{
 const {db,staff,api}=fixture();
 const actor=(id,more={})=>({...staff,pipeline:true,session:{id,...more},profileFor:async()=>({display_name:'Team'})});
 const rep=actor('rep'),director=actor('dir',{planningRole:'GM'}),gm=actor('gm',{generalManager:true});
 const venue=(await api({action:'rates',venueId:'v'},gm)).venue;
 const payload={action:'savePriceBook',venueId:'v',venue,status:'Ready',rev:0,mode:'guest',capacity:80,bands:[12000],bandInputs:[{price:10000,inc:false,tax:2000}],library:[{...item,cost:1500}]};
 const exp={action:'exportPriceBook',venueId:'v'};
 for(const ctx of [rep,actor('admin',{role:'Admin'})]){
  assert.ok((await api(payload,ctx)).error);assert.ok((await api(exp,ctx)).error)
 }
 for(const invalid of [{status:'Sample'},{venue:'Wrong venue'},{library:[...payload.library,...payload.library]},{bands:[101]}])assert.ok((await api({...payload,...invalid},director)).error);
 assert.ok((await api(payload,gm)).ok);
 assert.ok((await api(payload,director)).error);
 assert.equal((await api(exp,director)).library[0].cost,1500);
 assert.equal((await api({...exp,action:'rates'},rep)).library[0].cost,undefined);
 assert.ok((await api({...payload,rev:1,mode:'fixed'},director)).ok);
 assert.equal((await api(exp,gm)).mode,'fixed')
})

test('All venues use profile identities and reject stale or incomplete batches',async()=>{
 const {staff,api}=fixture();
 const ctx=role=>({...staff,pipeline:true,options:async()=>({venues:[{id:'1',name:'A',shortCode:'AP'},{id:'2',name:'B'}]}),session:{id:'rep',...role},profileFor:async()=>({display_name:'Team'})});
 const gm=ctx({generalManager:true}),dir=ctx({planningRole:'GM'}),rep=ctx({});
 const list=(who=dir)=>api({action:'allVenueRates'},who);
 const save=(changes,source,who=gm)=>api({action:'saveVenueRates',changes,source},who);
 const a={venueId:'1',venue:'A',rev:0,status:'Ready',mode:'guest',capacity:80,bands:[12000],bandInputs:[{price:10000,inc:false,tax:2000}],library:[{...item,cost:1500}]};
 const b={...a,venueId:'2',venue:'B'};
 assert.ok((await list(rep)).error);
 assert.ok((await save([a],null,rep)).error);
 assert.equal((await list()).venues[0].code,'AP');
 for(const invalid of [a,{...b,rev:1},{...b,venue:'A'},{...b,venueId:'bad'},{...b,bands:[1]}])assert.ok((await save([a,invalid])).error);
 assert.deepEqual((await list()).venues.map(v=>v.rev),[0,0]);
 assert.equal((await save([a,b])).count,2);
 const before=(await list()).venues[0];
 assert.ok((await save([{...b,rev:1}],a)).error);
 assert.ok((await save([{...a,rev:1}],before)).error);
 const copy=await save([{...b,rev:1}],before,dir);
 assert.ok(copy.ok,JSON.stringify(copy));
 const after=(await list(gm)).venues;
 assert.deepEqual(after[0],before);
 assert.equal(after[1].rev,2);
 assert.equal(after[1].library[0].cost,1500)
})
