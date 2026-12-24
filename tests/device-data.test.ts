import test from 'node:test';
import assert from 'node:assert/strict';
import {groupDeviceData} from '../src/device-data.ts';
import {mergeObservations} from '../src/protocol.ts';
test('groups identity, network, GPS, journal and system separately; measurements never become settings',()=>{
 const messages=['Model:uTrack R3, SN:42, IMEI:000000000000000, HW:1.1, SW:1.3.000000','Link:1, GPRS:0, IP:0.0.0.0, GSM:8, Roaming:0','DIN:1, DOUT:0, AIN:0, PSV:12000, VBAT:4000','GPS:0, Lat:0.00000, Lng:0.00000, Time:28/03/10,04:01:48','edge start:0, new:1, curr:2','size new:0, curr:2, total:10','time start:26/01/01,00:00:00, new:26/01/02,00:00:00, curr:26/01/03,00:00:00','00:00:00 MAIN: OS: example','00:00:00 PARA: dev 7 open: 5 params, 100/4096 bytes'];
 const o=messages.reduce((p,l)=>mergeObservations(p,l,'now'),{});
 const groups=groupDeviceData(o);
 assert.deepEqual(groups.map(g=>g.id),['identity','network','power','location','journal','system']);
 assert.equal(groups.find(g=>g.id==='journal')?.rows.length,9);
 assert.equal(groups.find(g=>g.id==='location')?.rows.find(r=>r.key==='Time')?.observation.value,'28/03/10,04:01:48');
 assert.deepEqual(groupDeviceData(o,'latitude').map(g=>g.id),['location']);
});
test('unknown reported keys follow verified response family; config is explicit only',()=>{
 const o=mergeObservations({},'GPS:1, NEW:5','now');
 assert.equal(groupDeviceData(o)[0].id,'location');
 assert.equal(groupDeviceData({...o,'param:0246':{value:'example',source:'verified read',receivedAt:'now',group:'configuration-network'}}).at(-1)?.id,'configuration-network');
});
