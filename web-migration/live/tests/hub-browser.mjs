import {chromium} from 'playwright-core';
import chrome from '@sparticuz/chromium';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {salesPage} from '../sales-page.mjs';
import {fixture} from './sales-fixture.mjs';
const {api,staff,data,db}=fixture();
staff.session.role='Admin';
const seed=await api({action:'save',data});
const config=await api({action:'list'}),record=await api({action:'open',id:seed.id});
const editor=await salesPage(false,true,false,true).text(),draft=await salesPage(true,true,true).text();
const errors=[];
(async()=>{
 fs.mkdirSync("/tmp/screens",{recursive:true});const browser=await chromium.launch({executablePath:await chrome.executablePath(),args:chrome.args});
 try{
 const p=await browser.newPage({viewport:{width:1536,height:930}});p.setDefaultTimeout(3500);p.on('pageerror',e=>{errors.push(e.message);console.log('page err',e.message)});p.on('dialog',d=>{console.log(d.message());d.accept()});
 const html=fs.readFileSync('public/index.html','utf8').replace('<script type="module" src="./app.mjs"></script>','');
 await p.route('**/*',r=>{const u=new URL(r.request().url()),f='public'+u.pathname;
 if(u.pathname==='/')return r.fulfill({body:html,contentType:'text/html'});
 if(u.pathname==='/api/auth/me')return r.fulfill({json:{csrf:'x'}});
 if(u.pathname==='/api/sales'&&r.request().method()==='GET')return r.fulfill({body:u.searchParams.has('draftPreview')?draft:editor,contentType:'text/html'});
 if(u.pathname==='/api/sales'){
 const x=r.request().postDataJSON();
 return r.fulfill({json:x.action==='list'?{...config,pipeline:true}:x.action==='open'?{...record,data:{...record.data,venue:'Addington Palace',approvedSavings:150000,lines:[{title:'Dinner',qty:200,price:6000},{title:'Drinks',qty:200,price:1250},{title:'Table service',price:100000,qty:1}],sessions:[{name:'Dinner',pax:200}]}}:x.action==='rates'?{capacity:225,mode:'guest',bands:[8500,7500,7000]}:{}})
 }
 if(/\.(css|mjs)$/.test(f)&&fs.existsSync(f))return r.fulfill({path:f,contentType:f.endsWith('css')?'text/css':'application/javascript'});
 return r.fulfill({json:{}})
 });
 await p.goto('https://demo.test/');
 await p.evaluate(async()=>{
 document.body.className='ops-unified';const root=document.querySelector('#sales-hub'),ws=document.querySelector('#workspace');
 for(const n of [...document.body.querySelectorAll('section')])if(!ws.contains(n)&&!n.contains(ws))n.hidden=true;
 document.querySelector('#status').textContent='';ws.hidden=false;root.hidden=false;document.querySelector('#ops-sidebar').setAttribute('data-ribbon-pinned','');document.querySelector('#ops-topbar h1').textContent='Sales & CRM';document.querySelector('#ops-topbar p').textContent='Ragasaan   /   Sales operations';
 document.querySelectorAll('.ops-side-nav button').forEach(b=>b.hidden=false);
 const leadNames=['Priya & Raj','Anjali & Kiran','Simran & Dev','Asha & Neel','Meera & Arun','Kavya & Sam','Riya & Jay','Diya & Josh','Nina & Ravi','Sonia & Ajay','Anita & Vijay','Tanvi & Adi'];
 const rows=leadNames.map((client,i)=>({number:128-i,id:i+'a',rev:2,owner:i%5?'sales':'',title:'Wedding reception',client,email:'events'+i+'@example.com',source:['Web lead','Referral','Instagram','WhatsApp'][i%4],rep:i%5?['Maya','James','Rohan'][i%3]:'',venue:['Addington Palace','Fairmont Windsor','North Mymms Park','Ashridge House'][i%4],stage:['Enquiry','Draft','Shared','Confirmed','Draft','Enquiry','Draft','Shared'][i%8],approval:i%4===1?'Requested':'',pax:150+50*(i%6),amount:i%5?1260000+125000*i:0,received:'2026-12-2'+(7-i%8),date:'2027-0'+(1+i%9)+'-12',due:i%5?'2026-12-'+(24+i%7):'',views:i%4}));
 const data={sales:true,assign:true,manage:true,admin:false,rows,actor:'sales',staff:[{id:'sales',name:'Maya'}]};
 window.hub=(await import('/sales-hub.mjs')).installSales({call:async(url,m,x)=>x.action==='list'?{venues:[{name:'Addington Palace',id:'v'}],types:['Wedding']}:x.action==='rates'?{rev:2,venue:'Addington Palace',capacity:300,mode:'guest',bands:[9500,8500,7500],edit:true}:x.action==='timeline'?{entries:[],versions:[],consent:'Unknown'}:data,profile:()=>({proposalAccess:true,tastingAccess:true}),show:()=>{},root});await hub.go('Enquiries')
 });
 const shot=async name=>{await p.screenshot({path:'/tmp/screens/'+name+'.png'});};
 await shot('inbox');await p.getByText('Anjali & Kiran',{exact:true}).click();await shot('client');
 await p.getByText('＋ New enquiry').click();
 await p.getByLabel('Preferred venue').selectOption('v');await p.locator('.shDrawer input[type=number]').fill('150');await shot('capture');assert.match(await p.locator('.shDrawer').innerText(),/12,750/);
 await p.evaluate(()=>hub.go('Venue pricing',{venueId:'v'}));await p.getByLabel('Proposed package total',{exact:false}).fill('15500');await shot('rates');
 await p.evaluate(()=>hub.go('Sales dashboard'));await shot('dashboard');
 await p.evaluate(()=>hub.go('Proposals',{path:'/api/sales?case=demo&edit=1'}));
 const editorFrame=p.frameLocator('#sales-hub iframe');
 const packageButton=editorFrame.getByText('Apply venue package');
 await packageButton.waitFor({state:'attached'});
 if(!await packageButton.isVisible())await packageButton.locator('xpath=ancestor::details[1]/summary').click();
 await packageButton.waitFor();
 await editorFrame.getByText('Apply venue package').click();
 await shot('editor');
 await p.evaluate(()=>hub.go('Proposals',{path:'/api/sales?case=demo'}));
 const card=p.frameLocator('#sales-hub iframe').locator('.proposalPrice').first();
 await card.waitFor();await card.screenshot({path:'/tmp/screens/venue-card.png'});
 await p.evaluate(()=>hub.go('Enquiries'));
 await p.setViewportSize({width:390,height:844});await shot('mobile');assert.deepEqual(errors,[])
 }finally{await browser.close()}
})()
