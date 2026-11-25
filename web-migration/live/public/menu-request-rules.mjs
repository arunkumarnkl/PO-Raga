/** Out-of-menu request model. All decisions are server-authorised and audit logged. */
export const REQUEST_CATEGORIES=Object.freeze(["Food","Drink","Cocktail","Mocktail"]);
export const REQUEST_STATES=Object.freeze(["Pending Ops","Needs details","Master update needed","Awaiting Menu Studio","Ready for PO review","Rejected"]);
export const REQUEST_ACTIONS=Object.freeze(["needs-details","master-update","send-to-menu-studio","verify","reject"]);
const norm=(v,max=240)=>typeof v==="string"&&v.trim().length<=max&&!/[\u0000-\u001f]/.test(v)?v.trim():(() => {throw Error("Invalid request text.");})();
const clean=(v,max)=>v==null?"":norm(v,max);
export function newMenuRequest(input,{id,actorId,at,eventSessions=[]}){
 if(!input||typeof input!=="object"||Array.isArray(input))throw Error("Invalid request.");
 const category=REQUEST_CATEGORIES.includes(input.category)?input.category:"";
 const name=clean(input.name,120),description=clean(input.description,1200);
 const session=clean(input.session,48),course=clean(input.course,65);
 const source=clean(input.source,30)||"Planner";
 if(!category||!name||!description)throw Error("Choose a category and provide the requested item name and description.");
 if(!["Planner","Client request recorded by planner"].includes(source))throw Error("Invalid request source.");
 if(!eventSessions.some(x=>x.name===session))throw Error("Choose a meal or bar session from this event.");
 if(!/^req-[0-9a-f-]{36}$/i.test(id))throw Error("Invalid request ID.");
 const audit={actorId,at,action:"submitted",status:"Pending Ops",note:""};
 return {id,category,name,description,session,course,source,allergenNote:clean(input.allergenNote,240),quantityNote:clean(input.quantityNote,240),
  status:"Pending Ops",masterType:"",masterRef:"",opsNote:"",revision:1,createdAt:at,createdBy:actorId,updatedAt:at,history:[audit]};
}
export function reviewMenuRequest(existing,{decision,masterType="",masterRef="",note=""},{actorId,at,productExists,recipeExists}){
 if(!existing||!REQUEST_ACTIONS.includes(decision))throw Error("Unknown Ops review action.");
 const noteText=clean(note,600),kind=existing.category;
 let status="",type="",ref="";
 if(decision==="verify"){
  if(["Food"].includes(kind))throw Error("Food must first be reviewed and approved through Menu Studio.");
  if(kind==="Drink"){
   if(masterType!=="Product"||!/^\d{1,8}$/.test(String(masterRef))||!productExists(String(masterRef)))
    throw Error("Choose a verified Product ID from Products.");
   type="Product";ref=String(masterRef);
  }else{
   if(masterType!=="Recipe"||!clean(masterRef,120)||!recipeExists(clean(masterRef,120)))
    throw Error("Choose an existing verified Recipe Book recipe.");
   type="Recipe";ref=clean(masterRef,120);
  }
  status="Ready for PO review";
 }else{
  if(!noteText)throw Error("Enter the Ops review note and next step.");
  status={"needs-details":"Needs details","master-update":"Master update needed","send-to-menu-studio":"Awaiting Menu Studio",reject:"Rejected"}[decision];
  if(decision==="send-to-menu-studio"&&kind!=="Food")throw Error("Menu Studio routing is for food requests.");
 }
 return {...existing,status,masterType:type,masterRef:ref,opsNote:noteText,updatedAt:at,revision:existing.revision+1,
  history:[...(existing.history||[]),{actorId,at,action:decision,status,note:noteText,masterType:type,masterRef:ref}].slice(-30)};
}
export const isPOReadyRequest=request=>request?.status==="Ready for PO review"&&(
 request.category==="Drink"&&request.masterType==="Product"&&/^\d{1,8}$/.test(request.masterRef||"")||
 ["Cocktail","Mocktail"].includes(request.category)&&request.masterType==="Recipe"&&Boolean(request.masterRef)
);
