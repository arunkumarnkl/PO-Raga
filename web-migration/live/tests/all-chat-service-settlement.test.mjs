import {inputStamp} from "../weekly-planning.mjs";
import {readDrinksReceivables} from "../drinks-commercial-payments.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {buildCommercialPayload} from "../drinks-commercial-service.mjs";
import {settleDrinks,pendingDrinkSettlements,exactDiscount} from "../drinks-service-settlement.mjs";
test("No rounding to an unapproved gross value",()=>{
 assert.throws(()=>exactDiscount({classification:"add-on",pax:1,ratePence:100,vatBasis:"exclusive",vatBasisPoints:2000},3));
});
for(const mode of ["unpaid","paid","linked","billed","issued"])for(const cancel of [true,false])if(cancel||!["linked","issued"].includes(mode))test(mode+" · "+(cancel?"Cancel accepted unbilled package in full":"Settle exact accepted discount with original VAT and charge identity"),async()=>{
 const sql=new DatabaseSync(":memory:");
 try{
 const db={prepare(query){const s=sql.prepare(query);let args=[];return {bind(...a){args=a;return this},first:()=>s.get(...args),all:()=>({results:s.all(...args)}),run:()=>({meta:s.run(...args)})}}};
 sql.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE auth_users(id TEXT PRIMARY KEY);
 CREATE TABLE weekly_planning_state(singleton INTEGER PRIMARY KEY,payload TEXT NOT NULL,revision INTEGER,updated_by TEXT,updated_at INTEGER);
 CREATE TABLE weekly_planning_po_links(event_id,order_id,input_stamp);
 CREATE TABLE po_orders(id,revision,status,plan_json,snapshot_json,po_number,updated_at);
 CREATE TABLE po_master_snapshots(dataset,payload,row_count,imported_at);
 CREATE TABLE manual_whatsapp_status(document_kind,event_ids);
 CREATE TABLE po_mail_dispatch(state,dispatch_key);
 CREATE TABLE ops_supplier_mail_snapshots(order_id,order_kind,dispatch_key);
 CREATE TABLE ops_mixer_invoice(ledger_id);
 CREATE TABLE ops_mixer_credit(ledger_id);
 CREATE TABLE ops_drinks_amendment_request(id TEXT PRIMARY KEY,event_id,kind,basis);
 CREATE TABLE ops_drinks_service_application(request_id TEXT PRIMARY KEY,event_id,proposal,planning_revision,created_at);
 CREATE TABLE ops_drinks_service_response(request_id,proposal,decision);
 CREATE TABLE ops_mixer_upgrade_draft(event_id,status);`);
 for(const f of ["0019_ops_kitchen_event_finance.sql","20261127c_drinks_package_master.sql","20261201_finance_extra_operational_links.sql","20261212_drinks_commercial.sql","20261212b_drinks_finance_projection.sql","20261212c_drinks_atomic_draft.sql","20261212e_drinks_payments.sql","20261212f_drinks_pax_sync.sql","20261212g_drinks_refunds.sql","20261216o_service_settlement.sql","20261216p_drinks_reconciliation.sql","20261216q_credit_and_dispatch.sql"])sql.exec(readFileSync(new URL("../migrations/"+f,import.meta.url),"utf8"));
 const venue={id:"v",name:"Hall",facilities:{}};
 const event={id:"evt",venueId:"v",sessions:[{name:"Dinner",pax:100}],approvedDrinksPackages:{masterRevision:0,draftRevision:1,scopes:[{packageId:"gold"}]}};
 sql.prepare("INSERT INTO weekly_planning_state VALUES(1,?,1,'p',0)").run(JSON.stringify({events:[event],temporaryVenues:[venue],fields:[],venueProfiles:{},staffRecords:[]}));
 const terms={classification:"add-on",pax:100,ratePence:100,vatBasis:"exclusive",vatBasisPoints:2000};
 const payload=buildCommercialPayload(terms,{package:"Gold",wine:"Wine"},{package:"00000000-0000-4000-8000-000000000001",wine:"00000000-0000-4000-8000-000000000002"},"");
 const id="00000000-0000-4000-8000-000000000003";
 const draft={masterRevision:0,shareWithClient:true,selection:{alcohol:{packageId:"gold"},soft:[],special:[]},commercialWrite:{version:1,planningRevision:1,draftRevision:1,rows:[{id,type:"alcohol",slot:"shared",packageId:"gold",expectedRevision:0,status:"Confirmed",payload}]}};
 sql.prepare("INSERT INTO ops_drinks_package_requests VALUES('evt',?,1,'p')").run(JSON.stringify(draft));
 const kind=cancel?"Cancellation":"Service",scope=cancel?"cancel-all":"discount-only",expectedPence=cancel?0:9000;
 const proposal=JSON.stringify({settlementScope:scope,kind,originalPence:12000,proposedPence:expectedPence});
 const stamp=await inputStamp(event,venue);
 const issued=mode==="issued",linked=mode==="linked"||issued,matched=mode==="billed"||issued;
 const basis={planningRevision:1,packageRevision:1,masterRevision:0,approved:event.approvedDrinksPackages,sessions:event.sessions,commercial:[{id,revision:1,status:"Confirmed"}],orders:linked?[{id:"po",po_number:"PO1",revision:3,status:"Draft",input_stamp:stamp}]:[]};
 sql.prepare("INSERT INTO ops_drinks_amendment_request VALUES('r','evt',?,?)").run(kind,JSON.stringify(basis));
 sql.prepare("INSERT INTO ops_drinks_service_application VALUES('r','evt',?,1,1)").run(proposal);
 sql.prepare("INSERT INTO ops_drinks_service_response VALUES('r',?,'Accepted')").run(proposal);
 const run=(patch={},role="Finance",canCancelOrder=false)=>settleDrinks(db,"evt",{requestId:"r",confirm:true,scope,originalPence:12000,expectedPence,...patch},{role,id:"f",canCancelOrder});
 assert.equal((await pendingDrinkSettlements(db,"evt")).length,1);
 await assert.rejects(run({},"Planner"));await assert.rejects(run({expectedPence:42}));
 sql.exec("INSERT INTO weekly_planning_po_links VALUES('evt','order','stamp')");
 await assert.rejects(run());
 sql.exec("DELETE FROM weekly_planning_po_links");
 sql.exec("UPDATE ops_finance_extras SET billing_status='Invoiced'");
 const billed=(await pendingDrinkSettlements(db,"evt",true))[0].reconciliation;
 assert.match(billed.hold,/invoice/i);assert.equal(billed.reduction,12000-expectedPence);
 await assert.rejects(run(),/DRINKS_SETTLEMENT_REVIEW_REQUIRED/);
 sql.exec("UPDATE ops_finance_extras SET billing_status='Unbilled'");
 sql.exec("INSERT INTO ops_finance_ledger(id,event_id,entry_type,amount_pence,entry_date,created_by) VALUES('p','evt','Payment',500,'2026-12-01','f')");
 await assert.rejects(run(),/DRINKS_SETTLEMENT_REVIEW_REQUIRED/);
 sql.exec("DELETE FROM ops_finance_ledger");
 const paid=mode!=="unpaid";
 if(paid){
  sql.exec("INSERT INTO ops_finance_ledger(id,event_id,entry_type,amount_pence,entry_date,reference,created_by) VALUES('receipt','evt','Payment',10000,'2026-12-01','receipt-1','f')");
  sql.prepare("INSERT INTO ops_drinks_payment_allocation(ledger_id,commercial_id,charge_revision,allocated_by) VALUES('receipt',?,1,'f')").run(id);
 }
 if(linked){
  sql.prepare("INSERT INTO weekly_planning_po_links VALUES('evt','po',?)").run(stamp);
  sql.prepare("INSERT INTO po_orders VALUES('po',3,'Draft',?,'{}','PO1',0)").run(JSON.stringify({planningEventId:"evt",planningInputStamp:stamp}));
 }
 if(matched){
  sql.exec("UPDATE ops_finance_extras SET billing_status='Invoiced'");
  const ledger=sql.prepare("INSERT INTO ops_finance_ledger(id,event_id,entry_type,amount_pence,entry_date,reference,created_by) VALUES(?,'evt',?,?,'2026-12-01',?,'f')");
  ledger.run("i","Invoice",12000,"INV-1");
  ledger.run("k","Credit",1,"CR-1");
  assert.match((await pendingDrinkSettlements(db,"evt",true))[0].reconciliation.hold,/invoice/i);
  sql.prepare("UPDATE ops_finance_ledger SET amount_pence=? WHERE id='k'").run(12000-expectedPence);
 }
 if(issued){
  for(const vendor of ["a","b"]){
   const key=JSON.stringify(["po",3,"supplier",vendor]);
   sql.prepare("INSERT INTO po_mail_dispatch VALUES('submitted',?)").run(key);
   sql.prepare("INSERT INTO ops_supplier_mail_snapshots VALUES('po','Drinks',?)").run(key);
  }
 }
 const b=(await pendingDrinkSettlements(db,"evt",true))[0].reconciliation;
 assert.equal(b.overpayment,paid?10000-expectedPence:0);
 assert.equal(b.outstanding,paid?0:expectedPence);
 const approval={review:b.review,confirmUnsent:linked&&!issued,confirmSupplierCancellation:issued,acknowledgements:issued?["email a","email b"]:[],invoiceReference:"INV-1",creditReference:"CR-1",confirmCredit:matched};
 const approve=()=>run(approval,"Finance",true);
 if(matched){
  await assert.rejects(run({...approval,creditReference:"wrong"},"Finance",true));
  await assert.rejects(run({...approval,confirmCredit:false},"Finance",true));
 }
 if(issued){
  assert.equal(b.dispatches.length,2);
  await assert.rejects(run({...approval,acknowledgements:["only one"]},"Finance",true));
  await assert.rejects(run({...approval,confirmSupplierCancellation:false},"Finance",true));
 }
 if(paid)await assert.rejects(run({review:{...b.review,received:9000}},"Finance",true));
 if(linked){
  await assert.rejects(run({review:b.review,confirmUnsent:true}));
  await assert.rejects(run({review:b.review},"Finance",true));
  sql.exec("INSERT INTO po_mail_dispatch VALUES('submitted',json_array('po'))");
  await assert.rejects(approve(),/ORDER_REVIEW/);
  sql.exec("DELETE FROM po_mail_dispatch WHERE dispatch_key=json_array('po')");
 }
 sql.exec("CREATE TRIGGER deny BEFORE UPDATE ON weekly_planning_state BEGIN SELECT RAISE(ABORT,'blocked'); END;");
 await assert.rejects(approve(),/blocked/);
 if(linked)assert.equal(sql.prepare("SELECT status FROM po_orders").get().status,"Draft");
 assert.equal(sql.prepare("SELECT unit_sale_pence FROM ops_finance_extras").get().unit_sale_pence,10000);
 sql.exec("DROP TRIGGER deny");
 await approve();
 if(linked)assert.equal(sql.prepare("SELECT status FROM po_orders").get().status,"Cancelled");
 assert.equal((await pendingDrinkSettlements(db,"evt")).length,0);
 const extra=sql.prepare("SELECT * FROM ops_finance_extras").get();
 assert.equal(extra.unit_sale_pence,cancel?0:7500);
 assert.equal(extra.client_status,cancel?"Rejected":"Accepted");
 assert.equal(extra.id,payload.financeIds.package);
 assert.equal(sql.prepare("SELECT status FROM ops_drinks_commercial").get().status,cancel?"Cancelled":"Confirmed");
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM ops_finance_ledger").get().n,matched?3:paid?1:0);
 if(matched){
  assert.equal(extra.billing_status,cancel?"Credited":"Invoiced");
  assert.equal(sql.prepare("SELECT invoice_id FROM ops_drinks_credit_match").get().invoice_id,"i");
  assert.throws(()=>sql.exec("DELETE FROM ops_finance_ledger WHERE id='k'"),/IMMUTABLE/);
  assert.equal(JSON.parse(sql.prepare("SELECT payload FROM ops_drinks_package_requests").get().payload).settlementProof,undefined);
 }
 if(issued)assert.equal(JSON.parse(sql.prepare("SELECT next_draft FROM ops_drinks_service_settlement").get().next_draft).settlementProof.acks.length,2);
 if(linked)assert.throws(()=>sql.exec("UPDATE po_orders SET status='Draft'"),/REBOOKING_REQUIRED/);
 if(paid){
  const [balance]=await readDrinksReceivables(db,["evt"]);
  assert.equal(balance.overpaidPence,b.overpayment);
  assert.equal(balance.refundedPence,0);
  const refund=sql.prepare("INSERT INTO ops_drinks_payment_refund(id,ledger_id,amount_pence,reference,entry_date,reason,charge_revision,recorded_by) VALUES(?,'receipt',?,?,'2026-12-02','Confirmed return',?,'f')");
  refund.run("refund",b.overpayment,"refund-1",balance.revision);
  assert.throws(()=>refund.run("duplicate",1,"refund-2",balance.revision),/REFUND_CONFLICT/);
  assert.equal((await readDrinksReceivables(db,["evt"]))[0].overpaidPence,0);
 }
 assert.equal(JSON.parse(sql.prepare("SELECT payload FROM ops_drinks_package_requests").get().payload).shareWithClient,false);
 const revised=JSON.parse(sql.prepare("SELECT payload FROM weekly_planning_state").get().payload).events[0];
 assert.equal(revised.approvedDrinksPackages?.draftRevision,cancel?undefined:2);
 await assert.rejects(run());
 }finally{sql.close();}
});
