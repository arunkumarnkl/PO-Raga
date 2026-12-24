import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('Autosave advances menu entry and revision labels without replacing live fields',()=>{
 const source=readFileSync(new URL('../public/operations-workspaces.mjs',import.meta.url),'utf8');
 const start=source.indexOf('function refreshSavedRevision('),end=source.indexOf('function installDraftAutosave(',start);
 const update=Function('document',source.slice(start,end)+';return refreshSavedRevision')({createElement:()=>({})});
 let badge;
 const menu={dataset:{opsRevision:'0'}},note={},title={querySelector:q=>q==='h2'?{after:v=>{assert.ok(!badge);badge=v;}}:badge};
 const root={querySelector:q=>({'[data-ops-action="open-local-renderer"]':menu,'.ops-event-top-title':title,'[data-saved-sheet-version]':note})[q]};
 for(const revision of [1,2]){
  update(root,{revision,status:'Draft'});
  assert.equal(menu.dataset.opsRevision,String(revision));
  assert.equal(badge.textContent,'R'+revision+' · Draft');
  assert.equal(note.textContent,'Version '+badge.textContent);
 }
 update(root,null);
 assert.equal(menu.dataset.opsRevision,'2');
 assert.match(source.slice(end,source.indexOf('function installCompactEventHelp',end)),/state.sheet=fresh;refreshSavedRevision\(root,fresh.sheet\)/);
});
