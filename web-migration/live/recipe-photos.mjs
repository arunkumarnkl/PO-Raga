import {generatedPhotos} from "./generated-recipe-photos.mjs";
// Small, reviewed collection of licensed photos. Fingerprints prevent a photo
// from being reused if a recipe's actual ingredients or quantities change.
export const PHOTO_FIELDS=["recipe_name","image_url","drive_file_id","source","attribution","updated_at","recipe_fingerprint"];
export const photoKey=name=>String(name||"").trim().toLowerCase();
export const fingerprint=items=>items.map(item=>[String(item.id).replace(/\.0+$/,""),Number(item.qty)]).sort((a,b)=>a[0].localeCompare(b[0])||a[1]-b[1]).map(x=>x.join(":")).join(",");
export const curatedPhotos={
 "newly wed negroni":{path:"./recipe-photos/negroni.jpg",print:"153:1,201:1,757:20,961:20,965:20",credit:"Desdealbert00 · CC BY-SA 4.0"},
 "rob roy":{path:"./recipe-photos/rob-roy.jpg",print:"169:1,202:1,552:50,961:25,970:1",credit:"TheCulinaryGeek · CC BY 2.0"},
 "white russian":{path:"./recipe-photos/white-russian.jpg",print:"180:1,181:30,201:1,700:50,950:25",credit:"Will Shenton · CC BY-SA 3.0"},
 "espresso martini":{path:"./recipe-photos/espresso.jpg",print:"177:2,180:1,202:1,271:15,700:50,950:25",credit:"Ali Waheed · CC BY-SA 4.0"}
};
const imagePattern=/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/;
export function validPhotoData(data){
 if(typeof data!=="string"||data.length>52000)return false;
 const match=data.match(imagePattern);if(!match||match[2].length%4)return false;
 let bytes;try{bytes=atob(match[2]);}catch{return false;}
 return match[1]==="jpeg"?bytes.startsWith("\xff\xd8\xff"):match[1]==="png"?bytes.startsWith("\x89PNG\r\n\x1a\n"):bytes.startsWith("RIFF")&&bytes.slice(8,12)==="WEBP";
}
export function recipePhoto(recipe,overrides){
 const key=photoKey(recipe.name),print=fingerprint([...recipe.ingredients,...recipe.glassware,...recipe.garnish]),custom=overrides.get(key);
 if(custom?.recipe_fingerprint===print){
  if(custom.source==="hidden")return null;
  if(validPhotoData(custom.image_url))return {path:custom.image_url,credit:custom.attribution||"",reference:false};
 }
 const stock=Object.hasOwn(curatedPhotos,key)?curatedPhotos[key]:null;
 if(stock?.print===print)return {path:stock.path,credit:stock.credit,reference:true};
 const generated=Object.hasOwn(generatedPhotos,key)?generatedPhotos[key]:null;
 // The live Lychee Martini uses 2 ml rose syrup vs 5 ml in the seed master.\n const equivalent=key==="lychee martini"&&print===generated?.print.replace("279:5","279:2");\n return (generated?.print===print||equivalent)?{path:"./recipe-photos/generated/"+generated.file,reference:false,illustration:true}:null;
}
