// Revision-guarded account preferences. Never use preferences to grant access.
let queue=Promise.resolve(),current=null;
export async function readUiPreferences(){
 const r=await fetch('/api/ui-preferences',{credentials:'same-origin',cache:'no-store'});
 if(!r.ok)throw Error('Unable to load account preferences');
 current=await r.json();return current.preferences;
}
export function saveUiPreferences(patch){
 const task=queue.catch(()=>{}).then(async()=>{
  await readUiPreferences();
  const preferences={...current.preferences,...patch};
  const r=await fetch('/api/ui-preferences',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-CSRF-Token':current.csrf},body:JSON.stringify({preferences,revision:current.revision})});
  if(!r.ok)throw Error(r.status===409?'Preferences changed in another session. Reload and retry.':'Unable to save account preferences');
  return preferences;
 });queue=task;return task;
}
