import {test} from 'node:test';
import assert from 'node:assert/strict';
import {monthlyGrailRelease,nextMonthlyGrailRelease,countdown,grailCalendar} from '../lib/grail-release';
test('monthly grails open on the 25th at noon New York, following daylight saving and year rollover',()=>{
 assert.equal(monthlyGrailRelease('2026-12'),'2026-12-25T17:00:00.000Z');assert.equal(monthlyGrailRelease('2026-07'),'2026-07-25T16:00:00.000Z');
 assert.equal(nextMonthlyGrailRelease(new Date('2026-12-25T16:59:59Z')).month,'2026-12');assert.equal(nextMonthlyGrailRelease(new Date('2026-12-25T17:00:00Z')).month,'2027-01');
 assert.equal(nextMonthlyGrailRelease(new Date('2026-11-27T12:00:00Z')).month,'2026-12');
 for(const month of ['2026-00','2026-13','2026-1','x','2026-12\r\nURL:bad'])assert.throws(()=>monthlyGrailRelease(month));
});
test('countdown reaches zero exactly, never rolls negative, and exposes four stable units',()=>{
 assert.deepEqual(countdown('2026-12-25T17:00:00Z',new Date('2026-12-24T15:58:57Z')),{days:1,hours:1,minutes:1,seconds:3});
 assert.deepEqual(countdown('2026-12-25T17:00:00Z',new Date('2026-12-25T17:00:00Z')),{days:0,hours:0,minutes:0,seconds:0});
 assert.equal(countdown('2026-12-25T17:00:00Z',new Date('2027-01-01T00:00:00Z')).seconds,0);
});
test('calendar downloads carry the actual UTC release, stable event identity and a 15-minute reminder',()=>{
 const ics=grailCalendar('2026-12');assert.match(ics,/UID:grail-2026-12@slabsupply.co\r\n/);assert.match(ics,/DTSTART:20261225T170000Z/);assert.match(ics,/TRIGGER:-PT15M/);assert.match(ics,/URL:https:\/\/www.slabsupply.co\/drops/);
 const changed=grailCalendar('2026-12','2026-12-25T18:00:00Z');assert.match(changed,/DTSTART:20261225T180000Z/);assert.match(changed,/DTEND:20261225T190000Z/);
});
