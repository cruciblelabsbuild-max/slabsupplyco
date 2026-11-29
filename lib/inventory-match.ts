import {normalized} from './inventory-import-input';
/** Common spreadsheet shorthand maps to the same expansion, never to another language. */
export function canonicalSet(value:string){
 const key=normalized(value).replace(/blackstar/g,'').replace(/promotional|promotions|promos?/g,'promo');
 const aliases:Record<string,string>={svpromo:'scarletvioletpromo',svppromo:'scarletvioletpromo',svpp:'scarletvioletpromo',svp:'scarletvioletpromo',scarletvioletpromo:'scarletvioletpromo',swshpromo:'swordshieldpromo',swshp:'swordshieldpromo',swordshieldpromo:'swordshieldpromo',smp:'sunmoonpromo',smpromo:'sunmoonpromo',sunmoonpromo:'sunmoonpromo',xyp:'xypromo',mep:'megaevolutionpromo',meppromo:'megaevolutionpromo'};
 return aliases[key]||key;
}
export function sameSet(a:string,b:string,id=''){
 const left=canonicalSet(a),right=canonicalSet(b);
 return !!left&&(normalized(a)===normalized(id)||left.includes('promo')===right.includes('promo')&&(left===right||Math.min(left.length,right.length)>=5&&(left.includes(right)||right.includes(left))));
}
export function sourceNameTerm(name:string,number:string,set:string){
 let term=name.split('#')[0].split(' · ')[0].replace(/\b(?:holo|reverse|full art|1st edition)\b/ig,'').trim();
 if(number)term=term.replace(new RegExp('(?:^|\\s)'+number.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?=\\s|$)','i'),' ').trim();
 if(set&&term.toLowerCase().endsWith(set.toLowerCase()))term=term.slice(0,-set.length).trim();
 return term.replace(/^[,·\s-]+|[,·\s-]+$/g,'').trim();
}
export function matchesSourceName(name:string,term:string){
 const card=normalized(name),query=normalized(term);
 if(card===query||query.length>=4&&card.includes(query))return true;
 // A single misspelling is useful inside an already selected set, without guessing the card.
 if(Math.min(card.length,query.length)<5||Math.abs(card.length-query.length)>1)return false;
 let previous=Array.from({length:card.length+1},(_,i)=>i);
 for(let i=1;i<=query.length;i++){const row=[i];for(let j=1;j<=card.length;j++)row[j]=Math.min(row[j-1]+1,previous[j]+1,previous[j-1]+Number(query[i-1]!==card[j-1]));previous=row;}
 return previous[card.length]<=1;
}
