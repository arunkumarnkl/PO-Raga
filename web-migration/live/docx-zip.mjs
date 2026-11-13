// Uncompressed OPC ZIP and XML helpers used by the supplier Word exporter.
const te=new TextEncoder();
export const xmlEscape=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
function crc32(data){let crc=0xFFFFFFFF;for(const b of data){crc^=b;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xEDB88320:0);}return (crc^0xFFFFFFFF)>>>0;}
export function zipStore(files){
 // Uncompressed standards-based OPC ZIP. Preallocated typed buffers are essential:
 // spreading a 100+ item Word document into Array.push overflows the JS stack.
 const locals=[],centrals=[];let localSize=0,centralSize=0,count=0;
 for(const [name,text] of Object.entries(files)){
  const nameBytes=te.encode(name),content=typeof text==="string"?te.encode(text):text;
  if(!(content instanceof Uint8Array)||nameBytes.length>65535)throw Error("INVALID_ZIP_ENTRY");
  const crc=crc32(content),local=new Uint8Array(30+nameBytes.length+content.length);
  const lv=new DataView(local.buffer);
  lv.setUint32(0,0x04034b50,true);
  lv.setUint16(4,20,true);lv.setUint16(6,0,true);lv.setUint16(8,0,true);
  lv.setUint32(14,crc,true);lv.setUint32(18,content.length,true);lv.setUint32(22,content.length,true);
  lv.setUint16(26,nameBytes.length,true);lv.setUint16(28,0,true);
  local.set(nameBytes,30);local.set(content,30+nameBytes.length);
  const central=new Uint8Array(46+nameBytes.length),cv=new DataView(central.buffer);
  cv.setUint32(0,0x02014b50,true);
  cv.setUint16(4,20,true);cv.setUint16(6,20,true);
  cv.setUint32(16,crc,true);cv.setUint32(20,content.length,true);cv.setUint32(24,content.length,true);
  cv.setUint16(28,nameBytes.length,true);cv.setUint32(42,localSize,true);
  central.set(nameBytes,46);
  locals.push(local);centrals.push(central);
  localSize+=local.length;centralSize+=central.length;count++;
 }
 if(count>65535||localSize+centralSize+22>0xffffffff)throw Error("ZIP_TOO_LARGE");
 const result=new Uint8Array(localSize+centralSize+22);
 let offset=0;
 for(const chunk of [...locals,...centrals]){result.set(chunk,offset);offset+=chunk.length;}
 const end=new DataView(result.buffer,offset,22);
 end.setUint32(0,0x06054b50,true);
 end.setUint16(8,count,true);end.setUint16(10,count,true);
 end.setUint32(12,centralSize,true);end.setUint32(16,localSize,true);
 return result;
}
