/* Independent dietary classification. Dietary status is NOT one of the UK 14 allergens.
   Masters use dietaryType; an event may override with dietaryOverride.
   Empty override inherits the master status captured when the event dish was added.
   Classification is never inferred from a dish name or ingredient list. */
(function(root){
 'use strict';
 const valid=new Set(['none','vegan','vegetarian']);
 const labels={none:'Not specified',vegan:'Vegan',vegetarian:'Vegetarian'};
 // Additional master flags are informational, never guest-menu badges, and
 // can coexist with the mutually exclusive V/VG classification.
 const extraOptions=Object.freeze(['Jain','Kosher','Halal','Other']);
 const extraLimit=120;
 function normalizeExtras(value){
   const supplied=new Set((Array.isArray(value)?value:String(value??'').split(/[,;|]/))
     .map(v=>String(v??'').trim().toLowerCase()));
   return extraOptions.filter(label=>supplied.has(label.toLowerCase()));
 }
 function normalizeExtraDetail(value){
   return String(value??'').trim().replace(/\s+/g,' ').slice(0,extraLimit);
 }
 function normalize(value){
   const v=String(value??'').trim().toLowerCase();
   return valid.has(v)?v:'none';
 }
 function override(value){
   if(value==null||String(value).trim()==='')return '';
   return normalize(value);
 }
 function resolve(item,masters){
   if(item&&item.dietaryOverride!==undefined&&item.dietaryOverride!==null&&String(item.dietaryOverride).trim()!==''){
     return override(item.dietaryOverride);
   }
   const master=Array.isArray(masters)&&item?.id?masters.find(row=>String(row.id)===String(item.id)):null;
   return normalize(master?.dietaryType??item?.dietaryType);
 }
 const DEFAULT_LOGOS=Object.freeze({enabled:true,regularStyle:'circle',smallStyle:'outline',regularMm:7,smallMm:5,veganImage:'',vegetarianImage:''});
 let logos={...DEFAULT_LOGOS};
 const imageValid=x=>typeof x==='string'&&x.length<=76000&&/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(x);
 function setLogoConfig(config){
   if(!config||typeof config!=='object'||Array.isArray(config))return {...logos};
   logos={
     enabled:config.enabled!==false,
     regularStyle:['circle','outline'].includes(config.regularStyle)?config.regularStyle:'circle',
     smallStyle:['circle','outline'].includes(config.smallStyle)?config.smallStyle:'outline',
     regularMm:Math.max(6,Math.min(10,Number(config.regularMm)||7)),
     smallMm:Math.max(5,Math.min(8,Number(config.smallMm)||5)),
     veganImage:imageValid(config.veganImage)?config.veganImage:'',
     vegetarianImage:imageValid(config.vegetarianImage)?config.vegetarianImage:''
   };
   return {...logos};
 }
 const SMALL_FORMATS=new Set(['a6-grid','a8-grid','foldtags-grid','canape-grid']);
 function badge(item,masters,fmt='a4'){
   const type=resolve(item,masters);
   if(type==='none'||!logos.enabled)return '';
   const small=SMALL_FORMATS.has(fmt);
   const style=small?logos.smallStyle:logos.regularStyle;
   const mm=small?logos.smallMm:logos.regularMm;
   const letters=type==='vegan'?'VG':'V';
   const image=type==='vegan'?logos.veganImage:logos.vegetarianImage;
   const className='raga-dietary-logo raga-dietary-'+type+' raga-dietary-style-'+(image?'custom':style);
   const interior=image?'<img alt="" src="'+image+'" loading="eager">':letters;
   return '<span class="'+className+'" data-dietary-format="'+fmt+'" style="--raga-dietary-size:'+mm+'mm" role="img" aria-label="'+labels[type]+'" title="'+labels[type]+'">'+interior+'</span>';
 }
 const options=[
   {value:'none',label:'Not specified'},
   {value:'vegetarian',label:'Vegetarian (V)'},
   {value:'vegan',label:'Vegan (VG)'}
 ];
 root.RagasaanDietary={normalize,override,resolve,badge,labels,options,extraOptions,extraLimit,normalizeExtras,normalizeExtraDetail,setLogoConfig,getLogoConfig:()=>({...logos}),DEFAULT_LOGOS};
})(typeof window==='undefined'?globalThis:window);
