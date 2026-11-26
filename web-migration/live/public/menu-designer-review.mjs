import {menuOriginAllowed} from './menu-staging-origin.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const issueLabels={SAVE_EVENT_SHEET_FIRST:'Save the Event Sheet first.',NO_SUPPORTED_MEALS:'No supported meals are available.',NO_MATCHED_DISHES:'No dishes could be matched to the master.',INVALID_OR_DUPLICATE_SESSION:'Invalid or duplicate meal session.',RECEPTION_MENU_REQUIRES_MAPPING:'Reception food requires a supported session mapping.',SERVICE_STYLE_REQUIRES_REVIEW:'Serving style requires review.',COURSE_REQUIRES_MAPPING:'Course requires mapping to the original designer.',INVALID_COURSE_TIME:'Invalid course time.',CONFLICTING_COURSE_TIME:'Conflicting course times.',AMBIGUOUS_DISH:'More than one master dish matches.',UNMATCHED_DISH:'No matching master dish.',DISH_DECLARATION_REQUIRES_REVIEW:'Master allergen or dietary declaration requires review.',MENU_SESSION_NOT_IN_PLANNING:'Menu session is missing from Planning.'};
export function designerReviewPanel(){
 return '<section class="ops-work-panel"><h3>Pro Menu Studio · Event-linked menu</h3><p class="ops-work-note">Save the Event Sheet before checking. This reads the saved revision only; unsaved form edits are not included. Draft readiness is not print or allergen approval.</p><div class="ops-work-actions"><button type="button" class="secondary" data-ops-action="review-designer-draft">Check saved menu for designer</button></div><div data-ops-designer-review role="status" aria-live="polite"></div><section class="ops-work-subpanel"><h4>Menu &amp; Allergen Summary</h4><div data-ops-inline-menu-summary role="status" aria-live="polite"></div></section></section>';
}
export function designerReviewMarkup(result){
 const issues=Array.isArray(result?.issues)?result.issues:[];
 const snapshot=result?.snapshot;
 const ready=result?.readyForDesignerDraft===true&&!!snapshot&&issues.length===0&&result.printApproval===false;
 let html='<p><strong>'+ (ready?'Draft conversion ready':'Review required')+'</strong> · Saved revision '+esc(result?.source?.revision??0)+' · '+esc(result?.source?.status||'Not started')+'</p><p>Not approved for printing. Verify all allergen and dietary declarations before use.</p>';
 if(issues.length)html+='<ul>'+issues.map(i=>'<li>'+esc(issueLabels[i.code]||i.code)+([i.session,i.course,i.dish].filter(Boolean).length?' — '+[i.session,i.course,i.dish].filter(Boolean).map(esc).join(' / '):'')+'</li>').join('')+'</ul>';
 const excluded=Array.isArray(result?.excludedSessions)?result.excludedSessions:[];
 if(excluded.length)html+='<p><strong>Excluded from original renderer:</strong> '+excluded.map(x=>esc(x.name)+' ('+esc(x.reason)+')').join('; ')+'</p>';
 if(Array.isArray(result?.mappingNotes)&&result.mappingNotes.length)html+='<p><strong>Renderer mapping:</strong> '+result.mappingNotes.map(x=>esc(x.session)+': '+esc(x.message)).join('; ')+'</p>';
 if(!ready)return html;
 const meals=Array.isArray(snapshot.sessions)?snapshot.sessions:[],items=Array.isArray(snapshot.items)?snapshot.items:[];
 const names=new Map(meals.map(x=>[x.id,x.name]));
 const labels=v=>Array.isArray(v)&&v.length?v.map(esc).join(', '):'No entries recorded — verify';
 html+='<p>'+esc(snapshot.title||snapshot.name)+' · '+esc(snapshot.date)+' · '+esc(snapshot.venue)+' · '+items.length+' dishes</p><div class="ops-work-grid"><table><thead><tr><th>Meal</th><th>Course</th><th>Dish</th><th>Declared allergens</th><th>May contain</th><th>Dietary</th></tr></thead><tbody>';
 html+=items.map(x=>'<tr><td>'+esc(names.get(x.sessionId)||x.sessionId)+'</td><td>'+esc(x.menuCourse)+'</td><td>'+esc(x.name)+'</td><td>'+labels(x.allergens)+'</td><td>'+labels(x.mayContain)+'</td><td>'+esc(({vegan:'Vegan',vegetarian:'Vegetarian',none:'Not specified',not_specified:'Not specified'})[x.dietaryType]||'Not specified')+'</td></tr>').join('');
 return html+'</tbody></table></div><div class="ops-work-actions">'+(menuOriginAllowed(globalThis.location?.origin)?'<button type="button" class="primary" data-ops-action="open-local-renderer" data-ops-revision="'+esc(result.source.revision)+'">Open Pro Menu Studio</button>':'')+'<button type="button" class="secondary" data-ops-action="export-renderer-preview" data-ops-revision="'+esc(result.source.revision)+'">Download original renderer preview file</button></div><p class="ops-work-note">Opens inside Operations Studio on the local server. The private draft JSON download remains a fallback. The linked editor can save a separate event draft; no approval is granted.</p>';
}
