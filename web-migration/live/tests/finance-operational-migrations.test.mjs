import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readdirSync,readFileSync} from "node:fs";
import {saveWarehouseExtraReview,cancelWarehouseExtraReview,readWarehouseDispatchExtras} from "../finance-warehouse-review.mjs";
test("additive operational migrations preserve legacy extras and enforce real SQLite warehouse review history",async()=>{
 const sql=new DatabaseSync(":memory:");
 try{
  sql.exec("CREATE TABLE ops_finance_extras(id TEXT PRIMARY KEY,event_id TEXT,description TEXT,quantity INTEGER,units INTEGER,client_status TEXT,revision INTEGER); INSERT INTO ops_finance_extras VALUES('legacy','evt','Original',1,1,'Accepted',1)");
  const root=new URL("../migrations/",import.meta.url);
  const files=readdirSync(root).filter(n=>/^20261201[a-g]?_.*\.sql$/.test(n)).sort();
  assert.equal(files.length,7);
  for(const name of files)sql.exec(readFileSync(new URL(name,root),"utf8"));
  assert.equal(sql.prepare("SELECT operational_key FROM ops_finance_extras WHERE id='legacy'").get().operational_key,"");
  sql.prepare("INSERT INTO ops_finance_extras(id,event_id,description,quantity,units,client_status,revision,operational_key,operational_target) VALUES(?,?,?,?,?,?,?,?,?)").run("fx","evt","Custom tray",4,1,"Accepted",1,"custom:Warehouse:YELLOW","Warehouse");
  const db={prepare(query){const stmt=sql.prepare(query);return {bind(...args){return {all:async()=>({results:stmt.all(...args)}),first:async()=>stmt.get(...args),run:async()=>({meta:{changes:Number(stmt.run(...args).changes)}})};}};}};
  const event={id:"evt",hall:"Main",sessions:[{hall:"Main"}]},review={extraId:"fx",sourceRevision:1,expectedRevision:0,quantity:4,unit:"Each",hall:"Main"};
  await saveWarehouseExtraReview(db,event,"YELLOW",review,"tester");
  assert.equal((await readWarehouseDispatchExtras(db,[event],"YELLOW")).get("evt").allocations[0].quantity,4);
  await assert.rejects(saveWarehouseExtraReview(db,event,"YELLOW",review,"tester"),/REVISION_CONFLICT/);
  sql.exec("UPDATE ops_finance_extras SET quantity=6,revision=2 WHERE id='fx'");
  const stale=(await readWarehouseDispatchExtras(db,[event],"YELLOW")).get("evt");
  assert.equal(stale.allocations[0].quantity,4);assert.equal(stale.warnings.length,1);
  await saveWarehouseExtraReview(db,event,"YELLOW",{...review,sourceRevision:2,expectedRevision:1,quantity:6,reason:"Approved increase"},"tester");
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM ops_finance_warehouse_history").get().n,1);
  sql.exec("UPDATE ops_finance_extras SET client_status='Rejected',revision=3 WHERE id='fx'");
  await cancelWarehouseExtraReview(db,event,"YELLOW",{extraId:"fx",expectedRevision:2,reason:"Client cancelled"},"tester");
  const after=(await readWarehouseDispatchExtras(db,[event],"YELLOW")).get("evt");
  assert.deepEqual(after.allocations,[]);assert.deepEqual(after.warnings,[]);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM ops_finance_warehouse_history").get().n,2);
  assert.equal(sql.prepare("SELECT cancelled FROM ops_finance_warehouse_review").get().cancelled,1);
 }finally{sql.close();}
});
