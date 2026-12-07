import {stagingEnabled,STAGING_ORIGIN} from '../web-migration/live/public/menu-staging-origin.mjs';
export function stagingMenuResponse(request,assets,env,configured=STAGING_ORIGIN){
 const u=new URL(request.url);if(!u.pathname.startsWith('/__menu-local/'))return null;
 if(!stagingEnabled(u.origin,env,configured)||!['GET','HEAD'].includes(request.method))return new Response('Staging menu disabled',{status:403});
 const key=u.pathname.slice('/__menu-local/'.length)||'index.html';
 if(!Object.hasOwn(assets,key))return new Response('Not found',{status:404});
 const value=assets[key],type=key.endsWith('.png')?'image/png':key.endsWith('.css')?'text/css; charset=utf-8':key.endsWith('.html')?'text/html; charset=utf-8':'text/javascript; charset=utf-8';
 const csp="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'none'; form-action 'none'; frame-ancestors "+configured+"; base-uri 'none'; object-src 'none'; worker-src 'none'; sandbox allow-scripts"+(key==='index.html'&&(u.searchParams.get('staging-proof')==='1'||u.searchParams.get('draft-proof')==='1')?' allow-modals':'');
 return new Response(request.method==='HEAD'?null:key.endsWith('.png')?Uint8Array.from(atob(value),c=>c.charCodeAt(0)):value,{headers:{'Content-Type':type,'Cache-Control':'no-store','Content-Security-Policy':csp,'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Access-Control-Allow-Origin':'null','Cross-Origin-Resource-Policy':'cross-origin'}});
}
export function stagingBindingAllowed(env){return !!env?.MENU_STAGING_DB&&typeof env.MENU_STAGING_DB.prepare==='function'&&!env.DB;}
