import test from 'node:test';
import assert from 'node:assert/strict';
import {scheduledPayments} from '../scheduled-payments.mjs';
import {scopedKitchenStockRows} from '../weekly-planning.mjs';
const account=(over={})=>({key:'e:1',eventId:'1',stage:'Planning',totals:{gross:10000,paid:2500,balance:7500},schedule:[
 {name:'Final',due:'2027-01-20',amount:6000},{name:'Deposit',due:'2026-12-01',amount:4000}],...over});
test('payments apply in due order and retain overdue balances',()=>{
 const rows=scheduledPayments([account()],'2027-01-01','2027-01-31');
 assert.deepEqual(rows.map(r=>[r.name,r.remaining,r.status]),[['Deposit',1500,'Overdue'],['Final',6000,'Upcoming']]);
});
test('credits cap scheduled amounts and cancelled or unsigned cases are excluded',()=>{
 const rows=scheduledPayments([account({totals:{gross:5000,paid:2500,balance:2500}}),account({stage:'Cancelled'}),account({caseId:'x',signed:false})],'2027-01-01','2027-01-31');
 assert.equal(rows.reduce((n,r)=>n+r.remaining,0),2500);
});
test('invalid dates and future instalments are excluded',()=>{
 const rows=scheduledPayments([account({schedule:[{due:'2027-02-30',amount:100},{due:'2027-04-01',amount:100}]})],'2027-01-01','2027-01-31');
 assert.deepEqual(rows,[]);
 assert.throws(()=>scheduledPayments([],'2027-02-30','2027-03-01'));
});
test('stock exceptions expose only authorised event references',()=>{
 const rows=scopedKitchenStockRows([{planId:'p',name:'Tray',shortage:3,available:2,byEvent:{mine:2,other:3}},{name:'Jug',byEvent:{other:5}}],new Set(['mine']));
 assert.deepEqual(rows,[{kind:'stock',planId:'p',label:'Tray',shortage:3,available:2,eventIds:['mine']}]);
});
