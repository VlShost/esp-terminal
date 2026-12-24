import test from 'node:test';import assert from 'node:assert/strict';
import {compareProfile,validateProfiles,readPlan,profileApplicable} from '../src/configuration-profiles.ts';
const p=validateProfiles([{id:'demo',name:'Network profile',model:'R3',values:{'0242':'example','0246':'1234'}}])[0];
const o=(value:string)=>({value,source:'read',receivedAt:'now'});
test('only explicitly included fields are compared and read; no writes or identifiers',()=>{
 const obs={model:o('uTrack R3'),'param:0242':o('example'),'param:0246':o('5678')};
 assert.deepEqual(compareProfile(p,obs,true).map(x=>x.status),['match','unmanaged','different']);
 assert.equal(readPlan(p),'getparam 0242\ngetparam 0246');assert.equal(profileApplicable(p,'uTrack R2'),false);
 assert.deepEqual(compareProfile(p,obs,false).map(x=>x.status),['unavailable','unmanaged','unavailable']);
 assert.equal(compareProfile(p,{model:o('uTrack R3')},true)[0].status,'unread');
});
test('invalid ports, unknown fields and command separators are rejected',()=>{
 for(const values of [{'0246':'65536'},{'0246':'0'},{'0242':'x;cpureset'},{'0001':'device id'}])assert.throws(()=>validateProfiles([{...p,values}]));
});
