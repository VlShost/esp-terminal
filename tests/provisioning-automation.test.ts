import test from 'node:test';
import assert from 'node:assert/strict';
import {runAutomatic,validateAutomatic,type Progress} from '../src/provisioning-automation.ts';
import {DEFAULT_TEMPLATE} from '../src/provisioning.ts';
import {LineFramer} from '../src/protocol.ts';

const input={imei:'123456789012345',sn:'6001',port:'',template:DEFAULT_TEMPLATE};
const before='Model:uTrack R3, SN:0, IMEI:111111111111111, HW:1.1, SW:1.3.260101';
const after='Model:uTrack R3, SN:06001, IMEI:123456789012345, HW:1.1, SW:1.3.260101';
function fixture(overrides:(command:string,emit:(...lines:string[])=>void,abort:AbortController)=>boolean|void=()=>{}){
 const calls:string[]=[],progress:Progress[]=[],values=new Map<number,string>();
 const abort=new AbortController();let receive:((line:string)=>void)|undefined,reset=false;
 const frame=new LineFramer(),encoder=new TextEncoder();
 const emit=(...lines:string[])=>{for(const line of lines){const bytes=encoder.encode(line+'\r\n');for(const chunk of [bytes.slice(0,3),bytes.slice(3)])for(const decoded of frame.push(chunk))receive?.(decoded);}};
 const transport={signal:abort.signal,timeoutScale:0.002,progress:(p:Progress)=>progress.push(p),subscribe:(listener:(line:string)=>void)=>{receive=listener;return()=>{receive=undefined;}},send:async(command:string)=>{
   calls.push(command);
   if(overrides(command,emit,abort))return true;
   emit(command,'12:01:02 TCP: unrelated background log');
   if(command==='getver')emit(reset?after:before);
   else if(command.startsWith('at+')||command.startsWith('debug '))emit('OK');
   else if(command.startsWith('setparam ')){
     const m=command.match(/^setparam (-?\d+) (.+)$/)!;const id=Number(m[1]);values.set(id,m[2]);emit((id<0?'-':'')+String(Math.abs(id)).padStart(4,'0')+' '+m[2]);
   }else if(command==='deleterecords'){emit('OK','12:01:03 JRN: erase complete in 1s');}
   else if(command==='cpureset'){reset=true;emit('*** Terminal power off','*** Terminal power on','*** IMEI: 123456789012345, SN: 06001','12:01:04 MAIN: init complete');}
   else if(command.startsWith('getparam ')){const id=Number(command.split(' ')[1]);emit((id<0?'-':'')+String(Math.abs(id)).padStart(4,'0')+' '+values.get(id));}
   return true;
 }};
 return {transport,calls,progress,get subscribed(){return !!receive;}};
}
test('automatic config handles fragmented RX, early responses, padded IDs, reboot and 15 readbacks',async()=>{
 const f=fixture();await runAutomatic(input,true,f.transport);
 assert.equal(f.calls[0],'getver');assert.equal(f.calls[1],'at+egmr=1,7,"123456789012345"');
 assert.equal(f.calls.filter(c=>c.startsWith('getparam ')).length,15);
 assert.equal(f.calls.some(c=>c.includes('0246')),false);
 assert.ok(f.calls.indexOf('deleterecords')<f.calls.indexOf('cpureset'));
 assert.deepEqual(f.progress.filter(p=>p.state==='verified').map(p=>p.stage),[0,1,2,3,4,5,6]);
 assert.equal(f.subscribed,false);
});
test('optional port and omitted erase',async()=>{
 const f=fixture();await runAutomatic({...input,port:'7200'},false,f.transport);
 assert.ok(f.calls.includes('setparam 0246 7200'));assert.ok(f.calls.includes('getparam 0246'));assert.ok(!f.calls.includes('deleterecords'));assert.ok(f.progress.some(p=>p.stage===4&&p.state==='skipped'));
});
test('wrong preflight SN or model prevents all writes',async()=>{
 for(const line of [before.replace('SN:0','SN:6002'),before.replace('uTrack R3','Validator')]){
  const f=fixture((c,emit)=>{if(c==='getver'){emit(line);return true;}});
  await assert.rejects(runAutomatic(input,true,f.transport));assert.deepEqual(f.calls,['getver']);
 }
});
test('wrong parameter stops before subsequent writes or erase',async()=>{
 const f=fixture((c,emit)=>{if(c==='setparam -36 9600'){emit('-0036 4800');return true;}});
 await assert.rejects(runAutomatic(input,true,f.transport),/expected 9600/);
 assert.equal(f.calls.at(-1),'setparam -36 9600');
});
test('OK without journal completion cannot trigger reset',async()=>{
 const f=fixture((c,emit)=>{if(c==='deleterecords'){emit('OK');return true;}});
 await assert.rejects(runAutomatic(input,true,f.transport),/Timed out/);assert.equal(f.calls.at(-1),'deleterecords');
});
test('reset requires observed off/on and init, not just an arbitrary init log',async()=>{
 const f=fixture((c,emit)=>{if(c==='cpureset'){emit('12:01:04 MAIN: init complete');return true;}});
 await assert.rejects(runAutomatic(input,true,f.transport),/Timed out/);assert.equal(f.calls.at(-1),'cpureset');
});
test('failed readback is reported as failure rather than success',async()=>{
 const f=fixture((c,emit)=>{if(c==='getparam 11'){emit('0011 999');return true;}});
 await assert.rejects(runAutomatic(input,true,f.transport),/expected 600/);assert.equal(f.progress.at(-1)?.stage,6);assert.equal(f.progress.at(-1)?.state,'error');
});
test('abort, disconnect, unexpected reboot and device error never advance to next write',async()=>{
 for(const action of ['abort','@@PORT_CLOSED','*** Terminal power on','ERROR']){
   const f=fixture((c,emit,abort)=>{if(c.startsWith('at+')){if(action==='abort')abort.abort();else emit(action);return true;}});
   await assert.rejects(runAutomatic(input,true,f.transport));assert.equal(f.calls.length,2);assert.equal(f.subscribed,false);
 }
});
test('unacknowledged or stalled write cannot advance even with response',async()=>{
 const f=fixture();const send=f.transport.send;
 f.transport.send=async(c)=>{if(c.startsWith('at+')){await send(c);return new Promise(()=>{});}return send(c);};
 await assert.rejects(runAutomatic(input,true,f.transport),/Timed out/);assert.equal(f.calls.length,2);
});
test('automatic requires diagnostic logging; manual remains compatible with debug 0',()=>{
 assert.throws(()=>validateAutomatic({...input,template:'debug 0\nsetparam 11 600'}),/debug 1/);
});
