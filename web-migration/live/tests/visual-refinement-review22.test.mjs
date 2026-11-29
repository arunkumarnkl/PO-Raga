import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL(p,import.meta.url),"utf8");
const css=read("../public/operations-theme.css"),html=read("../public/index.html");
const refinement=css.slice(css.indexOf("/* Review 22 · compact screen workspaces"),css.indexOf("/* Review 22: borderless operational tables"));
const borderless=css.slice(css.indexOf("/* Review 22: borderless operational tables"));
test("Review 22 uses actual dashboard and PO elements and restricts density changes to screen",()=>{
 assert.match(refinement,/@media screen\s*\{/);
 for(const name of ["dashboard-home","po-build-tabs","po-session-filters","po-order-table"])assert.ok(html.includes('id="'+name+'"'));
 assert.match(refinement,/data-po-density="compact".*\.ops-module\{height:auto/);
 assert.match(refinement,/data-po-density="comfortable".*\.po-unified-table :is\(th,td\)\{padding-block:7px!important/);
 assert.doesNotMatch(refinement,/@media print|\.po-word-preview|\.po-document|\.ops-a3-page/);
 assert.match(borderless,/@media screen/);
 assert.match(borderless,/:not\(:is\(\.po-document,\.po-word-preview,\.ops-a3-page/);
});
test("Review 22 keeps the calculation table full width and supplier controls contained",()=>{
 assert.match(css,/\.po-unified-table\{display:table!important;table-layout:fixed;min-width:790px/);
 assert.match(refinement,/\.po-source-col select\{width:100%!important;min-width:0!important;max-width:100%!important/);
 assert.match(refinement,/\.po-order-qty input\[type=number\]\{width:100%!important;min-width:0!important;max-width:100%!important/);
 assert.match(refinement,/data-po-theme="grey".*#po-session-filters button\[aria-pressed=true\]/);
});
