import '../public/planning-engine.mjs';
import '../public/planning-method.mjs';
function test(M){
 const assert=(v,msg)=>{if(!v)throw Error(msg)};
 const rejects=fn=>{try{fn();return false}catch{return true}};
 const key=M.staffRatioKey("Dinner","tables"),keyL=M.staffRatioKey("Lunch","guests");
 const matrix=M.cleanStaffMatrix({ratioOptions:{[key]:["2:5","2:3"],[keyL]:["1:25","1:50"]}});
 assert(matrix.ratioOptions[key].join(",")==="2:5,2:3","Custom table options");
 assert(M.sessionStaffRatioOptions(matrix,"Lunch","guests").includes("1:50"),"Custom guest options");
 assert(M.sessionStaffRatioOptions(matrix,"Breakfast","guests").includes("1:30"),"Other sessions default");
 assert(M.cleanStaffRatios({[key]:"2:5"},matrix)[key]==="2:5","Valid choice");
 assert(rejects(()=>M.cleanStaffRatios({[key]:"2:4"},matrix)),"Reject unavailable choice");
 assert(M.cleanStaffRatios({[key]:"2:4"},matrix,{[key]:"2:4"})[key]==="2:4","Preserve previously saved choice");
 assert(!Object.hasOwn(M.cleanStaffRatios({[key]:""},matrix,{[key]:"2:4"}),key),"Reset saved choice");
 assert(rejects(()=>M.cleanStaffMatrix({ratioOptions:{[key]:["1:0"]}})),"Reject invalid ratio");
 const state={venues:[{id:"v",band:"Premium"}],staffMatrix:matrix},event={venueId:"v",sessions:[{name:"Dinner",pax:300}],calc:{tableService:true,tables:30},waiterShifts:[]};
 assert(M.staffCalc(state,{...event,calc:{...event.calc,[key]:"2:5"}}).rows[0].staff===12,"Custom ratio calculation");
 assert(M.staffCalc(state,event).rows[0].staff===21,"Preserve original default");
 return "10 checks passed";
}
test(globalThis.WeeklyMethod);
