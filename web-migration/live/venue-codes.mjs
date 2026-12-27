// Approved 27 December 2026. Master keys remain unchanged.
export const approvedCodes=Object.freeze({
 "1": "ADPL",
 "2": "ASHR",
 "3": "BICK",
 "4": "BORH",
 "5": "BOTM",
 "6": "BRAX",
 "7": "BURN",
 "8": "CPGC",
 "9": "CPMA",
 "10": "DVWP",
 "11": "DVBE",
 "12": "DVBH",
 "13": "DITM",
 "14": "EHPK",
 "15": "FWPK",
 "16": "FWPM",
 "17": "FENN",
 "18": "FROY",
 "19": "GTOH",
 "20": "HZCH",
 "21": "HEDH",
 "22": "HESH",
 "23": "HITF",
 "24": "HIPL",
 "25": "HISP",
 "26": "HWAL",
 "27": "HIWT",
 "28": "HIWE",
 "29": "HNPH",
 "30": "HRCH",
 "31": "IHCL",
 "32": "ICLO",
 "33": "ICPL",
 "34": "JMGB",
 "35": "JMGG",
 "36": "LHMH",
 "37": "LMGS",
 "38": "MDLA",
 "39": "MRPK",
 "40": "MICK",
 "41": "MGLH",
 "42": "MPGC",
 "43": "NHMU",
 "44": "NMYM",
 "45": "NHAM",
 "46": "OAKH",
 "47": "OAPH",
 "48": "OFFP",
 "49": "ORNC",
 "50": "OGGS",
 "51": "PQHA",
 "52": "PEND",
 "53": "REBR",
 "54": "RRHR",
 "55": "ROSW",
 "56": "SGPL",
 "57": "SOTF",
 "58": "SOPH",
 "59": "SYHC",
 "60": "SYHM",
 "61": "DILY",
 "62": "TGBR",
 "63": "LANG",
 "64": "TOSH",
 "65": "RHGH",
 "66": "TLHR",
 "67": "VAMU",
 "68": "WADD",
 "69": "FOUR",
 "70": "MOHP"
});
export function suggestVenueCode(name,used=new Set()){
 const words=String(name||'').normalize('NFKD').toUpperCase().match(/[A-Z]+/g)||[];
 if(!words.length&&!String(name||'').trim())return '';
 const raw=words.join('')||'HALL',initials=words.map(w=>w[0]).join('');
 const prefix=words.length===2?words.map(w=>w.slice(0,2)).join(''):words.length>=3?initials:raw;
 for(const s of [prefix,raw,initials+raw]){
  const code=s.slice(0,4).padEnd(4,'X');if(!used.has(code))return code
 }
 for(let k=1;k<=4;k++)for(let n=0;n<26**k;n++){
  let code=prefix.padEnd(4,'X').slice(0,4-k);
  for(let j=k-1;j>=0;j--)code+=String.fromCharCode(65+Math.floor(n/26**j)%26);
  if(!used.has(code))return code
 }
 throw Error('No available venue codes')
}
export function displayCode(v,profile={}){
 const approved=approvedCodes[v.id];
 if(typeof approved==='string')return approved;
 for(const value of [profile?.shortCode,v.shortCode])if(/^[A-Z]{4}$/.test(value||''))return value;
 return suggestVenueCode(profile?.name||v.name,new Set(Object.values(approvedCodes)))
}
export function reservedCodes(venues,data,exclude){
 const used=new Set(Object.values(approvedCodes));
 for(const v of [...venues,...(data.temporaryVenues||[])])if(v.id!==exclude)used.add(displayCode(v,data.venueProfiles?.[v.id]));
 return used
}
