export const scannerSurfaces=['home','membership','shop','product'] as const;
export type ScannerSurface=typeof scannerSurfaces[number];
export function scannerSurface(path:string):ScannerSurface{return path==='/membership'?'membership':path==='/shop'?'shop':path.startsWith('/shop/')?'product':'home';}
const conversations={
 home:{welcome:'Hey, welcome to Slab Supply! We’re collectors, too. What would you like to know?',prompts:['What is Slab Supply?','What’s included in membership?'],placeholder:'Ask about Slab Supply…'},
 membership:{welcome:'Wondering if membership is worth it for you? Happy to talk through the card savings, monthly grail drops, trade-ins, and other member perks.',prompts:['How does the value add up?','What does membership cost?'],placeholder:'Ask about the membership…'},
 shop:{welcome:'Looking for your next card? Tell me what you’re into, or ask me about the member prices.',prompts:['How do member prices work?','Help me explore the cards'],placeholder:'Ask about member deals…'},
 product:{welcome:'Anything you’d like to know about this card or the member price?',prompts:['How do member prices work?','Do cards ship in these holders?'],placeholder:'Ask about this card…'},
} as const;
export const scannerConversation=(surface:ScannerSurface)=>conversations[surface];
export function scannerSurfaceInstructions(surface:ScannerSurface){
 if(surface==='membership')return 'The visitor is on the membership page. Focus on WHY the membership may be valuable for how they collect: actual public card savings, eligible trade-in credit, and perks they would use. Help them weigh value and membership cost without guaranteeing savings. When interests are unclear, ask whether they mostly buy, trade, or both. If they answer that question, acknowledge their interest by selecting the relevant value/trade/card facts, using a current card example only if it fits; don’t simply ask the same question again. Do not repeat a company introduction unless asked. A basic benefits or greeting turn is not a reason to show an offer.';
 if(surface==='shop'||surface==='product')return 'The visitor is browsing public card listings. Help them find the right card or understand member pricing and original holders. Specific card facts must match current supplied listings. Explain membership when it becomes relevant; do not turn every card question into an enrollment pitch.';
 return 'The visitor is on the homepage and may not know Slab Supply. Introduce the company and who it is for, be welcoming, and learn what interests them. Explain how membership connects to their interests before moving toward joining. Do not lead with a coupon, price, or signup steps when they simply ask who we are.';
}
