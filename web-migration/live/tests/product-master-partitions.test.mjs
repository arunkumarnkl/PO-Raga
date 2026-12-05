import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {productMasterType} from "../public/products-ui.mjs";
const tables=[["soft","product_master_soft_beverages"],["alcohol","product_master_alcohol"],["cclg","product_master_cclg"],["review","product_master_classification_review"]];
const migration=n=>readFileSync(new URL("../migrations/"+n,import.meta.url),"utf8");
test("Physical product partitions backfill all source rows and track every revision without rewriting originals",()=>{
 const db=new DatabaseSync(":memory:");
 try{
  db.exec(migration("0002_master_snapshots.sql"));db.exec(migration("0004_admin_master_audit.sql"));
  const header=["sku","item","category","id","case size","available_locations","unit_price"];
  const rows=[header,["100","Coke","SoftDrinks Plastic Big",1,24,'["vendor:19"]',12],["101","Gin","Gin",2,6,"",30],["102","Dinner plate","Crockery",3,12,"",0],["103","Mystery","Unknown",4,1,"",0],["104","Alcohol-free beer","Beers",5,24,"",0],["105","Trays","Service accessories",6,1,"",0],["106","duplicate A","Water",7,6,"",0],["106","duplicate B","Gin",8,6,"",0],["","missing SKU","Water",9,1,"",0]];
  const insert=db.prepare("INSERT INTO po_master_snapshots(dataset,payload,row_count,revision) VALUES('ingredients',?,?,?)");
  insert.run(JSON.stringify(rows),rows.length-1,7);
  db.exec(migration("20261204a_product_master_partitions.sql"));
  db.exec(migration("20261205a_product_partition_sync.sql"));
  const read=()=>tables.flatMap(([kind,t])=>db.prepare("SELECT * FROM "+t).all().map(r=>({...r,kind}))).sort((a,b)=>a.source_row-b.source_row);
  let actual=read();assert.equal(actual.length,rows.length-1);
  for(const r of actual){assert.deepEqual(JSON.parse(r.row_json),rows[r.source_row]);assert.deepEqual(JSON.parse(r.header_json),header);assert.equal(r.source_revision,7);}
  assert.deepEqual(actual.map(r=>r.kind),["soft","alcohol","cclg","review","review","cclg","review","review","review"]);
  for(const r of actual.slice(0,6))assert.equal(r.kind,productMasterType(Object.fromEntries(header.map((k,i)=>[k,rows[r.source_row][i]]))));
  assert.equal(db.prepare("SELECT payload FROM po_master_snapshots WHERE dataset='ingredients'").get().payload,JSON.stringify(rows));
  const next=structuredClone(rows);next[1][2]="Gin";next.push(["110","Ice","Ice",10,1,"",0]);
  db.prepare("UPDATE po_master_snapshots SET payload=?,row_count=?,revision=8 WHERE dataset='ingredients'").run(JSON.stringify(next),next.length-1);
  actual=read();assert.equal(actual.length,next.length-1);assert.equal(actual[0].kind,"alcohol");assert.ok(actual.every(r=>r.source_revision===8));
  db.exec("DELETE FROM po_master_snapshots WHERE dataset='ingredients'");assert.equal(read().length,0);
  insert.run(JSON.stringify(rows),rows.length-1,9);assert.equal(read().length,rows.length-1);
  assert.equal(db.prepare("SELECT SUM(record_count) AS n FROM product_master_partition_status").get().n,rows.length-1);
 }finally{db.close();}
});

test("Staged partition triggers allow non-ingredient inserts, partial seed chunks and atomic completed snapshots",()=>{
 const db=new DatabaseSync(":memory:");
 try{
  for(const file of ["0002_master_snapshots.sql","0004_admin_master_audit.sql","20261204a_product_master_partitions.sql","20261205a_product_partition_sync.sql"])db.exec(migration(file));
  const insert=db.prepare("INSERT INTO po_master_snapshots(dataset,payload,row_count,revision) VALUES(?,?,?,?) ON CONFLICT(dataset) DO UPDATE SET payload=excluded.payload,row_count=excluded.row_count,revision=excluded.revision");
  insert.run("recipe","[]",0,0);
  const rows=[["id","sku","item","category"],[1,"100","Coke","Soft-Drinks Plastic"],[2,"101","Gin","GIN"],[3,"102","Tray","Service accessories"],[4,"103","Duplicate A","Water"],[5,"103","Duplicate B","Gin"]];
  const payload=JSON.stringify(rows),split=Math.floor(payload.length/2);
  insert.run("ingredients",payload.slice(0,split),rows.length-1,1);
  assert.equal(db.prepare("SELECT SUM(record_count) AS n FROM product_master_partition_status").get().n,0);
  db.prepare("UPDATE po_master_snapshots SET payload=payload||? WHERE dataset='ingredients'").run(payload.slice(split));
  const actual=db.prepare("SELECT source_row,master_type FROM product_master_partition_source ORDER BY source_row").all();
  assert.deepEqual(actual.map(r=>r.master_type),["soft","alcohol","cclg","review","review"]);
  assert.equal(db.prepare("SELECT payload FROM po_master_snapshots WHERE dataset='ingredients'").get().payload,payload);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM product_master_sync_rows").get().n,0);
  insert.run("recipe","[[]]",0,1);
  assert.equal(db.prepare("SELECT SUM(record_count) AS n FROM product_master_partition_status").get().n,5);
  const changed=structuredClone(rows);changed[1][3]="Gin";insert.run("ingredients",JSON.stringify(changed),5,2);
  assert.equal(db.prepare("SELECT master_type FROM product_master_partition_source WHERE source_row=1").get().master_type,"alcohol");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM product_master_partition_source WHERE source_revision=2").get().n,5);
 }finally{db.close();}
});
