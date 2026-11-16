// Store only bounded raster branding. Never accept SVG, remote URLs, or file paths.
export const MAX_LOGO_BYTES=384*1024;
const MAX_BODY_BYTES=MAX_LOGO_BYTES*4/3+128;
const PNG=[137,80,78,71,13,10,26,10];
const jpegFrame=marker=>[0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker);

function dimensions(bytes,mime){
 const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),end=bytes.length;
 if(mime==="image/png"){
  if(end<45||!PNG.every((x,i)=>bytes[i]===x)||dv.getUint32(8)!==13||dv.getUint32(12)!==0x49484452)return null;
  let idat=false;
  for(let p=8;p+12<=end;){
   const size=dv.getUint32(p),kind=dv.getUint32(p+4),next=p+size+12;
   if(next>end)return null;
   if(kind===0x49444154)idat=true;
   if(kind===0x49454e44)return size===0&&next===end&&idat?[dv.getUint32(16),dv.getUint32(20)]:null;
   p=next;
  }
  return null;
 }
 if(end<20||bytes[0]!==0xff||bytes[1]!==0xd8||bytes[end-2]!==0xff||bytes[end-1]!==0xd9)return null;
 let size=null;
 for(let p=2;p+4<=end;){
  if(bytes[p++]!==0xff)return null;
  while(bytes[p]===0xff)p++;
  const marker=bytes[p++];
  if(p+2>end)return null;
  const length=dv.getUint16(p);
  if(length<2||p+length>end)return null;
  if(jpegFrame(marker)){
   if(length<8)return null;
   size=[dv.getUint16(p+5),dv.getUint16(p+3)];
  }
  if(marker===0xda)return length>=6&&p+length<end-2?size:null;
  p+=length;
 }
 return null;
}

export function parseCompanyLogo(value){
 if(typeof value!=="string"||value.length>MAX_BODY_BYTES)throw Error("INVALID_COMPANY_LOGO");
 const m=/^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
 if(!m||m[2].length%4)throw Error("INVALID_COMPANY_LOGO");
 const bytes=Uint8Array.from(atob(m[2]),x=>x.charCodeAt(0));
 if(bytes.length>MAX_LOGO_BYTES)throw Error("COMPANY_LOGO_TOO_LARGE");
 const size=dimensions(bytes,m[1]);
 if(!size||size.some(x=>x<1||x>2400))throw Error("INVALID_COMPANY_LOGO");
 return {bytes,mime:m[1],extension:m[1]==="image/png"?"png":"jpg",width:size[0],height:size[1]};
}

export async function readLogoUpload(request){
 if(!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")||""))
  throw Object.assign(Error("JSON_REQUIRED"),{status:415});
 if(Number(request.headers.get("Content-Length"))>MAX_BODY_BYTES)
  throw Object.assign(Error("COMPANY_LOGO_TOO_LARGE"),{status:413});
 if(!request.body)throw Object.assign(Error("INVALID_COMPANY_LOGO"),{status:422});
 const reader=request.body.getReader(),decoder=new TextDecoder();
 let text="",size=0;
 while(true){
  const {done,value}=await reader.read();if(done)break;
  size+=value.length;
  if(size>MAX_BODY_BYTES){await reader.cancel();throw Object.assign(Error("COMPANY_LOGO_TOO_LARGE"),{status:413});}
  text+=decoder.decode(value,{stream:true});
 }
 let value;
 try{value=JSON.parse(text+decoder.decode())?.logo;parseCompanyLogo(value);}
 catch(error){const large=error.message==="COMPANY_LOGO_TOO_LARGE";throw Object.assign(Error(large?"COMPANY_LOGO_TOO_LARGE":"INVALID_COMPANY_LOGO"),{status:large?413:422});}
 return value;
}

export async function loadCompanyLogo(db){
 const row=await db.prepare("SELECT data_url FROM po_company_logo WHERE singleton=1").first();
 return row?.data_url||null;
}
