export const PREFIX='/__menu-local/';
const CSP="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'none'; form-action 'none'; frame-ancestors http://127.0.0.1:8787; base-uri 'none'; object-src 'none'; worker-src 'none'; sandbox allow-scripts";
// This route is imported by the LOCAL entry point only, not the production Worker.
export function localMenuResponse(request,assets){
 const u=new URL(request.url);if(!u.pathname.startsWith(PREFIX))return null;
 if(u.origin!=='http://127.0.0.1:8787'||!['GET','HEAD'].includes(request.method))return new Response('Local menu only',{status:403});
 const key=u.pathname.slice(PREFIX.length)||'index.html';
 if(!Object.hasOwn(assets,key))return new Response('Not found',{status:404});
 const value=assets[key];const type=key.endsWith('.png')?'image/png':key.endsWith('.css')?'text/css; charset=utf-8':key.endsWith('.html')?'text/html; charset=utf-8':'text/javascript; charset=utf-8';
 return new Response(request.method==='HEAD'?null:key.endsWith('.png')?Uint8Array.from(atob(value),c=>c.charCodeAt(0)):value,{headers:{'Content-Type':type,'Cache-Control':'no-store','Content-Security-Policy':CSP,'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Access-Control-Allow-Origin':'null','Cross-Origin-Resource-Policy':'cross-origin'}});
}
