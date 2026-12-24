import test from 'node:test';
import assert from 'node:assert/strict';
import {formatTextLog,logFilename} from '../src/log-export.ts';
import type {Entry} from '../src/transcript.ts';
const a='2026-01-02T03:04:05.123Z';
const entries:Entry[]=[
 {id:1,at:a,direction:'TX',text:'getver\rgetio\r',hex:'67',txState:'sent'},
 {id:2,at:a,direction:'RX',text:'getver',echo:true},
 {id:3,at:a,direction:'RX',text:''},
 {id:4,at:a,direction:'RX',text:'Model:example'},
 {id:5,at:a,direction:'INFO',text:'Disconnected'},
];
test('TXT is chronological and readable with block continuation; raw and duplicate rows excluded',()=>{
 const log=formatTextLog(entries,{timeZone:'UTC'});
 assert.match(log,/2026-01-02 03:04:05\.123  TX   getver\n +getio\n/);
 assert.match(log,/RX   Model:example/);assert.match(log,/INFO Disconnected/);
 assert.doesNotMatch(log,/RX   getver/);assert.doesNotMatch(log,/"hex"/);
 assert.match(formatTextLog(entries,{includeEcho:true,timeZone:'UTC'}),/RX   getver/);
});
test('failed writes and control characters are explicit; filename is filesystem safe',()=>{
 const log=formatTextLog([{id:1,at:a,direction:'TX',text:'a\x00b',txState:'failed'}],{timeZone:'UTC'});
 assert.match(log,/\[failed\] a\\x00b/);assert.equal(logFilename(new Date(a)),'terminal-2026-01-02T03-04-05-123Z.txt');
});
