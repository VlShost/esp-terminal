import test from 'node:test';
import assert from 'node:assert/strict';
import {ConfigurationReads} from '../src/configuration-reads.ts';
import {groupDeviceData,isConfigurationGroup} from '../src/device-data.ts';
const at='2026-01-01T00:00:00.000Z',ms=Date.parse(at),later='2026-01-01T00:00:00.050Z';
const sample='000000000000000, 00000000000000000000, example-apn, none, none, example.invalid, 1234, 0';
test('flush is parsed only after explicit request; identity and SIM are not configuration',()=>{
 const c=new ConfigurationReads();assert.deepEqual(c.observe(sample,later),{});
 c.noteTx('flush \r',1,ms,'block');
 assert.deepEqual(c.observe('00:00:00 JRN: log by cmd flush',later),{});
 const o=c.observe(sample,later);
 assert.equal(o['param:0242'].value,'example-apn');assert.equal(o['param:0245'].value,'example.invalid');assert.equal(o['param:0246'].value,'1234');
 assert.equal(o['flush:4'].group,'flush-unclassified');assert.equal(o['flush:8'].value,'0');
 assert.deepEqual(groupDeviceData(o).filter(g=>isConfigurationGroup(g.id)).map(g=>g.id),['configuration-network','flush-unclassified']);
 assert.deepEqual(c.observe(sample,later),{});
});
test('getparam matches requested ID, accepts normalized number and does not mistake unrelated numeric lines for data',()=>{
 const c=new ConfigurationReads();c.noteTx('getparam 0246\rgetparam 903\r',2,ms,'block');
 assert.deepEqual(c.observe('0245 wrong',later),{});
 const a=c.observe('0246 4321',later);assert.equal(a['param:0246'].group,'configuration-network');assert.equal(a['param:0246'].command,'getparam 0246');
 const b=c.observe('0903 30',later);assert.equal(b['param:0903'].group,'configuration');
 assert.deepEqual(c.observe('0246 repeat',later),{});
});
test('expired, cancelled, raw and reset requests do not parse unrelated responses',()=>{
 const c=new ConfigurationReads();c.noteTx('getparam 0246\r',3,ms,'raw');assert.deepEqual(c.observe('0246 1',later),{});
 c.noteTx('getparam 0246\r',4,ms,'block');c.cancel(4);assert.deepEqual(c.observe('0246 1',later),{});
 c.noteTx('getparam 0246\r',5,ms,'block');assert.deepEqual(c.observe('0246 1','2026-01-01T00:00:16.000Z'),{});
 c.noteTx('flush\r',6,ms,'block');c.reset();assert.deepEqual(c.observe(sample,later),{});
});
