import {zipStore,xmlEscape} from './docx-zip.mjs';
export function word(list){
 const para=(text,size=22,color='203F38',page=false,right=false,after=65)=>'<w:p><w:pPr>'+(page?'<w:pageBreakBefore/>':'')+'<w:spacing w:before="0" w:after="'+after+'"/><w:jc w:val="'+(right?'right':'left')+'"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="'+(size>=26?'Georgia':'Calibri')+'" w:hAnsi="'+(size>=26?'Georgia':'Calibri')+'"/><w:color w:val="'+color+'"/><w:sz w:val="'+size+'"/></w:rPr><w:t xml:space="preserve">'+xmlEscape(text)+'</w:t></w:r></w:p>';
 const label=s=>para(s.toUpperCase(),18,'865F20');
 const pretty=d=>d?new Date(d.slice(0,10)).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'To confirm';
 function grid(rows,header=false){
  const borders=['top','bottom','left','right','insideH','insideV'].map(edge=>'<w:'+edge+' w:val="'+(header&&!['top','bottom'].includes(edge)?'nil':'single')+'" w:sz="6" w:color="BE984F"/>').join('');
  const pad=['top','left','bottom','right'].map(edge=>'<w:'+edge+' w:w="'+(header?35:105)+'" w:type="dxa"/>').join('');
  return '<w:tbl><w:tblPr><w:tblW w:w="9600" w:type="dxa"/><w:tblBorders>'+borders+'</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar>'+pad+'</w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="4800"/><w:gridCol w:w="4800"/></w:tblGrid>'+
   rows.map(row=>'<w:tr><w:trPr><w:cantSplit/></w:trPr>'+row.map(cell=>'<w:tc><w:tcPr><w:tcW w:w="4800" w:type="dxa"/><w:shd w:fill="'+(header?'FFFFFF':'FFFCF5')+'"/><w:vAlign w:val="center"/></w:tcPr>'+cell+'</w:tc>').join('')+'</w:tr>').join('')+'</w:tbl>';
 }
 function boxes(menu){
  const items=(menu||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  if(!items.length)return para('Awaiting selection');
  const cells=items.map(item=>{
   const parts=item.split(' · '),dish=parts.pop();
   return (parts.length?para(parts.join(' · ').toUpperCase(),16,'865F20',false,false,30):'')+para(dish,22,'203F38',false,false,0);
  });
  const rows=[];
  for(let i=0;i<cells.length;i+=2)rows.push([cells[i],cells[i+1]||'<w:p/>']);
  return grid(rows);
 }
 const pages=list.map((b,i)=>[
  para(['R A G A S A A N',b.type.toUpperCase()+' TASTING',b.cuisine||'Cuisine pending',(i+1)+' of '+list.length].join('    /    '),19,'865F20',i>0,false,140),
  grid([[para(b.title,27),para(pretty(b.date)+' · '+(b.venue||'Venue to confirm'),20,'203F38',false,true)],
   [para('Tasting  '+pretty(b.slot)+' · '+b.slot.slice(11)+' · Table '+b.table+' · '+b.guests+' guests',18),
    para('Planner / Sales  '+(b.team||'Unassigned'),18,'203F38',false,true)]],true),
  para('',8),label('Chosen menu'),boxes(b.menu),para('',8),
  label('Additional dishes & notes'),...(b.notes||'—').split('\n').map(s=>para(s)),
  label(b.fee&&!b.receipt?'Pending deposit':'Reserved')
 ].join('')).join('');
 return zipStore({
  '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  '_rels/.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  'word/document.xml':'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+pages+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1080" w:left="1150" w:right="1150" w:bottom="1080"/></w:sectPr></w:body></w:document>'
 });
}
