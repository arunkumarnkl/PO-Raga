import {PRODUCTION_ORIGIN} from './public/menu-staging-origin.mjs';
export function paymentMode(env,origin){
 const secret=env.TASTING_STRIPE_SECRET||'';
 if(origin===PRODUCTION_ORIGIN)return env.TASTING_LIVE_PAYMENTS==='yes'&&secret.startsWith('sk_live_')?'live':'';
 return secret.startsWith('sk_test_')?'test':'';
}
export async function checkout(env,origin,b,verify=false){
 const mode=paymentMode(env,origin);
 if(!mode)throw Error('Payments unavailable');
 const headers={Authorization:'Bearer '+env.TASTING_STRIPE_SECRET};
 const path='https://api.stripe.com/v1/checkout/sessions';
 const fields={mode:'payment',client_reference_id:b.id,'line_items[0][quantity]':'1',
  'line_items[0][price_data][currency]':'gbp','line_items[0][price_data][unit_amount]':String(b.fee),
  'line_items[0][price_data][product_data][name]':'Ragasaan food tasting deposit',
  success_url:origin+'/tasting-return?paid=1',cancel_url:origin+'/tasting-return'};
 if(!verify)headers['Idempotency-Key']='tasting-'+b.id+'-'+(b.attempt||0);
 const response=await fetch(path+(verify?'/'+encodeURIComponent(b.checkout):''),{headers,method:verify?'GET':'POST',body:verify?undefined:new URLSearchParams(fields)});
 const c=await response.json();
 if(!response.ok||c.livemode!==(mode==='live')||c.amount_total!==b.fee||c.currency!=='gbp'||c.client_reference_id!==b.id||!c.id||verify&&c.id!==b.checkout)throw Error('Checkout mismatch');
 if(c.payment_status==='paid')return {...b,checkout:c.id,receipt:c.id,url:''};
 if(c.status==='expired')return {...b,checkout:'',url:'',attempt:(b.attempt||0)+1};
 if(c.status!=='open'||!c.url?.startsWith('https://checkout.stripe.com/'))throw Error('Checkout pending');
 return {...b,checkout:c.id,url:c.url};
}
