let fallback='';
const sessionCookie='ssc_price_session';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
/** A session cookie shares the offer across tabs and OAuth returns, without persisting it into a new browser session. */
export function priceSession(){
 if(typeof window==='undefined')return '';
 const saved=document.cookie.split(';').map(x=>x.trim()).find(x=>x.startsWith(sessionCookie+'='))?.slice(sessionCookie.length+1);
 if(saved&&uuid.test(saved))return saved;
 const id=fallback||=(crypto.randomUUID());
 document.cookie=`${sessionCookie}=${id}; Path=/; SameSite=Lax${window.location.protocol==='https:'?'; Secure':''}`;
 return id;
}
export function priceSessionHeaders(){return {'x-ssc-price-session':priceSession()};}
