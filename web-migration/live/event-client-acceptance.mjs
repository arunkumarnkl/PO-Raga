 // Evidence verifies the currently saved material revision, never a new unsaved draft.
export function validateClientAcceptance({approved,previous,revised,evidence,canEdit}){
 if(!approved)return null;
 if(!canEdit||typeof evidence!=="string"||!evidence.trim()||evidence.length>500||/[\x00-\x1f]/.test(evidence))return {error:"CLIENT_APPROVAL_EVIDENCE_REQUIRED",status:403};
 if(!previous||revised)return {error:"SAVE_EVENT_SHEET_BEFORE_CLIENT_APPROVAL",status:409};
 return null;
}
