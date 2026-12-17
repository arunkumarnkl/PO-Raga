import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {floorImageInfo,floorMeasurements,floorAttachmentURL,isFloorImageName} from "../public/event-seating.mjs";
const png=(w,h)=>{
 const bytes=Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,0,0,0,0,0,8,2,0,0,0]);
 const view=new DataView(bytes.buffer);view.setUint32(16,w);view.setUint32(20,h);return bytes;
};
const jpeg=Uint8Array.from([255,216,255,224,0,4,1,2,255,192,0,11,8,1,144,3,32,1,1,17,0,255,217]);
test("inspect bounded raster dimensions, not a file extension or MIME claim",()=>{
 assert.deepEqual(floorImageInfo(png(1200,800)),{mime:"image/png",width:1200,height:800});
 assert.deepEqual(floorImageInfo(jpeg),{mime:"image/jpeg",width:800,height:400});
 assert.equal(floorImageInfo(png(10000,10000)),null);
 assert.equal(floorImageInfo(png(0,10)),null);
 assert.equal(floorImageInfo(new TextEncoder().encode("%PDF-1.7 <svg onload=alert(1)>")),null);
 assert.equal(floorImageInfo(jpeg.slice(0,15)),null);
 assert.equal(floorImageInfo(Uint8Array.from([...jpeg.slice(0,4),255,255,...jpeg.slice(6)])),null);
});
const calibration={imageWidth:2000,imageHeight:1000,reference:[0.1,0.2,0.3,0.2],referenceMetres:10,width:[0.1,0.2,0.9,0.2],depth:[0.2,0.1,0.2,0.9]};
test("calibration respects image aspect ratio and real-world scale",()=>{
 const m=floorMeasurements(calibration);
 assert.ok(Math.abs(m.widthM-40)<1e-8);assert.ok(Math.abs(m.depthM-20)<1e-8);
 const diagonal=floorMeasurements({...calibration,width:[0,0,0.3,0.4]});
 assert.ok(Math.abs(diagonal.widthM-Math.hypot(600,400)*0.025)<1e-8);
 const partial=floorMeasurements({...calibration,width:undefined,depth:undefined});
 assert.equal(partial.widthM,null);assert.equal(partial.depthM,null);
});
test("reject guessed, invalid, degenerate or out-of-bounds scales",()=>{
 for(const value of [null,{}, { ...calibration,referenceMetres:0 },{...calibration,referenceMetres:"10"},{...calibration,reference:[0,0,0,0]},{...calibration,reference:[0,0,0.0001,0]},{...calibration,reference:[0,0,2,0]},{...calibration,width:[0,0,0,0]},{...calibration,depth:[0,0,1,Infinity]},{...calibration,imageWidth:50000},{...calibration,unknown:true}]){
  assert.equal(floorMeasurements(value),null);
 }
});
test("private preview URLs cannot accept paths or unsaved unsafe identifiers",()=>{
 const asset="12345678-1234-1234-1234-123456789012";
 assert.equal(floorAttachmentURL("event-1",asset,true),"/api/ops/floor-attachment/event-1/"+asset+"?preview=1");
 assert.equal(floorAttachmentURL("../another-event",asset,true),"");
 assert.equal(floorAttachmentURL("event-1","../../random",true),"");
 assert.equal(isFloorImageName("plan.PNG"),true);assert.equal(isFloorImageName("plan.pdf"),false);
});
const src=p=>readFileSync(new URL(p,import.meta.url),"utf8");
test("preview is authenticated, saved-reference scoped and raster only",()=>{
 const source=src("../ops-core.mjs"),part=source.slice(source.indexOf(" const floorAsset="),source.indexOf(" const es=path.match",source.indexOf(" const floorAsset=")));
 assert.ok(part.indexOf("canPlannerEdit")<part.indexOf('u.searchParams.get("preview")'));
 assert.ok(part.indexOf("floorAttachments")<part.indexOf('u.searchParams.get("preview")'));
 assert.match(part,/floorImageInfo\(bytes\)/);
 assert.match(part,/"Cache-Control":"private, no-store"/);
 assert.match(part,/"X-Content-Type-Options":"nosniff"/);
 assert.match(source,/!floorMeasurements\(a.calibration\)/);
 assert.match(source,/JSON.stringify\(previousData.floorAttachments\|\|\[\]\)!==JSON.stringify\(x.data.floorAttachments\|\|\[\]\)/);
});
test("preview, calibration and underlay use saved event assets without exporting the source file",()=>{
 const ui=src("../public/event-seating-ui.mjs"),work=src("../public/operations-workspaces.mjs");
 assert.match(work,/View map \/ measure/);
 assert.match(work,/state.savedFloorAttachments\|\|\[\]/);
 assert.match(ui,/a.session===session&&a.hall===hall/);
 assert.match(ui,/editable\|\|!isActive\(\)/);
 assert.match(ui,/interactive&&referenceURL/);
 assert.match(ui,/URL.revokeObjectURL\(src\)/);
 assert.match(ui,/Reference overlay is a visual guide, not a scale layout/);
});
