import test from 'node:test';import assert from 'node:assert/strict';import {SerialSession,type Port,type Settings} from '../src/serial.ts';
const settings:Settings={baudRate:115200,dataBits:8,stopBits:1,parity:'none',flowControl:'none'};
test('connect sends nothing, receives bytes, writes explicitly and releases locks on close',async()=>{
 let input!:ReadableStreamDefaultController<Uint8Array>;let closed=false;const sent:Uint8Array[]=[];const received:Uint8Array[]=[];const ended:string[]=[];
 const port:Port={readable:new ReadableStream({start(c){input=c;}}),writable:new WritableStream({write(d){sent.push(d);}}),async open(o){assert.deepEqual(o,settings)},async close(){assert.equal(this.readable?.locked,false);assert.equal(this.writable?.locked,false);closed=true;}};
 const s=new SerialSession(bytes=>received.push(bytes),reason=>ended.push(reason));await s.open(port,settings);assert.deepEqual(sent,[]);input.enqueue(new Uint8Array([65]));await new Promise(r=>setTimeout(r,5));assert.deepEqual(received,[new Uint8Array([65])]);await s.send(new Uint8Array([66,13]));assert.deepEqual(sent,[new Uint8Array([66,13])]);await s.close();assert.equal(closed,true);assert.equal(s.active,false);assert.deepEqual(ended,['Disconnected']);await assert.rejects(s.send(new Uint8Array([1])));
});
