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
 "2026-12":["topsun-charizard-blue-back"],
 "2026-11":["neo-genesis-lugia","jungle-snorlax","evolutions-charizard"],
} as Record<string,string[]>;
const firstGrailLetter = [
 "We couldn’t begin our grail drops with anything but a Charizard. For our first selection, we chose the Japanese Topsun Charizard #006, Blue Back, graded PSA 7—a familiar face from a wonderfully different corner of Pokémon’s early years.",
 "There are Pokémon we like, and then there are the ones that take us straight back. Charizard does that. Back to a binder opened on a bedroom floor. A playground trade discussed as seriously as anything in the world. The friend who said they had one, and the moment you finally got to see it. Before we knew about populations or price charts, we knew which cards made our hearts beat a little faster.",
 "Charizard was so often that card. It was the final evolution we wanted to reach, the silhouette we recognized from across a room, the name that made everyone lean a little closer. Not every collector has the same story, but so many of our stories seem to find their way back to it.",
 "This Topsun version brings that feeling back without simply repeating the Charizard many of us first chased. Here, Charizard stands against a vivid red field filled with little Pokémon silhouettes. The blue wings, the curling flame, the open mouth: there is an exuberance to it that feels closer to meeting a favorite character than studying a valuable collectible. We love that.",
 "Turn it over and the Blue Back gives this edition its name. This is the numbered #006 version, distinct from the no-number printing. Those details belong in the story because part of the pleasure of collecting is learning to see the differences—and finding that a character you have known for years can still show you something new.",
 "That is why this felt right for the beginning. A first grail should say something about the selections that will follow. We want to find cards that connect a memory with a discovery: something you already love, seen in a way that makes you look again. For a longtime Topsun collector, this may be an old want. For someone new to the set, it may be the start of a different kind of collection.",
 "We chose a PSA 7 because the feeling comes before the pursuit of a perfect ten. The grade is part of the choice, clearly stated. But the reason we kept coming back was Charizard itself, the bold design, and the way this card holds onto that early sense of excitement. A grail can be a card you are happy to see again and again, rather than a number you are trying to improve.",
 "We hope opening this first reveal brings a little of that excitement back. The pause before turning over a new card. The wish that it might be the one. The simple pleasure of finding something you want to keep. We couldn’t think of a better Pokémon to begin with. Here’s to Charizard—and to all the discoveries still ahead of us.",
].join("\n\n");
export function grailFeatures(month:string){
 return (monthlyGrailFeatures[month]||[]).flatMap(slug=>{const card=catalog.find(c=>c.slug===slug);return card?[{...card,...(slug==="topsun-charizard-blue-back"&&month==="2026-12"?{description:firstGrailLetter}:{}),stock:"preview"}]:[];});
}
