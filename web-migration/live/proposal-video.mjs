// Parse links locally. Never request the pasted URL, query parameters or playlist.
export function videoId(raw){
 try{
  if(typeof raw!=='string'||raw.length>2048)return '';
  const u=new URL(raw.trim());
  if(u.protocol!=='https:'||u.username||u.password||u.port)return '';
  const path=u.pathname.replace(/\/$/,'');
  let id='';
  if(u.hostname==='youtu.be')id=path.slice(1);
  else if(['youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com'].includes(u.hostname)){
   if(path==='/watch')id=u.searchParams.get('v')||'';
   else id=path.match(/^\/(?:embed|shorts|live)\/([^/]+)$/)?.[1]||''
  }
  return /^[\w-]{11}$/.test(id)?id:''
 }catch{return ''}
}

export async function manageVideo({x,sql,db,actor,admin,options,check,str}){
 const categories=['Company intro','Wedding film','Personal welcome','Venue','Food service','Food','Drinks','Staff appearance','Buffet setup','Décor','Live station','Company gallery'];
 const key=crypto.randomUUID(),source=videoId(x.url),course=str(x.course),caption=str(x.description);
 check(source&&caption&&categories.includes(course),'Enter a YouTube link, video category and caption.');
 check(x.confirmed===true,'Confirm this film is approved for sharing.');
 const venueId=str(x.venueId),venue=venueId?(await options()).venues.find(v=>v.id===venueId):null;
 check(venue||(!venueId&&course!=='Venue'),'Choose a venue profile.');
 const replace=str(x.replace,40),poster=str(x.poster)||'hqdefault';
 check(['hqdefault','1','2','3'].includes(poster),'Select a thumbnail.');
 check(!replace||admin,'Admin only',403);
 if(replace)check(await sql('SELECT id FROM sales_gallery WHERE id=?',replace).first(),'Original item missing');
 const writes=[
  sql('INSERT INTO sales_gallery VALUES(?,?,?,?,?,?,?)',key,caption,venue?.name||'',str(x.cuisine),str(x.style),course,actor),
  sql("INSERT INTO proposal_media_info(id,kind,source,occasion,venue_id,focus) VALUES(?,'youtube',?,?,?,?)",key,source,str(x.occasion),venueId,poster)
 ];
 if(replace)writes.push(sql('INSERT INTO proposal_media_info(id,archived) VALUES(?,1) ON CONFLICT(id) DO UPDATE SET archived=1',replace));
 await db.batch(writes);
 return {ok:true,id:key}
}
