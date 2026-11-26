import worker from '../web-migration/live/worker.mjs';
import {localMenuResponse} from './menu-local-route.mjs';
import {MENU_LOCAL_ASSETS} from './menu-local-assets.generated.mjs';
export default {fetch(request,env,ctx){return localMenuResponse(request,MENU_LOCAL_ASSETS)||worker.fetch(request,env,ctx);}};
