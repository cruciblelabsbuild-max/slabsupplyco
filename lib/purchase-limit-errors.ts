export function purchaseLimitMessage(error:unknown){
 const message=error instanceof Error?error.message:'';
 if(message.includes('PURCHASE_LIMIT_GRAIL_UNAVAILABLE'))return 'This grail is not available for purchase yet.';
 if(message.includes('PURCHASE_LIMIT_REPEAT'))return 'You can purchase one copy of each listing per rolling 30 days. Please remove the additional copy from your bag.';
 if(message.includes('PURCHASE_LIMIT_GRAIL'))return 'You can purchase one grail per monthly drop. Please review your bag.';
 const cap=message.match(/PURCHASE_LIMIT_DEALS:(\d+)/);
 if(cap)return `Your purchase limit is ${cap[1]} member-deal cards per rolling 30 days. Please reduce your bag or return after earlier purchases leave that window.`;
 return null;
}
