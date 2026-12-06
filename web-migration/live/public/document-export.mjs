/* Saved-document toolbar and native OOXML export. No upload or API write. */
const mime='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const encode=s=>new TextEncoder().encode(s);
const xml=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const icons={print:'<path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v8H6zM18 12h1"/>',pdf:'<path d="M6 2h8l4 4v16H6zM14 2v5h4"/><path d="M8 17v-6h2a2 2 0 0 1 0 4H8m5-4h1a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-1z"/>',word:'<path d="M6 2h8l4 4v16H6zM14 2v5h4M8 11l1 6 3-4 3 4 1-6"/>'};
export function documentIcon(kind){return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[kind]+'</svg>';}
const crc32=bytes=>{let c=0xffffffff;for(const b of bytes){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;};
export function zipStored(entries){
 const parts=[],central=[];let offset=0,centralSize=0;
 for(const [name,raw] of Object.entries(entries)){
  const n=encode(name),data=typeof raw==='string'?encode(raw):raw,crc=crc32(data);
  const h=new Uint8Array(30+n.length),v=new DataView(h.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint32(14,crc,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);v.setUint16(26,n.length,true);h.set(n,30);
  const c=new Uint8Array(46+n.length),cv=new DataView(c.buffer);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint32(16,crc,true);cv.setUint32(20,data.length,true);cv.setUint32(24,data.length,true);cv.setUint16(28,n.length,true);cv.setUint32(42,offset,true);c.set(n,46);
  parts.push(h,data);central.push(c);offset+=h.length+data.length;centralSize+=c.length;
 }
 const tail=new Uint8Array(22),v=new DataView(tail.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,central.length,true);v.setUint16(10,central.length,true);v.setUint32(12,centralSize,true);v.setUint32(16,offset,true);
 return new Blob([...parts,...central,tail],{type:mime});
}
const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const para=(value,kind='p')=>{const heading=/^h[1-6]$/.test(kind),size=kind==='h1'?34:heading?24:20;return '<w:p><w:pPr><w:spacing w:after="80"/>'+(heading?'<w:keepNext/>':'')+'</w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="'+size+'"/>'+(heading?'<w:b/><w:color w:val="24527A"/>':'')+'</w:rPr>'+String(value??'').split(/\r?\n/).map((x,i)=>(i?'<w:br/>':'')+'<w:t xml:space="preserve">'+xml(x)+'</w:t>').join('')+'</w:r></w:p>';};
const table=node=>'<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>'+['top','left','bottom','right','insideH','insideV'].map(x=>'<w:'+x+' w:val="single" w:sz="4" w:color="B8C7D4"/>').join('')+'</w:tblBorders></w:tblPr>'+[...node.rows].map(row=>'<w:tr><w:trPr><w:cantSplit/>'+(row.parentElement.tagName==='THEAD'?'<w:tblHeader/>':'')+'</w:trPr>'+[...row.cells].map(cell=>'<w:tc><w:tcPr>'+(cell.tagName==='TH'?'<w:shd w:fill="E4EDF5"/>':'')+(cell.colSpan>1?'<w:gridSpan w:val="'+cell.colSpan+'"/>':'')+'</w:tcPr>'+para(cell.innerText||cell.textContent,cell.tagName==='TH'?'h5':'p')+'</w:tc>').join('')+'</w:tr>').join('')+'</w:tbl>';
const png=async(node,w)=>{
 const svg=node.tagName.toLowerCase()==='svg';
 let src=node.currentSrc||node.src,width=node.naturalWidth,height=node.naturalHeight;
 if(svg){const clone=node.cloneNode(true);clone.setAttribute('xmlns','http://www.w3.org/2000/svg');const vb=node.viewBox.baseVal;width=vb.width||node.clientWidth||800;height=vb.height||node.clientHeight||600;clone.setAttribute('width',width);clone.setAttribute('height',height);src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(clone));}
 if(!src)return null;
 const img=new w.Image();img.src=src;await img.decode();width=width||img.naturalWidth;height=height||img.naturalHeight;if(!width||!height)return null;
 const ratio=Math.min(1,1500/Math.max(width,height)),c=w.document.createElement('canvas');c.width=Math.max(1,Math.round(width*ratio));c.height=Math.max(1,Math.round(height*ratio));c.getContext('2d').drawImage(img,0,0,c.width,c.height);
 const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));if(!blob)return null;return {bytes:new Uint8Array(await blob.arrayBuffer()),width,height};
};
export async function exportDocumentWord(doc,w=doc.defaultView){
 const entries={},images=[];let body='';
 const visit=async node=>{
  if(node.nodeType!==1)return;
  const tag=node.tagName.toLowerCase();
  if(node.hidden||node.classList.contains('document-toolbar')||['button','script','style','link','input','select','textarea'].includes(tag))return;
  if(tag==='table'){body+=table(node);return;}
  if(tag==='svg'||tag==='img'){
   const image=await png(node,w);if(!image)throw Error('Unable to embed a document image. Use PDF or retry.');
   const n=images.length+1,path='media/image'+n+'.png',cx=Math.round(Math.min(600,image.width)*9525),cy=Math.round(cx*image.height/image.width);images.push({n,path});entries['word/'+path]=image.bytes;
   body+='<w:p><w:r><w:drawing><wp:inline><wp:extent cx="'+cx+'" cy="'+cy+'"/><wp:docPr id="'+n+'" name="Document graphic '+n+'"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="'+n+'" name="Graphic"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId'+n+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';return;
  }
  if(/^h[1-6]$/.test(tag)||['p','li','b','strong','small'].includes(tag)){body+=para(node.innerText||node.textContent,tag);return;}
  const children=[...node.children];if(!children.length){if(node.textContent.trim())body+=para(node.textContent);return;}
  for(const child of children)await visit(child);
 };
 await visit(doc.body);
 entries['[Content_Types].xml']='<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>';
 entries['_rels/.rels']='<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="word/document.xml"/></Relationships>';
 entries['word/_rels/document.xml.rels']='<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+images.map(x=>'<Relationship Id="rId'+x.n+'" Type="'+rel+'/image" Target="'+x.path+'"/>').join('')+'</Relationships>';
 entries['word/document.xml']='<w:document xmlns:w="'+ns+'" xmlns:r="'+rel+'" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>'+body+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="624" w:right="624" w:bottom="624" w:left="624"/></w:sectPr></w:body></w:document>';
 return zipStored(entries);
}
export function installDocumentToolbar(popup,markup,{seating=false,logo=true,supplier=false,word:allowWord=true,downloadWord=null}={}){
 const source=window.location.origin+'/event-document-print.css';
 const html=markup.replace(/<style>[\s\S]*?<\/style>/i,'<link rel="stylesheet" href="'+source+'">').replace('<body>',supplier?'<body class="document-supplier">':seating?'<body class="document-seating">':'<body>');
 popup.opener=null;popup.document.open();popup.document.write(html);popup.document.close();
 const doc=popup.document,old=doc.querySelector('#print-event-sheet,#print-seating');old?.remove();
 if(logo){const original=window.document.getElementById('po-company-header-logo');if(original&&!original.hidden&&original.src){const img=doc.createElement('img');img.src=original.src;img.alt='Company logo';img.className='document-company-logo';(doc.querySelector('.event-heading')||doc.body).prepend(img);}}
 const bar=doc.createElement('div');bar.className='document-toolbar';const status=doc.createElement('span');status.className='document-status';status.textContent='Saved document preview';bar.append(status);
 const button=(kind,label,handler)=>{const b=doc.createElement('button');b.type='button';b.title=label;b.setAttribute('aria-label',label);b.innerHTML=documentIcon(kind);b.addEventListener('click',handler);bar.append(b);return b;};
 button('print','Print',()=>popup.print());button('pdf','Save PDF — select Save as PDF in print dialog',()=>popup.print());
 if(allowWord||downloadWord){const word=button('word','Download editable Word (.docx)',async()=>{word.disabled=true;status.textContent='Preparing Word document…';try{const output=downloadWord?await downloadWord():{blob:await exportDocumentWord(doc,popup),filename:(doc.title||'Ragasaan document').replace(/[^\w -]/g,'-')+'.docx'},url=popup.URL.createObjectURL(output.blob),a=doc.createElement('a');a.href=url;a.download=output.filename;doc.body.append(a);a.click();a.remove();popup.setTimeout(()=>popup.URL.revokeObjectURL(url),30000);status.textContent='Word document prepared';}catch(e){status.textContent=e.message;}finally{word.disabled=false;}});}
 doc.body.prepend(bar);
}
