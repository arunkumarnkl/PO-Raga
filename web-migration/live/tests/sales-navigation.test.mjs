import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {splitCode,splitStyle} from '../sales-split.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const luminance=hex=>{
 const rgb=hex.match(/\w\w/g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]
};
const contrast=(a,b)=>{const x=[luminance(a),luminance(b)].sort((m,n)=>n-m);return (x[0]+.05)/(x[1]+.05)};
test('proposal editor script parses and includes workspace and guided navigation',()=>{
 assert.doesNotThrow(()=>new Function(splitCode));
 for(const label of ['Enquiry','Menu & packages','Pricing','Review','Booking','Workspace','Guided steps','Hide live proposal','Adjust grid'])assert.ok(splitCode.includes(label),label);
 assert.ok(splitStyle.includes('data-proposal-hidden'));
});
test('sales sections include tasting, CRM and settings',()=>{
 const hub=read('public/sales-hub.mjs');
 for(const label of ['Dashboard','Leads','Proposals','Bookings','Settings','Food tastings','Client CRM','Venue pricing','Package cards'])assert.ok(hub.includes("'"+label+"'"),label);
});
test('booking import feedback has accessible status and readable contrast',()=>{
 const view=read('public/event-folder-view.mjs'),css=read('public/planning.css');
 assert.match(view,/id="booking-import-status"[^>]*role="status"[^>]*aria-live="polite"/);
 assert.match(css,/color:#173d34!important;background:#edf5ef!important/);
 for(const [a,b] of [['173d34','edf5ef'],['702019','fff0ed'],['ffffff','064c40'],['594c35','fffcf4']])assert.ok(contrast(a,b)>=4.5,a+' / '+b);
});
