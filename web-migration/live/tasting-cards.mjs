// Shared tasting selections. Dish and allergen information comes from Dish Master.
const sections={
 Punjabi:{
 'Chaat':['Aloo Tikki Ragda Chaat','Aloo Papdi Chaat','Kale Patta Chaat'],
 'Starters / Canapé · Non-vegetarian':['Murgh Hariyali Tikka','Chicken Kali Mirch Tikka','Chicken Lal Bagh Tikka','Chettinad Chicken Croquettes','Lamb Pardah','Lamb Tikka Mulayam','Adarki Lamb Chops','Fish Amritsari','Raga Chicken'],
 'Starters / Canapé · Vegetarian':['Amritsari Tikki','Vegetable Bullet Kebab','Paneer Roll','Desi Aranchini','Gobi Manchurian','Chennai Mini Idli','Paneer Pasanda','Paneer Chilli Manchurian','Hara Bhara Slider','Jungle Bhajia','Mogo Masala','Achari Paneer Tikka','Chilli Cheese Toast'],
 'Main Course':['Chicken Changezi','Chicken Tava Tak-a-Tak','Murgh Makhni','Railway Lamb Curry','Mahi Tawa Masala','Lamb Chilly Masala','Bharwan Baingan & Aloo','Bhindi Benarsi','Palak Aloo','Paneer Karahi','Aloo Benarsi','Paneer Lababdar','Banarsi Kofta','Vegetable Jalfrezi','Tinda Taka Tak','Daal Bukhara','Daal Jalandhri','Pulao Rice','Dhaniya Nan'],
 'Dessert':["Chef's choice"]
 },
 Gujrati:{
 'Farsan':['Khandvi','Patra','Peas Kachori','Mixed Bhajia','Dhokra','Kaju Corn Roll','Peas Pattice','Gujrati Samosa'],
 'Main Course':['Batata Rasawala Saak','Batata Suki Bhaji Saak','Undhiyu','Turvar And Ringan Saak',"Pea’s Ringan And Aloo Saak",'Turya Patra Saak','Rajma Sweetcorn Saak','Kaju Sweetcorn Saak','Methi Corn Saak','Tindora Capsicum Saak','Kala Chana','Vaal Shaak','Gujarathi Daal','Kadhi'],
 'Dessert':['Mohanthal','Shrikhand']
 },
 Express:{
 'Starters':['Aloo Tikki Ragda Chaat','Murgh Hariyali Tikka','Vegetable Bullet Kebab','Paneer Roll'],
 'Main Course':['Murgh Makhni','Paneer Karahi','Daal Bukhara','Pulao Rice'],
 'Dessert':['Shrikhand']
 }
};
const normalize=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
export async function tastingCards(db){
 const {results}=await db.prepare('SELECT id,name,data_json FROM ms_dishes WHERE archived=0').all();
 const byName=new Map();
 for(const d of results){const k=normalize(d.name);byName.set(k,[...(byName.get(k)||[]),d]);}
 return Object.entries(sections).map(([name,groups])=>({
  id:'tasting-'+name.toLowerCase(),title:name+' Tasting Menu',menuType:'Tasting',suggested:name==='Express',
  dishes:Object.entries(groups).flatMap(([section,items])=>items.map(name=>{
   const matches=byName.get(normalize(name))||[],d=matches.length===1?matches[0]:null;
   let data={};try{data=JSON.parse(d?.data_json||'{}')}catch{}
   return {name:d?.name||name,section,dishId:d?.id||null,matchStatus:d?'Exact Match':'Review required',
    allergens:d?(data.allergens||[]):[],mayContain:d?(data.mayContain||[]):[],dietaryType:d?data.dietaryType:null};
  }))
 }));
}

export function eligibleTastingCard(card,slotCuisine){
 const tag=normalize(slotCuisine);
 if(['multicuisine','spltastings','specialtasting','specialtastings','special'].includes(tag))return true;
 if(['express','expresstasting'].includes(tag))return card.id==='tasting-express';
 if(['punjabi','gujrati','gujarati'].includes(tag))return card.id==='tasting-'+(tag==='gujarati'?'gujrati':tag);
 return false;
}
export function tastingCardText(card){
 return card.title+'\n'+card.dishes.map(d=>d.section+' · '+d.name).join('\n');
}
