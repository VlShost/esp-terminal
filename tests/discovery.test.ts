import test from 'node:test';import assert from 'node:assert/strict';
import {Discovery,SNAPSHOT_COMMANDS,supportedModel} from '../src/discovery.ts';
import {payload} from '../src/protocol.ts';
test('port may open without tracker: only probes every 3s until recognized, snapshot once',()=>{
 const d=new Discovery();d.start(true,0);
 assert.equal(d.take(0,true)?.action,'probe');assert.equal(d.take(2999,true),null);assert.equal(d.take(3000,true)?.action,'probe');
 d.observeIdentity('uTrack R3');const a=d.take(3010,true)!;assert.equal(a.action,'snapshot');assert.equal(d.take(3020,true),null);d.complete(a.action,a.generation,true);assert.equal(d.state,'requested');assert.equal(d.take(10000,true),null);
 assert.equal(payload(SNAPSHOT_COMMANDS,'block','CR'),'flush\rgetver\rgetstatus\rgetgps\rgetio\rjrninfo\rtm\r');
});
test('unknown model never receives flush, manual activity delays probe, stop invalidates callbacks',()=>{
 const d=new Discovery();d.start(true,0);d.deferManual(0);assert.equal(d.take(1000,true),null);assert.equal(d.take(2000,false),null);assert.equal(d.take(2000,true)?.action,'probe');
 d.observeIdentity('example');assert.equal(d.state,'unsupported');assert.equal(d.take(10000,true),null);
 d.start(true,10000);d.observeIdentity('uTrack R2');const a=d.take(10000,true)!;d.stop();d.complete(a.action,a.generation,true);assert.equal(d.state,'off');assert.equal(supportedModel('uTrack R4'),undefined);
});
test('disabled discovery sends nothing and failed full snapshot is not retried automatically',()=>{
 const d=new Discovery();d.start(false,0);d.observeIdentity('uTrack R2');assert.equal(d.take(1,true),null);d.setEnabled(true,2);const a=d.take(2,true)!;d.complete(a.action,a.generation,false);assert.equal(d.state,'failed');assert.equal(d.take(20000,true),null);
});
