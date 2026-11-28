const themes=[['Vintage',/\bvintage\b|\bwotc\b|base set|neo genesis|jungle|fossil/],['Japanese cards',/\bjapanese\b|\bjpn\b/],['Illustration rares',/illustration rare|\bsir\b|\bart rare\b/],['Promos',/\bpromos?\b/],['151',/\b151\b/],['Team Rocket',/team rocket/],['Alternate art',/alternate art|alt art/],['Modern',/\bmodern\b|scarlet|violet/],['Full art',/full art/],['PSA 10',/psa\s*10/],['CGC Pristine',/cgc\s*pristine/]] as const;
export function summarizeMemberInterests(profiles:{favoritePokemon?:unknown;collectingFocus?:unknown}[]){
 const favorites=new Map<string,{name:string;count:number}>(),focus=new Map<string,number>();let completed=0;
 for(const profile of profiles){
  const favorite=typeof profile.favoritePokemon==='string'?profile.favoritePokemon.trim().replace(/\s+/g,' ').slice(0,60):'',text=typeof profile.collectingFocus==='string'?profile.collectingFocus.normalize('NFKC').toLowerCase():'';
  if(favorite||text.trim())completed++;
  for(const name of new Set(favorite.split(/[,;/&]|\band\b/i).map(s=>s.trim().toLowerCase()).filter(Boolean))){const existing=favorites.get(name);favorites.set(name,{name:existing?.name||name.replace(/\b\p{L}/gu,s=>s.toUpperCase()),count:(existing?.count||0)+1});}
  for(const [name,pattern] of themes)if(pattern.test(text))focus.set(name,(focus.get(name)||0)+1);
 }
 return {completed,total:profiles.length,favorites:[...favorites.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name)).slice(0,10),themes:[...focus].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count).slice(0,8)};
}
