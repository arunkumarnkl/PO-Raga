// Email remains the default for existing contacts. A phone number alone
// does not authorise automated WhatsApp Business messaging.
export const COMMUNICATION_MODES=Object.freeze(["Email","WhatsApp","Both"]);
export function communicationMode(value){
 if(value==null||value==="")return "Email";
 if(!COMMUNICATION_MODES.includes(value))throw Error("INVALID_COMMUNICATION_MODE");
 return value;
}
export function communicationChannels(mode){
 return communicationMode(mode)==="Both"?["email","whatsapp"]:communicationMode(mode)==="WhatsApp"?["whatsapp"]:["email"];
}
export function contactCommunication(mode,optIn){
 if(optIn!==undefined&&optIn!==null&&optIn!==""&&typeof optIn!=="boolean"&&!["Yes","No"].includes(optIn))throw Error("INVALID_WHATSAPP_PERMISSION");
 return {mode:communicationMode(mode),whatsappOptIn:optIn===true||optIn==="Yes"};
}
