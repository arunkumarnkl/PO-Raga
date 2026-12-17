// Reject missing or duplicated identities before importing/publishing a venue master.
export function validateVenueIdentities(rows){
 if(!Array.isArray(rows)||!Array.isArray(rows[0]))throw Error("Invalid venue master");
 const headers=rows[0].map(value=>String(value).trim().toLowerCase());
 const at=headers.indexOf("id");
 if(at<0||headers.lastIndexOf("id")!==at)throw Error("Missing or ambiguous venue ID column");
 const seen=new Set();
 for(const row of rows.slice(1)){
  const raw=Array.isArray(row)?row[at]:null;
  if(!["string","number"].includes(typeof raw)||!String(raw).trim())throw Error("Missing venue ID");
  if(typeof raw==="number"&&!Number.isFinite(raw))throw Error("Invalid venue ID");
  const text=String(raw).trim();
  const key=/^\d+(?:\.0+)?$/.test(text)?BigInt(text.split(".")[0]).toString():text;
  if(seen.has(key))throw Error("Duplicate venue ID: "+key);
  seen.add(key);
 }
 return seen.size;
}
