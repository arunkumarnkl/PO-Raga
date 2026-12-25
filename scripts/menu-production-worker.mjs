import {venueAccessPage,venueAccessApi} from '../web-migration/live/venue-handover-reader.mjs';
import worker from '../web-migration/live/worker.mjs';
import {productionMenuResponse} from './menu-production-route.mjs';
import {clientCollaborationEnabled,eventArtworkStorageEnabled} from '../web-migration/live/public/menu-staging-origin.mjs';
import {clientReviewPage,clientReviewApi} from '../web-migration/live/menu-client-review.mjs';
import {MENU_LOCAL_ASSETS} from './menu-local-assets.generated.mjs';

export default {
 scheduled(controller,env,ctx){return worker.scheduled(controller,env,ctx);},
 fetch(request,env,ctx){
  const u=new URL(request.url);
  if(u.pathname==='/venue-handover'||u.pathname==='/api/venue-handover'){
   if(env.MENU_STAGING_DB)return new Response('Venue access unavailable',{status:404,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
   return u.pathname==='/venue-handover'?venueAccessPage(request,env):venueAccessApi(request,env);
  }
  if(u.pathname==='/client-review'||u.pathname==='/api/client-review'){
   if(!clientCollaborationEnabled(u.origin,env)||!env.DB?.prepare||env.MENU_STAGING_DB)return new Response('Client review unavailable',{status:404,headers:{'Cache-Control':'no-store'}});
   return u.pathname==='/client-review'?clientReviewPage(request):clientReviewApi(request,env.DB,u.origin,{tastingEnv:env,artworkBucket:eventArtworkStorageEnabled(u.origin,env)?env.EVENT_LOGOS:null});
  }
  return productionMenuResponse(request,MENU_LOCAL_ASSETS,env)
    || worker.fetch(request,env,ctx);
 }
};