import {productionMenuEnabled,productionPrintEnabled} from '../web-migration/live/public/menu-staging-origin.mjs';
export const PREFIX='/__menu-local/';
const CSP="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'none'; form-action 'none'; frame-ancestors https://ragasaan-po-live.arunkumarnkl.workers.dev; base-uri 'none'; object-src 'none'; worker-src 'none'; sandbox allow-scripts";
// Production renderer serves only allowlisted public assets; private data stays in the parent relay.
export function productionMenuResponse(request,assets,env){
 const u=new URL(request.url);if(!u.pathname.startsWith(PREFIX))return null;
 if(!productionMenuEnabled(u.origin,env)||!['GET','HEAD'].includes(request.method))return new Response('Production menu unavailable',{status:403});
 const key=u.pathname.slice(PREFIX.length)||'index.html';
 if(!Object.hasOwn(assets,key))return new Response('Not found',{status:404});
 const value=assets[key];const type=key.endsWith('.png')?'image/png':key.endsWith('.css')?'text/css; charset=utf-8':key.endsWith('.html')?'text/html; charset=utf-8':'text/javascript; charset=utf-8';
 return new Response(request.method==='HEAD'?null:key.endsWith('.png')?Uint8Array.from(atob(value),c=>c.charCodeAt(0)):value,{headers:{'Content-Type':type,'Cache-Control':'no-store','Content-Security-Policy':CSP+(key==='index.html'&&(u.searchParams.get('production-print')==='1'||u.searchParams.get('draft-proof')==='1')&&productionPrintEnabled(u.origin,env)?' allow-modals':''),'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Access-Control-Allow-Origin':'null','Cross-Origin-Resource-Policy':'cross-origin'}});
}
