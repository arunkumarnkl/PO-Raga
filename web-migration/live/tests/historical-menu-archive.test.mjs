import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {changeHistoricalDraftArchive} from "../menu-admin.mjs";
const fixture=(changes=[1,1])=>{
 const statements=[];
 return {statements,db:{prepare(sql){return {sql,bind(...args){const entry={sql,args};statements.push(entry);return entry;}}},batch:async()=>changes.map(changes=>({meta:{changes}}))}};
};
test("only confirmed revision-checked historical draft archive; links and client evidence remain protected",async()=>{
 const {db,statements}=fixture();
 const input={archive:true,expectedRevision:7,confirm:true};
 const result=await changeHistoricalDraftArchive(db,"historic-1",input,"admin");
 assert.deepEqual(result,{ok:true,revision:8,status:"archived"});
 assert.match(statements[0].sql,/planning_event_id IS NULL/);
 assert.match(statements[0].sql,/NOT EXISTS\(SELECT 1 FROM ms_client_links/);
 assert.match(statements[0].sql,/NOT EXISTS\(SELECT 1 FROM ms_design_submissions/);
 assert.match(statements[0].sql,/revision=\? AND status=\?/);
 assert.match(statements[0].sql,/po-raga-unified-designer-draft-v1/);
 assert.deepEqual(statements[0].args,["archived","historic-1",7,"draft"]);
 assert.match(statements[1].sql,/WHERE changes\(\)=1/);
 assert.equal(JSON.parse(statements[1].args.at(-1)).revision,8);
 assert.doesNotMatch(statements[0].sql,/DELETE|SET.*event_json=/);
});
test("restore requires exact prior archive audit, and rejected writes never report success",async()=>{
 const {db,statements}=fixture([0,0]);
 assert.equal((await changeHistoricalDraftArchive(db,"historic-1",{archive:false,expectedRevision:8,confirm:true},"admin")).error,"HISTORICAL_MENU_PROTECTED_OR_STALE");
 assert.match(statements[0].sql,/historical-draft-archived/);
 assert.match(statements[0].sql,/json_extract\(a.details_json,'\$\.revision'\)=ms_events.revision/);
 assert.deepEqual(statements[0].args,["draft","historic-1",8,"archived"]);
 const x=fixture();
 assert.equal((await changeHistoricalDraftArchive(x.db,"historic-1",{archive:true,expectedRevision:8},"admin")).error,"INVALID_HISTORICAL_ARCHIVE");
 assert.equal(x.statements.length,0);
});
test("historical archive list filters state and UI uses the server permission and revision",()=>{
 const api=readFileSync(new URL("../menu-admin.mjs",import.meta.url),"utf8"),ui=readFileSync(new URL("../public/operations-menu-archive.mjs",import.meta.url),"utf8"),link=readFileSync(new URL("../historical-menu-link.mjs",import.meta.url),"utf8");
 assert.match(api,/archived\?"status='archived'":"status<>'archived'"/);
 assert.match(api,/csrfOkay\(request,session\)/);
 assert.match(api,/input.archive===true\?"delete":"edit"/);
 assert.match(ui,/e.can_archive&&data.archiveAccess\|\|e.can_restore&&data.restoreAccess/);
 assert.match(ui,/expectedRevision:e.revision,confirm:true/);
 assert.match(link,/status<>'archived'/);
});
