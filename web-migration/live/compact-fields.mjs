// Shared by the app shell, Planning shadow root and standalone forms.
// Only reflow simple field groups. Keep tables, calendars and mixed-content grids intact.
export const compactFields=String.raw`
@media screen {
 @layer ragaFields {
  :is(#workspace,#planning-shell,dialog,main,.field-grid,.po-form,.tools,.panel) :is(input:not([type]),input:is([type=text],[type=email],[type=tel],[type=search],[type=url],[type=number],[type=date],[type=time],[type=datetime-local],[type=month]),select:not([multiple],[size])):not([hidden],#takeaway-page *,[role=switch],.luxMenu *,[contenteditable] *){
   box-sizing:border-box!important; min-width:0!important; max-width:100%!important;
   height:32px!important;min-height:0!important; padding-block:3px!important;
   font-size:13px!important;line-height:normal!important;
  }
  :is(#workspace,#planning-shell,dialog,main,.field-grid,.po-form,.tools,.panel) :is(input[type=number],input[type=date],input[type=time],input[type=month],input[type=datetime-local],input[inputmode=decimal],input[inputmode=numeric]):not(#takeaway-page *,[hidden],.luxMenu *){
   max-width:min(100%,var(--raga-width,100px))!important;
   padding-inline:5px!important;font-variant-numeric:tabular-nums;
  }
  :is(#workspace,#planning-shell,dialog,main,.field-grid,.po-form,.tools,.panel) input:is([type=number],[type=date],[type=time],[type=month],[type=datetime-local],[inputmode=decimal],[inputmode=numeric]):not(#takeaway-page *,td *,[hidden],.luxMenu *){
   width:min(100%,var(--raga-width,100px))!important;
  }
  :where(label,td,div,form)>:is(input[type=number],input[inputmode=numeric]){--raga-width:96px}
  input:is([name*=pax i],[name*=qty i],[name*=guest i],[name*=quantity i],[aria-label*=guest i],[aria-label*=pax i],[aria-label*=quantity i],[id^=po-][max="100000"],[data-ops-qty],[data-ops-override]){--raga-width:86px}
  input:is([step="0.01"],[step=".01"],[inputmode=decimal],[name*=price i],[name*=cost i],[name*=amount i],[name*=budget i],[name*=rate i],[aria-label*=cost i],[aria-label*=price i],[aria-label*=amount i]){--raga-width:120px}
  input[type=date]{--raga-width:152px}
  input[type=time]{--raga-width:122px}
  input[type=month]{--raga-width:178px}
  input[type=datetime-local]{--raga-width:232px}
  :is(.ops-work-fields,.admin-fields,.cclg-form,.ops-arrangement-fields,.field-grid,.fields,.form-grid,.po-event-grid,.po-contact-fields,.po-manual-grid,.po-export-header-fields,.po-email-routing-fields,.ms-master-fields,.ms-setting-fields,.admin-hybrid-fields,.venue-detail-fields,.dp-private-fields,.grid):has(>label>:is(input,select)):not([hidden],.unit-extra-row *,[data-seating-editor] *,.ops-reference-contacts *,.ops-reference-details *,.formula-fields,.taGrid):not(:has(>:not(label,[hidden],input[type=hidden],.po-delivery-time,.po-hint,.eventSearch))){
   display:flex!important;flex-flow:row wrap!important;align-items:flex-end!important;gap:7px 10px!important;
   min-width:0;max-width:100%;
  }
  :is(.ops-work-fields,.admin-fields,.cclg-form,.ops-arrangement-fields,.field-grid,.fields,.form-grid,.po-grid,.po-export-header-fields,.po-email-routing-fields,.ms-master-fields,.ms-setting-fields,.admin-hybrid-fields,.venue-detail-fields,.dp-private-fields,.grid,.tools,.ops-work-tools,.bar,.flex,form)>label:has(>:is(input,select,textarea)):not([hidden],.taGrid>label,.ops-reference-contacts *,.ops-reference-details *){
   box-sizing:border-box;min-width:0!important;max-width:min(100%,var(--raga-field,250px))!important;
   flex:1 1 var(--raga-basis,clamp(136px,35vw,165px))!important;overflow-wrap:anywhere;gap:3px;margin-block:1px!important;
  }
  label:has(>input:is([type=number],[inputmode=numeric])){--raga-field:104px;--raga-basis:92px}
  label:has(>input:is([step="0.01"],[step=".01"],[inputmode=decimal],[name*=price i],[name*=amount i],[name*=cost i],[name*=rate i],[name*=budget i])){--raga-field:124px;--raga-basis:118px}
  label:has(>input[type=date]){--raga-field:152px;--raga-basis:148px}
  label:has(>input[type=time]){--raga-field:122px;--raga-basis:118px}
  label:has(>input:is([type=datetime-local],[type=month])){--raga-field:232px;--raga-basis:210px}
  label:has(>input[type=tel]){--raga-field:170px;--raga-basis:152px}
  label:has(>input:is([type=email],[type=search],[type=url],[name*=venue i],[name*=address i],[name*=title i]),>select[name*=venue i]){--raga-field:350px;--raga-basis:225px}
  label:is(.span-2,.ops-work-full,.po-event-full),label:has(>textarea,>input[name*=address i],>input+input,>select+select){--raga-field:100%;--raga-basis:100%}
  :is(.ops-work-tools,.tools,.bar,.flex,.admin-edit-toolbar,.po-inline) > :is(select:not([multiple],[size]),input:is([type=text],[type=search],[type=email])):not([hidden],.eventSearch *,#takeaway-page *){
   max-width:min(100%,290px)!important;
  }
  :is(.ops-work-tools,.tools,.bar,.flex,form) > .eventSearch{min-width:0;max-width:min(100%,400px)}
  .po-event-grid>.po-delivery-time{flex:0 1 155px;min-width:0}
  .po-event-grid>.po-hint{flex-basis:100%}
  @media(max-width:680px){
   :is(#workspace,#planning-shell,dialog,main,.field-grid,.po-form,.tools,.panel) :is(input:not([type]),input:is([type=text],[type=email],[type=tel],[type=search],[type=url],[type=number],[type=date],[type=time],[type=datetime-local],[type=month]),select:not([multiple],[size])):not([hidden],#takeaway-page *,td *,.luxMenu *){
    height:38px!important;font-size:14px!important;
   }

  }
 }
}
@media screen {
 :root[data-raga-view=compact],:host([data-raga-view=compact]){
  --rg-row:32px;--rg-pad:3px 7px;--rg-gap:6px;--rg-btn:24px;--rg-font:12px;--rg-x:8px;--rg-panel:8px;--rg-input:25px;
 }
 :root[data-raga-view=standard],:host([data-raga-view=standard]){
  --rg-row:48px;--rg-pad:6px 12px;--rg-gap:12px;--rg-btn:34px;--rg-font:14px;--rg-x:12px;--rg-panel:14px;--rg-input:32px;
 }
 @media(max-width:680px),(pointer:coarse){
  :root[data-raga-view=compact],:host([data-raga-view=compact]){
   --rg-row:44px;--rg-btn:36px;--rg-pad:3px 5px;--rg-input:36px;
  }
  :root[data-raga-view=standard],:host([data-raga-view=standard]){
   --rg-row:56px;--rg-btn:42px;--rg-pad:6px 8px;--rg-input:40px;
  }
 }
 @layer ragaFields {
  :root[data-raga-view=standard] :is(.field-grid,.ops-work-fields,.po-grid,.admin-fields,.taGrid),:host([data-raga-view=standard]) .field-grid{gap:12px!important}
  #raga-density{
   flex:0 0 auto!important;width:103px!important;max-width:100%!important;min-width:0!important;
   background:#fff9e9!important;color:#15433a!important;border:1px solid #cfb774!important;
   padding:2px 5px!important;font:600 12px system-ui!important;appearance:auto!important;
   height:30px!important;border-radius:6px!important;margin:0 3px!important;
  }
  @media(max-width:680px),(pointer:coarse){#raga-density{height:38px!important;width:96px!important}}
  :root[data-raga-view],:host([data-raga-view]){
   & :is(#workspace,#planning-shell,main,dialog,.panel,.grid,.scroll,.tools):not(.print-page,.po-document,.luxMenu) {
    & :is(.scroll,.taScroll,.ops-work-grid,.tablewrap,.grid,.staff-live-table-wrap)>table:not(.print-table,.print-page *,#print-area *)>thead>tr:only-child>th{
     position:sticky;top:0;z-index:1;
    }
    & table:not(.print-table,.po-word-preview *,.print-page *,.ops-print-page *,.po-document *,.taPrint *,.luxMenu *,.proposalPreview *,#print-area *,[data-seating-editor] *,[role=presentation]) {
     & :is(td,th):not([hidden]){
      padding:var(--rg-pad)!important;height:var(--rg-row)!important;box-sizing:border-box!important;
      line-height:1.24!important;font-size:var(--rg-font)!important;
      font-variant-numeric:tabular-nums;
     }
     & td:is(.num,.numeric,.qty,.money,.actions):not([colspan]):not(:has(input,select,textarea)){width:1%;white-space:nowrap}
     & td:has(>input:is([type=number],[type=date],[type=time]):only-child):not([colspan]){padding-inline:3px!important}
     & td:has(>button:only-child):not([colspan]){padding-inline:4px!important}
     & td :is(input:not([type]),input:is([type=text],[type=number],[type=search],[type=time],[type=date],[type=email],[type=tel]),select:not([size],[multiple])):not([hidden]){
      height:var(--rg-input)!important;min-height:0!important;padding-block:2px!important;font-size:var(--rg-font)!important;
     }
     & tbody tr:hover{box-shadow:inset 3px 0 #b79748}
    }
    & :is(td,th,.tools,.ops-work-tools,.ops-work-actions,.po-live-actions,.admin-form-actions,.ops-menu-archive-toolbar,.ops-kitchen-nav,.admin-subnav,.taBar,.bar,.actions,.admin-edit-toolbar,.ops-event-menu-tabs,.ops-menu-workspace-actions,.staff-workbench-links,form,.toolbar) button:not([hidden],.eventChoice,.taMatches *,.ops-module,.po-category-add,.po-category-toggle,.po-row-reset,.po-icon,.print-page *,.luxMenu *,.po-document *,[data-seating-editor] *,[role=option],.day *,:has(img,svg,small,div)){
     min-height:var(--rg-btn)!important;height:auto!important;padding:2px var(--rg-x)!important;
     line-height:1.25!important;font-size:var(--rg-font)!important;box-sizing:border-box!important;margin-block:0!important;
    }
    & :is(.ops-work-tools,.ops-work-actions,.po-live-actions,.admin-form-actions,.ops-menu-archive-toolbar,.ops-kitchen-nav,.admin-subnav,.admin-edit-toolbar,.tools,.bar,.actions,.taBar,.ops-menu-workspace-actions,.toolbar,.ops-event-menu-tabs,.ops-work-layout,.staff-workbench-links){
     gap:var(--rg-gap)!important;row-gap:var(--rg-gap)!important;
    }
    & :is(.ops-work-panel,.takeaway article,.admin-edit-form,.po-ribbon-block):not([hidden]){
     padding:var(--rg-panel)!important;margin-block:var(--rg-gap)!important;
    }
   }
  }
 }
}
@media print{#raga-density{display:none!important}}
@media screen {
 @layer ragaFields {
  .rg-custom .rg-off{display:none!important}
  .rg-custom thead th{cursor:context-menu}
  .rg-custom thead th:after{content:"";float:right;width:3px;height:12px;margin:1px -3px 0 2px;background:#b5954c80;cursor:col-resize}
  #raga-columns{border:1px solid #b79655!important;border-radius:5px;color:#15433a!important;background:#fff9e9!important;width:auto!important;padding:4px 8px!important;font-size:12px!important;min-height:30px}
  .rg-layout{width:min(410px,95vw)!important;max-height:90dvh;box-sizing:border-box;padding:14px;border:1px solid #b39954;border-radius:9px;color:#17463b;background:white;margin:auto;font:14px/1.4 system-ui}
  .rg-layout::backdrop{background:#092d2880}
  .rg-layout h3{margin:5px 0 12px}
  .rg-layout>select{width:100%!important}
  .rg-layout button{background:#f9efd3;color:#173e36;border:1px solid #cab67c;border-radius:5px;padding:6px 9px;margin:4px 4px 0 0}
  .rg-layout .rg-list{max-height:45dvh;overflow:auto}
  .rg-list>div,.rg-list label{display:flex;align-items:center;gap:7px}
  .rg-list>div{justify-content:space-between;border-bottom:1px solid #e3dccb;padding:4px 0}
  .rg-list input[type=checkbox]{width:18px!important;height:18px!important;accent-color:#175143}
  .rg-list input[type=number]{width:76px!important}
  .rg-close{float:right}
  .rg-layout .rg-save{width:100%;color:white;background:#165043}
 }
}
@media print{#raga-columns,.rg-layout{display:none!important}}
`;
