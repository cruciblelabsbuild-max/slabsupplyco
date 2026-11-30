import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildEmailContent,emailContentDependencies,SkipEmail} from '../lib/email/content';
import {renderEmail,promotional} from '../lib/email/templates';
const noteId='11111111-1111-4111-8111-111111111111';
const note={id:noteId,first_name:'Jamie <script>',email:'jamie@example.com',message:'Could you find a Pikachu? <script>bad()</script>',consent:true};
const deps={...emailContentDependencies,user:async()=>{throw Error('Guest notes must not require a Clerk account.');},db:()=>((async()=>[note]) as unknown as ReturnType<typeof emailContentDependencies.db>)};
test('guest contact confirmation is personal, transactional and does not echo arbitrary note content',async()=>{
 const built=await buildEmailContent('contact_received','contact:'+noteId,{noteId},deps);
 assert.equal(built.to,'jamie@example.com');assert.equal(promotional('contact_received'),false);
 const message=renderEmail('contact_received',built.data);
 assert.match(message.html,/Hi Jamie &lt;script&gt;,/);assert.match(message.text,/Our|our team/);assert.match(message.text,/reply to this email/);
 assert.doesNotMatch(message.html,/<script>|bad\(\)|Pikachu/);assert.doesNotMatch(message.html,/Unsubscribe/);
});
test('team notification includes the note safely and directs replies to the sender',async()=>{
 const built=await buildEmailContent('contact_team','contact:'+noteId,{noteId},deps);
 assert.equal(built.to,process.env.EMAIL_HELLO||'hello@slabsupply.co');assert.equal(built.replyTo,'jamie@example.com');
 const message=renderEmail('contact_team',built.data);assert.match(message.html,/Pikachu/);assert.doesNotMatch(message.html,/<script>/);assert.match(message.text,/NOTE-11111111/);
 await assert.rejects(buildEmailContent('contact_received','user_other',{noteId},deps),SkipEmail);
});
