import {mountCustomerCRM,customerCRMStyle} from './public/customer-crm.mjs';
import {mountFollowupCalendar,followupCalendarStyle} from "./public/followup-calendar.mjs";
import {renderWineCards} from "./public/wine-list-ui.mjs";
import {installSalesFormGrids,salesFormGridStyle} from "./sales-form-grids.mjs";
import {installTableLayouts} from "./public/table-layouts.mjs";
import {installViewDensity} from "./public/view-density.mjs";
import {compactFields} from "./compact-fields.mjs";
import {pricingSource} from './pricing-view.mjs';
import {luxuryMenu} from "./public/lux-menu.mjs";
import {drinksCard,drinksCardStyle,packageTerms} from './public/drinks-package-ui.mjs';
import {serviceLabel,timedDrinks} from './public/drinks-package-master.mjs';
import {installFieldGuide} from './public/save-notice.mjs';
import {openTasting} from './tasting-page.mjs';
import {journeyPlusStyle,journeyPlus,staffJourney} from './sales-journey.mjs';
import {experienceStyle,experienceCode} from './sales-experience.mjs';
import {hospitalityStyle,hospitalityCode} from './sales-hospitality.mjs';
import {splitStyle,splitCode} from './sales-split.mjs';
import {journeyStyle,journeyCode} from './shared-client-portal.mjs';
import {chargeStyle,chargeCode} from './sales-costs.mjs';
import {menuStyle,menuCode} from './sales-menu.mjs';
import {qrScript} from './proposal-qr.mjs';
import {videoId} from './proposal-video.mjs';
import {enquiryCode} from './sales-enquiry.mjs';
import {studioStyle,studioCode} from './sales-studio-page.mjs';
export function salesPage(client,live=false,draftFrame=false,workspace=false){
 const nonce=crypto.randomUUID().replaceAll('-','');
 return new Response('<!doctype html><html lang="en"><meta name="viewport" content="width=device-width, initial-scale=1"><meta charset="utf-8"><title>Ragasaan · '+(client?'Your proposal':'Event Sales')+'</title><style nonce="'+nonce+'">'+style+customerCRMStyle+followupCalendarStyle+studioStyle+menuStyle+chargeStyle+journeyStyle+splitStyle +hospitalityStyle+experienceStyle+journeyPlusStyle+drinksCardStyle+'\n'+luxCSS+workspaceCSS+salesPackageGridStyle+(client?'':compactFields+salesFormGridStyle)+'</style>'+(client?'<body class="clientJourney"><header class="portal-header"><strong>RAGASAAN</strong><span>Your event portal</span>':'<body><header><strong>ragasaan</strong> &nbsp; / &nbsp; Event sales')+' '+(live?'':'<small>STAGING · TEST ONLY</small>')+'</header><div id="notice" role="status"></div><main></main><script nonce="'+nonce+'">const draftFrame='+draftFrame+',client='+client+',liveProposal='+live+';'+(client||draftFrame?'':'('+installViewDensity.toString()+')(document.querySelector("header"));('+installTableLayouts.toString()+')();')+qrScript+';const mountCustomerCRM='+mountCustomerCRM.toString()+';const mountFollowupCalendar='+mountFollowupCalendar.toString()+';const videoId='+videoId.toString()+';'+studioCode+enquiryCode+menuCode+chargeCode+journeyCode+splitCode+hospitalityCode+experienceCode+journeyPlus+(client?"":staffJourney+pricingSource)+script+(!client&&!draftFrame?';('+installSalesFormGrids.toString()+')();':'')+'</script></body></html>',{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'private,no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; base-uri 'none'; frame-ancestors '"+(draftFrame||workspace?'self':'none')+"'; img-src 'self' data: blob: https://i.ytimg.com; frame-src https://www.youtube-nocookie.com 'self'; media-src blob:; connect-src 'self'; style-src 'nonce-"+nonce+"'; script-src 'nonce-"+nonce+"'"}})
}
const luxCSS='dialog.luxMenu{position:fixed;inset:0;margin:auto;width:98vw;max-width:1680px;height:96dvh;max-height:96dvh;padding:0;border:0;color:#14382e;background:#faf9f4;font:15px/1.4 system-ui;overflow:auto;border-radius:12px}\n.luxMenu::backdrop,.lmPreview::backdrop{background:#092921aa}\ndialog.luxMenu *{box-sizing:border-box}\ndialog.luxMenu :is(header,nav,footer,.lmTitle,.lmFilters,.lmRow){display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:12px 16px;position:static}\ndialog.luxMenu header{background:#063e32;color:#fff}\ndialog.luxMenu header b{color:#edd29b;font:20px Georgia;margin-right:15px}\ndialog.luxMenu :is(header button,footer b,.lmTitle span,.lmTitle small){margin-inline-start:auto}\ndialog.luxMenu :is(button,input,select){font:inherit;min-height:38px;height:auto;padding:7px 11px;color:#14382e;background:white;border:1px solid #cbbd9b;border-radius:6px;cursor:pointer;text-align:left;max-width:100%;white-space:normal;width:auto;margin:0}\ndialog.luxMenu .lmActive,dialog.luxMenu button:hover{background:#05483a;color:white;border-color:#bd9038}\ndialog.luxMenu nav{border-block:1px solid #d5c590}\ndialog.luxMenu nav button{flex:1;text-align:center;font:19px Georgia}\ndialog.luxMenu :is(h2,h3,.lmTitle strong){font:28px Georgia;color:#112f26;margin:5px 0 12px}\ndialog.luxMenu h3{font-size:22px}\ndialog.luxMenu .lmGrid{display:grid;grid-template-columns:21fr 49fr 30fr;gap:14px;padding:14px}\ndialog.luxMenu .lmGrid>:is(aside,article,section){display:block;position:static;min-width:0;background:white;border:1px solid #d7c9a9;border-radius:10px;padding:14px;overflow:auto;height:calc(96dvh - 268px);min-height:380px;width:auto}\ndialog.luxMenu :is(aside,article)>button{width:100%;margin:5px 0;font-weight:600}\ndialog.luxMenu aside button{min-height:55px}\ndialog.luxMenu :is(.lmFilters,.lmTitle,.lmRow){padding:8px 12px}\ndialog.luxMenu input{width:100%}\ndialog.luxMenu .lmRow{border-top:1px solid #e3ddce;padding:7px 0;flex-wrap:nowrap;font-size:14px}\ndialog.luxMenu .lmRow b{flex:1;overflow-wrap:anywhere}\ndialog.luxMenu .lmRow button:first-child{padding:0;border:0;color:#a0721b;font-size:19px}\ndialog.luxMenu .lmOk{background:#deefd6;border:none}\ndialog.luxMenu .lmPhoto img{width:60px;height:48px;object-fit:cover;border-radius:7px}\ndialog.luxMenu [data-rank]{padding:5px 8px;border-bottom:1px solid #ebe4d3;cursor:grab;display:flex;align-items:center}\ndialog.luxMenu [data-rank] button{margin-left:auto;border:0}\ndialog.luxMenu footer{background:white;border-top:2px solid #bca261;position:sticky;bottom:0}\ndialog.luxMenu footer b{margin:0 auto 0 0}\n.lmPreview{width:min(520px,90vw);background:#fffaf0;border:1px solid #ba9755;padding:30px;text-align:center}\n@media(max-width:950px){dialog.luxMenu .lmGrid{grid-template-columns:1fr}dialog.luxMenu .lmGrid>:is(article,section,aside){height:auto;min-height:0;max-height:65vh}dialog.luxMenu aside button{width:auto;margin:3px;min-height:36px}dialog.luxMenu .lmRow{flex-wrap:wrap}dialog.luxMenu footer{position:static}}\n';
const style=`
dialog.rateBook{position:fixed;inset:0;margin:auto;width:min(1290px,97vw);max-width:97vw;max-height:94dvh;padding:0;border:1px solid #c7b681;border-radius:15px;background:#faf8f1;color:#123e35;font:14px system-ui;overflow:auto;box-shadow:0 12px 64px #002c2840}dialog.rateBook::backdrop{background:#002c287d}
.rateBook .rbHead,.rateBook .rbFoot,.rateBook .rbTools{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 20px}.rateBook .rbHead{background:#06463a;color:white;border-bottom:2px solid #c5a35d;justify-content:space-between}.rateBook .rbHead strong{font:23px Georgia;color:white}.rateBook .rbFoot{background:#fff;border-top:1px solid #dfd3b7;position:sticky;bottom:0;justify-content:flex-end}.rateBook .rbMain{padding:0 20px 16px}.rateBook .rbGrid{overflow:auto;max-height:38vh;border:1px solid #d5dfd8;border-radius:9px;background:white}
.rateBook table{width:100%;min-width:820px;margin:0;border:0;border-collapse:separate;border-spacing:0;font-size:13px;table-layout:auto}.rateBook td,.rateBook th{padding:5px;text-align:left;background:white;color:#143e34;border:0;border-bottom:1px solid #edeae0;vertical-align:middle}.rateBook th{position:sticky;top:0;z-index:2;background:#e8efe9;font-weight:600;padding:10px 6px;white-space:nowrap}
.rateBook td input,.rateBook td select,.rateBook button{border-radius:6px;border:1px solid #cccab9;background:#fff;color:#143e34;box-sizing:border-box;padding:8px 6px;font:13px system-ui;min-height:34px;line-height:normal}.rateBook td input,.rateBook td select{width:100%;min-width:88px}.rateBook td input[type=text]{min-width:150px}.rateBook td input[type=number]{max-width:125px;text-align:right}.rateBook button{cursor:pointer;width:auto;padding:8px 13px;font-weight:600}.rateBook button.positive{background:#075447;color:white;border-color:#075447}.rateBook button:hover{outline:2px solid #c6ad74}.rateBook h3{font:21px Georgia;margin:17px 0 9px;color:#103b33}.rateBook .rbNote,.rateBook .rbError{background:#efe9d6;color:#564219;padding:10px 16px;margin:0 20px 8px;white-space:pre-line}.rateBook .rbError{color:#962f20;background:#ffece2}.rateBook .rbNote:empty,.rateBook .rbError:empty{display:none}.rateBook .rbFoot span{margin-right:auto}.rateBook button:disabled{opacity:.5}.rateBook .rbDirty td{background:#fff4d6}
dialog.pricingModal{position:fixed;inset:0;width:99vw;max-width:1840px;height:98dvh;max-height:98dvh;background:#f6f5f0;padding:0;border:0;margin:auto;overflow:auto;border-radius:15px}dialog.pricingModal::backdrop{background:#002a24aa}

@media screen {
html body [data-raga-missing][aria-invalid=true]{outline:2px solid #bc3824!important;outline-offset:-2px!important;background-color:#fff2eb!important;color:#672114!important;scroll-margin:95px 12px}
html body [data-raga-missing]:focus{outline:3px solid #a12712!important;box-shadow:0 0 0 4px #ffcf76!important}
html body .raga-field-guide:not([hidden]){position:fixed!important;bottom:max(14px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);z-index:100000;display:flex!important;align-items:center;justify-content:center;flex-wrap:wrap;gap:6px;width:max-content;max-width:94vw;padding:8px 12px;border-radius:12px;background:#003f37;color:white;box-shadow:0 3px 20px #0003;font:600 14px/1.35 system-ui;box-sizing:border-box}
html body .raga-field-guide span{max-width:min(82vw,420px);color:white!important;overflow-wrap:anywhere}
html body :is(.raga-field-guide button,.raga-field-start){background:#ffe6ae!important;color:#003f37!important;border:1px solid #ba914a!important;border-radius:6px!important;padding:5px 10px!important;min-height:32px;width:auto!important;cursor:pointer;font:600 13px system-ui!important}
}
.raga-field-guide[hidden]{display:none!important}
@media print{.raga-field-guide,.raga-field-start{display:none!important}}

.youtubeFilm{min-width:0;text-align:center;break-inside:avoid}.youtubeFilm a{color:inherit}.filmDemo{max-width:600px;margin:auto}.filmStage{min-height:200px;position:relative;aspect-ratio:16/9;background:#122f32;border-radius:9px;overflow:hidden}.filmStage :is(a,img,iframe){display:block;position:absolute;inset:0;width:100%;height:100%;max-height:none;border:0;object-fit:cover}.playing .filmStage a,.playing .playVideo,.filmQR,.filmPrint{display:none}.proposalPhotos .ribbon .youtubeFilm{flex-basis:min(96%,440px)}.story video{width:100%;aspect-ratio:16/9}
@media print{.youtubeFilm iframe{display:none!important}.playing .filmStage a,.filmPrint,.filmQR{display:block!important}.filmQR{width:26mm;height:26mm;margin:auto}.filmStage{width:70mm;min-height:0;margin:auto}.proposalPhotos .ribbon .youtubeFilm{grid-column:1/-1}}

*{box-sizing:border-box}body{margin:0;background:#f5f2ea;color:#202e31;font:15px/1.55 system-ui}
header{background:#153d43;color:#fff;padding:15px max(5vw,18px)}header strong{font:32px Georgia;letter-spacing:1px;color:#e9d7b4}small{display:block;letter-spacing:1px;color:#69542f;font-size:12px}header small{float:right;color:#f2dfb4;padding:10px 0}
main,#notice{max-width:1060px;margin:auto;padding:15px}#notice:empty{display:none}#notice{position:sticky;top:0;background:#fff3cf;border-bottom:1px solid #a37c34;z-index:3}
h1,h2,h3,p{margin:0 0 12px}h1{font:clamp(32px,5vw,52px) Georgia;color:#134147}h2{font:26px Georgia}h3{font:21px Georgia}section,details,article{background:white;border:1px solid #deceaa;border-radius:10px;padding:clamp(13px,2vw,24px);margin:12px 0;min-width:0}
article{background:#fffcf6}summary{font-weight:650;cursor:pointer}p{white-space:pre-line;overflow-wrap:anywhere}button,input,textarea,select{font:inherit;border:1px solid #bea570;border-radius:6px;padding:8px;background:white;color:inherit;max-width:100%}
label{display:block;font-size:14px;margin:6px 0;min-width:0}input,textarea,select{display:block;width:100%;font-size:16px}textarea{min-height:90px;resize:vertical}input[type=checkbox]{display:inline;width:auto;margin-right:8px;accent-color:#134147}
button{background:#165058;color:#fff;cursor:pointer;padding:8px 14px;margin:5px 5px 5px 0;border-color:#165058}button:hover{background:#286770}button:disabled{opacity:.55}.sub{background:white;color:#164147;border-color:#b69960}.sub:hover{background:#f7edd4}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:10px}.hero{text-align:center;padding:42px 18px;background:linear-gradient(135deg,#fff,#faf2df)}.hero small{margin:0 0 18px;letter-spacing:3px}.line{display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid #e1d8bd;padding:9px 0;flex-wrap:wrap}
img,video{width:100%;max-height:370px;object-fit:contain;border-radius:7px}figure{margin:10px 0}figcaption{color:#76613c;font-size:13px}.scroll{max-height:390px;overflow:auto}.actions{position:sticky;bottom:0;padding:6px;background:#f5f2ea}
.hero:has(.cover){padding-top:0;overflow:hidden}.hero:has(.cover):before{display:none}
.cover{margin:0 -18px 16px}.cover figure{margin:0}.cover img{height:clamp(180px,30vw,340px);width:100%;object-fit:cover;border-radius:0;display:block}.cover figcaption{display:none}
.ribbon img{object-fit:cover}.brand{text-align:center;padding:12px}.brand img{display:block;max-width:210px;max-height:88px;margin:0 auto 14px}.brand p{font-size:14px;margin:4px auto;color:#505653}
.story{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:18px;align-items:center;padding:clamp(18px,4vw,46px)}
.story h2{font-size:34px;color:#18484a}.story p{line-height:1.8}.story figure{background:#143e41;text-align:center;padding:12px;border-radius:9px}.story figcaption{color:#ecd7ac}
.hero progress{display:block;margin:12px 0}.hero h1{font-size:clamp(35px,5.4vw,66px)}.hero:before{content:"";display:block;width:58px;margin:0 auto 18px;border-top:2px solid #b08946}
 .ribbon figure:empty{min-height:160px}.photoGrid,.examples{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,235px),1fr));gap:12px}.photoGrid article{min-width:0;background:white}.photoGrid img,.examples img,.ribbon figure img{width:100%;aspect-ratio:4/3;height:auto;object-fit:cover}.examples .wide img,.cover figure img{aspect-ratio:16/9;height:auto;max-height:none;object-fit:cover}.examples .upright img{aspect-ratio:4/5}.focusTop{object-position:top}.focusBottom{object-position:bottom}.focusLeft{object-position:left}.focusRight{object-position:right}
body{overflow-wrap:anywhere}.line>*{min-width:0}figure{min-width:0}
@media(max-width:540px){header small{float:none;padding:0}main{padding:10px}.hero{padding:24px 12px}.grid{grid-template-columns:minmax(0,1fr)}button,summary{min-height:44px}button{margin-right:0}.actions{position:static}}
@media print{.proposalPhotos .ribbon{display:grid;grid-template-columns:repeat(3,1fr);overflow:visible}.proposalPhotos .ribbon figure{padding:4px}.proposalPhotos figure:not(:has(img)){display:none}.cover figure img{max-height:100mm}.hero:has(.cover){padding:0 14px 12px}@page{size:A4;margin:14mm}header small,button,.screen,#notice,video,.actions{display:none!important}body{background:white;font-size:11pt}section,article{border:0;padding:5px}article,figure,.line{break-inside:avoid}h2{background:#efe4cb;padding:6px;break-after:avoid}.hero{padding:90px 0}main{padding:0}img{max-height:250px}}
`;
const salesPackageGridStyle=`.raga-sales-package-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,155px),1fr));gap:5px;align-items:start}.raga-sales-package-grid>.raga-sales-package-tile{margin:0;padding:5px 8px;min-width:0;border-radius:6px}.raga-sales-package-tile>summary{font-size:12px;line-height:1.35;cursor:pointer}.raga-sales-package-tile>summary small{display:block;font-size:10px;font-weight:400;opacity:.75;margin-left:12px}.raga-sales-package-grid>.raga-sales-package-tile[open]{grid-column:1/-1}@media(max-width:600px){.raga-sales-package-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,125px),1fr))}}`;
const workspaceCSS=`
.proposalPrice{margin:20px auto;padding:32px 20px;break-inside:avoid;background:linear-gradient(130deg,#084f41,#002d26);text-align:center;border-radius:12px;outline:1px solid #e2bd73;outline-offset:-8px;print-color-adjust:exact}
.proposalPrice :is(h2,h3,b,small,span){display:block;color:white!important;margin:10px auto}
.proposalPrice h3{font:26px Georgia!important}.proposalPrice h2{font:38px Georgia!important}
.proposalPrice small,.proposalPrice b{color:#f5d79a!important;letter-spacing:.07em}
.proposalPrice div{display:flex;justify-content:center;gap:15px;flex-wrap:wrap;margin-top:15px}
.proposalPrice span{margin:0}
.ragaInside>header{background:#06493d;color:#fff}
.ragaInside:not(.splitProposal)>header{display:none}
.ragaInside:not(.splitProposal):not(.savedLayout)>main{margin:0 auto!important;padding:14px!important;width:100%;max-width:none}
.ragaInside:not(.splitProposal):not(.savedLayout) main>.workspaceTabs{position:static!important;display:flex!important;flex-wrap:wrap!important;width:auto!important;background:#f4efdf!important;padding:6px!important}
.ragaInside:not(.splitProposal) main>.workspaceTabs:before{display:none!important}
.ragaInside .quoteRate{display:grid;gap:8px;background:#f8f4e8;padding:14px;border-radius:9px;border-left:4px solid #bc9851}
.ragaInside .quoteRate strong{font:21px Georgia;color:#13453a}
.ragaInside .editRail{display:none}
@media(min-width:820px){
 body.ragaInside.splitProposal{grid-template-columns:minmax(0,58fr) minmax(0,42fr)}
 .ragaInside.splitProposal main>.workspaceTabs{display:flex;flex-wrap:wrap;gap:4px}
 .ragaInside .editJump{position:static}
}

@media(min-width:820px){
 body.ragaInside.splitProposal{grid-template-columns:minmax(340px,3fr) minmax(0,7fr)}
 body.splitProposal.inputsOnly{grid-template-columns:1fr}
 .inputsOnly .livePane{display:none}
}
.splitProposal main .grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,108px),1fr))!important;gap:6px!important}
.splitProposal main input[type=number]:not([step]){max-width:1.5cm}
.splitProposal main :is(label,article,section,details){min-width:0;overflow-wrap:anywhere}
.splitProposal main .step>summary{cursor:pointer;font:600 15px system-ui;padding:10px 0;color:#164e40}
.splitProposal main .step>section>h2:first-child{display:none}
.splitProposal main .step{padding:6px 10px;background:white;border:1px solid #ded5b9;border-radius:8px;margin-bottom:6px}
main[data-look]{color:#24352f}
main[data-look] :is(label,small){color:#594c35}
main[data-look] :is(h1,h2,h3){color:var(--ink);font-family:Georgia,serif}
main[data-look] section:not(.screen){border-top:2px solid var(--edge);background:var(--paper)}
main[data-look="Royal Ballroom"]{--ink:#15473b;--edge:#c9a34a;--paper:#fffcf4}
main[data-look="Mayfair"]{--ink:#192942;--edge:#9ea8b7;--paper:#f6f8fb}
main[data-look="Garden Terrace"]{--ink:#345139;--edge:#9bb98f;--paper:#f6fbf4}
main[data-look="Chef’s Table"]{--ink:#692f20;--edge:#bb7653;--paper:#fff6ef}
`;
const script=String.raw`
// Wrangler annotates nested functions in the shared helpers embedded above.
// The browser needs the function itself, without Worker debug metadata.
function __name(fn){return fn}
${openTasting}
const renderWineCards=${renderWineCards.toString()};
const luxuryMenu=${luxuryMenu.toString()};
const timedDrinks=${timedDrinks.toString()};
const serviceLabel=${serviceLabel.toString()};
const packageTerms=${packageTerms.toString()};
const drinksCard=${drinksCard.toString()};
const proposalGuide=(${installFieldGuide.toString()})();
const proposalFields=new WeakMap();
function proposalRequirements(d,sharing){
 const issues=[];
 const need=(row,key,message)=>issues.push({row,key,message});
 const clientName=d.client?.trim()||[d.lead?.first,d.lead?.last,d.lead?.company].some(v=>v?.trim());
 if(!clientName)need(d,'client','Enter the client name');
 if(!d.title?.trim()&&!clientName)need(d,'title','Enter the event title or provide a client name');
 for(const pay of d.schedule)if(!pay.due)need(pay,'due','Choose the instalment due date');
 function charges(lines,sessions){
  for(const l of lines||[]){
   if(l.basis==='Per guest'&&!sessions.some(m=>m.name&&m.name===l.meal&&m.pax>0))need(l,'meal','Choose a meal with guests');
   if(sharing&&!l.title?.trim())need(l,'title','Enter a charge name');
   if(sharing&&!l.qty&&l.basis!=='Per guest')need(l,'qty','Enter the quantity');
  }
 }
 charges(d.lines,d.sessions);
 for(const f of d.functions||[])charges(f.charges,[{name:f.meal,pax:f.pax}]);
 if(!sharing)return issues;
 for(const l of d.lines)if(l.charge==='Waste management'&&!l.price)need(l,'price','Enter the waste management price');
 for(const m of d.sessions)if(m.children>m.pax)need(m,'children','Children cannot exceed total PAX');
 if(d.lead?.status==='Cancelled')need(d.lead,'status','Reopen the enquiry before sharing');
 if(!d.date)need(d,'date','Choose the event date');
 if(!d.email?.trim())need(d,'email','Enter the client email');
 if(!d.venueId)need(d,'venueId','Choose the venue');
 if(!d.terms?.trim())need(d,'terms','Enter the contract terms');
 if(!d.sessions.length)need(d,'sessions','Add a meal session');
 const names=new Set();
 for(const m of d.sessions){
  if(!meta.planningMeals.includes(m.name)||names.has(m.name))need(m,'name','Choose a distinct meal session');
  names.add(m.name);
  if(!m.pax||m.pax>100000)need(m,'pax','Enter the guest count');
 }
 if(d.functions?.length&&!d.firstFunction?.trim())need(d,'firstFunction','Name the first function');
 let previous=d.date;
 for(const f of d.functions||[]){
  if(!f.name?.trim())need(f,'name','Enter a function name');
  if(!f.date||f.date<=previous)need(f,'date','Choose a later function date');
  previous=f.date;
  if(!f.venueId)need(f,'venueId','Choose the function venue');
  if(!meta.planningMeals.includes(f.meal))need(f,'meal','Choose a meal');
  if(!f.pax||f.pax>100000)need(f,'pax','Enter the guest count');
  if(!f.price)need(f.charges?.[0]||f,'price','Enter a function price');
 }
 const total=bookingTotal(d);
 if(!total||d.functions?.length&&!d.lines.some(l=>!l.extra&&l.price)){
  const line=d.lines.find(l=>!l.extra);need(line||d,line?'price':'lines','Add a priced package');
 }
 let due='';
 for(const pay of d.schedule){
  if(!pay.name?.trim())need(pay,'name','Name the instalment');
  if(!pay.amount)need(pay,'amount','Enter the instalment amount');
  if(pay.due&&pay.due<due)need(pay,'due','Check instalment date order');
  due=pay.due;
 }
 if(total&&total!==d.schedule.reduce((a,l)=>a+l.amount,0))need(d.schedule[0]||d,d.schedule.length?'amount':'schedule','Match instalments to the package total');
 return issues;
}
function registerField(row,key,n){
 if(!proposalFields.has(row))proposalFields.set(row,new Map());
 proposalFields.get(row).set(key,n);
}

const inRaga=!client&&window.parent!==window&&new URLSearchParams(location.search).has('workspace');
const backToSales=(page='Enquiries')=>parent.postMessage({ragaSales:page},location.origin);
if(inRaga){document.body.classList.add('ragaInside');window.ragaDirty=()=>dirty}
const main=document.querySelector('main'),notice=document.querySelector('#notice');
let token,code,id='',rev=0,meta={},csrf='',urls=[],dirty=false;
const returnKey='proposal.checkout.v1';
let checkoutReturn='';
if(client){
 window.addEventListener('hashchange',()=>{if(location.hash.includes('/'))location.reload()});
 [id,token]=location.hash.slice(1).split('/');
 const result=new URLSearchParams(location.search).get('return');
 if(!liveProposal&&!token&&['success','cancel'].includes(result)){
  try{
   const saved=JSON.parse(sessionStorage.getItem(returnKey));
   sessionStorage.removeItem(returnKey);
   if(saved?.until>Date.now()&&saved.id&&saved.token){
    id=saved.id;token=saved.token;checkoutReturn=result;
   }
  }catch{}
 }
 history.replaceState(null,'',location.pathname);
}
const el=(root,tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;root.append(n);return n};
const panel=(root,title,cls)=>{const n=el(root,'section',null,cls);if(title)el(n,'h2',title);return n};
const fold=(root,title)=>{const n=el(root,'details',null,'screen');el(n,'summary',title);return n};
const grid=r=>el(r,'div',null,'grid sales-form-grid'),p=(r,t)=>el(r,'p',t),gbp=v=>(v/100).toLocaleString('en-GB',{style:'currency',currency:'GBP'}),date=v=>!v?'Date to be agreed':new Date(v).toLocaleDateString('en-GB',{dateStyle:'long'});
const alertUser=e=>notice.textContent=e.message||String(e);
function clear(){delete main.dataset.look;main.querySelector('.journeyHome')?.release?.();clearInterval(alertTimer);closeSplit();delete window.reviewEventSheet;urls.forEach(v=>URL.revokeObjectURL(v));urls=[];main.oninput=null;main.onchange=null;main.onclick=null;delete main.dataset.draft;main.replaceChildren();notice.textContent='';dirty=false;scrollTo(0,0)}
function btn(r,t,fn,cls=''){const n=el(r,'button',t,cls);n.type='button';n.onclick=async()=>{n.disabled=true;notice.textContent='';try{await fn(n)}catch(e){alertUser(e)}finally{n.disabled=false}};return n}
function field(root,name,obj,k,kind='text',choices=[]){
 const label=el(root,'label',name),n=el(label,kind==='area'?'textarea':kind==='select'?'select':'input');
 label.dataset.salesLabel=name;label.dataset.inputKind=kind;n.setAttribute('aria-label',name);
 registerField(obj,k,n);
 if(kind==='select')for(const c of choices)n.add(Array.isArray(c)?new Option(c[1],c[0]):new Option(c,c));
 else if(kind!=='area')n.type=kind==='money'?'number':kind;
 if(kind==='checkbox'){label.prepend(n);n.checked=!!obj[k]}
 else {if(kind==='money'){n.step='0.01';n.min=0}n.value=kind==='money'?(obj[k]||0)/100:obj[k]??''}
 n.oninput=()=>{obj[k]=kind==='checkbox'?n.checked:kind==='money'?Math.round(Number(n.value)*100):kind==='number'?Number(n.value):n.value};
 return n
}
let draftRead;
async function api(action,extra={},file){
 if(draftFrame)return action==='activity'?{}:draftRead(action,extra);
 const headers=client?{}:{'X-CSRF-Token':csrf};
 headers['Content-Type']=file?file.type:'application/json';
 const r=await fetch(location.pathname+(file?'?upload&'+new URLSearchParams(extra):''),{method:'POST',headers,body:file||JSON.stringify({id,rev,token,code,action,...extra})});
 if(action==='media'&&r.ok)return r.blob();
 const obj=await r.json();if(!r.ok)throw Error(obj.error||'Request failed');return obj
}
let currentFilms=[],autoIntro=false;
function filmCard(root,item,autoplay=false,printOnly=false){
 const key=item.source;
 if(!/^[a-zA-Z0-9_-]{11}$/.test(key))return;
 const url='https://youtu.be/'+key,fig=el(root,'figure',null,'youtubeFilm'+(printOnly?' filmPrint':''));
 const stage=el(fig,'div',null,'filmStage');
 const thumb=['1','2','3'].includes(item.focus)?item.focus:'hqdefault';
 const poster=el(stage,'a');poster.href=url;poster.target='_blank';poster.rel='noopener noreferrer';
 const image=el(poster,'img');image.alt=item.description;image.referrerPolicy='no-referrer';image.src='https://i.ytimg.com/vi/'+key+'/'+thumb+'.jpg';
 const open=()=>{
  const player=el(stage,'iframe');player.title=item.description;player.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';player.allowFullscreen=true;player.referrerPolicy='origin';
  player.src='https://www.youtube-nocookie.com/embed/'+key+'?playsinline=1&rel=0&autoplay=1'+(autoplay?'&mute=1':'');
  fig.classList.add('playing');if(item.id)track('Film:'+item.id)
 };
 if(!printOnly){
  poster.onclick=e=>{e.preventDefault();open()};
  if(autoplay)open();else btn(fig,'Play video',open,'playVideo')
 }
 el(fig,'figcaption',item.description);
 const a=el(fig,'a','Watch on YouTube ↗');a.href=url;a.target='_blank';a.rel='noopener noreferrer';
 if(item.id)a.onclick=()=>track('Film:'+item.id);
 const qr=new ProposalQR(4,0);qr.addData(url);qr.make();
 const count=qr.getModuleCount(),canvas=el(fig,'canvas',null,'filmQR');canvas.width=canvas.height=(count+8)*5;
 const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='black';
 for(let i=0;i<count;i++)for(let j=0;j<count;j++)if(qr.isDark(i,j))ctx.fillRect(20+j*5,20+i*5,5,5)
}
async function media(root,key,title,item={},playIntro=false){
 item=currentFilms.find(m=>m.id===key)||item;
 if(item.kind==='youtube'){filmCard(root,item,playIntro&&autoIntro);return}
 if((item.ai||item.source==='AI')&&!title.includes('AI illustration'))title+=' · AI illustration';
 if(!key)return;
 const wrap=el(root,'figure');
 async function show(){const blob=await api('media',{media:key});if(!wrap.isConnected)return;
 const v=blob.type.startsWith('video/'),node=document.createElement(v?'video':'img');
 if(v){node.controls=true;node.playsInline=true;node.preload='metadata';if(item.id)node.onplay=()=>track('Film:'+item.id);if(playIntro){node.muted=true;node.autoplay=true;node.loop=false}}else {node.alt=title;node.className='focus'+(item.focus||'Centre')}
 if(!v){node.tabIndex=0;node.onkeydown=e=>{if(e.key==='Enter')node.click()}}node.src=URL.createObjectURL(blob);urls.push(node.src);wrap.replaceChildren(node);el(wrap,'figcaption',title)}
 if(playIntro){show().catch(alertUser);return}
 if(root.classList.contains('cover')||root.classList.contains('tastingPhoto')){show().catch(alertUser);return}
 if(root.closest('.photoGrid')&&item.kind!=='video'&&item.kind){show().catch(()=>{wrap.textContent='Photo unavailable · replace or retry'});return}
 if(root.classList.contains('ribbon')){
  if(item.kind==='image')show().catch(alertUser);else{
  const observer=new IntersectionObserver(entries=>{
   if(!entries.some(e=>e.isIntersecting))return;
   observer.disconnect();show().catch(alertUser)
  },{root});
  observer.observe(wrap);}
  wrap.addEventListener('click',e=>{
   const source=e.target;if(source.tagName!=='IMG')return;
   const box=el(document.body,'dialog');btn(box,'Close',()=>box.close(),'sub');
   const image=el(box,'img');image.alt=title;image.src=source.src;box.onclose=()=>box.remove();box.showModal()
  })
 }
 if(!root.classList.contains('ribbon'))btn(wrap,'View '+title,show,'sub');

}
const galleryCategories=['Venue','Cover photo','Company intro','Wedding film','Company gallery','Staff appearance','Food service','Buffet setup','Food','Drinks','Décor','Live station','Menu','Personal welcome'];
const serviceOptions=['Buffet','Table service','Plated','Passed Canapés','Live Station','Thali','Bowl Food','Multi Stations','Others'];
async function galleryPage(){
 clear();currentFilms=[];sectionTabs('Gallery');el(main,'h1','Proposal gallery');
 const metaList=await api('list');meta.gallery=metaList.gallery;
 const box=panel(main,'Add photos & films'),g=grid(box),v={course:'Venue',focus:'Centre'};
 const category=field(g,'Category',v,'course','select',galleryCategories);
 const venue=field(g,'Venue profile',v,'venueId','select',[['','All venues'],...meta.venues.map(x=>[x.id,[x.shortCode,x.name].filter(Boolean).join(" · ")])]);
 const occasion=field(g,'Occasion',v,'occasion','select',[['','All occasions'],...new Set([...meta.types,'Reception','Mehndi','Sangeet','Wedding'])]);
 const style=field(g,'Service type',v,'style','select',[['','All services'],...serviceOptions]);
 const cuisine=field(g,'Cuisine',v,'cuisine'),caption=field(g,'Client-facing caption',v,'description'),focus=field(g,'Keep in frame',v,'focus','select',['Centre','Top','Bottom','Left','Right']);
 const file=el(box,'input');file.type='file';file.accept='image/jpeg,image/png,image/webp,video/mp4,video/webm';
 p(box,'Use Company intro for a short Ragasaan film and Wedding film for a wedding example. MP4, WebM, JPEG, PNG or WebP · 40 MB per file. Upload only media approved for client use.');
 const preview=el(box,'div',null,'examples'),message=el(box,'strong');
 let local='';
 function frame(){
  preview.replaceChildren();
  if(!local)return;
  for(const [label,css] of [['Cover · 16:9','wide'],['Gallery · 4:3','tile'],['Portrait · 4:5','upright']]){
   const n=el(preview,'figure',null,css);const pic=el(n,'img',null,'focus'+v.focus);pic.src=local;pic.alt='Crop preview';el(n,'figcaption',label)
  }
 }
 file.onchange=()=>{if(local)URL.revokeObjectURL(local);local='';const f=file.files[0];if(f?.type.startsWith('image/')){local=URL.createObjectURL(f);urls.push(local)}frame()};focus.onchange=frame;
 btn(box,'Upload to private gallery',async()=>{
  const f=file.files[0],selected=meta.venues.find(x=>x.id===v.venueId);
  if(!v.description?.trim()||!f||f.size>40000000)throw Error('Enter a caption and choose a file up to 40 MB.');
  if(v.course==='Venue'&&!selected)throw Error('Select a venue.');
  if(v.course==='Cover photo'&&!f.type.startsWith('image/'))throw Error('Select an image.');
  if(['Company intro','Wedding film','Personal welcome'].includes(v.course)&&!f.type.startsWith('video/'))throw Error('Choose an MP4 or WebM film.');
  if(v.replace&&!confirm('Replace this item for future proposals and keep the original in existing proposals?'))return;
  await api('upload',{...v,venue:selected?.name||''},f);await galleryPage();alertUser('Saved to the gallery.')
 });
 btn(box,'Reset',galleryPage,'sub');
 const links=panel(main,'YouTube Unlisted'),form=grid(links),yt={poster:'hqdefault'};
 p(links,'Choose a category and caption above. In YouTube Studio select Unlisted and allow embedding. Anyone with the link or printed QR code can reshare the video. Do not use confidential footage.');
 const videoURL=field(form,'YouTube link',yt,'url','url');videoURL.placeholder='https://youtu.be/…';
 const thumb=field(form,'Thumbnail',yt,'poster','select',[['hqdefault','YouTube cover'],['1','Frame 1'],['2','Frame 2'],['3','Frame 3']]);
 const demo=el(links,'div',null,'filmDemo');
 function testClip(){
  demo.replaceChildren();const source=videoId(yt.url);
  if(!source)throw Error('Paste a valid HTTPS YouTube video link.');
  filmCard(demo,{source,description:v.description||'Film preview',focus:yt.poster})
 }
 btn(links,'Preview video',testClip,'sub');
 thumb.onchange=()=>{if(videoId(yt.url))testClip()};
 videoURL.addEventListener('input',()=>{demo.replaceChildren();confirmVideo.checked=yt.confirmed=false});
 const confirmVideo=field(links,'I checked that this video is unlisted, plays here and is approved for client sharing.',yt,'confirmed','checkbox');
 btn(links,'Save YouTube video',async()=>{
  if(!videoId(yt.url)||!v.description?.trim()||!yt.confirmed)throw Error('Check the caption and link, then confirm the sharing settings.');
  if(v.replace&&!confirm('Replace the selected item for future proposals?'))return;
  await api('youtube',{...v,...yt});await galleryPage();alertUser('YouTube video saved.')
 });
 const filters=grid(panel(main,'Browse the library')),q={};
 field(filters,'Media type',q,'kind','select',[['','Photos & videos'],['videos','Videos'],['youtube','YouTube Unlisted'],['image','Photos']]);
 p(main,'Video opens count one per proposal per day when activity tracking is enabled. They do not measure watch time.')
 field(filters,'Search photos & films',q,'query','search');
 field(filters,'Collection',q,'category','select',[['','All categories'],...galleryCategories]);
 field(filters,'Filter venue',q,'venue','select',[['','All venues'],...new Set([...meta.venues.map(x=>x.name),...meta.gallery.map(x=>x.venue)].filter(Boolean).sort())]);
 field(filters,'Filter occasion',q,'occasion','select',[['','Any occasion'],...new Set(meta.gallery.map(x=>x.occasion).filter(Boolean))]);
 field(filters,'Filter service',q,'style','select',[['','Any service'],...serviceOptions]);
 field(filters,'Filter cuisine',q,'cuisine','select',[['','Any cuisine'],...new Set(meta.gallery.map(x=>x.cuisine).filter(Boolean))]);
 field(filters,'Archived only',q,'archived','checkbox');
 const count=el(main,'small'),gal=el(main,'div',null,'photoGrid');let limit=12;
 function draw(){
  gal.replaceChildren();
  const items=meta.gallery.filter(m=>(!q.kind||(q.kind==='videos'?['video','youtube'].includes(m.kind):m.kind===q.kind))&&!!m.archived===!!q.archived&&(!q.category||m.course===q.category)&&['venue','style','cuisine','occasion'].every(k=>!q[k]||q[k]===m[k])&&[m.venue,m.description,m.course,m.style,m.cuisine,m.occasion].join(' ').toLowerCase().includes((q.query||'').toLowerCase()));
  count.textContent=items.length+' items';
  for(const item of items.slice(0,limit)){
   const card=el(gal,'article');el(card,'small',[item.course,item.occasion,item.cuisine,item.style,item.kind==='youtube'?'YouTube':item.source==='AI'?'AI illustration':item.source?'Ragasaan website':'Upload'].filter(Boolean).join(' · '));
   media(card,item.id,item.description,item);
   if(['video','youtube'].includes(item.kind)){
    el(card,'small',(item.opens||0)+' client opens');
    if(meta.admin&&!item.archived&&['Company intro','Wedding film'].includes(item.course)){
     if(item.preferred)el(card,'strong','Default film');
     else btn(card,'Set as default',async()=>{await api('defaultFilm',{media:item.id});await galleryPage()},'sub')
    }
   }
   if(!meta.admin)continue;
   const edit=fold(card,'Edit or replace'),copy={description:item.description};
   field(edit,'Caption',copy,'description');
   btn(edit,'Save caption',async()=>{await api('caption',{media:item.id,previous:item.description,...copy});await galleryPage()},'sub');
   if(!item.archived)btn(edit,'Replace',()=>{
    v.replace=item.id;
    for(const [k,n] of Object.entries({course:category,occasion,style,cuisine,description:caption,focus,venueId:venue})){
     n.value=k==='venueId'?meta.venues.find(x=>x.name===item.venue)?.id||'':item[k]||(k==='focus'?'Centre':'');
     if(k==='description')n.value=n.value.replace(' · AI illustration','');v[k]=n.value
    }
    file.value='';file.onchange();message.textContent='Replacing '+item.description+' · choose a file or paste a YouTube link.';box.scrollIntoView()
   },'sub');
   btn(edit,item.archived?'Restore':'Archive',async()=>{await api('galleryStatus',{media:item.id,archived:!item.archived});await galleryPage()},'sub')
  }
  if(items.length>limit)btn(gal,'Show more',()=>{limit+=12;draw()},'sub')
 }
 filters.oninput=()=>{limit=12;draw()};draw()
}

function customerCRMPage(){
 clear();sectionTabs('Client CRM');const host=el(main,'div');
 mountCustomerCRM(host,async(action,input)=>api(action,{input}),{back:home,openBooking:key=>openCase(key)});
}
function followupPage(key,eventIds=[]){
 id=key;clear();el(main,'h1','Follow-up calendar');
 btn(main,'← Back to enquiry',()=>openCase(key),'sub');
 const picker=el(main,'div'),host=el(main,'div');let chosen=eventIds[0]||'',dispose;
 function mount(){
  dispose?.();
  dispose=mountFollowupCalendar(host,async input=>api('followup-tasks',{id:key,eventId:chosen||undefined,...(input?{input}:{})}),{eventLabel:'Booking '+key});
 }
 if(eventIds.length>1){
  const label=el(picker,'label','Linked event '),select=el(label,'select');
  for(const e of eventIds){const o=el(select,'option',e);o.value=e;}
  select.onchange=()=>{chosen=select.value;mount();};
 }
 mount();
}
async function home(){
 id='';rev=0;meta=await api('list');clear();el(main,'h1','Event proposals');
 if(inRaga)btn(main,'← Sales dashboard',()=>backToSales('Sales dashboard'),'sub');
 else btn(main,'← Dashboard',()=>location.assign('/'),'sub');
 if(inRaga&&location.search.includes('newLead')){history.replaceState(null,'',location.pathname);return edit(draft())}
 if(inRaga&&location.search.includes('gallery')){history.replaceState(null,'',location.pathname);return galleryPage()}
 const eventId=new URLSearchParams(location.search).get('planningEvent');
 if(eventId){const linked=await api('linkedBooking',{eventId});history.replaceState(null,'',location.pathname);return openCase(linked.id,eventId)}
 if(location.search&&new URLSearchParams(location.search).get('case')){const editRequested=inRaga&&location.search.includes('edit=1'),key=new URLSearchParams(location.search).get('case');history.replaceState(null,'',location.pathname);return openCase(key,editRequested?'edit':false)}
 sectionTabs('Enquiries');approvals();pipeline(main,draw);
 if(meta.sales){
  const reminders=el(main,'section');void api('followup-reminders').then(result=>{
   if(!reminders.isConnected||!result.rows.length)return;
   el(reminders,'h2','Follow-ups due');
   for(const r of result.rows){const row=el(reminders,'div',null,'line');el(row,'span',r.title+' · '+r.reminder.replace('T',' '));btn(row,'Open calendar',()=>followupPage(r.caseId),'sub')}
  }).catch(()=>{});
 }

 if(meta.pipeline)btn(main,'Deleted items',deletedSalesPage,'sub');
 if(meta.admin){

  if(location.hash==='#settings'){history.replaceState(null,'',location.pathname);settingsPage();return}
 }
 if(meta.sales&&!meta.pipeline&&!meta.profile)p(main,'Sharing requires a Sales profile. Link your login to an active contact with an email in Ragasaan Team and enable Sales. Save the draft again after linking.');
 if(meta.sales){btn(main,'+ New enquiry',()=>edit(draft()));importBox()}
 if(inRaga&&location.search.includes('import=1')){const item=main.querySelector('input[type=file]')?.closest('details');if(item)item.open=true}
 if(meta.admin)p(main,'Manage logins and Sales access in Ragasaan Team.');
 const search={},filter=field(main,'Find by event, owner, stage or client',search,'q','search'),rows=el(main,'div');
 function draw(){rows.replaceChildren();for(const r of meta.rows.filter(r=>inQueue(r,queue)&&JSON.stringify(r).toLowerCase().includes((search.q||'').toLowerCase()))){
 const a=el(rows,'article',null,'line');const text=el(a,'div');el(text,'small',[stageOf(r),r.stage,r.booking==='Provisional'?'Provisional':'',r.source].filter(Boolean).join(' · ')+(r.unanswered?' · '+r.unanswered+' awaiting reply':'')+' · '+(r.rep||'Unassigned')+(r.follow?' · Follow up '+r.follow:''));el(text,'strong',(r.bookingCode?r.bookingCode+' · ':'')+r.title+' · '+r.client);p(text,date(r.date));const tools=el(a,'div');btn(tools,'Open',()=>openCase(r.id),'sub');
 if(meta.sales&&r.stage!=='Deleted')btn(tools,'Follow-ups',()=>followupPage(r.id),'sub');
 if(meta.sales)btn(tools,'Client portal',()=>showPortal(r.id),'sub');
 if(meta.sales||meta.reviewer)btn(tools,'Menu & packages',()=>openCase(r.id,true),'sub')}
 if(!rows.children.length)p(rows,'No matching enquiries.')}
 filter.addEventListener('input',draw);draw()
}
async function deletedSalesPage(){
 const result=await api('deletedSales');clear();el(main,'h1','Deleted enquiries & proposals');
 btn(main,'Back to enquiries',home,'sub');
 p(main,'Restore returns Planning events removed with the booking while their recovery copies are available. Previously missing links remain unresolved. Previous client links stay disabled.');
 for(const r of result.rows){
  const row=el(main,'article');el(row,'strong',r.title+' · '+r.client);
  btn(row,'Restore',async()=>{if(!confirm('Restore this record and any linked events?'))return;await api('restoreSale',{id:r.id,rev:r.rev,confirm:true});await deletedSalesPage()},'sub')
 }
 if(!result.rows.length)p(main,'No deleted records.')
}
const bookingTotal=d=>d.packageTotal??d.lines.reduce((n,l)=>n+(l.extra?0:l.qty*l.price),0)+(d.functions||[]).reduce((n,f)=>n+(f.price||0),0);
function functionSummary(root,d,code){
 if(!d.functions?.length)return;
 el(root,'h2','Functions included in this booking');
 const first={name:d.firstFunction,date:d.date,venue:d.venue,hall:d.hall,price:bookingTotal(d)-d.functions.reduce((n,f)=>n+(f.price||0),0)};
 [first,...d.functions].forEach((f,i)=>{
  el(root,'strong',(code||'Booking')+'-'+String(i+1).padStart(2,'0')+' · '+(f.name||'Function')+(d.breakdown==='All inclusive'?'':' · '+gbp(f.price)));
  p(root,[f.date&&date(f.date),f.time,f.venue,f.hall,f.address,f.venueContact,f.meal,f.pax&&f.pax+' guests'].filter(Boolean).join(' · '));
  if(f.description)p(root,f.description)
 });
 p(root,'One signature and one deposit cover all listed functions. The payment schedule applies to the combined total.')
}
function edit(d,changed=false,focusMeal=null,sharing=false){
 clear();dirty=changed;
 function leave(fn){if(!dirty||confirm('Discard unsaved changes?'))return fn()}
 function draftSnapshot(){
  const c=meta.studio.config;
  const copy=structuredClone(d);copy.layout=c.layout;
  copy.venue=meta.venues.find(v=>v.id===copy.venueId)?.name||'';
  for(const f of copy.functions||[]){const v=meta.venues.find(v=>v.id===f.venueId);f.venue=v?.name||'';f.address=v?.address;f.venueContact=v?.contact}
  copy.profile??=meta.profile;
  copy.client||=[copy.lead.first,copy.lead.last].filter(Boolean).join(' ')||copy.lead.company||'Client name';
  copy.title||=copy.client+' · '+copy.type;
  if(copy.sessions.length===1&&!copy.sessions[0].pax)copy.sessions[0].pax=copy.lead.approx||0;
  if(!copy.schedule.length&&copy.date&&copy.lines.some(l=>!l.extra&&l.qty*l.price))copy.schedule=defaultPlan();

  const code=meta.venues.find(v=>v.id===copy.venueId)?.shortCode,last=(copy.lead.last||copy.client.split(/\s+/).at(-1)).normalize('NFKC').toUpperCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,'');
  const bookingCode=copy.date&&code&&last?[copy.date.slice(2).replaceAll('-',''),code,last].join('-'):'';
  delete copy.studio;delete copy.discountReason;delete copy.staffBudget;delete copy.notes;delete copy.lead;delete copy.follow;delete copy.inviteToken;delete copy.approval;
  return {data:copy,bookingCode,stage:'Unsaved draft',brand:meta.brand,gallery:meta.gallery,design:{...c,booking:c.features.appointments?c.booking:'',translations:c.features.languages?c.translations:[]},done:[],paid:0,supplements:[],receipts:[]}
 }
 function previewDraft(){
  const wasDirty=dirty;
  renderCase(draftSnapshot(),true,()=>edit(d,wasDirty))
 }
 const mode=id?'Edit proposal':'Create proposal';
 async function launchPricing(){
  if(!d.venueId||!d.sessions.length)throw Error('Choose a venue and add a meal session first.');
  const key=String(d.venueId),r=await api('rates',{venueId:key});
  if(String(d.venueId)!==key)return;
  startPricing(d,r,api,(q,l,plan,deposit,preview)=>{
   if(plan&&!d.date)throw Error('Set the event date before calculating instalments.');
   const oldPeak=Math.max(...d.sessions.map(m=>m.pax||0));
   const meals=d.sessions.map(m=>{
    const a=q.items.find(a=>a.group===1&&a.name===m.name&&a.unit==='guest');
    return {...m,pax:a?a.qty:m.pax===oldPeak?q.guests:Math.min(q.guests,m.pax||q.guests)}
   });
   if(Math.max(...meals.map(m=>m.pax))!==q.guests)throw Error('At least one meal must match the peak guest count.');
   d.sessions=meals;
   d.lines=d.lines.filter(a=>a.extra||!(a.category==='Venue'&&a.title?.startsWith('Venue package · ')));d.lines.push(l);
   d.studio=q;
   const calc=studioMath(q);
   d.packageSummary={net:calc.net-calc.off,vat:calc.vat,total:calc.total,items:q.items.map(({name,unit,qty,included,info})=>({name,unit,qty,included,info}))};
   if(plan===1)d.schedule=defaultPlan();
   if(plan===2){
    const total=bookingTotal(d),first=Math.round(total*deposit/100);
    d.schedule=[{name:'Deposit',due:todayUK(),amount:first},{name:'Balance',due:d.date,amount:total-first}]
   }
   dirty=true;if(preview)previewDraft();else edit(d,true)
  },pricingCSS,studioMath,studioCharge,openRateLibrary)
 }
 navigation(mode,[...(meta.pipeline?[['Pricing Studio',launchPricing]]:[]),['Enquiries',()=>leave(home)],[mode,()=>{}],['Client portal preview',previewDraft],['Save & open client portal',()=>save(false,true)],['Review',id&&(()=>leave(()=>openCase(id)))],['Settings',meta.admin&&(()=>leave(settingsPage))]]);
 el(main,'h1',id?'Edit proposal':'New enquiry');
 const guideSlot=el(main,'div',null,'screen sales-field-guide-slot');guideSlot.hidden=true;const review=proposalGuide(guideSlot,main);
 let checking=sharing;
 function refreshRequired(){
  const seen=new Set(),items=[];
  for(const {row,key,message} of proposalRequirements(d,sharing)){
   const field=proposalFields.get(row)?.get(key);
   if(!field?.isConnected||seen.has(field))continue;
   seen.add(field);items.push({field,message,reveal:()=>{field.dispatchEvent(new CustomEvent('raga-proposal-reveal',{bubbles:true}));return field}});
  }
  items.sort((a,b)=>a.field.compareDocumentPosition(b.field)&4?-1:1);
  return review.update(items);
 }
 leadForm(d);
 const box=panel(main,'Event details'),g=grid(box);
 for(const [key,t] of Object.entries({title:'Event title',client:'Client name',email:'Client email',phone:'Telephone',date:'Event date',follow:'Follow up (internal)'}))field(g,t,d,key,['date','follow'].includes(key)?'date':'text').id=key==='client'?'clientName':'event-'+key;
 const eventType=field(g,'Event type',d,'type','select',meta.types);
 field(g,'Bride name',d,'brideName');field(g,'Groom name',d,'groomName');
 const venue=field(g,'Venue',d,'venueId','select',[['','Choose venue'],...meta.venues.map(v=>[v.id,[v.shortCode,v.name].filter(Boolean).join(" · ")])]);
 const halls=new Set();
 function hallField(root,title,row,owner){
  const input=field(root,title,row,'hall');
  const list=el(root,'datalist');list.id='venue-halls-'+crypto.randomUUID();input.setAttribute('list',list.id);
  const populate=()=>{
   const v=meta.venues.find(x=>x.id===owner.venueId);
   const values=new Set([...(v?.hallProfiles||[]).map(h=>h.name),...(v?.halls||[]).map(h=>typeof h==='string'?h:h.name)]);
   list.replaceChildren(...[...values].filter(Boolean).map(h=>new Option(h,h)))
  };
  halls.add({owner,input,populate});populate()
 }
 function refreshHalls(owner){
  for(const item of halls)if(!item.input.isConnected)halls.delete(item);else if(item.owner===owner)item.populate()
 }
 venue.id='proposal-venue';
 hallField(g,'Suite or hall',d,d);const address=field(g,'Venue address',d,'address'),contact=field(g,'Client-facing venue contact',d,'venueContact');
 address.id='venueAddress';
 function profileInfo(v,n){n.textContent=v?['Venue profile · '+(v.shortCode||v.name),v.hire,...(v.halls||[]),...(v.facilities||[])].filter(Boolean).join(' / '):''}
 const facilities=el(box,'small'),initial=meta.venues.find(v=>v.id===d.venueId);profileInfo(initial,facilities);
 if(!id&&initial){address.value=d.address=initial.address||d.address||'';contact.value=d.venueContact=initial.contact||d.venueContact||''}
 btn(box,'Use venue directory details',()=>{
  const v=meta.venues.find(m=>m.id===d.venueId);
  if(!v?.address&&!v?.contact)throw Error('No directory details available. Enter the client-facing details manually.');
  if((d.address||d.venueContact)&&!confirm('Replace the address and public contact with the directory details?'))return;
  address.value=d.address=v.address;contact.value=d.venueContact=v.contact;
  alertUser('Check the address and contact before sharing with the client.');
 },'sub');
 field(box,'Sales notes · private',d,'notes','area');
 const c=meta.studio.config;
 field(box,'Personal welcome clip',d,'welcome','select',[['','None'],...meta.gallery.filter(m=>!m.archived&&m.course==='Personal welcome').map(m=>[m.id,m.description])]);
 d.theme||='Royal Ballroom';d.breakdown||=id?'Detailed':'Minimal';
 const look=grid(box);
 field(look,'Proposal theme',d,'theme','select',['Royal Ballroom','Mayfair','Garden Terrace','Chef’s Table']);
 field(look,'Client cost breakdown',d,'breakdown','select',['Minimal','Detailed','All inclusive']);
 const selected=fold(box,'Choose company and venue photos or clips');
 p(selected,'For tasting cards, select a gallery photograph whose caption exactly matches the dish name.');
 const norm=v=>(v||'').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[-_ ]+/g,' ');
 const rank=(m,l)=>[[m.venue,meta.venues.find(v=>v.id===d.venueId)?.name,8],[m.course,l.title,5],[m.style,l.style,2],[m.cuisine,l.cuisine,3]].reduce((n,[a,b,w])=>n+(norm(a)&&norm(a)===norm(b)?w:0),0);
 const sorted=l=>meta.gallery.filter(m=>!m.archived||d.media.includes(m.id)).sort((a,b)=>rank(b,l)-rank(a,l));
 const order=el(selected,'div'),hiddenMedia=new Set(d.hiddenMedia||[]);
 const optionsFor=(id,values)=>{const choices=el(main,'datalist');choices.id=id;for(const name of new Set(values.filter(Boolean)))el(choices,'option').value=name};
 optionsFor('serviceHints',serviceOptions);optionsFor('cuisineHints',meta.gallery.map(m=>m.cuisine));
 btn(selected,'Match venue, occasion & menu',()=>{pickMedia(null,true);gallery();dirty=true},'sub');
 function gallery(){d.hiddenMedia=[...hiddenMedia];order.replaceChildren();d.media.forEach((key,i)=>{
 const m=meta.gallery.find(v=>v.id===key);const row=el(order,'div',null,'line');el(row,'strong',(i+1)+' · '+(m?.description||key));
 if(i)btn(row,'Move up',()=>{d.media.splice(i,1);d.media.splice(i-1,0,key);gallery()},'sub');
 btn(row,'Hide',()=>{dirty=true;hiddenMedia.add(key);d.media.splice(i,1);gallery()},'sub')
 });selected.querySelectorAll('label').forEach(n=>n.remove());for(const m of sorted({title:'Company intro'})){
 if(m.venue&&!d.media.includes(m.id)&&![d,...d.functions||[]].some(f=>meta.venues.find(v=>v.id===f.venueId)?.name===m.venue))continue;
 const n=field(selected,(rank(m,{title:'Company intro'})?'★ ':'')+m.description+' · '+m.venue,{use:d.media.includes(m.id)},'use','checkbox');n.onchange=()=>{if(n.checked)hiddenMedia.delete(m.id);else hiddenMedia.add(m.id);d.media=n.checked?[...d.media,m.id]:d.media.filter(i=>i!==m.id);gallery()}}}
 venue.onchange=()=>{
  refreshHalls(d);const chosen=meta.venues.find(v=>v.id===d.venueId);
  address.value=d.address=chosen?.address||'';contact.value=d.venueContact=chosen?.contact||'';profileInfo(chosen,facilities);
  const venueName=meta.venues.find(m=>m.id===d.venueId)?.name;
  d.media=d.media.filter(id=>{const m=meta.gallery.find(x=>x.id===id);return !m?.venue||m.venue===venueName});
  syncWaste(chosen);redrawLines();summary();pickMedia(venueName);
  gallery();
 };
 let suggested=[];
 function pickMedia(name,manual=false){
  if(!manual&&!c.features.autoGallery)return;
  const venues=[...new Set([d,...(d.functions||[])].map(f=>meta.venues.find(v=>v.id===f.venueId)?.name).filter(Boolean))];
  const occasions=[d.type,d.firstFunction,...(d.functions||[]).map(f=>f.name)].map(norm);
  const styles=d.lines.map(l=>norm(l.style)),cuisines=d.lines.map(l=>norm(l.cuisine));
  for(const x of d.menu?.food||[])if(x.cuisine)cuisines.push(norm(x.cuisine));

  if(styles.includes('tbs'))styles.push('table service');
  if(styles.includes('plated'))styles.push('table service');
  const matches=meta.gallery.filter(m=>!m.archived&&!hiddenMedia.has(m.id)&&(!m.venue||venues.includes(m.venue))&&(!m.occasion||occasions.includes(norm(m.occasion)))&&(!m.style||styles.includes(norm(m.style)))&&(!m.cuisine||cuisines.includes(norm(m.cuisine)))).sort((a,b)=>Number(!!b.occasion)-Number(!!a.occasion));
  const first=course=>matches.find(m=>m.course===course&&m.preferred)||matches.find(m=>m.course===course);
  const drinks=(d.menu?.drinks||[]).map(x=>norm(x.name)).filter(Boolean);
  const drinkMedia=matches.filter(m=>m.course==='Drinks'&&drinks.some(name=>norm(m.description).includes(name)));
  const best=[first('Cover photo'),first('Company intro'),...drinkMedia.slice(0,2),...venues.map(venue=>matches.find(m=>m.venue===venue&&m.course==='Venue'&&m.kind==='image')),...venues.map(venue=>matches.find(m=>m.venue===venue&&['youtube','video'].includes(m.kind))),occasions.includes('wedding')&&first('Wedding film'),first('Staff appearance'),first('Food service'),first('Buffet setup'),first('Décor'),...matches.filter(m=>m.course==='Food'&&m.cuisine).slice(0,3),...matches.filter(m=>m.course==='Food service'&&m.style),...matches.filter(m=>['Venue','Company gallery','Drinks','Live station'].includes(m.course))].filter(Boolean);
  const pinned=d.media.filter(k=>!suggested.includes(k)&&(!manual||!meta.gallery.find(m=>m.id===k)?.archived));
  suggested=best.map(m=>m.id);
  d.media=[...new Set([...pinned,...suggested])].slice(0,12)
 }
 eventType.addEventListener('change',()=>{pickMedia();gallery()});
 if(!id||!d.media.length)pickMedia(meta.venues.find(v=>v.id===d.venueId)?.name);
 gallery();
 let linked=mealKeys(d),syncPicker=()=>{};
 function syncMeals(){
  const next=mealKeys(d),map=new Map([...linked].map(([row,old])=>[old,next.get(row)]));
  if(new Set(next.values()).size!==next.size)return;
  for(const key of ['plans','food','drinks']){
   if(!d.menu[key])continue;
   d.menu[key]=d.menu[key].filter(item=>{
    if(!map.has(item.session))return true;
    const name=map.get(item.session);
    if(name===undefined)return false;
    item.session=name;return true;
   });
  }
  for(const l of d.lines)if(l.menuSetup&&map.has(l.menuSetup.session)){
   const key=map.get(l.menuSetup.session);
   if(!key){delete l.menuSetup;continue}
   if(l.title.startsWith(l.menuSetup.session+' · '))l.title=key+l.title.slice(l.menuSetup.session.length);
   l.menuSetup.session=key
  }
  for(const l of d.lines)if(l.meal&&map.has(l.meal)&&map.get(l.meal))l.meal=map.get(l.meal);
  linked=next;syncPicker(map);refreshMenu();summary();
 }
 function repeat(title,key,blank,paint){
 const section=panel(main,title),rows=el(section,'div');
 function draw(){rows.replaceChildren();d[key].forEach((row,i)=>{const card=el(rows,'article');const fields=grid(card);if(['sessions','functions'].includes(key)){card.classList.add('sales-session-row');fields.classList.add('sales-session-fields');fields.dataset.salesGridScope=key==='sessions'?'Meal sessions':'Additional functions';}paint(card,fields,row);btn(card,'Remove',()=>{if(['sessions','functions'].includes(key)){
   const session=linked.get(row);
   if(['plans','food','drinks'].some(k=>d.menu[k]?.some(x=>x.session===session))&&!confirm('Remove this meal and its menu choices?'))return;
  }
  dirty=true;d[key].splice(i,1);if(['sessions','functions'].includes(key))syncMeals();draw();summary();if(key==='lines')refreshMenu();if(key!=='schedule'){pickMedia();gallery()}},'sub')});if(key==='sessions')availableMeals()}
 registerField(d,key,btn(section,key==='functions'?'+ Add function':'+ Add line',()=>{
 const next={...blank};
 if(key==='sessions'){
  if(d.sessions.some(m=>!m.name))throw Error('Choose the previous meal first.');
  if(d.sessions.length>=meta.planningMeals.length)throw Error('All meal sessions are in use. Add another function for a separate date.');
  next.name='';
 }
 dirty=true;d[key].push(next);if(key==='functions')syncMeals();draw();summary()},'sub'));draw();return draw
 }
 function mealActions(card,m){
  const bar=el(card,'div',null,'mealActions');
  for(const [part,title] of [['food','Build food menu'],['drinks','Choose drinks'],['library','Apply package']])
   btn(bar,title,()=>syncPicker.open(m,part),part==='food'?'':'sub');
 }
 function mealSelect(root,title,row,key){
  const choices=[['','Choose meal'],...meta.planningMeals];
  if(row[key]&&!meta.planningMeals.includes(row[key]))choices.push([row[key],row[key]+' · choose a Planning meal']);
  const node=field(root,title,row,key,'select',choices);
  if(key==='name'){
   node.dataset.sessionName='yes';node.options[0].disabled=true;
   node.onchange=()=>{syncMeals();availableMeals()};
  }
  return node
 }
 function availableMeals(){
  const used=new Set(d.sessions.map(m=>m.name));
  for(const node of main.querySelectorAll('[data-session-name]'))for(const option of node.options)
   option.disabled=!!option.value&&option.value!==node.value&&used.has(option.value);
 }
 repeat('Meal sessions','sessions',{pax:0},(card,g,m)=>{mealSelect(g,'Meal session',m,'name');const pax=field(g,'Total PAX',m,'pax','number');
 const children=field(g,'Children',m,'children','number');
 const drinks=field(g,'Drinks PAX',m,'drinksPax','number');drinks.placeholder=m.pax||'Same';
 const adults=el(g,'small');const update=()=>{adults.textContent=Math.max(0,m.pax-(m.children||0))+' adults';drinks.placeholder=m.pax||'Same';children.max=m.pax};
 drinks.addEventListener('input',()=>{if(!drinks.value)delete m.drinksPax});pax.addEventListener('input',update);children.addEventListener('input',update);update();hallField(g,'Hall',m,d);field(g,'Time',m,'time','time');mealActions(card,m)});
 function syncWaste(v){
  const name='Waste management';
  if(v?.wasteManagement==='To arrange'){
   if(!d.lines.some(l=>l.charge===name||l.title?.trim().toLowerCase()===name.toLowerCase()))d.lines.push({title:name,charge:name,category:'Service',basis:'Fixed',qty:1,price:0,description:'Collection and disposal of event waste.'});
  }else d.lines=d.lines.filter(l=>l.charge!==name);
 }
 if(!id)syncWaste(initial);
 const chargePanel=panel(main,'Proposal charges');
 el(chargePanel,'small','Choose a charge for the first function. Enter selling rates including VAT. Itemise later dates under Additional functions.');
 const addRow=grid(chargePanel),selectedCharge={kind:'Menu cost'};
 field(addRow,'Add a charge',selectedCharge,'kind','select',chargeOptions.map(x=>x[0]));
 btn(addRow,'Add charge',()=>{
  const [charge,category,basis,description]=chargeOptions.find(x=>x[0]===selectedCharge.kind);
  d.lines.push({charge,title:charge==='Custom charge'?'':charge,category,basis,description,qty:1,price:0});
  dirty=true;redrawLines();summary();
  main.querySelectorAll('[data-base-charge]')[d.lines.length-1]?.querySelector('[step="0.01"]')?.focus()
 });
 btn(addRow,'View cost summary',()=>costs.scrollIntoView({block:'start'}),'sub');
 const redrawLines=repeat('Event package & optional extras','lines',{category:'Food',qty:1,price:0},(card,g,l)=>{
 card.dataset.baseCharge='';const name=chargeFields(card,l,()=>d.sessions);
 const details=fold(card,'Category, cuisine and presentation'),options=grid(details);
 field(options,'Category',l,'category','select',['Food','Drinks','Service','Equipment','Venue','Other']).dataset.chargeCategory='';
 if(!id)details.open=true;
 const tags=[name,field(options,'Cuisine',l,'cuisine'),field(options,'Serving style',l,'style')];
 const optional=field(card,'Optional add-on',l,'extra','checkbox');
 const routing=el(card,'div',null,'grid');
 const mapping={kind:l.menuSetup?.kind||'',session:l.menuSetup?.session||d.sessions[0]?.name||''};
 const kind=field(routing,'Menu setup',mapping,'kind','select',[['','No menu setup'],['Live Station','Live station'],['Dessert','Dessert station · Buffet'],['Late Night Snack','Late Night Snack']]);
 const target=field(routing,'Add-on meal',mapping,'session','select',[...mealKeys(d).values()]);
 target.onfocus=()=>{target.replaceChildren(...[...mealKeys(d).values()].map(v=>new Option(v,v)));target.value=l.menuSetup?.session||mapping.session};
 function route(){
  if(mapping.kind){mapping.session=target.value||mapping.session;l.menuSetup={...mapping}}
  else delete l.menuSetup;
  target.parentElement.hidden=!mapping.kind;refreshMenu()
 }
 target.parentElement.hidden=!mapping.kind;kind.onchange=target.onchange=route;
 optional.onchange=()=>refreshMenu();
 const picker=field(details,'Gallery suggestions',l,'media','select');
 function suggest(){picker.replaceChildren(new Option('No media',''));for(const m of sorted(l))picker.add(new Option((rank(m,l)?'★ ':'')+m.description,m.id));picker.value=l.media||''}
 tags[1].placeholder='Select or enter cuisine';tags[2].placeholder='Select or enter service';tags[1].setAttribute('list','cuisineHints');tags[2].setAttribute('list','serviceHints');
 tags.forEach(n=>n.onchange=()=>{suggest();pickMedia();gallery()});venue.addEventListener('change',suggest);suggest();
 });
 d.functions??=[];
 const arrangementsPanel=panel(main,'Staff & venue arrangements');
 editArrangements(arrangementsPanel,d,'Venue hire, team, transport, CCLG & insurance');
 const multi=panel(main,'Multi-day booking');
 p(multi,'Use the event details, meals and package above for function 01. Add each later date below, then recalculate instalments.');
 field(multi,'First function name (multi-day only)',d,'firstFunction').onchange=()=>{pickMedia();gallery()};
 repeat('Additional functions','functions',{name:'',meal:'Dinner',pax:0,price:0},(card,g,f)=>{
  field(g,'Function name',f,'name').onchange=()=>{syncMeals();pickMedia();gallery()};field(g,'Function date',f,'date','date');
  const vf=field(g,'Function venue',f,'venueId','select',[['','Choose venue'],...meta.venues.map(v=>[v.id,[v.shortCode,v.name].filter(Boolean).join(" · ")])]);
  const detail=el(card,'small');const showVenue=()=>profileInfo(meta.venues.find(v=>v.id===f.venueId),detail);showVenue();vf.onchange=()=>{refreshHalls(f);showVenue();pickMedia();gallery()};
  hallField(g,'Hall or suite',f,f);mealSelect(g,'Meal or service',f,'meal').onchange=()=>{for(const l of f.charges||[])if(l.basis==='Per guest')l.meal=f.meal;syncMeals()};field(g,'Time',f,'time','time');field(g,'Function guests',f,'pax','number');
  const price=field(g,'Function price £ incl. VAT',f,'price','money');mealActions(card,f);functionCharges(card,f,price,summary);field(card,'Menu, services and inclusions',f,'description','area');editArrangements(card,f,'Function arrangements & insurance')
 });
 d.menu??={food:[],drinks:[]};
 const menuPanel=panel(main,'Food menu & drinks packages');
 menuPanel.id='session-builder';
 p(menuPanel,'Define the service and dish allowance for every meal before sharing. Planners can complete the items after signing.');
 p(menuPanel,'Set the function and meal names first. Include the agreed prices in your package above.');
 const previewMenu=el(fold(menuPanel,'Review all meal selections'),'div');
 function refreshMenu(){previewMenu.replaceChildren();menuSummary(previewMenu,d)}
 refreshMenu();
 for(const v of d.requests||[])if((v.selections?.length||v.services?.length||v.packageChoices?.length)&&!v.afterSignature){
  const review=fold(menuPanel,'Client menu request · '+date(v.at));
  const food=v.selections.filter(x=>!x.items),drinks=v.selections.filter(x=>x.items);
  p(review,v.text);menuSummary(review,{menu:{food,drinks}});
  btn(review,'Use requested selections',()=>{
   if(!confirm('Replace the requested courses and drinks types in this draft? Review pricing before sharing.'))return;
   useServices(d,v.services);applyPackageChoices(d,v);
   d.menu.food=d.menu.food.filter(x=>!food.some(y=>x.session===y.session&&x.course===y.course)).concat(structuredClone(food));
   d.menu.drinks=d.menu.drinks.filter(x=>!drinks.some(y=>x.session===y.session&&x.type===y.type)).concat(structuredClone(drinks));
   edit(d,true);
  },'sub')
 }
 syncPicker=choices(menuPanel,d,d.menu,true,()=>{pickMedia();gallery();refreshMenu()},(title,category,price,menuSetup,keg)=>{
  if(d.lines.some(l=>l.title===title))throw Error('Already in the package list');
  d.lines.push({title,category,price,qty:keg?.qty||1,extra:true,...(menuSetup?{menuSetup}:{}),...(keg?{beerKegSku:keg.sku,beerKegVat:keg.vat}:{})});dirty=true;redrawLines();summary();refreshMenu();previewMenu.parentElement.open=true;
  alertUser('Optional extra added · '+title+' · '+gbp(price));
 });
 menuPanel.append(previewMenu.parentElement);
 const costs=el(main,'div'),difference=el(main,'div',null,'costAlert');costs.dataset.proposalGroup=difference.dataset.proposalGroup='2';
 const redrawPlan=repeat('Payment schedule','schedule',{amount:0},(r,g,l)=>{field(g,'Instalment',l,'name');field(g,'Due',l,'due','date');field(g,'Amount £',l,'amount','money')});
 btn(main,'Calculate default instalments',calculate).dataset.proposalGroup='2';
 function calculate(){
  const total=bookingTotal(d);
  if(!total||!d.date)throw Error('Enter event date and package price first.');
  if(d.schedule.length&&!confirm('Replace existing instalments?'))return;
  d.schedule=defaultPlan();redrawPlan();summary();dirty=true
 }
 function defaultPlan(){
  const today=todayUK(),total=bookingTotal(d);
  let left=total;
  return c.plan.map((v,i)=>{
   const amount=i===c.plan.length-1?left:Math.round(total*v.percent/100);left-=amount;
   const due=new Date(Date.parse(d.date)-v.days*86400000).toISOString().slice(0,10);
   return {name:v.name,amount,due:v.booking||due<today?today:due}
  });
 }
 const dates=fold(main,'Timeline · tasting & deadlines');dateFields(dates,d.milestones??={});
 const beforeReview=new Set(main.children);
 const recost=privateEstimate(main,d,true);
 reminderControls(main,d);
 for(const n of main.children)if(!beforeReview.has(n))n.dataset.proposalGroup='3';
 const termsPanel=panel(main,'Terms & conditions');
 field(termsPanel,'Payment terms',d,'payment','area');
 const termsField=field(termsPanel,'Contract terms, cancellation policy and exclusions',d,'terms','area');
 btn(termsPanel,'Insert standard cancellation policy',()=>{if((!proposalPolicy('Cancellation policy')||d.terms?.includes(proposalPolicy('Cancellation policy')))){alertUser('The standard cancellation policy is already included.');return}if(d.terms&&/cancellation/i.test(d.terms)&&!confirm('Existing terms mention cancellation. Append the standard policy for review?'))return;const next=withCancellationPolicy(d.terms);termsField.value=next;termsField.dispatchEvent(new Event('input',{bubbles:true}));dirty=true},'sub');
 const controls=el(main,'div',null,'actions'),sum=el(controls,'strong');
 let rateInfo,quotePanel,quoteValue,applyRate,rateId,liveAmount;
 function quote(){
  if(!quotePanel)return;
  const key=String(d.venueId||'');
  if(rateId!==key){
   rateId=key;rateInfo=null;
   if(key)api('rates',{venueId:key}).then(r=>{if(rateId===key){rateInfo=r;quote()}}).catch(e=>{if(rateId===key)quoteValue.textContent=e.message})
  }
  const count=Math.max(0,...d.sessions.map(m=>Number(m.pax)||0)),r=rateInfo;
  applyRate.disabled=true;
  if(liveAmount)liveAmount.textContent=gbp(bookingTotal(d))+' incl. VAT';
  if(!key||!r?.capacity||!Number.isInteger(count)||count<1||count>r.capacity){
   quoteValue.textContent=!key?'Choose a venue':!r?.capacity?'No sales rates available':count>r.capacity?'Over capacity · maximum '+r.capacity:'Enter meal guest counts';return
  }
  const index=Math.ceil(count/100)-1,rate=r.bands[index],amount=r.mode==='guest'?rate*count:rate;
  const name='Venue package · '+r.venue;
  const desc=count+' peak guests · '+(index*100+1)+'–'+Math.min(r.capacity,(index+1)*100)+' band · '+(r.mode==='guest'?gbp(rate)+' per guest':'Fixed package');
  quoteValue.textContent=gbp(amount)+' incl. VAT · '+desc;
  applyRate.disabled=false;
  applyRate.onclick=()=>{
   if(d.studio)return alertUser('Edit this package in Pricing Studio.');
   const old=d.lines.find(l=>l.category==='Venue'&&l.title?.startsWith('Venue package · '));
   if(old&&!confirm('Replace the existing venue package?'))return;
   const custom=quotePanel.querySelector('input').value;
   const requested=custom?Math.round(Number(custom)*100):amount;
   if(requested<=0||!Number.isSafeInteger(requested))return alertUser('Enter a positive amount.');
   if(requested<amount&&!d.discountReason?.trim())return alertUser('Explain the discount for Director review.');
   const item={title:name,category:'Venue',basis:'Fixed',description:count+' guests · Venue package',qty:1,price:requested,extra:false};
   if(old)Object.assign(old,item);else d.lines.push(item);
   dirty=true;redrawLines();summary()
  }
 }
 if(meta.pipeline){
  quotePanel=el(chargePanel,'div',null,'quoteRate');chargePanel.querySelector('h2').after(quotePanel);
  el(quotePanel,'small','VENUE PROFILE  /  LIVE ESTIMATE');quoteValue=el(quotePanel,'strong');
  const amountInput=field(quotePanel,'Proposed amount £ incl. VAT · optional',{},'amount','number');amountInput.min='0.01';amountInput.step='0.01';
  field(quotePanel,'Discount or downgrade reason · internal only',d,'discountReason').maxLength=400;
  btn(quotePanel,'Open Pricing Studio',launchPricing);
  if(d.studio)btn(quotePanel,'Convert to manual pricing',()=>{if(confirm('Keep the current price and detach the calculation?')){delete d.studio;delete d.packageSummary;edit(d,true)}},'sub');
  applyRate=btn(quotePanel,'Apply venue package',()=>{});
  el(quotePanel,'small','Uses the highest meal guest count for the first function. Apply again if the venue or guest count changes.')
 }
 function summary(){
  main.querySelectorAll('[data-venue-plan]').forEach(n=>n.refreshVenue());
  main.querySelectorAll('[data-charge-row]').forEach(node=>node.refreshCharge());
  main.querySelectorAll('[data-function-price]').forEach(node=>node.updatePrice());
  const total=bookingTotal(d),scheduled=d.schedule.reduce((n,l)=>n+l.amount,0);
  costs.replaceChildren();costSummary(costs,d,true,'Detailed');recost();
  difference.textContent=d.schedule.length&&scheduled!==total?'Schedule is '+gbp(Math.abs(total-scheduled))+(scheduled<total?' short':' over')+'. Adjust instalments or recalculate before sharing.':'';
  quote();sum.textContent='Package '+gbp(total)+' · Scheduled '+gbp(scheduled)+'  ';
 }
 summary();
 if(sharing&&refreshRequired())review.go();
 main.onclick=()=>queueMicrotask(()=>{if(checking&&guideSlot.isConnected)refreshRequired()});
 main.oninput=e=>{dirty=true;if(checking)queueMicrotask(refreshRequired);if(!e.target.closest('.courseRules'))summary()};
 if(!id)btn(box,'Create enquiry',()=>save(true));
 btn(controls,'Preview draft',previewDraft,'sub');
 btn(controls,'Save draft',()=>save(false,false,true),'sub');
 btn(controls,'Save & review',()=>save(false));
 async function save(quick,portal=false,draftOnly=false){
 checking=true;
 const mode=sharing;sharing=false;const blocked=refreshRequired();sharing=mode;
 if(blocked&&!draftOnly){review.go();return}
 if(meta.pipeline&&rateInfo?.capacity&&Math.max(...d.sessions.map(m=>m.pax))>rateInfo.capacity){alertUser('Guest count exceeds venue capacity. Check the venue and sessions.');return}
 if(id&&d.activeInvitation&&!confirm(d.studio?'Save the pricing draft? Any retained invitation will be read-only until reissue.':'Save a new draft and close any current invitation?'))return;if(!draftOnly&&!d.schedule.length&&d.date&&d.lines.some(l=>!l.extra&&l.qty*l.price))calculate();
 if(!d.client)d.client=[d.lead.first,d.lead.last].filter(Boolean).join(' ')||d.lead.company;
 if(d.sessions.length===1&&!d.sessions[0].pax&&d.lead.approx)d.sessions[0].pax=d.lead.approx;
 if(!d.title&&d.client)d.title=[d.client,d.type].filter(Boolean).join(' · ');
 summary();const {staffBudget:budget,...data}=d;const r=await api('save',{data:{...data,draftOnly},budget});
 if(r.unassigned){dirty=false;if(inRaga)return backToSales('Enquiries');await home();return alertUser('Saved to the unassigned enquiry inbox.')}
 if(draftOnly){dirty=false;await home();return alertUser('Draft saved')}
 if(quick){queue='Enquiry';if(d.lead.status==='Cancelled')queue='Cancelled';await home();alertUser('Saved · '+d.title);return}
 if(portal)return showPortal(r.id);
 await openCase(r.id)
 }
 btn(controls,'Cancel',()=>{if(!dirty||confirm('Discard unsaved changes?'))return home()},'sub');
 splitEditor(draftSnapshot,syncPicker,{preview:previewDraft,review:()=>save(false),issues:()=>proposalRequirements(d,true).length});
 if(focusMeal){menuPanel.dispatchEvent(new CustomEvent('raga-proposal-reveal',{bubbles:true}));syncPicker.open(focusMeal.row,focusMeal.part).catch(alertUser)}
}
function mealKeys(d){
 return new Map([...d.sessions.map(m=>[m,(m.name||'').trim()]),...(d.functions||[]).map((f,i)=>[f,String(i+2).padStart(2,'0')+' · '+(f.name||'').trim()+' · '+(f.meal||'').trim()]),...(d.additional||[]).map(m=>[m,m.name])])
}
function choices(root,d,request,editing=false,match=()=>{},extra){
 const box=editing?el(root,'div',null,'sessionBuilder'):fold(root,'Browse the food menu & drinks packages');
 let update=()=>{},activate,loading;
 const list=el(box,'div');
 const start=btn(box,editing?'Build menu & drinks for a meal':'Load available choices',()=>open());
 function namesForMenu(){
  const keys=mealKeys(d),names=[...keys.values()];
  if(editing&&[...keys.keys()].some(row=>!meta.planningMeals.includes(d.sessions.includes(row)?row.name:row.meal)))throw Error('Choose a Planning meal for each session and function.');
  if(!names.length||names.includes('')||new Set(names).size!==names.length||[...d.functions||[]].some(f=>!f.name?.trim()||!f.meal?.trim()))throw Error('Enter a distinct name for each meal and fill in every function name and meal first.');
  return keys
 }
 async function open(row,part='food'){
  const keys=namesForMenu();
  if(!activate){
   start.textContent='Loading menu…';
   try{await (loading??=load())}catch(e){loading=null;list.replaceChildren();start.textContent='Retry loading menu';throw e}
  }
  if(editing&&box.isConnected)activate(row?namesForMenu().get(row):null,part);
 }
 async function load(){
 const c=await api('catalogue');if(!box.isConnected)return;track('Catalogue');
 const meals=[...mealKeys(d).values()];
 namesForMenu();
 const changed=()=>{if(editing)dirty=true};
 if(!editing){
  const panel=fold(list,'Choose a package now · select items later');
  p(panel,'Changes go to the team for a revised proposal. If the package already suits you, sign below without choosing individual items.');
  for(const session of meals){
   const plan=d.menu?.plans?.find(x=>x.session===session);
   const options=[['','No package change'],...(plan?[['current','Keep package · decide items later']]:[]),...(c.bundles||[]).map(x=>[x.id,x.name+' · '+gbp(x.price)+' per guest'])];
   const choice=field(panel,session+' · Package',{},'id','select',options);
   choice.onchange=()=>{
    request.packageChoices=request.packageChoices.filter(x=>x.session!==session);
    if(choice.value)request.packageChoices.push({session,bundleId:choice.value==='current'?'':choice.value});
   }
  }
 }
 if(design.features?.comparison){
  const compare=fold(list,'Compare packages'),cards=el(compare,'div',null,'ribbon');
  compare.ontoggle=()=>{if(compare.open)track('Comparison')};
  for(const m of c.packages){const card=el(cards,'article');el(card,'h3',m.name);el(card,'small',m.type);p(card,m.included);for(const g of m.groups)p(card,g.name+' · '+(g.fixed?'Included':g.limit?'Up to '+g.limit:'Options')+'\n'+g.choices.map(o=>o.label).join(', '))}
 }
 queueMicrotask(()=>translate(list));
 const filter={session:meals[0],course:'Starter'},g=grid(list);
 let meal,configure,draw,food,library,tabBar,later,active='food';
 const tabs={};
 if(!editing){
 for(const session of meals){
  const current=d.menu?.plans?.find(p=>p.session===session)?.style;
  const input=field(g,session+' · Meal service preference',{},'style','select',[['',current?'Keep '+current:'As proposed'],...c.services.filter(m=>m.id!==current).map(m=>[m.id,m.label])]);
  input.onchange=()=>{request.services=request.services.filter(m=>m.session!==session);if(input.value)request.services.push({session,style:input.value})};
 }
 p(list,'Choose the full replacement for each course you want to change. Sales will review your request before updating the proposal.');
 p(list,'Tasting · rate up to 40 dishes and save favourites. Use Add for final choices. Send choices to Sales to share your feedback with the planner.');
 proposalCollection(list,c,d,meals,request,filter);
 if(c.beerMenu?.items?.length){
  const section=fold(list,'Beer Keg Menu · optional drinks add-on');
  p(section,'Add kegs alongside your other drinks packages. Prices exclude VAT. Sales will confirm availability, VAT and the final quote.');
  if(c.beerMenu.terms)p(section,c.beerMenu.terms);
  const grid=el(section,'div',null,'ribbon'),summary=el(section,'p');
  const updateBeer=()=>{const total=request.beerKegs.reduce((n,v)=>n+v.qty,0);
   const amount=request.beerKegs.reduce((n,v)=>n+(c.beerMenu.items.find(k=>k.name===v.name)?.salePence||0)*v.qty,0);
   summary.textContent=total+' kegs selected · '+gbp(amount)+' ex VAT'+(total>0&&total<3?' · Minimum 3 kegs':'');};
  for(const k of c.beerMenu.items){
   const card=el(grid,'article');el(card,'small','RAGASAAN · DRAUGHT BEER');el(card,'h3',k.name);
   p(card,gbp(k.salePence)+' / keg ex VAT');
   const v={qty:request.beerKegs.find(r=>r.name===k.name)?.qty||0};
   const qty=field(card,'Number of kegs',v,'qty','number');qty.min='0';qty.max='10000';qty.step='1';
   qty.addEventListener('input',()=>{
    request.beerKegs=request.beerKegs.filter(r=>r.name!==k.name);
    if(Number.isSafeInteger(v.qty)&&v.qty>0)request.beerKegs.push({name:k.name,qty:v.qty});
    updateBeer();
   });
  }
  updateBeer();
 }
 }else{
 meal=field(g,'Meal',filter,'session','select',meals);
 tabBar=el(list,'div',null,'mealActions');
 for(const [key,title] of [['food','Food menu'],['drinks','Drinks'],['library','Packages']])
  tabs[key]=btn(tabBar,title,()=>activate(null,key),'sub');
 later=field(list,'Package only · choose items later',{},'later','checkbox');
 later.onchange=()=>{
  const pickedItems=request.food.some(x=>x.session===filter.session)||request.drinks.some(x=>x.session===filter.session&&x.items.length);
  if(later.checked&&pickedItems&&!confirm('Remove individual dishes and drinks for this meal? The package, service and course limits will stay.')){later.checked=false;return}
  setLater(request,filter.session,later.checked);changed();match();activate(null,active)
 };
 food=el(list,'div');
 const setup=el(food,'div');
 const packageName=field(food,'Package name for this meal',{},'label');
 packageName.maxLength=80;
 packageName.oninput=()=>{
  const plan=d.menu.plans?.find(p=>p.session===filter.session);
  if(plan){plan.packageName=packageName.value;changed();match()}
 };
 const search=grid(food),course=field(search,'Course',filter,'course','select');
 configure=function(){
  const plan=d.menu.plans?.find(p=>p.session===filter.session);
  later.checked=!!plan?.itemsLater;later.disabled=!plan;
  packageName.value=plan?.packageName||'';packageName.disabled=!plan;
  packageName.placeholder=plan?'Optional · event only':'Select meal service first';
  configureMeal(setup,d,c,filter,course,editing,(plan,rebuild)=>{
   const previous=filter.course;
   if(plan){plan.packageName=packageName.value;if(later.checked)plan.itemsLater=true}
   const abandoned=request.food.filter(x=>x.session===filter.session&&!plan?.courses.some(v=>v.course===x.course));
   if(abandoned.length){
    if(!confirm('Remove '+abandoned.length+' dishes from courses no longer in this meal?')){configure();return}
    request.food=request.food.filter(x=>!abandoned.includes(x))
   }
   if(plan&&plan.courses.some(v=>v.limit&&request.food.filter(x=>x.session===filter.session&&x.course===v.course).length>v.limit)){
    configure();alertUser('Remove dishes before lowering the course limit.');return
   }
   d.menu.plans=(d.menu.plans||[]).filter(p=>p.session!==filter.session);
   if(plan)d.menu.plans.push(plan);
   if(rebuild)configure();
   else{
    const names=plan.courses.map(x=>x.course);
    course.replaceChildren(...names.map(x=>new Option(x,x)));
    course.value=filter.course=names.includes(previous)?previous:names[0]||'';
   }
   changed();match();draw();
  });
 }
 library=el(list,'div');
 bundleEditor(library,d,c,filter,b=>{
  if(extra&&b.price){
   const row=[...mealKeys(d)].find(([m,key])=>key===filter.session)[0];
   const first=d.sessions.includes(row),lines=first?d.lines:row.charges??=[],name=first?row.name:row.meal;
   if(!first&&!lines.length&&row.price)lines.push({title:'Existing function package',qty:1,basis:'Fixed',price:row.price});
   const l=lines.find(l=>l.charge==='Menu cost'&&l.meal===name&&!l.extra)||{};
   if(lines.includes(l)&&l.price!==b.price&&!confirm('Replace the current meal rate with '+gbp(b.price)+' per guest?')){activate(null,'food');changed();match();return}
   Object.assign(l,{title:b.name,cuisine:b.cuisine||l.cuisine||'',charge:'Menu cost',meal:name,category:'Food',price:b.price,basis:'Per guest',qty:row.pax});
   if(!lines.includes(l))lines.push(l);
   edit(d,true,{row,part:'food'});return
  }
  activate(null,'food');changed();match()
 });
 configure();meal.onchange=()=>activate(meal.value,active);
 btn(food,'Open Menu Builder',()=>{
  const plans=(d.menu.plans||[]).filter(p=>!p.itemsLater).flatMap(p=>p.courses.map(r=>{
   const same=x=>x.session===p.session&&x.course===r.course;
   return {...r,session:p.session,title:p.packageName||p.style,get:()=>request.food.filter(same),set:rows=>{
    request.food=request.food.filter(x=>!same(x)).concat(rows.map(({id,revision,recipeRevision,name,cuisine,declared,may,dietary,session,course})=>({id,revision,recipeRevision,name,cuisine,declared,may,dietary,session,course})));changed();match();draw()
   }}
  }));
  luxuryMenu({plans,dishes:c.dishes,meal:filter.session,course:filter.course,context:[d.venue,d.date,d.title].filter(Boolean).join(' · '),price:gbp(bookingTotal(d)),save:()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Save & preview')?.click()})
 },'primary');
 const query=field(search,'Search dish, cuisine or dietary type',filter,'q','search');
 const count=el(food,'small'),basket=el(food,'div'),results=el(food,'div',null,'scroll');
 draw=function(){
  for(const n of [search,count,basket,results])n.hidden=later.checked;
  if(later.checked)return;
  const found=c.dishes.filter(m=>[m.name,m.cuisine,m.category,m.subcategory,m.dietary].join(' ').toLowerCase().includes((filter.q||'').toLowerCase()));
  const rule=d.menu?.plans?.find(x=>x.session===filter.session)?.courses.find(x=>x.course===filter.course);
  const chosen=request.food.filter(x=>x.session===filter.session&&x.course===filter.course);
  const full=rule?.limit&&chosen.length>=rule.limit;
  count.textContent=!rule?'Choose a service and course to add dishes.':found.length+' dishes · '+filter.course+' · '+chosen.length+(rule?.limit?' of '+rule.limit:'')+' selected'+(full?' · Remove a dish to change your choice':'');
  results.replaceChildren();basket.replaceChildren();
  for(const [i,x] of request.food.entries())if(x.session===filter.session)btn(basket,x.session+' · '+x.course+' · '+x.name+' ×',()=>{changed();request.food.splice(i,1);match();draw()},'sub');
  let cursor=0;
  function more(){for(const m of found.slice(cursor,cursor+35)){
   const r=el(results,'div',null,'line'),a=el(r,'div');el(a,'strong',m.name);el(a,'small',[m.cuisine,m.category,m.dietary,m.declared?.join(', '),m.may?.length?'MC '+m.may.join(', '):''].filter(Boolean).join(' · '));
   const choose=btn(r,'Choose',()=>{changed();if(!request.food.some(x=>x.id===m.id&&x.session===filter.session&&x.course===filter.course))request.food.push({id:m.id,revision:m.revision,recipeRevision:m.recipeRevision,name:m.name,cuisine:m.cuisine,declared:m.declared,may:m.may,dietary:m.dietary,session:filter.session,course:filter.course});match();draw()},'sub');
   choose.disabled=!filter.session||!filter.course||!rule||!!full||chosen.some(x=>x.id===m.id);
  }cursor+=35;if(cursor<found.length)btn(results,'Show more',n=>{n.remove();more()})}more()
 }
 course.onchange=draw;query.addEventListener('input',draw);draw();
 }
 const drinks=el(list,'div',null,'raga-sales-drinks');
 const drinkTitle=el(drinks,'h3','Drinks packages');
 p(drinks,editing?'Choose a package for this meal. Choose items later in Event Sheet → Bar, the client portal or the PO.':'Choose the meal above before adding each package. Sales will confirm availability and price.');
 const picks=el(drinks,'div'),packages=el(drinks,'div');
 function picked(){
  picks.replaceChildren();
  for(const [i,x] of request.drinks.entries())if(!editing||x.session===filter.session)btn(picks,x.session+' · '+[x.name,...x.items].join(' · ')+' ×',()=>{
   changed();request.drinks.splice(i,1);picked();showPackages();match()
   if(editing&&extra){
    const charge=d.lines.find(l=>l.charge==='Drinks package'&&l.meal===x.session&&l.title===x.name&&!l.extra);
    if(charge&&confirm('Remove the matching charge for '+x.name+'?')){d.lines.splice(d.lines.indexOf(charge),1);edit(d,true,{row:d.sessions.find(m=>m.name===x.session),part:'drinks'})}
   }
  },'sub')
 }
 function showPackages(){
  packages.replaceChildren();
  packages.classList.add('raga-sales-package-grid');
  const shown=c.packages.filter(m=>!m.legacyOnly||request.drinks.some(x=>x.id===m.id&&x.session===filter.session));
  if(editing)drinkTitle.textContent=filter.session+' · Drinks packages';
  if(!shown.length)p(packages,'No published drinks packages are available.');
  for(const m of shown){
   const selected=()=>request.drinks.find(x=>x.id===m.id&&x.session===filter.session);
   const section=fold(packages,m.name);
   section.classList.add('raga-sales-package-tile');
   el(section.firstElementChild,'small',m.type==='soft'?'Soft drinks':'Alcohol');
   section.open=!!selected();
   p(section,[m.duration?m.duration/60+' hours':'',m.minGuests?'Minimum '+m.minGuests+' guests':'',packageTerms(m)].filter(Boolean).join(' · '));
   if(m.chargeNotes?.length){const notes=fold(section,'Additional applicable charges');for(const line of m.chargeNotes)p(notes,line);}
   const layout=el(section,'div',null,'raga-sales-grid'),chooser=el(layout,'div'),card=el(layout,'div');
   const controls=[];
   if(editing&&later.checked)p(section,'Package only · individual drinks will be selected during Planning.');
   for(const group of m.groups){
    if(editing&&!group.fixed)continue;
    const g=fold(chooser,[group.name,serviceLabel(group),group.limit?'Choose up to '+group.limit:''].filter(Boolean).join(' · '));
    if(group.fixed)p(g,group.choices.map(o=>o.label).join(' · '));
    else {
     const options=el(g,'div',null,'raga-sales-options');
     const inputs=group.choices.map(o=>[field(options,[o.label,serviceLabel(o)].filter(Boolean).join(' · '),{},'selected','checkbox'),o.label]);
     controls.push({group,inputs})
    }
   }
   function restore(){
    const prior=selected();
    for(const {inputs,group} of controls)for(const [node,label] of inputs)node.checked=!!prior?.groups?.find(g=>g.id===group.id)?.labels.includes(label);
   }
   function refreshCard(){
    const selections=Object.fromEntries(controls.map(({group,inputs})=>[group.id,inputs.filter(([n])=>n.checked).map(([,label])=>label)]));
    card.hidden=true;
   }
   restore();refreshCard();
   chooser.addEventListener('change',refreshCard);
   p(section,'Your Co-Ordinator can complete the drink choices later.');
   btn(section,'Choose package',()=>{
    const groups=[],items=[];
    for(const {inputs,group} of controls){
     const chosen=inputs.filter(([n])=>n.checked).map(([,v])=>v);
     if(group.limit&&chosen.length>group.limit)throw Error('Review '+group.name);
     if(chosen.length)groups.push({id:group.id,labels:chosen});
     items.push(...chosen.map(label=>group.name+' · '+label))
    }
    const same=x=>x.session===filter.session||(m.type==='alcohol'&&d.sessions.some(s=>s.name===x.session)&&d.sessions.some(s=>s.name===filter.session));
    const replaces=x=>same(x)&&(x.type||c.packages.find(p=>p.id===x.id)?.type)===m.type;
    const old=request.drinks.find(replaces);
    if(old&&old.session!==filter.session&&!confirm('Only one alcohol package is allowed per function. Move it from '+old.session+' to '+filter.session+'?'))return;
    changed();request.drinks=request.drinks.filter(x=>!replaces(x));request.drinks.push({id:m.id,type:m.type,name:m.name,session:filter.session,items,groups,revision:c.revision});
    picked();showPackages();match()
    if(editing&&extra&&m.price>0&&d.sessions.some(s=>s.name===filter.session)){
     const row=d.sessions.find(s=>s.name===filter.session);
     const prior=d.lines.find(l=>l.charge==='Drinks package'&&l.meal===filter.session&&!l.extra&&[old?.name,m.name].includes(l.title));
     if(prior&&prior.title===m.name)return;
     const amount=prompt(m.name+' · Catalogue £'+Number(m.price).toFixed(2)+' per guest. Enter the selling rate INCLUDING VAT, or cancel if already included.',prior?(prior.price/100).toFixed(2):'');
     if(amount!==null&&Number(amount)>0&&Number.isFinite(Number(amount))){
      const line={title:m.name,charge:'Drinks package',meal:row.name,category:'Drinks',price:Math.round(Number(amount)*100),basis:'Per guest',qty:row.drinksPax??row.pax};
      if(prior)Object.assign(prior,line);else d.lines.push(line);
      edit(d,true,{row,part:'drinks'})
     }
    }
   });
   if(controls.length)btn(section,'Clear item choices',()=>{for(const {inputs} of controls)for(const [n] of inputs)n.checked=false;refreshCard()},'sub')
  }
 }
 if(editing){
  activate=(name,part)=>{
   const names=[...namesForMenu().values()];
   if(name&&!names.includes(name))throw Error('Choose an existing meal.');
   meal.replaceChildren(...names.map(x=>new Option(x,x)));
   meal.value=filter.session=name||(names.includes(filter.session)?filter.session:names[0]);
   active=part;
   for(const key in tabs){tabs[key].className=key===part?'':'sub';tabs[key].setAttribute('aria-pressed',String(key===part))}
   food.hidden=part!=='food';drinks.hidden=part!=='drinks';library.hidden=part!=='library';
   configure();draw();picked();showPackages();
   if(box.closest('.step'))box.closest('.step').open=true;box.scrollIntoView({block:'start'});
   main.dispatchEvent(new Event('previewMeal'))
  };
  update=map=>{
   const names=[...mealKeys(d).values()];
   meal.replaceChildren(...names.map(x=>new Option(x,x)));
   meal.value=filter.session=map.get(filter.session)||names[0]||'';
   configure();draw();picked();showPackages()
  }
 }else{
  picked();showPackages();
  const selector=list.querySelector('#menu-builder select');
  selector?.addEventListener('change',showPackages);
  activate=()=>{}
 }
 if(editing&&extra&&c.beerKegs?.length){
  const kegPanel=panel(list,'Draught beer keg add-on');
  p(kegPanel,'Minimum purchase: 3 kegs in total. Menu prices exclude applicable VAT. Set up the product cost and SKU in Products first.');
  const available=c.beerKegs.filter(k=>k.status==='Ready');
  if(!available.length)p(kegPanel,'No linked beer keg products are ready yet.');
  else{
   const v={sku:available[0].sku,qty:3,vat:''},r=grid(kegPanel);
   field(r,'Beer keg · ex VAT',v,'sku','select',available.map(k=>[k.sku,k.name+' · '+gbp(k.salePence)]));
   const qty=field(r,'Number of kegs',v,'qty','number');qty.min='1';qty.step='1';
   field(r,'Applicable VAT',v,'vat','select',[['','Choose VAT'],['0','0%'],['500','5%'],['2000','20%']]);
   btn(kegPanel,'Add optional beer keg',()=>{
    const k=available.find(k=>k.sku===v.sku),vat=Number(v.vat);
    if(!k||v.vat===''||!Number.isSafeInteger(v.qty)||v.qty<1||v.qty>10000)throw Error('Choose a keg, quantity and VAT rate.');
    extra('Draught beer · '+k.name,'Drinks',Math.round(k.salePence*(10000+vat)/10000),null,{sku:k.sku,qty:v.qty,vat});
   },'sub');
  }
 }
 if(editing&&extra){
  const suggestions=panel(list,'Suggest an optional add-on');
  const opts=[['Live chaat station','Food'],['Dessert station · Buffet','Food'],['Late-night snacks','Food'],['Welcome mocktails','Drinks'],...c.packages.map(p=>[p.name,'Drinks'])];
  const values={option:'0',price:0},row=grid(suggestions);
  field(row,'Optional extra',values,'option','select',opts.map(([name],i)=>[String(i),name]));
  field(row,'Optional price £ incl. VAT',values,'price','money');
  btn(suggestions,'Offer as optional extra',()=>{
   if(!(values.price>0))throw Error('Enter the optional price');
   const [name,category]=opts[Number(values.option)];
   const kind=['Live Station','Dessert','Late Night Snack'][Number(values.option)];
   extra(filter.session+' · '+name,category,values.price,kind?{kind,session:filter.session}:null)
  },'sub')
 }
 start.remove()
 }
 if(!editing)root.openPart=async part=>{
  box.open=true;await open();
  const target=box.querySelector(part==='drinks'?'.raga-sales-drinks':'#menu-builder')||box;
  if(target.closest('.step'))target.closest('.step').open=true;target.scrollIntoView({block:'start'})
 };
 if(!editing)root.openMeal=async name=>{
  box.open=true;
  await open();
  const selector=box.querySelector('#menu-builder select');
  if(selector){selector.value=String([...mealKeys(d).values()].indexOf(name));selector.dispatchEvent(new Event('change',{bubbles:true}))}
  if(box.closest('.step'))box.closest('.step').open=true;box.scrollIntoView({block:'start'})
 };
 const sync=map=>update(map);sync.open=open;return sync
}
async function showPortal(key){
 await openCase(key);
 document.getElementById('salesPortal')?.scrollIntoView({block:'center'})
}
async function openCase(key,menu=false){
 id=key;const r=await api('open');rev=r.rev;
 if(menu==='edit'&&r.write&&!r.data.signature)return edit(structuredClone({...r.data,staffBudget:r.staffBudget,activeInvitation:r.expires}));
 if(menu&&r.write&&!r.data.signature)return edit(structuredClone({...r.data,staffBudget:r.staffBudget,activeInvitation:r.expires}),false,{part:'food'});
 renderCase(r,client);
 if(menu){
  const amend=document.querySelector('.reviewAmend');
  if(amend){amend.open=true;await amend.buildMeal('food',amend.focusRow(menu))}
  else document.querySelector('.reviewMenu')?.click()
 }
}
function renderCase(r,client,back){
 const preview=!!back;
 design=r.design;const d=r.data;clear();if(client||preview||draftFrame)main.dataset.look=d.theme||"Royal Ballroom";currentFilms=r.gallery||[];
 if(preview&&!draftFrame){
  navigation('Client portal preview',[[r.stage==='Unsaved draft'?'Back to editor':'Back to review',back],['Client portal preview',()=>{}]]);
  p(main,'Client preview · Signing, replies and payments are disabled here.').className='screen previewNote';
 }else if(!client){
  const previewCase=()=>renderCase({...r,receipts:r.receipts.map(({amount,method,stamp})=>({amount,method,stamp})),stripe:false},true,()=>renderCase(r,false));
  navigation('Review',[['Enquiries',home],['Review',()=>{}],['Edit proposal',r.write&&!d.signature&&(()=>edit(structuredClone({...d,staffBudget:r.staffBudget,activeInvitation:r.expires})))],['Client portal preview',previewCase],['Signed copy',d.signature&&showSignedCopy],['Settings',meta.admin&&settingsPage]]);
  const status=el(main,'div',null,'screen toolbar');
  el(status,'strong',d.signature?'Signed · Revision '+d.signature.revision+' locked':r.stage+' · Revision '+rev);
  btn(status,'Open Event Account',()=>location.assign('/api/event-accounts?key='+encodeURIComponent('s:'+id)));
  btn(status,'Sales actions',()=>document.getElementById('staffActions').scrollIntoView(),'sub');
  btn(status,'Refresh status',()=>openCase(id),'sub');if(r.write||r.canReview)btn(status,'Follow-up calendar',()=>followupPage(id,[...new Set([r.event,...(d.planningIds||[])].filter(Boolean))]),'sub')
 }
 const controls=el(main,'div',null,'screen toolbar');
 if(!client){
  resourceLinks(main,r);
  privateEstimate(main,{...d,staffBudget:r.staffBudget,activeInvitation:r.expires},false,r.supplements.reduce((n,v)=>n+v.amount,0))
 }
 
 btn(controls,'Print / save PDF',()=>print(),'sub');
 if(!client&&!preview&&!draftFrame&&r.stage==='Confirmed'&&r.canDeleteConfirmed){
  btn(controls,'Delete confirmed booking',async()=>{
   if(!confirm('Move this booking and any linked events still in Planning to the Recycle Bin? Missing Planning links will be recorded and existing records kept. Finance, signed documents and issued orders stay on file. Client links will be disabled. Sent orders are not cancelled.'))return;
   await api('deleteSale',{confirm:true});await home()
  },'sub')
 }
 if(!preview&&!draftFrame)btn(controls,'Food tasting',()=>client?openTasting(input=>api('tasting',{input})):inRaga?parent.postMessage({ragaSales:'Food tastings',key:'s:'+id},location.origin):window.open('/api/tastings?key='+encodeURIComponent('s:'+id),'_blank','noopener'),'sub');
 languages(controls,preview);
 const intro=design.features.gallery&&d.media.map(key=>r.gallery.find(m=>m.id===key)).find(m=>m?.course==='Company intro'&&['video','youtube'].includes(m.kind));
 if(intro)media(el(main,'div',null,'welcomeFilm'),intro.id,intro.description,intro,true);
 const hero=panel(main,'',client?'hero portal-hero':'hero');
 if(client)eventJourney(hero,r,d,preview);
 const gallery=d.media.map(id=>r.gallery.find(m=>m.id===id)).filter(Boolean);
 const cover=design.features.gallery&&(((d.layout||design.layout)?.cover==='Venue'&&gallery.find(m=>m.course==='Venue'&&m.venue===d.venue&&m.kind==='image'))||gallery.find(m=>m.course==='Cover photo')||gallery.find(m=>m.course==='Venue'&&m.venue===d.venue&&m.kind==='image'));
 if(cover)media(el(hero,'div',null,'cover'),cover.id,cover.description,cover);
 companyCard(hero,r.brand);
 el(hero,'small','EVENT PROPOSAL   ·   Event ref '+(r.bookingCode||id.slice(0,8).toUpperCase()||'DRAFT')+'   /   R'+rev);
 el(hero,'h1',d.title);p(hero,d.client+'   ·   '+date(d.date));el(hero,'h3',d.venue);el(hero,'small',r.stage+(r.event?' · Planning event created':''));
 
 dashboard(hero,d,r);
 const wine=panel(main,'Wine list','screen');wine.id='proposal-wine-list';
 btn(controls,'Wine list',()=>wine.scrollIntoView({block:'start'}),'sub');
 const wineData=r.wine||{};
 if(client){
  if(!wineData.released){
   p(wine,'Your event team can send the wine menu for you to view and choose.');
   if(wineData.requested)p(wine,'Your request has been sent to the event team.');
   else if(!preview&&!draftFrame)btn(wine,'Request wine menu',()=>act('wineAccess'),'sub');
  }else{
   p(wine,'Choose wines for your event. Your team will review availability and any charges.');
   const chosen=new Set((wineData.selection||[]).map(w=>w.id));
   renderWineCards(wine,wineData.items||[],{selected:[...chosen],onChange:preview?null:(id,checked)=>{if(checked)chosen.add(id);else chosen.delete(id)}});
   if(!preview&&!draftFrame)btn(wine,'Send wine choices to event team',()=>{
    if(!confirm('Send these wine choices for review?'))return;
    return act('wineSelect',{items:[...chosen]});
   });
  }
 }else{
  p(wine,wineData.released?'Wine menu shared with client.':wineData.requested?'Client has requested the wine menu.':'Wine menu has not been shared.');
  if(Array.isArray(d.wineSelection)){
   el(wine,'h3','Latest client choices');
   if(!wineData.selection?.length)p(wine,'No wines selected.');
   for(const w of wineData.selection||[])p(wine,w.name+' · '+w.sku);
   if(wineData.canSend&&wineData.released&&!draftFrame&&JSON.stringify(d.menu?.wines||[])!==JSON.stringify(wineData.selection||[]))
    btn(wine,'Approve for event sheet',()=>{if(confirm('Approve these wines for the event? Published or separately edited sheets require Operations review.'))return act('wineApprove')},'sub');
  }
  if(wineData.canSend&&!draftFrame){
   if(!wineData.released)btn(wine,'Send wine menu to client',()=>{
    if(!wineData.requested&&!confirm('Confirm the client requested the wine list.'))return;
    return act('wineRelease',{confirmRequest:true});
   });
   else btn(wine,'Withdraw wine menu',()=>{
    if(confirm('Remove the wine menu and current choices from the client portal?'))return act('wineWithdraw');
   },'sub');
  }
 }
 if(d.welcome)media(hero,d.welcome,'Personal welcome');
 if(d.intro){
  const story=el(main,'section',null,'story'),copy=el(story,'div');
  story.classList.remove('story');el(copy,'small','OUR STORY');el(copy,'h2','About Ragasaan');p(copy,d.intro);

 }
 for(const atVenue of [...new Set(gallery.map(m=>m.venue).filter(Boolean)),'']){
  const group=gallery.filter(m=>m!==cover&&m!==intro&&(m.venue||'')===atVenue);
  if(!design.features.gallery||!group.length)continue;
  const area=panel(main,atVenue?'Inside '+atVenue:'Service, food & inspiration','proposalPhotos'),strip=el(area,'div',null,'ribbon');
  strip.onclick=()=>track('Gallery');
  for(const m of group)media(strip,m.id,m.description,m);
  for(const dir of [-1,1])btn(area,dir<0?'← Previous':'Next →',()=>strip.scrollBy({left:dir*(strip.firstChild.offsetWidth+12),behavior:'smooth'}),'sub')
 }
 const info=grid(main),venue=panel(info,'Venue & contact'),sales=panel(info,'Your sales executive');
 p(venue,[d.venue,d.hall,d.address,d.venueContact].filter(Boolean).join('\n'));p(sales,[d.profile?.display_name,d.profile?.email,d.profile?.phone].filter(Boolean).join('\n')||'Sales profile required before sharing');
 const line=(r,a,b)=>{const n=el(r,'div',null,'line');el(n,'span',a);el(n,'strong',b)};
 const itinerary=d.functions?.length?panel(main,'Booking schedule'):null;if(itinerary)functionSummary(itinerary,d,r.bookingCode);
 const schedule=panel(main,d.functions?.length?d.firstFunction+' · Meals':'Your event');for(const m of d.sessions)line(schedule,[m.time,m.name,m.hall].filter(Boolean).join(' · '),m.pax+' guests');
 const request={packageChoices:[],ratings:[],choices:[],food:[],drinks:[],beerKegs:[],staff:[],services:[],arrangements:[],text:''};let total=bookingTotal(d);
 const agreedMenu=el(main,'div');menuSummary(agreedMenu,d);if(agreedMenu.childNodes.length)agreedMenu.id='agreed-menu';
 const arrangements=d.facilitySummary?hospitality(main,d,client&&(!r.account||r.account.status==='Open'&&!r.account.cancelled)?request:null):null;
 if(d.venue&&d.lines.some(l=>!l.extra)){
  const card=el(main,'div',null,'proposalPrice');
  el(card,'small',draftFrame||r.stage==='Unsaved draft'?'PACKAGE PREVIEW':'YOUR EVENT PACKAGE');
  el(card,'h3',d.venue);
  el(card,'h2',gbp(bookingTotal(d)));
  el(card,'small','Including VAT  ·  '+Math.max(0,...d.sessions.map(m=>m.pax))+' guests');
  if(d.packageSummary){
   el(card,'small','Venue package · Net '+gbp(d.packageSummary.net)+' · VAT '+gbp(d.packageSummary.vat));
   for(const a of d.packageSummary.items)el(card,'span','✓ '+a.name+' · '+(a.included?'Included':a.qty+' '+a.unit)+(a.info?' · '+a.info:''))
  }
  if(d.approvedSavings&&!draftFrame)el(card,'b','Approved saving · '+gbp(d.approvedSavings));
  const inclusions=el(card,'div');
  for(const l of d.lines.filter(l=>!l.extra))el(inclusions,'span','✓ '+l.title);
  for(const f of d.functions||[])el(inclusions,'span','✓ '+f.name);
 }
 if(!client&&!preview&&!draftFrame&&r.barService?.length){
  const section=el(main,'section',null,'screen');
  el(section,'h3','Bar & Drinks Service');
  el(section,'p','Internal selection only. A Co-Ordinator reviews and approves charges in the Event Sheet.');
  for(const event of r.barService){
   const inner=el(section,'div');el(inner,'strong',event.eventNo);
   if(event.locked){el(inner,'p','Saved quotation or approved service. Co-Ordinator review required to change.');continue;}
   const model={mode:event.mode};
   const choices=[['','Choose cocktail service'],['none','No cocktails'],...(event.hasReception?[['reception','Reception only']]:[]),...(event.hasDinner?[['dinner','Dinner service (3 hours)']]:[])];
   field(inner,'Cocktail service',model,'mode','select',choices);
   btn(inner,'Save Bar selection',async()=>{if(!model.mode)throw Error('Choose cocktail service');await api('barServiceMode',{eventId:event.eventId,planningRevision:event.revision,mode:model.mode});await openCase(id);},'sub');
  }
 }
 if(!draftFrame&&r.drinksLogistics?.length){
  const logistics=panel(main,'Linked drinks staffing & logistics');
  for(const q of r.drinksLogistics){
   el(logistics,'h3',q.eventNo);
   for(const l of q.lines)el(logistics,'p',l.label+' · '+l.scope+' · '+l.quantity+' × '+gbp(l.ratePence)+' incl. VAT · '+gbp(l.grossPence));
   el(logistics,'strong','Linked charge incl. VAT · '+gbp(q.grossPence)+' (VAT '+gbp(q.vatPence)+')');
   el(logistics,'p',q.note);
  }
  el(logistics,'small','Approved drinks add-on recorded in Finance. This separate charge does not alter the original proposal total.');
 }
 const price=costSummary(main,d,true,(client||preview||draftFrame)?d.breakdown||'Detailed':'Detailed');
 const content=el(main,'div');
 for(const [i,l] of d.lines.entries()){
  if(!l.extra&&!l.media&&!l.style&&!l.cuisine)continue;
  const item=el(content,'article');el(item,'small',[l.category,l.cuisine,l.style].filter(Boolean).join(' · '));el(item,'h2',l.title);
  if(l.media)media(item,l.media,l.title);
  if(l.extra&&!l.menuSetup?.confirmed){el(item,'strong','Optional · '+gbp(l.qty*l.price));if(client){const n=field(item,'Request this add-on',{},'check','checkbox');n.onchange=()=>{request.choices=n.checked?[...request.choices,i]:request.choices.filter(v=>v!==i);refreshExtras()}}}
 }
 const extras=el(content,'div',null,'screen');
 function refreshExtras(){
  extras.replaceChildren();
  if(!request.choices.length)return;
  const box=panel(extras,'Requested extras');
  let added=0;
  for(const i of request.choices){
   const l=d.lines[i],amount=l.qty*l.price;
   line(box,l.title+' × '+l.qty,gbp(amount));added+=amount;
  }
  line(box,'Optional extras',gbp(added));
  line(box,'Estimated total with extras',gbp(total+added));
  p(box,'Subject to Sales review. Menu requests are priced separately. Your payment schedule stays unchanged.');
 }
 for(const v of r.supplements){total+=v.amount;line(price,(v.amount<0?'Adjustment · ':'Accepted add-on · ')+v.name,gbp(v.amount))}
 if(r.supplements.length)line(price,'Revised total including VAT',gbp(total));
 const payments=panel(main,'Payment schedule');howToPay(payments,d,r.paid,total,!preview&&client&&(!r.account||r.account.status==='Open'&&!r.account.cancelled));
 if(r.account){
  btn(controls,'My Account',()=>payments.scrollIntoView(),'sub');
  el(payments,'h3','My Account · '+r.account.status+(r.account.cancelled?' · Cancelled':''));
  line(payments,'Original proposal',gbp(bookingTotal(d)));
  line(payments,'Revised total',gbp(total));line(payments,'Received after refunds',gbp(r.paid));
  for(const x of r.account.invoices)btn(payments,'Invoice '+x.ref,()=>documentPage('Invoice '+x.ref,a=>{companyCard(a,r.brand);p(a,'Event ref '+(r.bookingCode||id.slice(0,8).toUpperCase()));p(a,d.title+' · '+d.client);p(a,date(x.date)+' · '+gbp(x.gross));p(a,'Account summary · not a VAT invoice')}),'sub');
  for(const x of r.account.extras.filter(v=>v.status!=='Accepted')){
   const box=el(payments,'article');line(box,x.label+' · '+x.status,gbp(x.gross));
   if(x.status==='Offered'&&client&&!preview&&r.account.status==='Open'&&!r.account.cancelled){
    const answer={accountRev:r.account.rev,extra:x.id};
    field(box,'Full name for this extra',answer,'name');field(box,'Email on proposal for this extra',answer,'email','email');
    for(const status of ['Accepted','Declined'])btn(box,status==='Accepted'?'Accept extra':'Decline extra',()=>{
     if(confirm((status==='Accepted'?'Accept ':'Decline ')+x.label+' · '+gbp(x.gross)+'?'))return act('accountDecision',{...answer,status})
    })
   }
  }
 }
 for(const v of [...d.schedule,...r.supplements])line(payments,v.name+' · '+date(v.due),gbp(v.amount));
 for(const v of r.receipts)line(payments,v.method+' · '+date(v.stamp)+' '+(v.reference||''),gbp(v.amount));
 line(payments,total<r.paid?'Credit balance':'Outstanding',gbp(Math.abs(total-r.paid)));
 p(payments,d.payment);documents(controls,d,r,total);

 if(d.guestCounts){
  el(schedule,'h3','Latest guest numbers sent to Sales');
  for(const v of d.guestCounts)line(schedule,v.name,v.pax+' guests');
  p(schedule,'For review only. The event quantities above remain unchanged.');
 }
 if(d.guests)p(schedule,'Guest count submitted for review · '+d.guests);
 const terms=panel(main,'Terms & cancellation');for(const line of (d.terms||'Terms not entered').split('\n'))if(line.trim())p(terms,line);privacy(terms,d);
 price.before(terms);
 experience(d,r,hero,{Schedule:[info,itinerary,schedule],Gallery:[...main.querySelectorAll('.proposalPhotos')],Menu:[agreedMenu],Services:[arrangements]},controls);
 eventAgenda(hero,d,r,client,preview,act);
 if(!client&&r.canReview&&d.signature&&!(d.requests||[]).some(v=>v.change&&['reviewed','offered'].includes(v.quote.status)))reviewUpdate(main,d,r,act);
 if(d.signature){el(terms,'h3','Accepted by '+d.signature.name);p(terms,d.signature.agreement);p(terms,'Revision '+d.signature.revision+' · '+new Date(d.signature.at).toLocaleString('en-GB',{timeZone:'Europe/London'})+' UK');el(terms,'small','Recorded by typed signature')}
 if(d.requests?.length){const a=panel(main,'Requests for Sales review');for(const [index,v] of d.requests.entries()){
  const card=el(a,"article");
  el(card,'strong',date(v.at)+(v.kind==='guests'?' · Guest numbers':v.afterSignature?' · Post-contract add-on':' · Requested changes'));p(card,[v.text,...v.choices,...(v.selections||[]).map(s=>[s.session,s.course,s.name,...(s.items||[])].filter(Boolean).join(' · '))].filter(Boolean).join('\n'));
  if(v.ratings?.length&&!client){
   const ratings=fold(card,'Tasting feedback · '+v.ratings.length+' dishes');
   for(const dish of v.ratings)line(ratings,dish.name,(dish.favourite?'♥ ':'')+(dish.score?'★'.repeat(dish.score):'Unrated'));
  }
  if(v.reply){
   el(card,'strong','Sales reply · '+date(v.reply.at));p(card,v.reply.message);
  }else{
   el(card,'small','Awaiting Sales reply');
   if(!client&&r.write){
    const form=el(card,'div',null,'screen'),answer={index};
    field(form,'Reply visible to the client',answer,'message','area').maxLength=2000;
    btn(form,'Save reply',()=>{
     if(!answer.message?.trim())throw Error('Enter a reply for the client');
     if(confirm('Show this reply in the proposal? This leaves the price and contract unchanged.'))return act('reply',answer)
    })
   }
  }
  if(v.quote){
   const q=v.quote;
   if(v.change){
    card.id='change-'+q.revision;
    el(card,'h3','Amendment R'+q.revision+' · '+q.status);
    for(const m of v.change.rows)line(card,m.name,m.pax+' guests');
    for(const x of v.change.setups||[])line(card,x.session+' · '+x.kind,[x.style|| (x.kind==='Dessert'?'Buffet':'Live Station'),x.pax&&x.pax+' guests',x.limit+' dishes per course'].filter(Boolean).join(' · '));
    menuSummary(card,v.change);
    if(q.directorAt)p(card,(q.status==='returned'?'Returned':'Director approved')+' · '+date(q.directorAt));
    if(!client&&meta.director&&q.status==='reviewed')for(const accept of [true,false])btn(card,accept?'Approve for client release':'Return to planner',()=>act('approveChange',{index,accept}));
   }
   if(!v.change)el(card,'h3','Add-on · '+q.status);
   p(card,q.description);
   line(card,'Including VAT · due '+date(q.due),gbp(q.amount));
   if(q.decidedAt)p(card,q.by+' · '+date(q.decidedAt));
   if(client&&q.status==='offered'){
    const form=el(card,'div',null,'screen'),answer={index,quoteRevision:q.revision};
    line(form,'Total if accepted',gbp(total+q.amount));
    field(form,'Full name',answer,'name');field(form,'Proposal email',answer,'email','email');
    for(const accept of [true,false]){
     const label=v.change?(accept?'Accept final amendment · '+gbp(q.amount):'Decline amendment'):accept?'Accept add-on for '+gbp(q.amount):'Decline add-on';
     btn(form,label,()=>{
      if(request.food.length||request.drinks.length||request.choices.length||request.staff.length||request.services.length||request.arrangements.length||request.ratings.length||request.beerKegs.length||request.packageChoices.length||request.text)throw Error('Send or clear your other choices first.');
      if(confirm(label+'?'))return act('decide',{...answer,accept})
     },accept?'':'sub')
    }
   }
  }else if(v.afterSignature&&!client&&r.write&&!r.account){
   const form=fold(card,'Quote this add-on'),offer={index};
   field(form,'What is included',offer,'description','area');
   field(form,'Total including VAT (£)',offer,'amount','money');
   field(form,'Payment due',offer,'due','date');
   btn(form,'Offer add-on',()=>{if(confirm('Offer this add-on for '+gbp(offer.amount)+'?'))return act('quote',offer)})
  }
 }}
 let guestEdits=false;
 const guestCounts=[],inputs=[];
 async function act(action,data={}){
  if(preview)throw Error('Preview only. Open the private invitation to respond.');
  if(client){
   const pendingChoices=request.food.length||request.drinks.length||request.choices.length||request.staff.length||request.services.length||request.arrangements.length||request.ratings.length||request.beerKegs.length||request.packageChoices.length||request.text;
   if(data.negotiation&&(pendingChoices||request.text.trim()||request.beerKegs.length||request.packageChoices.length||request.ratings.length)){
    if(!confirm('Include your pending choices and comments with this pricing request?'))return;
    data={...request,negotiation:data.negotiation,text:[request.text,data.text].filter(Boolean).join('\n')}
   }
   if((action==='guests'&&pendingChoices)||(action==='request'&&guestEdits)){
    if(!inputs.every(x=>x.input.checkValidity()))throw Error('Check the numbers in Guest numbers before sending.');
    if(!confirm(data.negotiation?'Send your guest numbers and price request together for Sales review?':'Send guest numbers and your menu or add-on choices together for Sales review?'))return;
    action='request';data={...(data.negotiation?data:request),guestCounts};
   }else if(action!=='request'&&action!=='guests'&&(guestEdits||pendingChoices)){
    throw Error('Send or clear your pending choices and guest numbers first.');
   }
  }
  const result=await api(action,data);if(client)try{sessionStorage.removeItem('choices:'+id+':'+rev)}catch{}
  if(result.url){
   if(!client||action!=='pay'||new URL(result.url).origin!=='https://checkout.stripe.com')throw Error('Checkout unavailable');
   try{sessionStorage.setItem(returnKey,JSON.stringify({id,token,until:Date.now()+30*60000}))}catch{}
   location.assign(result.url);return
  }
  await openCase(id);if(result.delivery&&result.delivery!=='Disabled')alertUser('Release email · '+result.delivery);if(result.message)alertUser(result.message);return result
 }
 if(client&&d.signature&&!preview){
  const final=panel(main,'Final documents','screen');
  btn(final,'Print signed agreement / save PDF',showSignedCopy);
  btn(final,'Print event summary',()=>print(),'sub');
 }
 if(client&&r.stage==='Revision in progress'){p(main,'Sales is reviewing your changes. This is your last issued proposal, available to read only.');return}
 if(client&&r.account&&(r.account.cancelled||r.account.status!=='Open')){p(main,'Account '+(r.account.cancelled?'cancelled':r.account.status.toLowerCase())+' · read only');return}
 if(client){
  if(!d.signature){
   const discussion=panel(main,'Discuss your proposal','screen');
   const priceCard=main.querySelector('.proposalPrice');
   if(priceCard)priceCard.after(discussion);
   p(discussion,'Ask a question or suggest a budget. Your price stays unchanged until a revised proposal is issued.');
   const offer={kind:'Negotiate price',item:'',offer:0},message={text:''};
   const layout=grid(discussion);
   field(layout,'Request',offer,'kind','select',['Negotiate price','Question','Change inclusions','Request upgrade']);
   field(layout,'Regarding',offer,'item','select',[['','Whole proposal'],...new Set([...d.lines.map(l=>l.title),...(d.packageSummary?.items||[]).map(a=>a.name)])]);
   field(layout,'Suggested total including VAT (£) · optional',offer,'offer','money');
   field(discussion,'Comment for Sales',message,'text','area');
   if(!preview)btn(discussion,'Send request to Sales',()=>{if(!offer.offer&&!message.text.trim())throw Error('Enter a comment or proposed price.');return act('request',{negotiation:offer,text:message.text,choices:[],food:[],drinks:[],staff:[],services:[],ratings:[],packageChoices:[],arrangements:[]})})
  }
  const guests=fold(main,'Guest numbers');
  p(guests,'Confirm attendance for each meal. Guests attending more than one meal should appear in each count. Sales will review any changes before updating your booking.');
  const fields=grid(guests);
  for(const [i,m] of [...d.sessions,...mealRows(d).slice(d.sessions.length)].entries()){
   const v={name:m.name,pax:d.guestCounts?.[i]?.pax??(d.sessions.length===1?d.guests:null)??m.pax};
   const box=el(fields,'div'),input=field(box,[m.name,m.time,m.hall].filter(Boolean).join(' · '),v,'pax','number');
   input.min=1;input.max=100000;input.required=true;
   const diff=el(box,'small'),initial=v.pax;
   function update(){
    const delta=v.pax-m.pax;
    diff.textContent=input.validity.valid?'Proposal '+m.pax+' · '+(delta?(delta>0?'+':'')+delta+' guests':'No change'):'Enter a whole number from 1 to 100,000';
    guestEdits=inputs.some(x=>x.changed());
   }
   guestCounts.push(v);
   inputs.push({input,changed:()=>v.pax!==initial,reset:()=>{input.value=v.pax=initial;update()}});
   input.addEventListener('input',update);update();
  }
  btn(guests,'Confirm guest numbers',()=>{
   if(inputs.every(x=>x.input.reportValidity()))return act('guests',{guestCounts});
  });
  btn(guests,'Reset counts',()=>inputs.forEach(x=>x.reset()),'sub');
  if(design.features.social)queueMicrotask(()=>footer(main,design));
  const req=panel(main,d.signature?'Add to your booking':'Menu & package choices','screen');
  req.id='menu-choices';(arrangements||terms).before(req);
  if(r.released?.includes(0)&&!d.signature)guests.remove();
  if(r.released?.length&&!d.signature)p(req,'Use Event planning for released menus and guest updates. Send extra requests to Sales here.');
  else{p(req,'Selections are sent to Sales for review. They do not change the signed price.');choices(req,d,request)}
  const submit=panel(main,'Review your requests','screen');submit.id='proposal-request';
  const topic=field(submit,'Comment on',{},'section','select',['General','Menu','Drinks','Staff','Venue & transport','Costs','Terms']);
  topic.onchange=()=>request.section=topic.value;
  field(submit,'Changes, dietary requirements or special requests',request,'text','area');
  if(!preview)resumeChoices(submit,request,d,guestCounts,inputs,total);
  btn(submit,'Send choices to Sales',()=>act('request',request));

  if(!d.signature&&r.stage!=='Changes requested'){
   const sign=panel(main,'Sign this proposal','screen'),s={later:[]};
   for(const plan of d.menu?.plans||[]){
    if(d.menu.food.some(x=>x.session===plan.session)||d.menu.drinks.some(x=>x.session===plan.session&&x.items.length))continue;
    if(plan.itemsLater){p(sign,plan.session+' · Package only. Choose the items later in Event Sheet planning.');continue}
    const opt=field(sign,plan.session+' · Confirm package only and choose items later',{},'later','checkbox');
    opt.onchange=()=>s.later=opt.checked?[...s.later,plan.session]:s.later.filter(x=>x!==plan.session)
   }
   field(sign,'Full name as signature',s,'name');field(sign,'Email on proposal',s,'email','email');
   field(sign,'I accept this proposal, payment schedule and terms.',s,'accept','checkbox');
   btn(sign,'Sign revision '+rev,()=>{if(request.choices.length||request.food.length||request.drinks.length||request.staff.length||request.services.length||request.arrangements.length||request.ratings.length||request.beerKegs.length||request.packageChoices.length||request.text)throw Error('Submit your changes for review before signing.');if(confirm('Sign this exact proposal?'))return act('sign',s)})
  }
  if(d.signature&&r.paid<total){if(r.stripe)btn(payments,'Stripe test checkout · next instalment',()=>act('pay'));else if(!liveProposal)p(payments,'Card checkout is not configured.');if(r.stripe)btn(payments,'Check payment status',()=>act('check'),'sub')}
 }else{
  const area=panel(main,'Sales workspace','screen');area.id='staffActions';p(area,d.notes);
  if(d.lead){
   const details=fold(area,'Private enquiry details');
   for(const [k,v] of Object.entries(d.lead))if(v!==''&&v!=null)line(details,k.replace(/[A-Z]/g,m=>' '+m.toLowerCase()),k==='budget'?gbp(v):String(v))
  }
  if(r.stage==='Signed'){
   const due=d.schedule[0].amount;
   p(area,d.approval?'Director approved · '+d.approval.reason:r.paid>=due?'Approved · deposit received':'Awaiting approval · '+gbp(due-r.paid)+' remaining on deposit');
   if(meta.director&&!d.approval&&r.paid<due){
    const v={};field(area,'Director approval reason',v,'reason');
    btn(area,'Approve without full deposit',()=>{if(confirm('Approve this signed event without the full deposit? The balance will remain due.'))return act('approve',v)})
   }
  }
  if(r.expires&&Date.parse(r.expires)<Date.now())p(area,'Link expired · Reminders stopped. Create a fresh invitation to resume.');
  if(r.expires&&(d.functions?.at(-1)?.date||d.date)>r.expires.slice(0,10))p(area,'This link expires before the final function. Check access before sending reminders.');
  if(r.delivery.some(v=>v.state==='Sender unavailable'))p(area,'Release email unavailable. Check the connected Gmail sender and delivery history.');
  if(r.delivery.some(v=>v.state==='Failed'))p(area,'Email delivery failed. Check reminder history.');
  const portal=panel(main,'Client portal','screen salesPortal');portal.id='salesPortal';
  el(portal,'strong',r.expires?(Date.parse(r.expires)>Date.now()?'Active until ':'Expired ')+date(r.expires):'No active invitation');
  if(!r.write)p(portal,'Only the assigned Sales owner or Admin can issue a link.');
  if(r.stage==='Confirmed'&&r.event){
   const ids=d.planningIds?.length?d.planningIds:[r.event];
   for(const [i,key] of ids.entries()){
    const name=i?d.functions[i-1].name:d.firstFunction||d.title;
    p(portal,name+' · '+(r.released?.includes(i)?'Event Sheet released':'Event Sheet pending release'));
    if(r.write||r.canReview)btn(portal,'Event workflow · '+name,()=>window.top.location.assign('/?workspace=overview&planningEvent='+encodeURIComponent(key)),'sub');
    if(r.write||r.canReview)btn(portal,'Release Event Sheet · '+name,()=>window.top.location.assign('/?workspace=event-sheet&section=client-portal&planningEvent='+encodeURIComponent(key)),'sub')
   }
   p(portal,'The same invitation opens released sections. Event Sheet permissions apply.')
  }else p(portal,'After confirmation, the same invitation opens released Event Sheet sections.');
  if(r.expires)p(area,'Invitation expires '+date(r.expires));
  const log=fold(area,'Engagement & reminder history');
  for(const v of [...r.activity,...r.delivery].sort((a,b)=>b.stamp.localeCompare(a.stamp)))line(log,v.kind||v.campaign+' · '+v.state,new Date(v.stamp).toLocaleString('en-GB',{timeZone:'Europe/London'}));
  if(r.write){
   const rules=reminderControls(area,d);
   btn(rules,'Save reminder overrides',()=>act('reminders',{pause:d.pause,muted:d.muted,deadlines:d.deadlines}));
   
   if(!d.profile?.display_name)p(portal,'Sharing unavailable. Link the owner’s Sales profile in Ragasaan Team, then edit and save this draft.');
   else if(meta.pipeline&&!d.signature&&r.proposalReviewState!=='Approved'){
    p(portal,'Proposal approval · '+r.proposalReviewState);
    if(r.proposalReviewState!=='Requested'&&['Draft','Enquiry'].includes(r.stage))btn(portal,'Request approval',async()=>{await api('journal',{kind:'Requested'});await openCase(id)});
    if(inRaga)btn(portal,'Open review queue',()=>backToSales('Proposals'))
   }
   else btn(portal,'Create private link',async()=>{
    if(!d.signature&&proposalRequirements(d,true).length){
     edit(structuredClone({...d,staffBudget:r.staffBudget,activeInvitation:r.expires}),false,null,true);return
    }
    if(!confirm(r.expires?'Replace this invitation? The previous link will stop working. Re-release linked Event Sheets for the new invitation.':'Create one private invitation? If email is configured the client will receive the link and code together. Check the recipient first.'))return;
    const v=await act('share');
    const block=panel(document.getElementById('salesPortal'),'Private invitation','screen');
    p(block,'Email · '+v.delivery+'. '+(v.message?'One private link and PIN for this booking. Verify the recipient before sharing.':'Send the code separately.')+' Expires '+date(v.expires)+'.');
    if(v.message){
     const text=field(block,'Client invitation · email and WhatsApp',v,'message','area');text.readOnly=true;text.rows=7;
     for(const channel of ['email','WhatsApp'])btn(block,'Copy '+channel+' invitation',async b=>{
      try{await navigator.clipboard.writeText(v.message);b.textContent='Copied for '+channel}catch{text.select();alertUser('Copy the selected message')}
     },'sub')
    }
    for(const k of ['link','code']){
     const input=field(block,k,v,k);input.readOnly=true;
     btn(block,'Copy '+k,async b=>{
      try{await navigator.clipboard.writeText(input.value);b.textContent='Copied '+k}
      catch{input.select();alertUser('Use the copy command for the selected '+k)}
     },'sub')
    }
    block.scrollIntoView({block:'center'})
   });
   const lastDay=d.functions?.at(-1)?.date||d.date;
   if(r.stage==='Confirmed'&&r.expires&&Date.parse(r.expires)>Date.now()&&r.expires.slice(0,10)<lastDay)
    btn(portal,'Keep portal through final function',()=>{if(confirm('Keep the current invitation and code active through '+date(lastDay)+'? Event Sheet release deadlines stay unchanged.'))return act('extendPortal')},'sub');
   btn(portal,'Revoke link',()=>{if(confirm('Close client access?'))return act('revoke')},'sub');
   if(r.stage==='Signed'&&meta.canCreate&&(d.approval||r.paid>=d.schedule[0].amount))btn(area,'Confirm & move to Planning',()=>{if(confirm('Create a Planning event from the signed details? Payments remain separate.'))return act('confirm')});
  }
  if(!r.account&&meta.finance&&d.signature){const v={};field(area,'Bank reference',v,'reference');field(area,'Verified transfer £',v,'amount','money');btn(area,'Record verified bank transfer',()=>{if(confirm('Verified against the bank statement?'))return act('bank',v)});if(r.stripe)btn(area,'Check Stripe',()=>act('check'),'sub')}
  for(const a of r.history)line(area,'R'+a.rev+' · '+a.action,new Date(a.stamp).toLocaleString('en-GB'))
 }
 if(!client)reviewLayout(r);
 if(preview)for(const button of main.querySelectorAll('button')){
  if(/^(Sign revision |Send choices to Sales|Confirm guest numbers|Accept add-on|Decline add-on|Accept final amendment|Decline amendment)/.test(button.textContent))button.disabled=true
 }
}
async function start(){
 if(client){
  const box=panel(main,'Your private event portal','portalEntry');
  if(!token){p(box,'Please open the private invitation link from Sales.');return}
  if(checkoutReturn)p(box,checkoutReturn==='cancel'?'Checkout cancelled. Enter your code to return to your proposal.':'Enter your code to verify the payment with Stripe.');
  const v={},input=field(box,'Separate access code',v,'code','password');
  if(token.startsWith('p5-')){
   input.inputMode='numeric';input.maxLength=5;input.autocomplete='one-time-code';
   p(box,'Enter the five-digit code in your invitation. Keep this link for your Event Sheet, menu, tasting and payments.')
  }
  const consent=field(box,'Play YouTube intro muted on opening, if available',{},'auto','checkbox');
  consent.onchange=()=>{autoIntro=consent.checked};
  const b=btn(box,'View proposal',async()=>{
   code=(v.code||'').replace(/\s/g,'');
   await openCase(id);
   if(checkoutReturn==='success'){
    checkoutReturn='';
    const result=await api('check');
    await openCase(id);
    if(result.message)alertUser(result.message)
   }
  });
  input.onkeydown=e=>{if(e.key==='Enter')b.click()};
 }else{const me=await (await fetch('/api/auth/me')).json();csrf=me.csrf;await home()}
}
if(draftFrame)window.showDraft=(snapshot,read,revision)=>{
 draftRead=read;rev=revision;renderCase(structuredClone(snapshot),true,()=>{});
};else start().catch(alertUser);
`;

