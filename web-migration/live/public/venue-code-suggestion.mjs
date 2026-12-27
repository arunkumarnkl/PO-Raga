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
