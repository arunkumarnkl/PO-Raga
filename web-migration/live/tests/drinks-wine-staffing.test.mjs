import test from "node:test";
import assert from "node:assert/strict";
import "../public/planning-engine.mjs";
import "../public/planning-method.mjs";
test("wine waiter recommendations derive from configured ratio and Dinner PAX only",()=>{
 const M=globalThis.WeeklyMethod;
 const event={sessions:[{name:"Reception",pax:400},{name:"Dinner",pax:301}],staffing:{counts:{"Wine waiter":3}},approvedDrinksPackages:{scopes:[{type:"alcohol",tableWine:true}]}};
 assert.equal(M.cleanStaffMatrix({}).wineWaiterGuestsPerStaff,0);
 assert.equal(M.wineStaffingSuggestion({staffMatrix:{}},event).count,null);
 const suggested=M.wineStaffingSuggestion({staffMatrix:{wineWaiterGuestsPerStaff:50}},event);
 assert.equal(suggested.pax,301);assert.equal(suggested.count,7);assert.equal(suggested.assigned,3);
 assert.equal(M.wineStaffingSuggestion({staffMatrix:{wineWaiterGuestsPerStaff:50}},{...event,approvedDrinksPackages:{scopes:[]}}).required,false);
 assert.equal(M.wineStaffingSuggestion({staffMatrix:{wineWaiterGuestsPerStaff:50}},{...event,sessions:[{name:"Reception",pax:400}]}).count,null);
 assert.throws(()=>M.cleanStaffMatrix({wineWaiterGuestsPerStaff:-1}));
 assert.throws(()=>M.cleanStaffMatrix({wineWaiterGuestsPerStaff:3.5}));
 assert.equal(event.staffing.counts["Wine waiter"],3);
});
