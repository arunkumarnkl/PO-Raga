import test from "node:test";
import assert from "node:assert/strict";
import {validRichHtml,validRichNote,renderRichNote} from "../public/rich-instructions.mjs";
import {richWordParagraphs} from "../public/document-export.mjs";
import {validateArrangements} from "../public/event-arrangements.mjs";
test("Rich notes accept restricted mixed styles, headings and lists",()=>{
 const html='<h2>Setup</h2><p><b>Important</b> <span style="font-family:Arial;color:#9d3020;background-color:#fff099;font-size:14px">Keep clear</span></p><ul><li>First</li><li>Second</li></ul>';
 assert.equal(validRichHtml(html),true);
 const note={text:"Setup\nImportant Keep clear\nFirst\nSecond",html};assert.equal(validRichNote(note),true);
 assert.equal(renderRichNote(note.text,note),html);
});
test("Unsafe attributes, malformed tags, CSS URLs and deep nesting cannot render",()=>{
 for(const html of ['<script>alert(1)</script>','<img src=x onerror=alert(1)>','<b onclick="x">x</b>','<span style="color:red;background-image:url(x)">X</span>','<span style="font-family:Arial;position:fixed">X</span>','<span style="color:#ffffff;color:#000000">X</span>','<b><i>x</b></i>','<svg>','<br/>','<b>'.repeat(31)+'x'+'</b>'.repeat(31),'text < script>']){
  assert.equal(validRichHtml(html),false,html);assert.equal(renderRichNote("safe",{text:"safe",html}),"safe");
 }
 assert.equal(renderRichNote("Changed <text>",{text:"Old",html:"<b>Old</b>"}),"Changed &lt;text&gt;");
 assert.equal(validRichNote({text:"X".repeat(4001),html:"X"}),false);
});
test("Arrangement validation preserves independent formatting and whitespace",()=>{
 const note={text:"  Setup  ",html:"<b>  Setup  </b>"};
 const a={id:"x",title:"Setup",layout:"single",hidden:false,fields:[{label:"",note:note.text,rich:note}]};
 assert.deepEqual(validateArrangements([a]),[a]);assert.equal(validateArrangements([{...a,fields:[{label:"",note:"Different",rich:note}]}]),null);
});
test("Word rich note conversion retains run emphasis, colours and lists as editable content",()=>{
 const text=v=>({nodeType:3,nodeValue:v});
 const node=(tag,children=[],style={})=>({nodeType:1,tagName:tag.toUpperCase(),style,childNodes:children,children:children.filter(n=>n.nodeType===1)});
 const root=node("div",[node("h2",[text("Setup")]),node("p",[node("b",[text("Bold")]),node("span",[text(" Colour")],{color:"rgb(157, 48, 32)",backgroundColor:"#fff099",fontFamily:"Arial",fontSize:"14px"})]),node("ul",[node("li",[text("Check <safe>")])])]);
 const xml=richWordParagraphs(root);
 assert.match(xml,/<w:b\/>/);assert.match(xml,/w:color w:val="9D3020"/);assert.match(xml,/w:fill="FFF099"/);assert.match(xml,/w:sz w:val="21"/);assert.match(xml,/• /);assert.match(xml,/Check &lt;safe&gt;/);
});
