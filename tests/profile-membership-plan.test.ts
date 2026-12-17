import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
import {isValidElement,type ReactNode} from 'react';
import ProfileMembership from '../components/club/ProfileMembership';
const text=(node:ReactNode):string=>typeof node==='string'||typeof node==='number'?String(node):Array.isArray(node)?node.map(text).join(''):isValidElement<{children?:ReactNode}>(node)?text(node.props.children):'';
test('profile prices preserve verified paid amounts while inactive signup uses the current annual rate',()=>{
 mock.timers.enable({apis:['Date'],now:Date.parse('2027-01-02T12:00:00Z')});
 try{
  const inactive=text(ProfileMembership({state:'none',portalUrl:null}));assert.match(inactive,/\$149\.99\/year/);
  const legacy=text(ProfileMembership({state:'active-test',plan:'annual',recurringCents:14900,interval:'year',renewsAt:1900000000,portalUrl:null}));assert.match(legacy,/\$149\/year/);assert.doesNotMatch(legacy,/149\.99/);
  const monthly=text(ProfileMembership({state:'active-test',plan:'monthly',recurringCents:1999,interval:'month',renewsAt:1900000000,portalUrl:null}));assert.match(monthly,/\$19\.99\/month/);assert.match(monthly,/Monthly membership/);
 }finally{mock.timers.reset();}
});
