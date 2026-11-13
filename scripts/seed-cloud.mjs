import {count,seed} from "./wrangler.mjs";
try{
 if(process.argv[2]!=="--new-database")throw Error("For a new, empty PO D1 database only. Run npm run db:seed:cloud -- --new-database");
 const args=["--remote","--config","wrangler.production.toml"];
 for(const table of ["po_master_snapshots","auth_users","po_orders","po_hybrid_guides"])
  if(count(table,args)!==0)throw Error("This D1 already has PO records. No master data was imported.");
 seed(args);
}catch(e){console.error(e.message);process.exitCode=1;}
