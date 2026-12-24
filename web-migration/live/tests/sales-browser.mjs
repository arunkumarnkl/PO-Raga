// Optional offline browser check. Install playwright-core and @sparticuz/chromium locally.
import chromium from '@sparticuz/chromium';
import {chromium as pw} from 'playwright-core';
import assert from 'node:assert/strict';
import {salesRoute} from '../sales.mjs';
import {fixture} from './sales-fixture.mjs';
const {api,env,data,db,staff}=fixture();
data.schedule=[{name:'First',amount:100000,due:'2030-01-01'},{name:'Second',amount:300000,due:'2030-02-01'}];
const {id}=await api({action:'save',data});
const bankOnly=process.env.QA_BANK_ONLY==='1';
const {link:invite,code}=await api({action:'share',id,rev:1});
const host=bankOnly?'https://ragasaan-po-live.arunkumarnkl.workers.dev':'https://example.test';
const link=invite.replace('https://example.test',host);
env.STRIPE_TEST_SECRET='sk_test_local';
let c,success,cancel,seq=0;
globalThis.fetch=async(url,opts)=>{
 assert.ok(url.startsWith('https://api.stripe.com/v1/checkout/sessions'));
 if(opts.body){
  success=opts.body.get('success_url');cancel=opts.body.get('cancel_url');
  c={status:'open',payment_status:'unpaid',livemode:false,currency:'gbp',id:'cs_test_'+(++seq),url:'https://checkout.stripe.com/fixture',client_reference_id:id,amount_total:Number(opts.body.get('line_items[0][price_data][unit_amount]'))};
 }
 return Response.json(c);
};
const browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
try{
const page=await browser.newPage({viewport:{width:Number(process.env.QA_WIDTH||390),height:844}});
page.setDefaultTimeout(3000);
page.on('dialog',d=>d.accept());
page.on('pageerror',e=>console.log('page error',e.message));
await page.route('**/*',async route=>{
 const r=route.request(),url=new URL(r.url());
 if(url.origin==='https://checkout.stripe.com')return route.fulfill({contentType:'text/html',body:'<p>Simulated provider</p>'});
 if(url.origin!==host)return route.abort();
 const req=new Request(r.url(),{method:r.method(),headers:{...r.headers(),Origin:url.origin},body:r.postData()||undefined});
 const res=await salesRoute(req,env,{});
 await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()});
});
const button=name=>page.getByRole('button',{name}).click();
const unlock=async v=>{await page.getByLabel('Separate access code').fill(v);await button('View proposal')};
const wait=t=>page.getByText(t,{exact:false}).first().waitFor();
await page.goto(link);await unlock('wrong');await wait('Invitation unavailable');await unlock(code);await wait(data.title);
await page.getByLabel('Full name as signature').fill('QA Example');
await page.getByLabel('Email on proposal').fill('wrong@example.test');
await page.getByLabel('I accept').check();await button(/Sign revision/);await wait('Check the signer');
await page.getByLabel('Email on proposal').fill(data.email);await button(/Sign revision/);await wait('Accepted by QA Example');
console.log('Client access, wrong code, wrong email and valid signature passed');
await page.getByText('Documents',{exact:true}).click();await button('Signed proposal');await wait('Ragasaan · Signed proposal');await button('Back to proposal');
console.log('Signed document opened');
if(bankOnly){
 assert.doesNotMatch(await page.locator('body').innerText(),/Stripe|STAGING|checkout/i);
 const finance={session:{id:'finance',finance:true}};
 for(const [i,amount] of [100000,300000].entries()){
  assert.ok((await api({action:'bank',id,rev:3,amount,reference:'offline-'+i},finance)).ok);
 }
 await page.goto(link);await unlock(code);await wait('Accepted by QA Example');
 await page.getByText('Documents',{exact:true}).click();await button(/Receipt 2/);await wait('Payment receipt');
 await button('Back to proposal');assert.equal(seq,0);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 console.log('Production UI, no Stripe, offline bank receipts and width passed');
}else{
const pay=async()=>{await button(/Stripe test checkout/);await wait('Simulated provider')};
await pay();await page.goto(cancel);await wait('Checkout cancelled');await unlock(code);await wait('Accepted by QA Example');
assert.equal(db.prepare('select count(*) n from sales_receipts').get().n,0);
await pay();assert.equal(seq,1);
await page.goto(success);await unlock(code);await wait('Payment not yet received');
assert.equal(db.prepare('select count(*) n from sales_receipts').get().n,0);
console.log('Cancel, resume and unverified redirect passed');
for(const n of [100000,300000]){
 await pay();assert.equal(c.amount_total,n);c.status='complete';c.payment_status='paid';
 await page.goto(success);await unlock(code);await wait('Stripe verified payment');
}
assert.equal(seq,2);assert.equal(db.prepare('select sum(amount) n from sales_receipts').get().n,400000);
await page.getByText('Documents',{exact:true}).click();await button(/Receipt 2/);await wait('Receipt preview');await button('Back to proposal');
assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
console.log('Both simulated instalments, receipt and width passed');
}
assert.ok((await api({action:'revoke',id,rev:3},staff)).ok);
await page.goto(link);await unlock(code);await wait('Invitation unavailable');console.log('Revocation passed');
}finally{await browser.close();db.close()}
