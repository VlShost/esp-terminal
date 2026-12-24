import test from 'node:test';
import assert from 'node:assert/strict';
import {Transcript} from '../src/transcript.ts';
const b=(text:string)=>new TextEncoder().encode(text);
test('split echo and response become logical RX lines, raw chunks retained',()=>{
 const t=new Transcript();t.append('TX','a','getstatus\r','67');
 t.receive(b('g'),'b');assert.equal(t.snapshot().lines.at(-1)?.text,'g');assert.equal(t.snapshot().lines.at(-1)?.partial,true);
 t.receive(b('etstatus\r\nLink:1, GPRS:1\r'),'c');
 const s=t.snapshot();
 assert.deepEqual(s.lines.map(x=>[x.direction,x.text]),[['TX','getstatus\r'],['RX','getstatus'],['RX','Link:1, GPRS:1']]);
 assert.equal(s.lines[1].at,'b');assert.equal(s.lines[1].partial,false);assert.equal(s.chunks.length,3);assert.equal(s.chunks[1].hex,'67');
});
test('CRLF and multibyte UTF-8 may be split; partial survives until delimiter',()=>{
 const t=new Transcript(),data=b('é\r\nnext');
 t.receive(data.slice(0,1),'1');t.receive(data.slice(1,3),'2');t.receive(data.slice(3),'3');
 assert.deepEqual(t.snapshot().lines.map(e=>e.text),['é','next']);assert.equal(t.snapshot().lines[1].partial,true);
 t.receive(b('\n\n'),'4');assert.deepEqual(t.snapshot().lines.map(e=>e.text),['é','next','']);
});
test('new session never merges unfinished row with new port',()=>{
 const t=new Transcript();t.receive(b('old'),'1');t.endSession('2');t.receive(b('new\r'),'3');
 assert.deepEqual(t.snapshot().lines.map(e=>e.text),['old','new']);
});
test('snapshot is immutable and clearing removes prior display and evidence',()=>{
 const t=new Transcript();t.receive(b('a'),'1');const old=t.snapshot();t.receive(b('b'),'2');assert.equal(old.lines[0].text,'a');
 t.clear();t.receive(b('c\n'),'3');assert.deepEqual(t.snapshot().lines.map(e=>e.text),['c']);assert.equal(t.snapshot().chunks.length,1);
});
test('oversized unterminated output is retained in bounded display rows',()=>{
 const t=new Transcript();t.receive(b('x'.repeat(65536)+'y\n'),'1');assert.equal(t.snapshot().lines.map(e=>e.text).join(''),'x'.repeat(65536)+'y');
});
