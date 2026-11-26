// A separate staging build may replace this empty value. The normal application
// uses an exact configured origin. Never derive this setting from a request Host header.
export const STAGING_ORIGIN='';
export const LOOPBACK_ORIGIN='http://127.0.0.1:8787';
export function validStagingOrigin(origin){
 return typeof origin==='string'&&/^https:\/\/ragasaan-po-menu-staging\.[a-z0-9][a-z0-9-]{0,62}\.workers\.dev$/.test(origin);
}
export function menuOriginAllowed(origin,configured=STAGING_ORIGIN){
 return origin===PRODUCTION_ORIGIN||origin===LOOPBACK_ORIGIN||(validStagingOrigin(configured)&&origin===configured);
}
export function stagingEnabled(origin,env,configured=STAGING_ORIGIN){
 return validStagingOrigin(configured)&&origin===configured&&env?.MENU_STAGING_ORIGIN===configured&&env?.MENU_STAGING_ENABLED==='yes';
}
export function serverMenuOriginAllowed(origin,env,configured=STAGING_ORIGIN){
 return origin===LOOPBACK_ORIGIN||productionMenuEnabled(origin,env)||stagingEnabled(origin,env,configured);
}

export const PRODUCTION_ORIGIN='https://ragasaan-po-live.arunkumarnkl.workers.dev';

export function productionMenuEnabled(origin,env){
 return origin===PRODUCTION_ORIGIN
 && env?.MENU_PRODUCTION_ORIGIN===PRODUCTION_ORIGIN
 && env?.MENU_PRODUCTION_ENABLED==='yes';
}

// Separate capabilities; a missing switch or resource fails closed.
export function productionPrintEnabled(origin,env){return productionMenuEnabled(origin,env)&&env?.MENU_PRODUCTION_PRINT_ENABLED==='yes';}
export function eventArtworkStorageEnabled(origin,env){return (stagingEnabled(origin,env)||productionMenuEnabled(origin,env)&&env?.MENU_EVENT_ASSETS_ENABLED==='yes')&&!!env?.EVENT_LOGOS?.head&&!!env?.EVENT_LOGOS?.get&&!!env?.EVENT_LOGOS?.put;}
export function clientCollaborationEnabled(origin,env){return (stagingEnabled(origin,env)||productionMenuEnabled(origin,env))&&env?.MENU_CLIENT_REVIEW_ENABLED==='yes';}
