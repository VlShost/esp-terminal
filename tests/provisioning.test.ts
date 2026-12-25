import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_TEMPLATE,provisioningPlan,validateTemplate} from '../src/provisioning.ts';
const input={imei:'123456789012345',sn:'6001',port:'',template:DEFAULT_TEMPLATE};
test('initial configuration: identity, exact default block, SN, erase, reset, readback',()=>{
 const plan=provisioningPlan(input);
 assert.equal(plan[0].command,'at+egmr=1,7,"123456789012345"');
 assert.equal(plan[1].command,DEFAULT_TEMPLATE);
 assert.equal(plan[1].command.split('\n').length,15);
 assert.equal(plan[2].command,'setparam -31 6001');
 assert.equal(plan[3].command,'deleterecords');
 assert.equal(plan[4].command,'cpureset');
 assert.match(plan[5].command,/getparam -198/);
 assert.doesNotMatch(plan[5].command,/getparam 0246/);
 assert.equal(provisioningPlan({...input,port:'1234'})[2].command,'setparam -31 6001\nsetparam 0246 1234');
});
test('reject invalid identity, port, injected commands or duplicate reserved parameters',()=>{
 for(const variant of [{imei:'123;cpureset'},{sn:'0'},{port:'65536'},{template:'setparam -031 6001'},{template:'setparam 246 1234'},{template:'setparam 11 600;cpureset'},{template:'setparam 11 1\nsetparam 011 2'},{template:'deleterecords'}])assert.throws(()=>provisioningPlan({...input,...variant}));
 assert.equal(validateTemplate(' // note\r\nsetparam 0242 internet\r\n'),'setparam 0242 internet');
});
