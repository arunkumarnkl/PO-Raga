export const EMAIL_ROUTING_DEFAULTS=Object.freeze({
 staffingTo:"Kumar@ragasaan.com",
 poTo:"eventsteam4@ragasaan.com"
});
export function normalizeEmailList(value){
 if(typeof value!=="string")return null;
 const list=value.split(/[;,]/).map(item=>item.trim()).filter(Boolean);
 if(!list.length||list.length>10||list.some(item=>item.length>254||!/^[^\\s@,;]+@[^\\s@,;]+\\.[^\\s@,;]+$/.test(item)))return null;
 return [...new Set(list)].join(", ");
}
