export function menuDishFacts(dish={}){
 const list=value=>Array.isArray(value)?value.map(x=>typeof x==="string"?x:x?.name).filter(Boolean):[];
 const type=dish.dietaryType||dish.dietary;
 return {dietary:type==="vegan"?"Vegan":type==="vegetarian"?"Vegetarian":type&&type!=="not_specified"?String(type):"Not specified",
  allergens:list(dish.allergens),mayContain:list(dish.mayContain),ingredients:list(dish.ingredients),
  description:dish.desc||dish.description||""};
}
export function luxuryMenu({plans,dishes,meal,course,context,save,preview,studio=false,custom,price,account,openRecipe}){
 if(!plans.length)return alert("Set a meal, time and service first.");
 const d=document.createElement("dialog");d.className="luxMenu";document.body.append(d);d.onclose=()=>d.remove();
 const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const button=(a,s,b="")=>'<button type="button" data-do="'+a+'" class="'+b+'">'+esc(s)+'</button>';
 const opts=a=>[...new Set(a.filter(Boolean))].sort().map(v=>'<option>'+esc(v)+'</option>').join('');
 const meals=[...new Set(plans.map(p=>p.session))];
 let current=plans.find(p=>p.session===meal&&p.course===course)||plans.find(p=>p.session===meal)||plans[0],filter='',limit=50,drag;
 const key='raga.food.v1.'+(account||'local');
 let prefs={};try{prefs=JSON.parse(localStorage.getItem(key)||'{}')}catch{}
 function remember(){try{localStorage.setItem(key,JSON.stringify(prefs))}catch{}}
 const fav=prefs.fav||=[],recent=prefs.recent||[];
 d.innerHTML='<header><b>R A G A S A A N</b>　 '+(studio?'Event Sheet':'Event Proposals')+'　 /　Menu Builder'+button('close','Close')+'</header><div class="lmTitle"><strong>Menu Builder</strong><span>'+esc(context)+'</span>'+button('template','Use template')+button('copy','Copy menu')+'</div><nav></nav><div class="lmGrid"><aside></aside><section><div class="lmTitle"><strong>Dish library</strong><small>'+dishes.length+' dishes</small>'+(custom?button('custom','＋ Custom dish'):'')+'</div><input type="search" placeholder="Search dishes or ingredients" aria-label="Search dishes"><div class="lmFilters"><select aria-label="Cuisine"><option value="">All cuisines</option>'+opts(dishes.map(m=>m.cuisine))+'</select><select aria-label="Diet"><option value="">Dietary</option>'+opts(dishes.map(m=>m.dietary))+'</select>'+button('fav','☆ Favourites')+button('recent','Recently used')+'</div><div class="lmResults"></div></section><article></article></div><footer></footer>';
 const $=s=>d.querySelector(s),sels=d.querySelectorAll('select'),id=m=>String(m.id||m.name),count=p=>p.get().length+(p.limit?' / '+p.limit:'');
 const items=()=>plans.filter(p=>p.session===current.session);
 function list(){
  const q=$('input').value.trim().toLowerCase(),selected=current.get();
  const found=dishes.filter(m=>(!filter||(filter==='fav'?fav:recent).includes(id(m)))&&(!sels[0].value||m.cuisine===sels[0].value)&&(!sels[1].value||m.dietary===sels[1].value)&&[m.name,m.id,m.ingredients,m.category,m.cuisine,m.subcategory,m.dietary].join(' ').toLowerCase().includes(q));
  if(filter==='recent')found.sort((a,b)=>recent.indexOf(id(a))-recent.indexOf(id(b)));
  $('.lmResults').innerHTML=found.slice(0,limit).map(m=>{
   const i=dishes.indexOf(m),added=selected.some(x=>x.name===m.name);
   return '<div class="lmRow">'+button('star:'+i,fav.includes(id(m))?'★':'☆')+'<span class="lmPhoto" data-img="'+i+'"></span><b>'+esc(m.name)+'</b><small>'+esc(m.cuisine||m.category)+'</small><small>'+esc(menuDishFacts(m).dietary)+'</small>'+((menuDishFacts(m).allergens.length||menuDishFacts(m).mayContain.length)?'<small class="lmAllergens">Allergens: '+esc([...menuDishFacts(m).allergens,...menuDishFacts(m).mayContain.map(x=>'May contain '+x)].join(', '))+'</small>':'')+button('details:'+i,'Details')+button('add:'+i,added?'✓ Added':'＋ Add',added?'lmOk':'')+'</div>'
  }).join('')+(found.length>limit?button('more','Show more'):found.length?'':'No matching dishes');
  for(const n of d.querySelectorAll('[data-img]')){const m=dishes[n.dataset.img],url=photos[m.id]||photos['name:'+m.name.toLowerCase()];if(url){const img=new Image();img.alt=m.name;img.src=url;n.append(img)}}
 }
 const photos=Object.create(null);
 fetch('/api/studio-library/photos').then(r=>r.ok?r.json():null).then(x=>{if(x?.photos){Object.assign(photos,x.photos);list()}}).catch(()=>{});
 function render(){
  $('nav').innerHTML=meals.map((m,i)=>button('meal:'+i,m,m===current.session?'lmActive':'')).join('');
  $('aside').innerHTML='<small>'+esc(current.session)+'</small><h2>Courses</h2>'+items().map(p=>button('pick:'+plans.indexOf(p),p.course+'　'+count(p),p===current?'lmActive':'')).join('');
  $('article').innerHTML='<h2>Selected menu</h2><small>'+esc(current.session)+'</small><h3>'+esc(current.title||current.style)+'</h3>'+items().map(p=>button('pick:'+plans.indexOf(p),(p===current?'⌃ ':'⌄ ')+p.course+'　'+count(p))+(p===current?p.get().map((m,i)=>'<div draggable="true" data-rank="'+i+'">⠿　'+esc(m.name)+(dishes.some(x=>x.name===m.name)?button('details:'+dishes.findIndex(x=>x.name===m.name),'Details'):'')+button('remove:'+i,'×')+'</div>').join('')+(p.limit>p.get().length?'<small>'+ (p.limit-p.get().length)+' more to choose</small>':''):'')).join('');
  const total=items().reduce((a,p)=>a+p.get().length,0),max=items().reduce((a,p)=>a+(Number(p.limit)||0),0);
  $('footer').innerHTML='<b>'+total+(max&&items().every(p=>p.limit)?' of '+max:'')+' dishes　'+esc(price)+'</b>'+button('keep','Save template')+button('preview','Preview client menu')+button('save','Save & continue','lmActive');
  list()
 }
 function put(p,m){
  const a=p.get();if(a.some(x=>x.name===m.name))return;
  if(p.limit&&a.length>=p.limit)return alert('Course limit reached');
  if(studio&&dishes.filter(x=>x.name===m.name).length>1)return alert('Duplicate master dish name. Review the recipe first.');
  p.set([...a,{...m,session:p.session,course:p.course}]);
 }
 d.oninput=()=>{limit=50;list()};
 d.ondragstart=e=>{drag=e.target.closest('[data-rank]')?.dataset.rank};
 d.ondragover=e=>e.preventDefault();
 d.ondrop=e=>{e.preventDefault();const target=e.target.closest('[data-rank]');if(target&&drag!=null){const a=current.get();a.splice(+target.dataset.rank,0,...a.splice(+drag,1));current.set(a);render()}drag=null};
 d.onclick=e=>{
  const b=e.target.closest('[data-do]');if(!b)return;const [a,v]=b.dataset.do.split(':'),m=dishes[v];
  if(a==='close')return d.close();
  if(a==='details'&&m){
   const facts=menuDishFacts(m),pop=document.createElement('dialog');pop.className='lmPreview';
   pop.innerHTML=button('exit','Close')+'<h2>'+esc(m.name)+'</h2>'+[
    ['Dietary',facts.dietary],['Contains',facts.allergens.join(', ')||'No declarations recorded'],
    ['May contain',facts.mayContain.join(', ')||'No declarations recorded'],
    ['Description',facts.description],['Ingredients',facts.ingredients.join(', ')]
   ].filter(([,v])=>v).map(([k,v])=>'<p><strong>'+esc(k)+'</strong><br>'+esc(v)+'</p>').join('');
   pop.querySelector('button').onclick=()=>pop.close();
   if(openRecipe){const recipe=document.createElement('button');recipe.type='button';recipe.textContent='Search Recipe Book';recipe.onclick=()=>{pop.close();d.close();openRecipe(m.name);};pop.append(recipe);}
   pop.onclose=()=>pop.remove();d.append(pop);pop.showModal();return;
  }
  if(a==='save'){d.close();return save()}
  if(a==='preview'){
   const pop=document.createElement('dialog');pop.className='lmPreview';pop.innerHTML=button('exit','Close')+'<h2>'+esc(current.session)+'</h2>'+items().map(p=>'<h3>'+esc(p.course)+'</h3>'+p.get().map(x=>esc(x.name)).join('<br>')).join('');pop.querySelector('button').onclick=()=>pop.close();pop.onclose=()=>pop.remove();d.append(pop);pop.showModal();return
  }
  if(a==='meal')current=plans.find(p=>p.session===meals[v]);
  if(a==='pick')current=plans[v];
  if(a==='more'){limit+=50;return list()}
  if(a==='custom'){const name=prompt('Dish name for this event');if(name?.trim())put(current,{name:name.trim()})}
  if(a==='fav'||a==='recent'){filter=filter===a?'':a;for(const n of d.querySelectorAll('.lmFilters button'))n.classList.toggle('lmActive',n.dataset.do===filter)}
  if(a==='star'){const i=fav.indexOf(id(m));if(i<0)fav.push(id(m));else fav.splice(i,1);prefs.fav=fav;remember()}
  if(a==='add'){put(current,m);recent.unshift(id(m));prefs.recent=[...new Set(recent)].slice(0,60);remember()}
  if(a==='remove')current.set(current.get().filter((_,i)=>i!==+v));
  if(a==='keep'){const name=prompt('Template name on this device');if(name?.trim()){prefs.templates={...prefs.templates,[name]:items().map(p=>[p.course,p.get().map(id)])};remember()}}
  if(a==='copy'||a==='template'){
   const t=a==='copy'?Object.fromEntries(meals.map(s=>[s,plans.filter(p=>p.session===s).map(p=>[p.course,p.get().map(id)])])):prefs.templates||{};
   const keys=Object.keys(t);if(!keys.length)return alert('Save a template first.');
   const name=prompt('Add matching courses from '+keys.join(', '));if(!keys.includes(name))return;
   let skipped=0;for(const [c,ids] of t[name])for(const k of ids){const p=items().find(x=>x.course===c),dish=dishes.find(x=>id(x)===k);if(p&&dish)put(p,dish);else skipped++}if(skipped)alert(skipped+' unmatched dishes skipped')
  }
  render()
 };
 render();d.showModal()
}
