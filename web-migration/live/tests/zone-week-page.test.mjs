import test from "node:test";
import assert from "node:assert/strict";
import {zonePage,compactDispatchEventHeader,dispatchTotal,dispatchColumns,dispatchName,dispatchWarning,dispatchAlerts,dispatchEventHeader,dispatchHeaderContent} from "../public/warehouse-guidance.mjs";
import {renderYellowDispatch} from "../public/yellow-ui.mjs";
for(const count of [0,3,8,9,16,17])test("weekly zone slots "+count,()=>{
 const events=Array.from({length:count},(_,i)=>({id:"evt"+i,no:String(i+1)}));
 const seen=[];
 for(let page=0;page<Math.max(1,Math.ceil(count/8));page++){
 const g=zonePage(events,page);seen.push(...g.shown);
 assert.equal(g.shown.length+g.empty.length,8);
 assert.equal(g.nav.includes("next-page"),count>(page+1)*8);
 assert.equal(g.nav.includes("prev-page"),page>0);
 const html=renderYellowDispatch({data:{ok:true,events,rows:[{name:"Jug",id:"j",category:"Other",events:{}}]},page});
 assert.equal((html.match(/<th>/g)||[]).length,14);
 }
 assert.deepEqual(seen,events);
});

test("zone event labels use number, venue and day/month; empty slots stay empty",()=>{
 const event={id:"e1",no:"12",venue:"Addington Palace",date:"2026-12-26"};
 const grid=zonePage([event]);
 assert.equal(compactDispatchEventHeader(event),"12 · AP · 26/12");
 assert.equal(grid.empty.length,7);
 const html=renderYellowDispatch({data:{ok:true,events:[event],rows:[{id:"j",name:"Jug",category:"Other",events:{e1:{qty:0}}}]}});
 assert.match(html,/<span class="ops-dispatch-event-no" title="12">12<\/span><span class="ops-dispatch-event-venue" title="Addington Palace">Addington Palace<\/span><span class="ops-dispatch-event-date" title="2026-12-26">26\/12<\/span>/);
 assert.match(html,/<strong>0<\/strong>/);
});
test("dispatch totals preserve explicit zeros and exclude unknown quantities",()=>{
 assert.equal(dispatchTotal([null,undefined,""," ",NaN]),null);
 assert.equal(dispatchTotal([0,null]),0);
 assert.equal(dispatchTotal([null,"0",undefined]),0);
 assert.equal(dispatchTotal([0,2,"3",null]),5);
});

test("Yellow category add is permission-gated and absent from read-only tables",()=>{
 const events=[{id:"e1",no:"12",venue:"Addington Palace",date:"2026-12-26"}],rows=[{id:"j",name:"Jug",category:"Tea & coffee",events:{e1:{qty:0}}}];
 const render=canEdit=>renderYellowDispatch({data:{ok:true,canEdit,events,rows}});
 assert.match(render(true),/data-dispatch-category-add="Tea &amp; coffee"/);
 assert.doesNotMatch(render(false),/data-dispatch-category-add/);
});

test("dispatch columns use shared fixed widths for item, unit and every event/meal slot",()=>{
 const markup=dispatchColumns(["ID / SKU","Item / Product","Source","Unit","1 · AP · 26/12","","Week Qty","Review"]);
 assert.equal((markup.match(/ops-dispatch-col-event/g)||[]).length,2);
 assert.match(markup,/ops-dispatch-col-item/);
 assert.match(markup,/ops-dispatch-col-unit/);
 assert.match(dispatchColumns(["Product name","Unit","Hall allocation","Packing Qty","Stock picked","Still due in"]),/ops-dispatch-col-item/);
 assert.match(dispatchName('Long <item> "name"'),/title="Long &lt;item&gt; &quot;name&quot;"/);
 const warning=dispatchWarning('Stock not counted <item>');
 assert.match(warning,/aria-label="Stock not counted &lt;item&gt;"/);
 assert.match(warning,/>⚠<\/span>/);
 assert.match(dispatchAlerts("Inventory review",["Missing <item>"]),/<details[^>]*role="alert"/);
});
test("Yellow uses compact review warning with full detail without changing quantity semantics",()=>{
 const event={id:"a",no:"15",date:"2026-12-22",venue:"Test venue"},data={ok:true,events:[event],rows:[{id:"sku",name:"A long item name",category:"Other",source:"Kitchen",unit:"Each",events:{a:{qty:0}},possibleDuplicate:true}]};
 for(const view of ["event","weekly"]){
  const html=renderYellowDispatch({data,eventId:"a",view});
  assert.match(html,/ops-yellow-table ops-dispatch-fixed/);
  assert.match(html,/<colgroup>/);
  assert.match(html,/<strong>0<\/strong>/);
  assert.match(html,/role="img" tabindex="0" aria-label="(?:Possible PO\/Kitchen overlap — review|Review overlapping sources)"/);
 }
});

test("stacked header shows full venue, escapes event content, and retains fixed event column",()=>{
 const header=dispatchEventHeader({no:'E<1>',venue:'Long venue & hall "A"',date:'2026-12-22'});
 const markup=dispatchHeaderContent(header);
 assert.match(markup,/ops-dispatch-event-no[^>]*>E&lt;1&gt;<\/span>/);
 assert.match(markup,/ops-dispatch-event-venue[^>]*>Long venue &amp; hall &quot;A&quot;<\/span>/);
 assert.match(markup,/ops-dispatch-event-date[^>]*>22\/12<\/span>/);
 assert.match(dispatchColumns([header,""]),/ops-dispatch-col-event.*ops-dispatch-col-event/);
 assert.equal(dispatchHeaderContent(""),"");
 assert.equal(dispatchHeaderContent("Unit"),"Unit");
});
