// Headless release smoke checks. No credentials, D1 writes or production changes.
// Auth-only integration is tested separately; block the live Security API here.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const base=process.env.MENUSTUDIO_URL||'http://127.0.0.1:8765/';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
const errors=[];
page.on('pageerror',error=>errors.push(String(error)));
await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.pathname.endsWith('/security-app.js')){
    return route.fulfill({status:200,contentType:'application/javascript',body:"/* Browser-only isolated mock, never shipped to production. */ document.body.classList.remove('ragasaan-locked');"});
  }
  if(url.origin!==new URL(base).origin)return route.abort();
  return route.continue();
});

async function run(){
  await mkdir('browser-smoke',{recursive:true});
  const response=await page.goto(base,{waitUntil:'domcontentloaded',timeout:60000});
  assert.equal(response.status(),200,'Local built Menu Studio loads');
  await page.waitForFunction(()=>typeof window.ragaRenderMealCards==='function',{timeout:30000});
  await page.locator('#tab-btn-builder').click();
  await page.evaluate(()=>window.ragaRenderMealCards());
  assert.ok(await page.locator('[data-raga-session]').count()>=5,'Existing meal session cards present');
  assert.equal(await page.locator('#header-app-theme').count(),0,'Removed dark/light app selector');
  assert.equal(await page.locator('body.app-light').count(),1,'Light UI is enforced');

  const breakfast=page.locator('[data-raga-session="breakfast"]');
  await page.locator('#raga-meal-steps [data-meal-step="breakfast"]').click();
  const mode=()=>page.locator('[data-raga-action="meal-service"][data-session="breakfast"]');
  await mode().selectOption('Buffet');
  assert.equal(await breakfast.locator('.raga-course-card').count(),1,'Buffet is one General section');
  await mode().selectOption('Thali');
  assert.equal(await breakfast.locator('.raga-course-card').count(),1,'Thali is one General section');
  await mode().selectOption('Multi Stations');
  assert.equal(await breakfast.locator('.raga-course-tab').count(),6,'Multi Stations has six default sections');
  await breakfast.locator('[data-raga-action="add-station"]').click();
  assert.equal(await breakfast.locator('.raga-course-tab').count(),7,'New stations can be added');
  const rename=breakfast.locator('[data-raga-action="station-name"]').last();
  await rename.fill('Live Pasta Bar');
  await rename.press('Tab');
  assert.ok(await breakfast.getByText('Live Pasta Bar').count()>0,'Station name is editable');

  await mode().selectOption('Buffet');
  await breakfast.locator('.raga-course-list button[data-raga-action="toggle-category"]').click();
  const manual=breakfast.locator('.raga-card-manual');
  await manual.locator('summary').click();
  await manual.locator('[data-raga-manual="name"]').fill('chicken curry');
  await manual.locator('[data-raga-manual="desc"]').fill('FRESH HERBS AND SPICES');
  await manual.locator('[data-raga-manual-check="allergens"][value="Milk"]').check();
  await manual.locator('[data-raga-manual="verified"]').check();
  await manual.locator('[data-raga-action="manual-add"]').click();
  assert.ok((await page.locator('#raga-cards-total').innerText()).includes('1 dish'),'Manual dish is retained');
  await mode().selectOption('Multi Stations');
  assert.ok((await page.locator('#raga-cards-total').innerText()).includes('1 dish'),'Style change does not delete dishes');

  await page.evaluate(()=>{state.layout='a4';state.design=state.designs.a4;normalizeEventFormatRecords();renderPreview();});
  assert.ok(await page.locator('#paper-render-target .print-sheet').count()>=1,'A4 print preview renders');
  const html=await page.locator('#paper-render-target').innerHTML();
  assert.ok(html.includes('raga-declared-allergens')&&html.includes('#8B1E20'),'Allergens are bold dark red in print preview');
  // Dietary filters work alongside category and search without changing allergens.
  await page.evaluate(()=>{
    state.masterDB=[
      {id:'chef-vg',name:'Vegan Dish',category:'Mains',desc:'Mint',allergens:['Sesame'],mayContain:[],dietaryType:'vegan'},
      {id:'chef-v',name:'Vegetarian Dish',category:'Mains',desc:'Paneer',allergens:['Milk'],mayContain:[],dietaryType:'vegetarian'},
      {id:'chef-n',name:'Unspecified Dish',category:'Dessert',desc:'TBD',allergens:[],mayContain:[],dietaryType:'none'}
    ];
    renderMasterDB();
  });
  async function checkDietaryFilter(value,expected){
   await page.evaluate(v=>{document.getElementById('db-dietary-filter').value=v;renderMasterDB();},value);
   assert.equal(await page.locator('#master-table-body tr').count(),expected,'Filter '+value);
  }
  await checkDietaryFilter('vegan',1);
  await checkDietaryFilter('vegetarian',1);
  await checkDietaryFilter('none',1);
  await checkDietaryFilter('',3);
  await page.evaluate(()=>{
    document.getElementById('db-dietary-filter').value='vegan';
    document.getElementById('db-search').value='Vegetarian';
    renderMasterDB();
  });
  assert.equal(await page.locator('#master-table-body tr').count(),0,'Dietary and search filters combine');
  await page.evaluate(()=>{
    document.getElementById('db-search').value='';
    document.getElementById('db-dietary-filter').value='';
    renderMasterDB();
    const meal=eventSessions[0];meal.serviceMode='Buffet';
    eventRecords=[
      {id:'chef-vg',eventUid:'dietary-vg',sessionId:meal.id,menuCourse:'Other',
       name:'Vegan Dish',desc:'Mint',allergens:['Sesame'],mayContain:[],
       dietaryType:'vegan',printFormats:['a4']},
      {id:'chef-v',eventUid:'dietary-v',sessionId:meal.id,menuCourse:'Other',
       name:'Vegetarian Dish',desc:'Paneer',allergens:['Milk'],mayContain:[],
       dietaryType:'vegetarian',printFormats:['a4'],dietaryOverride:'none'}
    ];
    state.layout='a4';state.design=state.designs.a4;
    normalizeEventFormatRecords();renderPreview();renderSummaryPaper();
  });
  const dieta=await page.evaluate(()=>({
   preview:[...document.querySelectorAll('#paper-render-target .raga-dietary-logo')].map(x=>x.textContent),
   summary:[...document.querySelectorAll('#summary-display-preview .raga-dietary-logo')].map(x=>x.textContent),
   adjacency:[...document.querySelectorAll('#paper-render-target .raga-dietary-logo')].every(x=>x.nextElementSibling?.classList.contains('raga-declared-allergens')),
   snapshot:eventSnapshot().items.map(x=>({dietaryType:x.dietaryType,override:x.dietaryOverride||''}))
  }));
  assert.deepEqual(dieta.preview,['VG'],'A4 prints only verified effective dietary marker');
  assert.deepEqual(dieta.summary,['VG'],'Event summary prints the same dietary mark');
  assert.ok(dieta.adjacency,'Dietary logo immediately precedes dark-red allergen text');
  assert.equal(dieta.snapshot[1].override,'none','Explicit event override is retained for D1 snapshot');
  console.log('PASS Master dietary filters, A4/summary V/VG badges, allergen adjacency and event overrides');

  // Borders are decorative overlays: all existing content geometry must be identical.
  const borderLayouts=await page.evaluate(()=>{
    const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
    const ctx=canvas.getContext('2d');ctx.strokeStyle='#b89635';ctx.lineWidth=3;ctx.strokeRect(1,1,254,254);
    const image=canvas.toDataURL('image/png'),results=[];
    const measure=()=>[...document.querySelectorAll('#paper-render-target .print-sheet, #paper-render-target h4, #paper-render-target [data-label-body], #paper-render-target .raga-declared-allergens')].map(e=>{const r=e.getBoundingClientRect();return [e.textContent,r.x,r.y,r.width,r.height];});
    switchTab('design');
    for(const fmt of ['a4','half-a4','a4-live','a6-grid','a8-grid','foldtags-grid','canape-grid']){
      eventSessions=[{id:'fixture',name:'Dinner',serviceMode:'Buffet',courseServices:{},courseTimes:{}}];
      eventRecords=[{id:'fixture',eventUid:'fixture',sessionId:'fixture',menuCourse:'Other',name:'Vegetarian curry',desc:'Garden vegetables',allergens:['Milk'],mayContain:[],dietaryType:'vegetarian',printFormats:[fmt],tagCopies:{}}];
      state.layout=fmt;state.design=state.designs[fmt];state.design.aiBorderImage='';normalizeEventFormatRecords();renderPreview();const before=JSON.stringify(measure());
      state.design.aiBorderImage=image;renderPreview();const after=JSON.stringify(measure());
      results.push({fmt,same:before===after,borders:document.querySelectorAll('#paper-render-target [data-ai-border]').length});
    }return results;
  });
  for(const row of borderLayouts){const ai=['a4','a4-live'].includes(row.fmt);if(!ai)assert.equal(row.same,true,'Non-A4 formats must retain their exact original geometry: '+JSON.stringify(row));assert.equal(row.borders,ai?1:0,'AI artwork only on A4 Buffet/Live '+row.fmt);}
  const frameCheck=await page.evaluate(async()=>{
    state.layout='a4';state.design=state.designs.a4;normalizeEventFormatRecords();renderPreview();
    const img=document.querySelector('[data-ai-border]');await img.decode();
    const canvas=document.createElement('canvas');canvas.width=600;canvas.height=300;const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,600,300);
    const pixels=ctx.getImageData(0,0,600,300).data;let ink=0;for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]>32&&Math.min(pixels[i],pixels[i+1],pixels[i+2])<235)ink++;
    const centre=ctx.getImageData(300,150,1,1).data[3];return {ink,centre,band:Number(img.dataset.frameBandMm),behind:img.style.zIndex};
  });
  assert.ok(frameCheck.ink>100,'Printable SVG contains the complete visible frame');assert.equal(frameCheck.centre,0);assert.equal(frameCheck.band,6);assert.equal(frameCheck.behind,'0','Frame should be above paper background yet below menu text');
  await page.evaluate(()=>{setClientSummaryEnabled(false);});
  assert.ok(await page.locator('#tab-btn-summary').isVisible(),'Staff summary is independent of client-summary preference');
  await page.locator('#tab-btn-summary').click();
  assert.ok(await page.locator('#summary-display-preview .summary-a4-page').count()>0,'All-session A4 view restored');
  assert.ok(await page.getByRole('button',{name:'Save A4 PDF',exact:true}).isVisible());
  // The summary is independent of the client-summary switch. The event-level V/VG
  // selector, printed copy and Save PDF must use the same effective classification.
  await page.evaluate(()=>{
    const session={id:'summary-test',name:'Dinner',time:'19:00',serviceMode:'Buffet',courseServices:{},courseTimes:{}};
    eventSessions=[session];
    eventRecords=[
      {id:'vg',eventUid:'summary-vg',sessionId:session.id,menuCourse:'Other',name:'Vegan Soup',allergens:['Celery'],mayContain:[],dietaryType:'vegan',printFormats:['a4']},
      {id:'v',eventUid:'summary-v',sessionId:session.id,menuCourse:'Other',name:'Paneer Curry',allergens:['Milk'],mayContain:[],dietaryType:'vegetarian',dietaryOverride:'none',printFormats:['a4']}
    ];
    renderEventSummary();
  });
  const summarySelect=page.locator('#summary-edit-items select[data-summary-record-uid="summary-v"][data-summary-record-field="dietaryOverride"]');
  assert.equal(await summarySelect.count(),1,'Event Allergen Summary exposes event-local dietary override');
  await page.evaluate(()=>switchTab('summary'));
  await page.locator('#summary-edit-items .summary-compact-item').last().locator('details > summary').click();
  await summarySelect.selectOption('vegetarian');
  const marks=await page.evaluate(()=>[...document.querySelectorAll('#summary-print-root .raga-dietary-logo')].map(x=>x.textContent));
  assert.deepEqual(marks,['VG','V'],'Summary print has correct VG and V labels after event override');
  const pdfSummary=await page.evaluate(async()=>{
    window.html2pdf=()=>({set(){return this},from(root){window.__capturedSummaryPdf={pages:root.querySelectorAll('.summary-a4-page.print-sheet').length,marks:[...root.querySelectorAll('.raga-dietary-logo')].map(x=>x.textContent)};return this;},async save(){return true}});
    switchTab('summary');const ok=await downloadPDF();return {ok,...window.__capturedSummaryPdf};
  });
  assert.equal(pdfSummary.ok,true,'Summary PDF command should succeed');
  assert.ok(pdfSummary.pages>=1,'PDF contains a physical A4 summary sheet');
  assert.deepEqual(pdfSummary.marks,['VG','V'],'PDF includes the same dietary labels as Print');
  for(const width of [1280,1024,768]){
    await page.setViewportSize({width,height:800});await page.evaluate(()=>switchTab('design'));
    await page.waitForFunction(()=>{const a=document.querySelector('#preview-scroll-area').getBoundingClientRect(),p=document.querySelector('#paper-render-target .print-sheet:not([hidden])').getBoundingClientRect();return p.width<=a.width&&p.height<=a.height;});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No page-wide horizontal overflow at '+width);
  }
  console.log('PASS inset behind-text frames, restored A4 summary and responsive fit at 768/1024/1280px');

  console.log('PASS all formats keep geometry; AI frames render only on A4 Buffet and Live Station');
  await page.screenshot({path:'browser-smoke/menu-studio-builder.png',fullPage:false});
  await page.evaluate(()=>switchTab('design'));
  await page.screenshot({path:'browser-smoke/menu-studio-design.png',fullPage:false});
  assert.equal(errors.length,0,'No unhandled browser script exceptions: '+errors.join('; '));
  console.log('PASS Browser smoke: session styles, station management, manual allergens, single light UI and A4 preview');
}
try{await run();}
finally{await browser.close();}
