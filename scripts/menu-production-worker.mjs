import worker from '../web-migration/live/worker.mjs';
import {productionMenuResponse} from './menu-production-route.mjs';
import {clientCollaborationEnabled} from '../web-migration/live/public/menu-staging-origin.mjs';
import {clientReviewPage,clientReviewApi} from '../web-migration/live/menu-client-review.mjs';
import {MENU_LOCAL_ASSETS} from './menu-local-assets.generated.mjs';

export default {
 fetch(request,env,ctx){
  const u=new URL(request.url);
  if(u.pathname==='/client-review'||u.pathname==='/api/client-review'){
   if(!clientCollaborationEnabled(u.origin,env)||!env.DB?.prepare||env.MENU_STAGING_DB)return new Response('Client review unavailable',{status:404,headers:{'Cache-Control':'no-store'}});
   return u.pathname==='/client-review'?clientReviewPage(request):clientReviewApi(request,env.DB,u.origin);
  }
  return productionMenuResponse(request,MENU_LOCAL_ASSETS,env)
    || worker.fetch(request,env,ctx);
 }
};