import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import BagMembershipRow from '../components/club/BagMembershipRow';

test('included membership is a display-only row with four benefits and no duplicate billing controls',()=>{
 const html=renderToStaticMarkup(createElement(BagMembershipRow,{included:true}));
 assert.match(html,/Annual Slab Supply Membership/);assert.equal((html.match(/<li>/g)||[]).length,4);
 for(const copy of ['Below retail prices on eligible graded Pokémon cards','Up to 100% of fair market value in store credit on eligible trades','Member-only grail drops every month','Select member perks, including one Collect-A-Con ticket per membership year'])assert.ok(html.includes(copy));
 assert.match(html,/class="brand-mark"/);assert.doesNotMatch(html,/<(?:a|button|input)\b|\$|149|99|renews/i);
 assert.equal(renderToStaticMarkup(createElement(BagMembershipRow,{included:false})), '');
});
