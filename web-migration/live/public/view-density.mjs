// Also embedded in nonce-protected standalone staff pages.
export function installViewDensity(container, before=null){
 if(!container||document.getElementById('raga-density'))return;
 let key='raga.view.density.v1';const picker=document.createElement('select');
 picker.id='raga-density';
 picker.setAttribute('aria-label','View density');
 picker.title='Table rows, buttons and spacing';
 picker.add(new Option('Compact','compact'));
 picker.add(new Option('Standard','standard'));
 function apply(value){
  picker.value=value==='standard'?'standard':'compact';
  document.documentElement.dataset.ragaView=picker.value;
  const host=document.getElementById('planning-host');
  if(host)host.dataset.ragaView=picker.value;
 }
 function read(){try{apply(localStorage.getItem(key))}catch{apply(picker.value)}}
 picker.onchange=()=>{
  apply(picker.value);
  try{localStorage.setItem(key,picker.value)}catch{/* Disabled storage still allows a session choice. */}
 };
 window.addEventListener('storage',e=>{if(!e.key||e.key===key)read()});
 window.addEventListener('pageshow',read);
 container.insertBefore(picker,before);
 read();
 // The shell supplies the signed-in account after authentication.
 return account=>{
  key=account?'raga.view.density.v2.'+encodeURIComponent(String(account).trim().toLowerCase()):'raga.view.density.v1';
  read();
 };
}
