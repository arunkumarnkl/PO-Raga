import {spawnSync} from "node:child_process";
import {existsSync, readdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {join} from "node:path";
import {tmpdir} from "node:os";

export const root=fileURLToPath(new URL("../",import.meta.url));
export const cli=join(root,"node_modules","wrangler","bin","wrangler.js");
export const env={...process.env,WRANGLER_SEND_METRICS:"false"};
export const wrangler=(args,quiet=false)=>{
 if(!existsSync(cli))throw Error("Wrangler is not installed. Run npm ci first.");
 const result=spawnSync(process.execPath,[cli,...args],{cwd:root,env,encoding:"utf8",stdio:quiet?["ignore","pipe","pipe"]:"inherit"});
 if(result.error)throw result.error;
 if(result.status!==0){
  if(quiet)process.stderr.write(result.stderr||result.stdout||"");
  throw Error("Wrangler command failed: "+args.slice(0,2).join(" "));
 }
 return result.stdout;
};
export const count=(table,args)=>{
 const raw=wrangler(["d1","execute","DB",...args,"--command","SELECT COUNT(*) AS count FROM "+table,"--json"],true);
 const n=JSON.parse(raw)[0]?.results?.[0]?.count;
 if(!Number.isSafeInteger(n))throw Error("Could not confirm the database state.");
 return n;
};
export function seed(args){
 const tmp=mkdtempSync(join(tmpdir(),"ragasaan-po-"));
 try{
  const sqlDir=join(tmp,"master");
  const result=spawnSync(process.execPath,[join(root,"web-migration","live","scripts","prepare-master-import.mjs"),sqlDir],{cwd:root,stdio:"inherit"});
  if(result.error)throw result.error;
  if(result.status!==0)throw Error("Master import preparation failed.");
  const sql=readdirSync(sqlDir).sort().map(name=>readFileSync(join(sqlDir,name),"utf8")).join("\n");
  const file=join(tmp,"master.sql");
  writeFileSync(file,sql,{mode:0o600});
  wrangler(["d1","execute","DB",...args,"--file",file,"--yes"]);
 }finally{rmSync(tmp,{recursive:true,force:true});}
}
