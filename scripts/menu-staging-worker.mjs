// STAGING ONLY: not a production entry point. Requires a dedicated database
// binding and explicit exact origin. Binding identity must be independently checked.
import worker from '../web-migration/live/worker.mjs';
import {stagingEnabled,eventArtworkStorageEnabled} from '../web-migration/live/public/menu-staging-origin.mjs';
import {stagingMenuResponse,stagingBindingAllowed} from './menu-staging-route.mjs';
import {clientReviewPage,clientReviewApi} from '../web-migration/live/menu-client-review.mjs';
import {MENU_LOCAL_ASSETS} from './menu-local-assets.generated.mjs';
export default {fetch(request,env,ctx){
 if(!stagingEnabled(new URL(request.url).origin,env)||!stagingBindingAllowed(env))return new Response('Staging configuration required',{status:403});
 const url=new URL(request.url);
 if(url.pathname==='/client-review'||url.pathname==='/api/client-review'){
  if(env.MENU_CLIENT_REVIEW_ENABLED!=='yes')return new Response('Client review disabled',{status:404});
  return url.pathname==='/client-review'?clientReviewPage(request):clientReviewApi(request,env.MENU_STAGING_DB,url.origin,{artworkBucket:eventArtworkStorageEnabled(url.origin,env)?env.EVENT_LOGOS:null});
 }
 return stagingMenuResponse(request,MENU_LOCAL_ASSETS,env)||worker.fetch(request,{...env,DB:env.MENU_STAGING_DB},ctx);
}};
