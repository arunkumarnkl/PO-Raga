/* D1 dietary logo settings. Built-in A/D fallbacks work when API is unavailable. */
(function(root){'use strict';
const $=id=>document.getElementById(id);
const defaults=()=>({...root.RagasaanDietary.DEFAULT_LOGOS});
let pending=defaults();
let cloudReady=false;
const api=()=>root.ragaDietaryLogoCloud;
const status=message=>{const node=$('raga-dietary-logos-status');if(node)node.textContent=message;};
function preview(){
 const output=$('raga-dietary-logo-preview');if(!output)return;
 const current=root.RagasaanDietary.getLogoConfig();
 root.RagasaanDietary.setLogoConfig(pending);
 try{
  output.innerHTML=['a4','a8-grid'].map(fmt=>
   '<div style="display:flex;align-items:center;flex-wrap:wrap;gap:4px;margin:7px 0;color:#172033;background:#fff;padding:6px;border:1px solid #b4b7c3;border-radius:6px">'+
   '<b style="margin-right:5px">'+(fmt==='a4'?'A4 / Table · ':'Small tags · ')+((fmt==='a4'?pending.regularStyle:pending.smallStyle)==='circle'?'Circle (A)':'Outline (D)')+(pending.veganImage||pending.vegetarianImage?' · Custom replacement':'')+'</b>'+
   root.RagasaanDietary.badge({dietaryType:'vegan'},null,fmt)+
   root.RagasaanDietary.badge({dietaryType:'vegetarian'},null,fmt)+
   ' Sample Dish <span style="color:#8B1E20;font-weight:800">Milk</span></div>'
  ).join('');
 }finally{root.RagasaanDietary.setLogoConfig(current);}
}
function fill(){
 const values=[['regularStyle','raga-dietary-regular-style'],['smallStyle','raga-dietary-small-style'],['regularMm','raga-dietary-regular-mm'],['smallMm','raga-dietary-small-mm']];
 for(const [key,id] of values){const el=$(id);if(el)el.value=String(pending[key]);}
 if($('raga-dietary-enable'))$('raga-dietary-enable').checked=pending.enabled;
 preview();
}
function read(){
 pending.enabled=$('raga-dietary-enable')?.checked!==false;
 pending.regularStyle=$('raga-dietary-regular-style')?.value==='outline'?'outline':'circle';
 pending.smallStyle=$('raga-dietary-small-style')?.value==='circle'?'circle':'outline';
 pending.regularMm=Math.max(6,Math.min(10,Number($('raga-dietary-regular-mm')?.value)||7));
 pending.smallMm=Math.max(5,Math.min(8,Number($('raga-dietary-small-mm')?.value)||5));
 preview();
}
async function refresh(){
 try{
  const result=await api()?.request('/public/dietary-logos','GET',undefined,false);
  if(!result?.settings)throw Error('The public dietary logo endpoint is missing');
  cloudReady=true;
  pending=root.RagasaanDietary.setLogoConfig(result.settings);
  fill();
  root.renderPreview?.();root.renderEventSummary?.();
  status('Dietary logos loaded from D1. Admin changes require Publish.');
  return true;
 }catch(err){
  cloudReady=false;
  pending=root.RagasaanDietary.getLogoConfig();fill();
  status('Built-in A/D badges are active. Cloud settings are not yet available: '+(err.message||err));
  return false;
 }
}
async function optimize(file){
 if(!file||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Use a PNG, JPEG or WebP image only.');
 if(file.size>2000000)throw Error('File must be smaller than 2 MB.');
 const url=URL.createObjectURL(file);
 try{
  const img=await new Promise((resolve,reject)=>{
   const item=new Image();item.onload=()=>resolve(item);item.onerror=()=>reject(Error('Could not decode the logo image'));item.src=url;
  });
  const longest=Math.max(img.naturalWidth,img.naturalHeight);
  if(!longest)throw Error('Empty logo image.');
  for(const side of [240,180,128,96]){
   const scale=Math.min(1,side/longest);
   const canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
   canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
   const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,canvas.width,canvas.height);
   for(const quality of [.9,.75,.6]){
    const output=canvas.toDataURL('image/webp',quality);
    if(output.length<=76000)return output;
   }
  }
  throw Error('The image is too complex for the D1 logo limit. Try simpler artwork.');
 }finally{URL.revokeObjectURL(url);}
}
async function publish(){
 if(api()?.role()!=='admin'){status('Only Admin can publish global dietary logos.');return false;}
 read();
 const button=$('raga-dietary-logos-save');if(button)button.disabled=true;
 try{
  const result=await api().request('/admin/dietary-logos','PUT',{settings:pending},true);
  if(result?.updated!==true||!result.settings)throw Error('D1 did not confirm the save');
  pending=root.RagasaanDietary.setLogoConfig(result.settings);cloudReady=true;
  fill();root.renderPreview?.();root.renderEventSummary?.();
  status('Saved to Cloudflare D1. A4 and label previews now use the published dietary marks.');
  return true;
 }catch(err){
  status('Not published: '+(err.message||err)+'. The existing printed logos remain unchanged.');
  return false;
 }finally{if(button)button.disabled=false;}
}
function init(){
 pending=root.RagasaanDietary.getLogoConfig();fill();
 for(const id of ['raga-dietary-enable','raga-dietary-regular-style','raga-dietary-small-style','raga-dietary-regular-mm','raga-dietary-small-mm'])$(id)?.addEventListener('change',read);
 for(const type of ['vegan','vegetarian']){
  const input=$('raga-dietary-'+type+'-upload');
  input?.addEventListener('change',async event=>{
   const file=event.target.files?.[0];if(!file)return;
   try{
    pending[type+'Image']=await optimize(file);preview();
    status(type+' logo ready in preview. Use Publish to save it globally.');
   }catch(err){status('Upload failed: '+(err.message||err));}
   finally{input.value='';}
  });
  $('raga-dietary-clear-'+type)?.addEventListener('click',()=>{
   pending[type+'Image']='';preview();status('Custom '+type+' image cleared from preview. Publish to save.');
  });
 }
 $('raga-dietary-logos-save')?.addEventListener('click',publish);
 $('raga-dietary-logos-reset')?.addEventListener('click',()=>{
  if(!confirm('Restore A/D built-in dietary logos for all events? This will publish a global setting.'))return;
  pending=defaults();fill();publish();
 });
 refresh();
}
root.RagaDietaryLogoAdmin={refresh,publish,init,preview,isConnected:()=>cloudReady};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})(window);
