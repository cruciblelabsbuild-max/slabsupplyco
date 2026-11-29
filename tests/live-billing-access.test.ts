import test from 'node:test';
import assert from 'node:assert/strict';
import {GET,POST} from '../app/api/internal/live-billing/route';
test('live billing verification rejects missing, short and incorrect worker credentials before accessing Stripe',async()=>{
 const saved=process.env.CRON_SECRET;
 try{
  process.env.CRON_SECRET='short';
  assert.equal((await GET(new Request('https://www.slabsupply.co/api/internal/live-billing',{headers:{authorization:'Bearer short'}}))).status,401);
  process.env.CRON_SECRET='a'.repeat(40);
  for(const authorization of ['',`Bearer ${'b'.repeat(40)}`]){
   assert.equal((await GET(new Request('https://www.slabsupply.co/api/internal/live-billing',{headers:{authorization}}))).status,401);
   assert.equal((await POST(new Request('https://www.slabsupply.co/api/internal/live-billing',{method:'POST',headers:{authorization},body:'{}'}))).status,401);
  }
  const headers={authorization:`Bearer ${process.env.CRON_SECRET}`,'content-type':'application/json'};
  assert.equal((await POST(new Request('https://www.slabsupply.co/api/internal/live-billing',{method:'POST',headers,body:JSON.stringify({operation:'charge',requestId:'not-valid'})}))).status,400);
 }finally{if(saved===undefined)delete process.env.CRON_SECRET;else process.env.CRON_SECRET=saved;}
});
