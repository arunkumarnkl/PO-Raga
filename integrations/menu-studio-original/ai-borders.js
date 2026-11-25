/* Inline AI theme gallery. Profile artwork remains private to the signed-in owner. */
(()=>{'use strict';
let panel,selected='',lastPrompt='',busy=false,blocked=false,identity='';
const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};
const q=s=>panel.querySelector(s);
function message(text){q('[data-status]').textContent=text;}
function buttons(){const allowed=window.ragaBorders?.info().allowed;for(const b of panel.querySelectorAll('button'))b.disabled=busy||!allowed;q('[data-generate]').disabled=busy||!allowed||blocked;}
async function run(fn){if(busy)return;busy=true;buttons();try{await fn();}catch(e){message(e.message||'Unable to complete this action');}finally{busy=false;buttons();ensure();}}
async function compact(raw){
 const img=new Image();
 await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('Unable to read generated artwork'));img.src=raw;});
 // Keep enough real source pixels for a 4–10 mm print band. The previous 1.5%
 // band was often 4 pixels wide after aggressive downsizing to 256px.
 const source=document.createElement('canvas');source.width=source.height=768;
 const sc=source.getContext('2d',{willReadFrequently:true});sc.drawImage(img,0,0,768,768);
 const pixels=sc.getImageData(0,0,768,768).data;
 let left=768,top=768,right=-1,bottom=-1,ink=0;
 for(let y=0;y<768;y++)for(let x=0;x<768;x++){
  const i=(y*768+x)*4;
  if(pixels[i+3]>32&&(Math.min(pixels[i],pixels[i+1],pixels[i+2])<243 || Math.max(pixels[i],pixels[i+1],pixels[i+2])-Math.min(pixels[i],pixels[i+1],pixels[i+2])>18)){
   left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);ink++;
  }
 }
 if(ink<40||right-left<8||bottom-top<8)throw Error('The generated image has no visible border. Try a more detailed border description.');
 left=Math.max(0,left-5);top=Math.max(0,top-5);right=Math.min(767,right+5);bottom=Math.min(767,bottom+5);
 const w=right-left+1,h=bottom-top+1,sx=Math.max(10,Math.floor(w*.15)),sy=Math.max(10,Math.floor(h*.15));
 for(const size of [768,640,512,384]){
  const c=document.createElement('canvas');c.width=c.height=size;
  const ctx=c.getContext('2d',{willReadFrequently:true});
  const edge=Math.floor(size*.10),middle=size-2*edge;
  // Preserve decorative detail at a 10%-wide pixel band; only the central area stretches.
  const xs=[left,left+sx,right-sx+1],ys=[top,top+sy,bottom-sy+1];
  const sw=[sx,w-2*sx,sx],sh=[sy,h-2*sy,sy],dest=[0,edge,size-edge],dw=[edge,middle,edge];
  for(let row=0;row<3;row++)for(let col=0;col<3;col++){
   if(row===1&&col===1)continue;
   ctx.drawImage(source,xs[col],ys[row],sw[col],sh[row],dest[col],dest[row],dw[col],dw[row]);
  }
  const original=ctx.getImageData(0,0,size,size),data=original.data;
  let visible=0;
  for(let i=0;i<data.length;i+=4){
   if(data[i+3]>32&&Math.min(data[i],data[i+1],data[i+2])<243)visible++;
   // Remove white JPEG background rather than printing white over menu text.
   if(data[i+3] && Math.min(data[i],data[i+1],data[i+2])>=249)data[i+3]=0;
  }
  if(visible<20)throw Error('No visible edge decoration remained. Try a border with stronger colours.');
  // Adaptively reduce the palette, not the printed pixel density, to honour the
  // existing 45,000-character Worker/D1 cap without changing production APIs.
  for(const step of [1,8,16,24,32,48]){
   const copy=new Uint8ClampedArray(data);
   if(step>1)for(let i=0;i<copy.length;i+=4){
    if(!copy[i+3])continue;
    for(let j=0;j<3;j++)copy[i+j]=Math.min(255,Math.round(copy[i+j]/step)*step);
   }
   ctx.putImageData(new ImageData(copy,size,size),0,0);
   const png=c.toDataURL('image/png');
   if(png.length<=45000)return png;
  }
 }
 throw Error('This artwork cannot be saved at readable print resolution within the current storage limit. Try a simpler border description.');
}
async function themeFor(image,prompt){
 const img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('Cannot read saved design'));img.src=image;});
 const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d');ctx.drawImage(img,0,0,256,256);
 const pixels=ctx.getImageData(0,0,256,256).data;const buckets=new Map();
 let innerBandInk=0;
 for(let y=0;y<256;y++)for(let x=0;x<256;x++){
  const distance=Math.min(x,y,255-x,255-y);
  if(distance<6||distance>30)continue;
  const i=(y*256+x)*4;
  if(pixels[i+3]>32&&Math.min(pixels[i],pixels[i+1],pixels[i+2])<243)innerBandInk++;
 }
 const hiResFrame=innerBandInk>48;
 for(let i=0;i<pixels.length;i+=4){if(pixels[i+3]<100||Math.min(...pixels.slice(i,i+3))>225)continue;const key=[0,1,2].map(n=>Math.floor(pixels[i+n]/32)*32+16).join(',');buckets.set(key,(buckets.get(key)||0)+1);}
 let rgb=([...buckets].sort((a,b)=>b[1]-a[1])[0]?.[0]||'139,117,81').split(',').map(Number);
 const hex=a=>'#'+a.map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0')).join('');
 const borderColor=hex(rgb);while(Math.max(...rgb)>145)rgb=rgb.map(v=>v*.9);
 const modern=/modern|minimal|geometric|deco|corporate|bold/i.test(prompt),romantic=/wedding|romantic|floral|flower|rose|lily|botanical/i.test(prompt);
 const id=prompt.match(/\[Frame option: (gold|blue|green|rose|deco)\]/)?.[1];
 const option=FRAME_OPTIONS.find(item=>item.id===id);
 return {titleFont:modern?'font-montserrat':romantic?'font-script':'font-serif',bodyFont:modern?'font-sans':'font-cormorant',textColor:'#24272d',accentColor:hex(rgb),borderColor,borderStyle:'none',frameMotif:hiResFrame?'ai-hires':'none',aiFrameBandMm:option?.size||6,bgColor:'#ffffff'};
}
function preview(image){selected=image;const p=q('[data-preview]');p.src=image;p.hidden=true;p.style.display='none';}
const FRAME_OPTIONS=[
 {id:'gold',name:'Gold · Fine Lines',rgb:[155,109,39],size:4,shape:'fine'},
 {id:'blue',name:'Royal Blue · Double',rgb:[38,84,153],size:7,shape:'double'},
 {id:'green',name:'Emerald · Rounded',rgb:[26,115,82],size:9,shape:'rounded'},
 {id:'rose',name:'Rose · Scalloped',rgb:[168,62,112],size:5,shape:'scallop'},
 {id:'deco',name:'Charcoal · Art Deco',rgb:[56,51,65],size:10,shape:'deco'}
];
function drawShape(ctx,size,option){
 const k=size/768,unit=n=>n*k;
 const hex='#'+option.rgb.map(v=>v.toString(16).padStart(2,'0')).join('');
 ctx.save();ctx.strokeStyle=hex;ctx.lineJoin='round';
 const square=(inset,width)=>{ctx.lineWidth=unit(width);ctx.strokeRect(unit(inset),unit(inset),size-unit(inset*2),size-unit(inset*2));};
 if(option.shape==='fine'){square(19,2);square(47,1.5);}
 else if(option.shape==='double'){square(12,9);square(47,3);ctx.strokeStyle='#d5b46c';square(32,2);}
 else if(option.shape==='rounded'){
  ctx.lineWidth=unit(8);ctx.beginPath();ctx.roundRect(unit(12),unit(12),size-unit(24),size-unit(24),unit(45));ctx.stroke();
  ctx.lineWidth=unit(2);ctx.beginPath();ctx.roundRect(unit(51),unit(51),size-unit(102),size-unit(102),unit(22));ctx.stroke();
 }else if(option.shape==='scallop'){
  square(15,2);ctx.lineWidth=unit(4);
  for(let edge=0;edge<4;edge++){
   ctx.beginPath();
   for(let index=0;index<=120;index++){
    const t=index/120,along=unit(20)+t*(size-unit(40));
    const curve=unit(43)+Math.sin(t*Math.PI*20)*unit(12);
    const x=edge<2?along:(edge===2?curve:size-curve);
    const y=edge<2?(edge===0?curve:size-curve):along;
    if(!index)ctx.moveTo(x,y);else ctx.lineTo(x,y);
   }
   ctx.stroke();
  }
 }else{
  square(12,6);square(51,2);ctx.strokeStyle='#cbab67';ctx.lineWidth=unit(5);
  for(const right of [false,true])for(const bottom of [false,true]){
   ctx.save();ctx.translate(right?size:0,bottom?size:0);ctx.scale(right?-1:1,bottom?-1:1);
   ctx.beginPath();ctx.moveTo(unit(13),unit(68));ctx.lineTo(unit(35),unit(68));
   ctx.lineTo(unit(35),unit(36));ctx.lineTo(unit(68),unit(36));ctx.lineTo(unit(68),unit(13));ctx.stroke();ctx.restore();
  }
 }
 ctx.restore();
}
function frameVariant(img,option){
 for(const size of [768,640,512,384]){
  if(size>img.naturalWidth)continue;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0,size,size);
  const frame=ctx.getImageData(0,0,size,size),pixels=frame.data,edge=Math.ceil(size*.10);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const index=(y*size+x)*4;
   if(!pixels[index+3])continue;
   if(x>=edge&&x<size-edge&&y>=edge&&y<size-edge){pixels[index+3]=0;continue;}
   const luminance=(pixels[index]*.25+pixels[index+1]*.65+pixels[index+2]*.10)/255;
   const strength=Math.max(.57,Math.min(.95,.72+(1-luminance)*.25));
   for(let c=0;c<3;c++)pixels[index+c]=Math.round(255*(1-strength)+option.rgb[c]*strength);
  }
  ctx.putImageData(frame,0,0);drawShape(ctx,size,option);
  const image=canvas.toDataURL('image/png');
  if(image.length<=45000)return image;
 }
 // Retain clearly different crisp vector-derived outlines when the source
 // exceeds the D1 45 kB data-URL storage limit; never return one duplicate.
 const c=document.createElement('canvas');c.width=c.height=384;drawShape(c.getContext('2d'),384,option);
 const fallback=c.toDataURL('image/png');
 if(fallback.length>45000)throw Error('The requested frame exceeds the storage limit. Try simpler artwork.');
 return fallback;
}
async function variations(image,prompt){
 const img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('Cannot prepare new frame styles'));img.src=image;});
 const holder=q('[data-variations]');holder.replaceChildren();
 for(const [i,option] of FRAME_OPTIONS.entries()){
  const variant=frameVariant(img,option);
  const stamped=prompt.slice(0,530)+' [Frame option: '+option.id+']';
  const button=el('button');button.type='button';
  button.setAttribute('aria-label',String(i+1)+'. '+option.name);
  button.setAttribute('aria-pressed','false');
  const thumbnail=el('img');thumbnail.src=variant;thumbnail.alt='';thumbnail.width=60;thumbnail.height=60;
  thumbnail.style.cssText='display:inline-block;vertical-align:middle;width:60px;height:60px;object-fit:contain;background:white;margin-right:7px';
  button.append(thumbnail,el('span',String(i+1)+'. '+option.name));
  button.style.borderBottom='5px solid #'+option.rgb.map(v=>v.toString(16).padStart(2,'0')).join('');
  const choose=async()=>{preview(variant);lastPrompt=stamped;q('[data-name]').value=(prompt+' — '+option.name).slice(0,80);
   await apply(variant,stamped);holder.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));};
  button.onclick=()=>run(choose);holder.append(button);
  if(i===0)await choose();
 }
}
async function apply(image,prompt){const style=image?await themeFor(image,prompt):{};message(await window.ragaBorders.apply(image,style));}
async function refresh(){
 const result=await window.ragaBorders.request('list');const root=q('[data-list]');root.replaceChildren();
 if(!result.designs.length)root.append(el('p','No saved AI designs yet.'));
 for(const design of result.designs){
  const row=el('article');row.className='ai-design-card';
  const choose=el('button');choose.className='ai-design-select';choose.type='button';choose.setAttribute('aria-label','Apply '+design.name);choose.setAttribute('aria-pressed',String(selected===design.image));
  const img=el('img');img.src=design.image;img.alt=design.name;img.width=200;img.height=240;choose.append(img,el('strong',design.name));
  choose.onclick=()=>run(async()=>{preview(design.image);lastPrompt=design.prompt;q('[data-name]').value=design.name;await apply(design.image,design.prompt);panel.querySelectorAll('.ai-design-select').forEach(b=>b.setAttribute('aria-pressed',String(b===choose)));});
  row.append(choose);
  const rename=el('input');rename.value=design.name;rename.maxLength=80;rename.setAttribute('aria-label','Name for '+design.name);row.append(rename);
  for(const [label,fn] of [['Rename',async()=>{await window.ragaBorders.request('rename',{id:design.id,name:rename.value});await refresh();}],['Delete',async()=>{if(confirm('Delete this saved design? Event copies remain unchanged.')){await window.ragaBorders.request('delete',{id:design.id});await refresh();}}]]){
   const b=el('button',label);b.type='button';b.onclick=()=>run(fn);row.append(b);
  }
  root.append(row);
 }
}
function ensure(){
 const info=window.ragaBorders?.info();if(!info)return;
 const mount=info.client?document.getElementById('rs-client-themes'):document.getElementById('raga-ai-gallery-mount');if(!mount)return;
 const key=String(info.profile||'')+':'+info.allowed+':'+info.client;
 if(panel?.isConnected&&identity===key)return;
 if(busy)return;
 panel?.remove();selected='';lastPrompt='';blocked=false;identity=key;
 panel=el('section');panel.id='raga-ai-gallery';panel.setAttribute('aria-label','AI Design Gallery');
 panel.innerHTML=`<h3>AI Design Gallery</h3><p data-scope></p><p>AI artwork and matching fonts apply only to A4 Buffet and A4 Live Station menus. Table Menu Cards, A8/A6 labels, FoldTags and Canapé Labels keep their existing themes.</p><div class="ai-create-grid"><div><label>Describe your theme<textarea data-prompt maxlength="600" rows="3" placeholder="Floral gold wedding theme"></textarea></label><button type="button" data-generate>Generate 5 frame styles</button><p>Up to 5 attempts per profile per day. One AI generation creates five distinct local colour, shape, thickness and frame treatments. Click an option to see it on the live menu canvas. Saved designs can be reused without generating again.</p><label>Design name<input data-name maxlength="80"></label><button type="button" data-save>Save to My Profile</button><button type="button" data-apply>Apply design</button><button type="button" data-remove>Remove AI frame</button><button type="button" data-cloud>Cloud Events / Save</button></div><img data-preview alt="" hidden style="display:none"><div data-variations aria-label="Five theme variations"></div></div><p data-status role="status" aria-live="polite"></p><h4>My saved AI designs</h4><button type="button" data-refresh>Refresh saved designs</button><div data-list></div>`;
 if(info.client)mount.after(panel);else mount.append(panel);
 q('[data-scope]').textContent=info.allowed?(info.client?'Saved designs apply to A4 Buffet and Live Station menus allowed by this invitation.':'Only A4 Buffet and Live Station designs change. All other formats retain their original theme; use Cloud Events / Save to store this event.'):(info.client?'This invitation has no A4 or Live Station print formats, so AI framing is unavailable.':'Sign in as Admin or Event Planner to use private A4/Live Station AI designs.');
 q('[data-cloud]').hidden=info.client;
 q('[data-cloud]').onclick=()=>window.ragaBorders.openCloud();
 q('[data-refresh]').onclick=()=>run(refresh);
 q('[data-generate]').onclick=()=>run(async()=>{
  const prompt=q('[data-prompt]').value.trim();if(prompt.length<3)throw Error('Describe your theme first.');message('Generating your design…');
  let result;try{result=await window.ragaBorders.request('generate',{prompt});}catch(e){if(/limit|allocation|exhausted/i.test(e.message))blocked=true;throw e;}
  await variations(await compact(result.image),prompt);q('[data-generate]').textContent='Regenerate 5 frame styles';message('Five distinct frame styles ready. Gold is on the live canvas; choose another frame to compare.');
 });
 q('[data-save]').onclick=()=>run(async()=>{if(!selected)throw Error('Generate or select a design first.');if(!q('[data-name]').value.trim())throw Error('Enter a design name before saving.');await window.ragaBorders.request('save',{name:q('[data-name]').value,image:selected,prompt:lastPrompt});await refresh();message('Exact design saved to your profile.');});
 q('[data-apply]').onclick=()=>run(async()=>{if(!selected)throw Error('Select a design first.');await apply(selected,lastPrompt);});
 q('[data-remove]').onclick=()=>run(()=>apply('',''));
 buttons();if(info.allowed)run(refresh);
}
const css=el('style');css.textContent=`#raga-ai-gallery{margin:20px 0;padding:18px;border:1px solid #c7d2fe;border-radius:14px;background:#f8faff;color:#172033}#raga-ai-gallery h3{font-size:21px;font-weight:700}#raga-ai-gallery h4{font-weight:700;margin-top:18px}#raga-ai-gallery p{margin:8px 0;font-size:13px}#raga-ai-gallery button{padding:9px 12px;margin:5px 4px 5px 0;border:1px solid #a5b4fc;border-radius:8px;background:#eef2ff;color:#312e81;font-weight:600}#raga-ai-gallery button:disabled{opacity:.5}#raga-ai-gallery label{display:block;margin:10px 0}#raga-ai-gallery input,#raga-ai-gallery textarea{display:block;width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;background:white;color:#172033}#raga-ai-gallery .ai-create-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:20px;align-items:start}#raga-ai-gallery [data-preview]{width:350px;max-width:100%;height:auto;background:white;border:1px solid #ddd}#raga-ai-gallery [data-list]{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:14px}#raga-ai-gallery .ai-design-card{padding:10px;background:white;border:1px solid #ddd;border-radius:10px}#raga-ai-gallery .ai-design-select{display:block;width:100%;margin:0 0 8px;background:white}#raga-ai-gallery .ai-design-select img{display:block;width:100%;height:240px;object-fit:contain;margin-bottom:10px;image-rendering:auto}#raga-ai-gallery .ai-design-select[aria-pressed=true]{outline:3px solid #6366f1}#raga-ai-gallery [data-variations]{display:flex;flex-wrap:wrap;gap:4px}#raga-ai-gallery [data-variations] button[aria-pressed=true]{background:#4338ca;color:white}#raga-ai-gallery [data-status]{font-weight:600}@media print{#raga-ai-gallery{display:none!important}}`;document.head.append(css);
new MutationObserver(ensure).observe(document.body,{childList:true,subtree:true});ensure();
})();
