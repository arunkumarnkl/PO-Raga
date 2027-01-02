import {readUiPreferences,saveUiPreferences} from './ui-preferences.mjs';
// Shared presentation groups. Existing module buttons remain the permission and action owners.
export const hubGroups=[
 ['Home',['dashboard','tasks','overview']],
 ['Events',['proposals','planning','event','tastings']],
 ['Menus',['menuGroup','menu','recipes','recipeBook','allergens','tastingMenus']],
 ['Operations',['purchaseGroup','staffing','kitchen','stock','takeaway','routing','resource','products','suppliers','staffProfiles','venues']],
 ['Finance',['finance']],['Reports',['reports']],['Settings',['admin']]
];
export function hubGroupFor(button){
 const module=button.dataset.opsModule;
 if(button.classList.contains('salesChild')&&/website|policy|template|library/i.test(button.textContent))return 'Settings';
 return hubGroups.find(([,modules])=>modules.includes(module))?.[0]||
  (button.classList.contains('salesChild')?'Events':'Operations');
}
export function organizeHubNavigation({getProfile=()=>null}={}){
 const nav=document.querySelector('.ops-side-nav');if(!nav)return;
 let groups=new Map(),identity='',prefs={favorites:[],group:'Home'};
 const prefKey=()=>{const p=getProfile();return p?.username?'raga-hub-layout:'+p.username.toLowerCase():'';};
 const read=()=>{const key=prefKey();if(key===identity)return;identity=key;
  try{prefs=JSON.parse(localStorage.getItem(key)||'null')||{favorites:[],group:'Home'};}catch{prefs={favorites:[],group:'Home'};}
  if(!Array.isArray(prefs.favorites))prefs.favorites=[];
  for(const [label,g] of groups)g.open=label===prefs.group;
 };
 const save=()=>{if(identity)try{localStorage.setItem(identity,JSON.stringify(prefs));}catch{}
  void saveUiPreferences({group:prefs.group,favorites:prefs.favorites,landing:prefs.landing||''}).catch(e=>window.alert(e.message));};
 async function loadAccount(){
  const key=identity;if(!key)return;
  try{const saved=await readUiPreferences();if(identity!==key||!Object.keys(saved).length)return;
   prefs={...prefs,...saved};for(const [label,g] of groups)g.open=label===prefs.group;renderFavorites();
  }catch{}
 }
 const dialog=document.createElement('dialog');dialog.className='raga-hub-preferences';document.body.append(dialog);
 function preferences(){
  read();dialog.replaceChildren();
  const h=document.createElement('h2');h.textContent='Hub preferences';dialog.append(h);
  const fields=document.createElement('div');fields.className='raga-hub-pref-fields';dialog.append(fields);
  const label=document.createElement('label'),labelText=document.createElement('span');labelText.textContent='Default expanded section';label.append(labelText);
  const select=document.createElement('select');for(const [name] of hubGroups)select.add(new Option(name,name));
  select.value=prefs.group||'Home';label.append(select);fields.append(label);
  const landingLabel=document.createElement('label'),landing=document.createElement('select');const landingText=document.createElement('span');landingText.textContent='Landing page';landingLabel.append(landingText);
  landing.add(new Option('Role default',''));landing.add(new Option('Home','dashboard'));
  for(const b of nav.querySelectorAll('button[data-ops-module]'))if(!b.hidden&&b.dataset.opsModule!=='dashboard')landing.add(new Option(b.textContent.trim(),b.dataset.opsModule));
  landing.value=prefs.landing||'';landingLabel.append(landing);fields.append(landingLabel);
  const choices=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent='Favourite workspaces';choices.append(legend);
  const checks=[];for(const b of nav.querySelectorAll('button[data-ops-module]')){
   if(b.hidden)continue;const id=b.dataset.opsModule,l=document.createElement('label'),c=document.createElement('input');c.type='checkbox';c.checked=prefs.favorites.includes(id);const text=document.createElement('span');text.textContent=b.textContent.trim();l.append(c,text);choices.append(l);checks.push([id,c]);
  }dialog.append(choices);
  const actions=document.createElement('div');actions.className='raga-hub-pref-actions';dialog.append(actions);
  const action=(text,fn)=>{const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=text;b.onclick=fn;actions.append(b);};
  action('Save preferences',()=>{prefs={group:select.value,landing:landing.value,favorites:checks.filter(([,c])=>c.checked).map(([id])=>id)};save();renderFavorites();for(const [name,g] of groups)g.open=name===prefs.group;dialog.close();});
  action('Reset layout',()=>{prefs={favorites:[],group:'Home',landing:''};save();renderFavorites();for(const [name,g] of groups)g.open=name==='Home';dialog.close();});
  action('Close',()=>dialog.close());dialog.showModal();
 }
 const favorite=document.createElement('details');favorite.className='raga-hub-favorites';nav.append(favorite);
 const prefButton=document.createElement('button');prefButton.type='button';prefButton.textContent='Hub preferences';prefButton.onclick=preferences;nav.append(prefButton);
 document.addEventListener('raga-hub-preferences',preferences);
 function renderFavorites(){
  const ids=(prefs.favorites||[]).join('|'),visible=[...nav.querySelectorAll('button[data-ops-module]')].filter(b=>!b.hidden&&!b.closest('.salesGroup[hidden]')&&prefs.favorites.includes(b.dataset.opsModule));
  const signature=ids+'|'+visible.map(b=>b.dataset.opsModule).join('|');if(favorite.dataset.signature===signature)return;
  favorite.dataset.signature=signature;favorite.replaceChildren();favorite.hidden=!visible.length;
  const title=document.createElement('summary');title.textContent='Favourites';favorite.append(title);
  for(const source of visible){const b=document.createElement('button');b.type='button';b.textContent=source.textContent.trim();b.onclick=()=>source.click();favorite.append(b);}
 }
 function arrange(){
  read();
  // Sales owns its nested navigation. Move the group as a unit, never its buttons.
  const salesGroup=nav.querySelector('.salesGroup');
  const buttons=[...nav.querySelectorAll('button[data-ops-module],button.salesChild')].filter(b=>!b.closest('.salesGroup'));
  for(const [label] of hubGroups){
   let group=groups.get(label);
   if(!group){
    group=document.createElement('details');group.className='ops-nav-group raga-hub-group';group.dataset.hubGroup=label;
    const title=document.createElement('summary');title.textContent=label;group.append(title);
    if(label==='Home')group.open=true;
    groups.set(label,group);nav.append(group);
   }
  }
  const eventGroup=groups.get('Events');
  if(salesGroup&&salesGroup.parentElement!==eventGroup)eventGroup.append(salesGroup);
  for(const b of buttons){
   const group=groups.get(hubGroupFor(b));
   if(b.parentElement!==group)group.append(b);
  }
  for(const child of [...nav.children])if(child.classList.contains('ops-nav-group')&&!child.classList.contains('raga-hub-group')&&!child.querySelector('button'))child.remove();
  renderFavorites();
  for(const group of groups.values()){
   const hidden=![...group.children].some(n=>!n.hidden&&(n.matches('button')||n.classList.contains('salesGroup')));
   if(group.hidden!==hidden)group.hidden=hidden;
  }
 }
 arrange();
 let scheduled=false;
 new MutationObserver(records=>{
  if(!records.some(r=>!r.target.closest('.raga-hub-favorites')&&
   (r.type==='childList'?!r.target.closest('.salesGroup'):r.target.matches('button[data-ops-module],.salesGroup'))))return;
  if(scheduled)return;scheduled=true;queueMicrotask(()=>{scheduled=false;arrange();});
 }).observe(nav,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
 document.addEventListener('raga-hub-profile',()=>{read();renderFavorites();void loadAccount();});
 nav.addEventListener('click',e=>{
  const group=e.target.closest('details.raga-hub-group');
  if(e.target.closest('summary')&&group&&!group.open)for(const g of groups.values())if(g!==group)g.open=false;
 });
}

export async function openHubLanding(profile,isHome){
 let prefs;try{prefs=await readUiPreferences();}catch{return;}
 if(!isHome())return;
 const role=profile.policyRole||profile.planningRole||profile.role;
 const defaults={Kitchen:'kitchen',Warehouse:'stock',Finance:'finance',Sales:'proposals',Planner:'planning',Coordinator:'planning'};
 const target=prefs.landing||defaults[role]||'dashboard';
 if(target==='dashboard')return;
 const button=[...document.querySelectorAll('.ops-side-nav button[data-ops-module]')].find(b=>b.dataset.opsModule===target&&!b.hidden);
 button?.click();
}
