import test from "node:test";
import assert from "node:assert/strict";
import {defaultDocumentView,readDocumentView,writeDocumentView,sectionProgress,combinedProgress,poProgress} from "../public/document-navigator.mjs";
import {guideCheckpointKey,readGuideCheckpoint,clearGuideCheckpoints} from "../public/guided-event-input.mjs";
function storage(){
 const map=new Map();
 return {get length(){return map.size;},key:i=>[...map.keys()][i],getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
}
test("view defaults and preferences remain isolated by account and workspace",()=>{
 const db=storage(),a={id:"a"},b={id:"b"};
 assert.equal(defaultDocumentView(800),"slide");
 assert.equal(defaultDocumentView(1440),"overview");
 assert.equal(writeDocumentView(a,"event","full",db),true);
 assert.equal(readDocumentView(a,"event",800,db),"full");
 assert.equal(readDocumentView(b,"event",800,db),"slide");
 assert.equal(readDocumentView(a,"po",800,db),"slide");
 assert.equal(writeDocumentView(a,"po","invalid",db),false);
});
test("completion does not count slide visits or mark partial data complete",()=>{
 const partial=sectionProgress({}, {state:"progress",percent:75});
 assert.equal(partial.percent,75);
 assert.equal(partial.state,"progress");
 assert.equal(sectionProgress({}, {state:"progress",percent:100}).percent,99);
 assert.equal(sectionProgress({}, {state:"na"}).percent,null);
 assert.equal(combinedProgress([partial,sectionProgress({}, {state:"complete"})]).percent,87);
 assert.equal(poProgress("Draft").percent,50);
 assert.equal(poProgress("Not created").percent,0);
 assert.equal(poProgress("Ready").percent,100);
});
test("guided answer recovery is scoped to account, event and revision and exact input signature",()=>{
 const db=storage(),key=guideCheckpointKey("a","event","event-1",4),q={key:"pax",control:{value:"115",type:"number"}};
 db.setItem(key,JSON.stringify({signature:JSON.stringify([["pax","115",null]]),index:1,answers:{pax:"120"}}));
 const recovered=readGuideCheckpoint(db,key,[q]);
 assert.equal(recovered.index,1);
 assert.equal(recovered.answers.get(q),"120");
 assert.equal(readGuideCheckpoint(db,guideCheckpointKey("b","event","event-1",4),[q]),null);
 assert.equal(readGuideCheckpoint(db,guideCheckpointKey("a","event","event-1",5),[q]),null);
 q.control.value="116";
 assert.equal(readGuideCheckpoint(db,key,[q]),null);
 db.setItem("unrelated","keep");
 clearGuideCheckpoints(db);
 assert.equal(db.getItem(key),null);
 assert.equal(db.getItem("unrelated"),"keep");
});
