import {test} from 'node:test';import assert from 'node:assert/strict';
import {campaignOccurrence,campaignWeek} from '../lib/email/cadence';
const start='2026-01-01T00:00:00.000Z';
test('referrals start seven days after paid membership and repeat by calendar month',()=>{
 const joined='2026-11-28T15:00:00.000Z';assert.equal(campaignOccurrence('referral_reminder',joined,start,Date.parse('2026-12-05T14:59:59Z')),null);
 assert.equal(campaignOccurrence('referral_reminder',joined,start,Date.parse('2026-12-05T15:01:00Z'))?.dueAt,'2026-12-05T15:00:00.000Z');
 assert.equal(campaignOccurrence('referral_reminder',joined,start,Date.parse('2027-01-05T15:00:00Z'))?.dueAt,'2027-01-05T15:00:00.000Z');
 assert.equal(campaignOccurrence('referral_reminder',joined,start,Date.parse('2026-12-06T15:00:00Z')),null);
});
test('month-end reminders clamp to February and return to the original day in March',()=>{
 const joined='2026-01-24T10:00:00.000Z';
 assert.equal(campaignOccurrence('referral_reminder',joined,start,Date.parse('2026-02-28T10:00:00Z'))?.dueAt,'2026-02-28T10:00:00.000Z');
 assert.equal(campaignOccurrence('referral_reminder',joined,start,Date.parse('2026-03-31T10:00:00Z'))?.dueAt,'2026-03-31T10:00:00.000Z');
});
test('weekly deals start on day three; missed periods and pre-deployment dates are not backfilled',()=>{
 const joined='2026-11-28T15:00:00.000Z';
 for(const date of ['2026-12-01T15:00:00.000Z','2026-12-08T15:00:00.000Z'])assert.equal(campaignOccurrence('member_deal_feature',joined,start,Date.parse(date))?.dueAt,date);
 assert.equal(campaignOccurrence('member_deal_feature',joined,start,Date.parse('2026-12-07T15:00:00Z')),null);
 assert.equal(campaignOccurrence('member_deal_feature',joined,'2026-12-01T16:00:00Z',Date.parse('2026-12-01T16:01:00Z')),null);
 assert.equal(campaignWeek(Date.parse('2026-12-06T12:00:00Z')),'2026-11-30');
});
