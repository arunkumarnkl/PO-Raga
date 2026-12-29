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
`;
