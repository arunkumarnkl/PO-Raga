import test from "node:test";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
test("Consolidated correction modules including lazy Menu Studio imports parse successfully",()=>{
 for(const name of ["../public/admin-menu-ui.mjs","../public/admin-ui.mjs","../public/admin-additional-records-ui.mjs","../public/supplier-catalogue-ui.mjs","../public/menu-linked-library.mjs","../menu-admin.mjs","../../../scripts/menu-renderer-lab-bridge.mjs"]){
  execFileSync(process.execPath,["--check",fileURLToPath(new URL(name,import.meta.url))],{stdio:"pipe",timeout:10000});
 }
});
