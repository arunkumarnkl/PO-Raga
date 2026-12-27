import assert from 'node:assert/strict';
import test from 'node:test';
import {approvedCodes,displayCode,suggestVenueCode,reservedCodes} from '../venue-codes.mjs';
import {suggestVenueCode as browser} from '../public/venue-profile-ui.mjs';
import {eventCode} from '../event-identity.mjs';
test('Approved venue registry, future names and event references',()=>{
 const list=Object.values(approvedCodes);
 assert.equal(list.length,70);assert.equal(new Set(list).size,70);
 assert.ok(list.every(x=>/^[A-Z]{4}$/.test(x)));
 assert.equal(displayCode({id:'1',name:'Changed'},{shortCode:'ADP'}),'ADPL');
 assert.equal(eventCode('2027-04-01','Addington Palace','Patel','ADPL'),'270401-ADPL-PATEL');
 assert.equal(eventCode('2027-04-01','Addington Palace','Patel','ADP'),'270401-ADP-PATEL');
 const used=reservedCodes([],{temporaryVenues:[{id:'temp-1',name:'Lake Park'}],venueProfiles:{'temp-1':{shortCode:'LAPA'}}});
 for(const name of ['Lake Park','Lake Palace','Lake Park','Lake Park','123','Àvenue Place']){
  const code=suggestVenueCode(name,used);
  assert.equal(code,browser(name,used));assert.match(code,/^[A-Z]{4}$/);assert.ok(!used.has(code));used.add(code)
 }
});
