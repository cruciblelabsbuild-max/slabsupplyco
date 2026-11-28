import {catalog} from "./catalog";
export const grailTiers = [
  {id:"1000-plus",label:"$1,000+"},
  {id:"around-500",label:"Around $500"},
  {id:"200-under",label:"$200 and under"},
] as const;
export type GrailTier=typeof grailTiers[number]["id"];
const photographed=(slug:string,tier:GrailTier)=>{
 const card=catalog.find(c=>c.slug===slug)!;
 return {id:card.slug,name:card.name,set:card.set,grade:card.grade,image:card.image,tier};
};
// Additional candidate art: images.pokemontcg.io/swsh7/{215,180}_hires.png and swsh8/245_hires.png.
// Budget bands describe sourcing targets, not quoted offers or checkout prices.
export const defaultGrailCandidates=[
 photographed("151-charizard","1000-plus"),
 {id:"umbreon-vmax-215-psa9",name:"Umbreon VMAX #215",set:"Evolving Skies",grade:"PSA 9",image:"/cards/grails/umbreon-vmax-215.png",tier:"1000-plus"},
 photographed("grey-felt-pikachu","1000-plus"),
 {id:"espeon-v-180-psa10",name:"Espeon V #180",set:"Evolving Skies",grade:"PSA 10",image:"/cards/grails/espeon-v-180.png",tier:"around-500"},
 {id:"dragonite-v-192-psa9",name:"Dragonite V #192",set:"Evolving Skies",grade:"PSA 9",image:"/cards/grails/dragonite-v-192.webp",tier:"around-500"},
 {id:"charmander-168-psa10",name:"Charmander #168",set:"Scarlet & Violet—151",grade:"PSA 10",image:"/cards/grails/charmander-168.webp",tier:"around-500"},
 {id:"celebi-v-245-psa9",name:"Celebi V #245",set:"Fusion Strike",grade:"PSA 9",image:"/cards/grails/celebi-v-245.png",tier:"200-under"},
 {id:"charmander-168-psa9",name:"Charmander #168",set:"Scarlet & Violet—151",grade:"PSA 9",image:"/cards/grails/charmander-168.webp",tier:"200-under"},
 {id:"suicune-v-gg38-psa9",name:"Suicune V #GG38",set:"Crown Zenith · Galarian Gallery",grade:"PSA 9",image:"/cards/grails/suicune-v-gg38.webp",tier:"200-under"},
] satisfies {id:string;name:string;set:string;grade:string;image:string;tier:GrailTier}[];
// User-approved November review selection. These are editorial previews, not
// acquired stock: no reservation, release timestamp or availability is invented.
export const monthlyGrailFeatures={
 "2026-12":["neo-genesis-lugia"],
 "2026-11":["neo-genesis-lugia","jungle-snorlax","evolutions-charizard"],
} as Record<string,string[]>;
export function grailFeatures(month:string){
 return (monthlyGrailFeatures[month]||[]).flatMap(slug=>{const card=catalog.find(c=>c.slug===slug);return card?[{...card,...(slug==="neo-genesis-lugia"&&month==="2026-12"?{image:"/cards/grails/lugia-neo-genesis.webp",description:"Some cards feel like an introduction to a bigger world. For us, Lugia is one of them. It brings back the moment Pokémon stretched beyond the places and faces we knew, and Johto arrived with its own mysteries, its own rhythm, and a silver silhouette that was impossible to forget.\n\nThat is where this month’s selection begins. When we build a shelf, we come back to a simple question: would we still stop to look at this if nobody else were watching? A grail should make you happy to see it again, long after the excitement of finding it.\n\nWith the original Neo Genesis Lugia, the answer is easy. There is a wonderful restraint to the artwork. The cool blue setting gives the card room to breathe, while Lugia seems to move beyond the edges of the illustration. Turn a holo like this in the light and it asks for another moment of your attention. It does not need much more than that.\n\nWe also love what it represents in a collection. A familiar favorite can sit beside a new discovery. A card you remember wanting years ago can find its way into the same binder, display, or shelf as the cards you collect today. The best collections are full of those little connections; they tell you something about the person who made them.\n\nWe chose a PSA 8 for this selection because the number on the label is only one part of the story. The card, the edition, the artwork, and the feeling of finally making room for it matter too. There is something especially satisfying about a collection built around the cards you want to live with, rather than a checklist someone else has written.\n\nThat is the spirit behind our grail drops. We want to slow down, give one special card its moment, and tell you why it caught our attention. Some months the connection will be a memory. Other months it will be an artist, an unexpected detail, or a card we cannot quite stop thinking about.\n\nFor December, it is Lugia. If this card brings you back to your own first trip through Johto—or simply makes you want to look a little closer—we hope you will enjoy spending a moment with it as much as we have."}:{}),stock:"preview"}]:[];});
}
