import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bagStorageKey,legacyBagKey,prepareBag,savedBag,saveBag} from '../lib/bag-storage';
function storage(){const data=new Map<string,string>();return {getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>{data.set(key,value);},removeItem:(key:string)=>{data.delete(key);}};}
test('account bags are invisible to guests and other accounts but retained for the owner',()=>{
 const store=storage();saveBag(store,'user_one',['launch-psyduck']);prepareBag(store,null);
 assert.deepEqual(savedBag(store,null),[]);assert.deepEqual(savedBag(store,'user_two'),[]);assert.deepEqual(savedBag(store,'user_one'),['launch-psyduck']);
});
test('guest picks merge into the signing-in account once, without returning after sign-out',()=>{
 const store=storage();saveBag(store,null,['launch-psyduck']);saveBag(store,'user_one',['launch-flareon']);prepareBag(store,'user_one');
 assert.deepEqual(savedBag(store,'user_one'),['launch-flareon','launch-psyduck']);assert.deepEqual(savedBag(store,null),[]);
 prepareBag(store,null);prepareBag(store,'user_two');assert.deepEqual(savedBag(store,'user_two'),[]);
});
test('unowned legacy bags and malformed saved values cannot appear in a guest bag',()=>{
 const store=storage();store.setItem(legacyBagKey,'["launch-psyduck"]');prepareBag(store,null);assert.equal(store.getItem(legacyBagKey),null);assert.deepEqual(savedBag(store,null),[]);
 store.setItem(bagStorageKey(null),'broken');assert.deepEqual(savedBag(store,null),[]);
});
