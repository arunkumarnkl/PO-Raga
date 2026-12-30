export function mountTastingMenuLibrary({root,call,active,openRecipe}){
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};
 let cards=[],selected='',query='',type='';
 const btn=(label,fn)=>{const b=el('button',label);b.type='button';b.className='secondary';b.onclick=fn;return b;};
 function render(){
  if(!active())return;
  root.replaceChildren();
  const head=el('div');head.className='raga-hub-menu-head';head.append(el('h2','Tasting Menu'),el('p','All dishes on the booked tasting menu will be served. Menus are for reference.'));
  const bar=el('div');bar.className='raga-hub-toolbar';
  const search=el('input');search.type='search';search.placeholder='Search menus or dishes';search.setAttribute('aria-label','Search tasting menus');search.value=query;
  const filter=el('select');filter.setAttribute('aria-label','Tasting type');filter.add(new Option('All tasting types',''));
  for(const c of cards)filter.add(new Option(c.title,c.id));filter.value=type;
  bar.append(search,filter);head.append(bar);root.append(head);
  const list=el('div');list.className='raga-tasting-gallery';root.append(list);
  function show(){
   list.replaceChildren();
   const matching=cards.filter(c=>(!type||c.id===type)&&[c.title,...c.dishes.map(d=>d.name)].join(' ').toLowerCase().includes(query.toLowerCase()));
   if(!matching.length){list.append(el('p','No matching tasting menus.'));return;}
   for(const c of matching){
    const card=el('details');card.className='raga-tasting-card';card.open=selected===c.id;
    const summary=el('summary');summary.append(el('strong',c.title),el('small',c.dishes.length+' dishes · Reference'));card.append(summary);
    card.addEventListener('toggle',()=>{if(card.open)selected=c.id;});
    const actions=el('div');actions.className='raga-hub-toolbar';
    actions.append(btn('Print / PDF',()=>printCard(c)));card.append(actions);
    let section='';for(const d of c.dishes){
     if(section!==d.section){section=d.section;card.append(el('h3',section));}
     const row=el('div');row.className='raga-tasting-dish';
     if(d.photo){const img=el('img');img.src='/tasting-photo/'+d.photo;img.alt=d.name;img.loading='lazy';row.append(img);}
     const body=el('div');body.append(el('strong',d.name),el('small',d.dishId?([...(d.allergens||[]),...(d.mayContain||[]).map(x=>'May contain '+x)].join(' · ')||'Allergens unconfirmed'):'Dish Master link pending'));
     if(d.dietaryType)body.append(el('small',String(d.dietaryType).replaceAll('_',' ')));
     if(d.dishId&&openRecipe)body.append(btn('Open recipe',()=>openRecipe(d.name)));
     row.append(body);card.append(row);
    }
    list.append(card);
   }
  }
  search.oninput=()=>{query=search.value;show();};filter.onchange=()=>{type=filter.value;show();};show();
 }
 function printCard(c){
  const win=window.open('','_blank');if(!win){root.prepend(el('p','Allow pop-ups to print this menu.'));return;}
  const doc=win.document;doc.title=c.title;const heading=doc.createElement('h1');heading.textContent='Ragasaan · '+c.title;doc.body.append(heading);
  let group='';for(const d of c.dishes){if(group!==d.section){group=d.section;const h=doc.createElement('h2');h.textContent=group;doc.body.append(h);}
   const p=doc.createElement('p');if(d.photo){const img=doc.createElement('img');img.src=location.origin+'/tasting-photo/'+d.photo;img.alt=d.name;img.style.cssText='width:100px;height:auto;display:block';p.append(img);}p.append(doc.createTextNode(d.name+' · '+(d.dishId?(d.allergens||[]).join(', ')||'Allergens unconfirmed':'Link pending')));doc.body.append(p);}
  const b=doc.createElement('button');b.textContent='Print / Save PDF';b.onclick=()=>win.print();doc.body.prepend(b);
  const style=doc.createElement('style');style.textContent='body{font:14px system-ui;color:#302b20;max-width:760px;margin:28px auto}h1,h2{color:#715510}p{margin:6px 0}@media print{button{display:none}}';doc.head.append(style);
 }
 root.textContent='Loading tasting menus…';
 return call('/api/tasting-menu-library').then(r=>{cards=r.cards||[];render();}).catch(e=>{if(active())root.textContent='Unable to load tasting menus. '+e.message;});
}
