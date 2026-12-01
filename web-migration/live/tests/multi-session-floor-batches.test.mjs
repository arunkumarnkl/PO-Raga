import assert from 'node:assert/strict';
import {planFloorBatches} from '../public/multi-session-floor-batches.mjs';
const sample={"tasks":[{"start":480,"end":600,"staff":4},{"start":600,"end":720,"workMinutes":720},{"start":720,"end":840,"staff":12},{"start":1020,"end":1140,"staff":10},{"start":1140,"end":1350,"staff":10},{"start":1350,"end":1380,"staff":10}],"arrivals":[{"time":450,"capacity":4},{"time":570,"capacity":10}],"departures":[{"time":1380,"capacity":14}],"preferredFinish":1380,"breakWindows":[{"start":840,"end":1020}],"minimumBreak":90,"maxContinuous":540,"maxSpan":960};
const result=planFloorBatches(sample);
assert.equal(result.complete,true);
assert.ok(result.shifts.every(s=>s.end===sample.preferredFinish));
assert.equal(planFloorBatches({...sample,arrivals:[{time:450,capacity:4}]}).complete,false);
assert.throws(()=>planFloorBatches({...sample,minimumBreak:0}));
