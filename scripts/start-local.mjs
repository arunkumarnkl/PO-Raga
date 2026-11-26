import {spawn} from "node:child_process";
import {buildLocalMenuAssets} from "./menu-local-build.mjs";
import {randomBytes} from "node:crypto";
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {root,cli,env,wrangler,count,seed} from "./wrangler.mjs";

try{
 const secretFile=join(root,".dev.vars");
 try{
  writeFileSync(secretFile,
   "ADMIN_SETUP_KEY="+randomBytes(36).toString("base64url")+"\nAUTH_RATE_SECRET="+randomBytes(36).toString("base64url")+"\n",
   {flag:"wx",mode:0o600});
 }catch(e){if(e.code!=="EEXIST")throw e;}
 const setupKey=readFileSync(secretFile,"utf8").match(/^ADMIN_SETUP_KEY=([A-Za-z0-9_-]{32,})\s*$/m)?.[1];
 const args=["--local","--config","wrangler.toml"];
 wrangler(["d1","migrations","apply","DB",...args]);
 if(count("po_master_snapshots",args)===0)seed(args);
 console.log("\nOpen http://127.0.0.1:8787 after Wrangler reports it is ready.");
 if(count("auth_setup",args)===0){
  console.log(setupKey ? "One-time LOCAL Admin setup key: "+setupKey : "Read the one-time local Admin setup key from .dev.vars.");
  console.log("In the browser, paste the key and choose your Admin username and a password of at least 14 characters.");
 }
 console.log("Leave this window open while using the local app. Press Ctrl+C to stop.\n");
 buildLocalMenuAssets();
 const child=spawn(process.execPath,[cli,"dev","scripts/menu-local-worker.mjs","--config","wrangler.toml","--ip","127.0.0.1","--port","8787"],{cwd:root,env,stdio:"inherit"});
 child.on("error",e=>{console.error(e.message);process.exitCode=1;});
 child.on("exit",(code,signal)=>{process.exitCode=code??(signal==="SIGINT"||signal==="SIGTERM"?0:1);});
 process.on("SIGINT",()=>child.kill("SIGINT"));
 process.on("SIGTERM",()=>child.kill("SIGTERM"));
}catch(e){console.error(e.message);process.exitCode=1;}
