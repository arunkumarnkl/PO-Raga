export async function openMail(api,plan,range,role,h){
 const director=role==="director",d=document.createElement("dialog"),selected=new Set();
 const call=(action,r={},extra={})=>api("/api/planning/introductions",{action,plan,id:r.id,binding:r.binding,version:r.version,...extra});
 let rows=[],index=0,queue=[],seen=[],busy=false;
 const load=async()=>{rows=(await call("list")).rows.sort((a,b)=>a.date.localeCompare(b.date));selected.clear();queue=[];seen=[];paint()};
 const esc=v=>h(String(v??""));
 const btn=(label,act,disabled=false)=>'<button type="button" data-mail="'+act+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
 d.className="intro-client";d.setAttribute("aria-label","Co-Ordinator introductions");
 d.onclose=()=>d.remove();d.oncancel=e=>{if(busy)e.preventDefault()};
 function paint(){
  const preview=queue.length>0,r=preview?seen.at(-1)?.row:rows[index],step=preview?3:director?2:1;
  d.innerHTML='<header><b>RAGASAAN</b><span>Event Planning　 /　 Client emails</span><span>'+(director?'Director':'General Manager')+'</span>'+btn('×','close')+'</header><main><small>'+esc(range)+'</small><h1>Co-Ordinator introductions</h1><nav>'+['Assign','Director approval','Preview','Send'].map((t,i)=>'<span class="'+(step>=i+1?'done':'')+'">'+(step>i+1?'✓':i+1)+'　'+t+'</span>').join('')+'</nav><div class="intro-grid"><section><h2>This week’s events</h2>'+rows.length+' events · '+rows.filter(x=>x.status==='Approved').length+' approved'+rows.map((x,i)=>'<div class="intro-item '+(i===index?'current':'')+'"><input type="checkbox" aria-label="Select '+esc(x.venue)+'" data-check="'+i+'" '+(selected.has(i)?'checked ':'')+(director||preview||x.status!=='Approved'?'disabled':'')+'><strong>'+esc(new Date(x.date+'T12:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short'}))+'</strong><button data-mail="'+i+'" '+(preview?'disabled':'')+'><b>'+esc(x.venue)+'</b><br>'+esc(x.client)+'<br>Co-Ordinator · '+esc(x.person||'Unassigned')+'</button><i class="'+(x.status==='Approved'?'green':'')+'">'+esc(x.status)+'</i></div>').join('')+(!director&&!preview?'<footer>'+selected.size+' selected '+btn('Preview selected ('+selected.size+')','batch',!selected.size)+'</footer>':'')+'</section><section id="mailDetail"></section></div><p role="status">Each client receives a separate email. Sending requires final confirmation.</p></main>';
  const area=d.querySelector('#mailDetail');
  if(!r){area.textContent='No events in this planning week.';return}
  const allowed=['Approved','Director review','Draft'].includes(r.status),edit=director&&allowed&&r.status!=='Draft';
  area.innerHTML='<h2>'+(edit?'Director review':'Email preview')+(preview?' · '+seen.length+' of '+queue.length:'')+'</h2><p><b>'+esc(r.status==='Approved'?'✓ Approved by Director':r.status)+'</b></p>';
  if(!allowed){area.append(r.status==='Unassigned'?'Use Batch Assign in Event Planning to choose a Co-Ordinator first.':'Check the event and mailbox before continuing.');return}
  area.innerHTML+='<p>From　'+esc(r.manager)+' · General Manager &lt;'+esc(r.from)+'&gt;<br>To　　 '+esc(r.client)+' &lt;'+esc(r.to)+'&gt;</p>'+(edit?'<label>Subject<input id="ms" maxlength="240" value="'+esc(r.subject)+'"></label><label>Message<textarea id="mb" rows="14">'+esc(r.body)+'</textarea></label><footer>'+btn('Save amendment','amend')+btn('Approve draft','approve')+'</footer>':'<b>Subject　'+esc(r.subject)+'</b><div class="letter">'+esc(r.body)+'</div><footer>'+(preview?btn('Cancel','cancel')+btn(seen.length===queue.length?'Review recipients →':'Next preview →','next'):director?'Awaiting General Manager draft':r.status==='Draft'?btn('Save draft for Director','draft'):r.status==='Approved'?btn('Preview &amp; send','single'):'Awaiting Director approval')+'</footer>');
  if(r.includesPortal&&!preview)area.append('The private link, five-digit code and instructions are added to the approved preview. Verify the client before sending.');
  if(preview&&r.includesPortal){
   const copy=document.createElement('button');copy.type='button';copy.dataset.mail='whatsapp';copy.textContent='Copy WhatsApp introduction';area.append(copy)
  }
 }
 async function next(){
  if(queue.length===seen.length){
   d.querySelector('nav').lastChild.className='done';
   d.querySelector('#mailDetail').innerHTML='<h2>Confirm sending</h2>'+seen.map(({row})=>'<p>'+esc(row.venue)+'<br>'+esc(row.to)+'</p>').join('')+'<footer>'+btn('Cancel','cancel')+btn('Send '+seen.length+' email'+(seen.length===1?'':'s'),'send')+'</footer>';return
  }
  const i=queue[seen.length],result=await call('preview',rows[i]);
  index=i;seen.push(result);paint();
 }
 d.onchange=e=>{if(e.target.hasAttribute('data-check')){const i=Number(e.target.dataset.check);e.target.checked?selected.add(i):selected.delete(i);paint()}};
 d.onclick=async e=>{
  const a=e.target.closest('button')?.dataset.mail;if(!a||busy)return;
  busy=true;
  try{
   if(a==='whatsapp'){
    const r=seen.at(-1)?.row;
    if(r?.includesPortal&&confirm('Copy private portal access for '+r.client+'? Send only to their verified number.')){
     await navigator.clipboard.writeText(r.body);d.querySelector('[role=status]').textContent='Copied for WhatsApp. Nothing sent.'
    }
    return
   }
   if(a==='close')return d.close();
   if(a==='cancel'){queue=[];seen=[];paint();return}
   if(/^\d+$/.test(a)){index=Number(a);paint();return}
   if(a==='batch'||a==='single'){seen=[];queue=a==='single'?[index]:[...selected];await next();return}
   if(a==='next'){await next();return}
   if(a==='send'){
    const outcomes=[];
    for(const {row,token} of seen){
     try{await call('send',row,{token,confirm:true});outcomes.push(row.venue+' · Submitted')}
     catch(err){outcomes.push(row.venue+' · '+err.message)}
    }
    d.querySelector('#mailDetail').innerHTML='<h2>Submission results</h2><div class="letter">'+esc(outcomes.join('\n'))+'</div>'+btn('Close','close');return
   }
   await call(a,rows[index],director?{subject:d.querySelector('#ms').value,body:d.querySelector('#mb').value}:{});
   await load()
  }catch(err){d.querySelector('[role=status]').textContent=err.message}
  finally{busy=false}
 };
 await load();document.body.append(d);d.showModal()
}
