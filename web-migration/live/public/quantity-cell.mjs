// Shared presentation only. The existing PO engines and persisted overrides remain authoritative.
export function quantityCellState(suggestion,override){
 const manual=override!==undefined&&override!==null&&override!=="";
 return {value:manual?override:suggestion,mode:manual?"manual":"suggested"};
}
export function paintQuantityCell(input,manual){
 input.dataset.quantityMode=manual?"manual":"suggested";
}
