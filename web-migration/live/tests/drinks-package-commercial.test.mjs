import test from "node:test";
import assert from "node:assert/strict";
import {calculateDrinksCharge,authorizeDrinksDiscountChange,drinksChargeScopeKey} from "../drinks-package-commercial.mjs";
function check(assert){
 const base={pax:300,ratePence:1500,classification:"add-on",vatBasis:"exclusive",vatBasisPoints:2000,discount:{kind:"percent",value:1000},wine:{classification:"add-on",ratePence:200}};
 const a=calculateDrinksCharge(base);assert(a.netPence===465000&&a.vatPence===93000&&a.grossPence===558000,"exclusive VAT, wine and discount");
 const b=calculateDrinksCharge({...base,vatBasis:"inclusive"});assert(b.grossPence===465000&&b.netPence+b.vatPence===b.grossPence,"inclusive VAT");
 const c=calculateDrinksCharge({...base,discount:null,upgradeBaselinePence:1000,wine:null});assert(c.netPence===150000,"upgrade difference");
 const d=calculateDrinksCharge({...base,classification:"contract",discount:null});assert(d.package.grossPence===0&&d.wine.netPence===60000,"contract with independent wine add-on");
 const e=calculateDrinksCharge({...base,wine:{...base.wine,discount:{kind:"fixed",value:5000}}});assert(e.wine.netPence===55000,"wine discount independent");
 const f=calculateDrinksCharge({...base,classification:"complimentary",discount:null,wine:null});assert(f.grossPence===0,"complimentary");
 const throws=(fn,error)=>{let got;try{fn()}catch(e){got=e.message}assert(got===error,error)};
 throws(()=>calculateDrinksCharge({...base,pax:1.5}),"INVALID_DRINKS_COMMERCIAL_INPUT");
 throws(()=>calculateDrinksCharge({...base,discount:{kind:"fixed",value:999999}}),"INVALID_DRINKS_COMMERCIAL_INPUT");
 throws(()=>authorizeDrinksDiscountChange("Planner",{},base),"DRINKS_DISCOUNT_ROLE_FORBIDDEN");
 assert(authorizeDrinksDiscountChange("Finance",{},base),"Finance discount");
 assert(authorizeDrinksDiscountChange("Planner",base,{...base,pax:350}),"unchanged discount");
 assert(drinksChargeScopeKey("event-1","alcohol",["Dinner","Reception"])===drinksChargeScopeKey("event-1","alcohol",["Reception","Dinner"]),"stable scope");
}
test("drinks commercial calculation and permissions",()=>check((v,msg)=>assert.ok(v,msg)));
