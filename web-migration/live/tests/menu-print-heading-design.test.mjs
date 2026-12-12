import test from 'node:test';
import assert from 'node:assert/strict';
import {draftDesigns} from '../public/menu-saved-draft.mjs';
test('print course wording is scoped by meal and format, without changing course identity',()=>{
 const headings=[{sessionId:'dinner',course:'Main Course',label:'The Main Event'},{sessionId:'lunch',course:'Main Course',label:'Lunch selection'}];
 const result=draftDesigns({'half-a4':{printCourseHeadings:headings},a4:{printCourseHeadings:[{sessionId:'dinner',course:'Main Course',label:'Dinner'}]}});
 assert.deepEqual(result['half-a4'].printCourseHeadings,headings);
 assert.equal(result.a4.printCourseHeadings[0].label,'Dinner');
 assert.equal(result['half-a4'].printCourseHeadings[0].course,'Main Course');
});
test('unsafe or duplicate headings and invalid typography are rejected by the design allowlist',()=>{
 const data=draftDesigns({'half-a4':{printCourseHeadings:[
  {sessionId:'dinner',course:'Main Course',label:'Mains'},
  {sessionId:'dinner',course:'Main Course',label:'Duplicate'},
  {sessionId:'dinner',course:'Dessert',label:'<script>'}],
  clientWelcomeMessage:'Welcome to our wedding\nEnjoy the evening',printWelcomeOverride:true,printWelcomeFont:'font-serif',printWelcomeColor:'#92733d',printWelcomeSize:22,printWelcomeAlign:'center'}});
 assert.equal(data['half-a4'].printCourseHeadings.length,1);
 assert.equal(data['half-a4'].clientWelcomeMessage,'Welcome to our wedding\nEnjoy the evening');
 assert.equal(data['half-a4'].printWelcomeSize,22);
 assert.equal(data['half-a4'].printWelcomeColor,'#92733d');
 assert.equal(data['half-a4'].printWelcomeFont,'font-serif');
 assert.equal(data['half-a4'].printWelcomeAlign,'center');
 const invalid=draftDesigns({'half-a4':{printWelcomeFont:'url(unsafe)',printWelcomeColor:'red',printWelcomeSize:1000}});
 assert.deepEqual(invalid['half-a4'],{});
});
