import test from "node:test";
import assert from "node:assert/strict";
import {yellowPrintMarkup,renderYellowDispatch} from "../public/yellow-ui.mjs";
test("Yellow keeps the catalogue on screen and prints positive quantities for the selected event only",()=>{
 const events=[{id:"a",no:"1",date:"2026-12-21"}];
 const rows=[0,null,2].map((qty,i)=>({id:String(i),name:"Product"+i,unit:"Each",category:"Other",events:{a:{qty},b:{qty:3}}}));
 const data={ok:true,events,rows};
 const screen=renderYellowDispatch({data,view:"weekly"}),paper=yellowPrintMarkup(data);
 for(const row of rows)assert.ok(screen.includes(row.name));
 assert.match(paper,/Product2/);assert.doesNotMatch(paper,/Product0|Product1/);
 assert.equal(yellowPrintMarkup({...data,rows:rows.slice(0,2)}),"");
});