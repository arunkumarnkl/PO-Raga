import test from 'node:test';
import assert from 'node:assert/strict';
import {floorTravel,staffTravel,agencyAtDate,floorCoverage,combinedBatches,buildEventFloorPlan} from '../public/multi-session-floor-batches.mjs';
const team={travelMethod:'full',id:'a',hourlyRate:12,vehiclePence:4500};
const venue={id:'v',transportArea:'outside',travelMinutes:90};
test('combine seats by agency, round up, charge round trip once',()=>{
 const shifts=[{start:450,end:810,count:3},{start:450,end:850,count:2}];
 const result=floorTravel(shifts,[team],'a');
 assert.equal(result.runs,3);assert.equal(result.roundTrips,2);assert.equal(result.pence,9000);
 assert.equal(floorTravel(shifts,[]).pence,null);
 assert.equal(floorTravel([{start:450,end:810,count:5}],[team],'a').pence,4500);
 assert.equal(floorTravel([{start:450,end:810,count:6}],[team],'a').pence,9000);
});
test('no London charges and only one way of pay beyond threshold',()=>{
 assert.equal(staffTravel(venue,team,5),9000);
 assert.equal(staffTravel({...venue,transportArea:'local'},team,5),0);
 assert.equal(staffTravel({},team,5),null);
 const v={...venue,travelMinutes:60,travelMiles:25};
 assert.equal(staffTravel(v,team,5),0);
 assert.equal(staffTravel({...v,travelMiles:30},team,5),0);
 assert.equal(staffTravel({...v,travelMiles:31},team,5),6000);
 assert.equal(staffTravel(venue,{...team,travelMethod:undefined},5),null);
 assert.equal(staffTravel(venue,{...team,travelMethod:'excess'},5),3000);
 assert.equal(staffTravel(venue,{...team,travelMethod:'none'},5),0);
 assert.equal(staffTravel(v,{...team,travelThreshold:25},5),0);
 assert.equal(staffTravel(v,{...team,travelThreshold:24},5),6000);
 assert.equal(agencyAtDate({...team,travelPayHistory:[['2027-01-01',1500]]},'2027-01-02').hourlyRate,15);
});
test('break cover checked across handovers and overnight',()=>{
 const tasks=[{start:1410,end:1470,staff:4}],rows=[{start:1400,end:1480,count:4,breakStart:1435,breakMinutes:20}];
 assert.equal(floorCoverage(tasks,rows).gaps[0].missing,4);
 assert.equal(floorCoverage(tasks,[...rows,{start:1435,end:1455,count:4}]).gaps.length,0);
});
test('London plan does not require agency transport slots',()=>{
 const M={norm:s=>s.toLowerCase(),cleanStaffMatrix:()=>({batchSettings:{enabled:true,openingStaff:4,arrivals:[],departures:[],minimumBreak:30,maxSpan:720,maxPaid:690,maxContinuous:360}}),staffCalc:()=>({rows:[{session:'Lunch',staff:3,liveStation:true}]}),staffingTimingConfig:()=>({lunchStart:'12:00',lunchEnd:'14:00'})};
 const res=buildEventFloorPlan({venues:[{...venue,transportArea:'local'}]},{venueId:'v',sessions:[{name:'Lunch',pax:50}]},M);
 assert.equal(res.complete,true);assert.equal(res.travel.runs,0);
});
test('a continuous long shift cannot hide a break gap',()=>{
 const input={tasks:[{start:450,end:930,staff:3}],arrivals:[{time:450,capacity:3,kind:'opening'}],departures:[{time:930,capacity:3}],breakWindows:[{start:600,end:780}],maxContinuous:360,maxSpan:720,maxPaid:690,minimumBreak:30,venue};
 assert.equal(combinedBatches(input,team).complete,false);
 const plan=combinedBatches({...input,arrivals:[{time:450,capacity:5,kind:'opening'}],departures:[{time:930,capacity:5}]},team);
 assert.ok(plan.complete);assert.equal(floorCoverage(input.tasks,plan.shifts).gaps.length,0);
});
