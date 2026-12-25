import {provisioningPlan,type ProvisioningInput} from './provisioning.ts';
import {parseLine} from './protocol.ts';
import {supportedModel} from './discovery.ts';

export const AUTOMATIC_STAGES=['Identify tracker','Module IMEI','Base configuration','Serial number / server port','Erase journal','Restart','Read back & verify'] as const;
export type StageState='pending'|'running'|'verified'|'skipped'|'error';
export type Progress={stage:number;state:StageState;detail:string};
type Identity={model:string;sn:string;imei:string};
type Match=(line:string)=>boolean;
type Wait={match:Match;resolve:()=>void};
type Transport={send:(command:string)=>Promise<boolean>;subscribe:(listener:(line:string)=>void)=>()=>void;signal:AbortSignal;prepare?:()=>Promise<void>;progress:(update:Progress)=>void;timeoutScale?:number};
const identity=(line:string):Identity|undefined=>{
 if(!/^Model:/i.test(line.trim()))return;
 const {model,sn,imei}=parseLine(line.trim()).fields;
 return model&&sn&&imei?{model,sn,imei}:undefined;
};
const sameNumber=(a:string,b:string)=>/^\d+$/.test(a)&&/^\d+$/.test(b)&&Number(a)===Number(b);
function param(command:string):{id:number;value:string}{
 const m=command.match(/^setparam (-?\d+) (.+)$/)!;
 return {id:Number(m[1]),value:m[2]};
}
function parameterReply(expected:{id:number;value:string}):Match{
 return line=>{
   const m=line.match(/^(-?\d+)\s+(.+)$/);
   if(!m||Number(m[1])!==expected.id)return false;
   const actual=m[2].trim();
   if(actual!==expected.value&&!(expected.id===-31&&sameNumber(actual,expected.value)))throw new Error('Parameter '+expected.id+': expected '+expected.value+', received '+actual);
   return true;
 };
}
const ok:Match=line=>line==='OK';
const errorReply=/^(?:ERROR\b|\+CM[ES] ERROR\b|\+CME ERROR\b|UNKNOWN COMMAND\b|INVALID COMMAND\b|FAIL(?:ED)?\b)/i;
export function validateAutomatic(input:ProvisioningInput){
 const plan=provisioningPlan(input);
 const debug=plan[1].command.split('\n').filter(line=>/^debug [01]$/.test(line)).at(-1);
 if(debug!=='debug 1')throw new Error('Automatic mode requires debug 1 in the template for journal and restart evidence. Use Manual for other templates.');
 return plan;
}
export async function runAutomatic(input:ProvisioningInput,erase:boolean,transport:Transport):Promise<void>{
 const plan=validateAutomatic(input);
 let stage=0,wait:Wait|undefined,failure:Error|undefined,resetting=false,model:string|undefined,original:Identity|undefined;
 let rejectExchange:((error:Error)=>void)|undefined;
 const stop=(e:Error)=>{failure??=e;rejectExchange?.(failure);};
 const abort=()=>stop(new Error('Aborted. Already sent commands cannot be undone.'));
 const unsubscribe=transport.subscribe(raw=>{
   const line=raw.trim();
   if(!line||failure)return;
   if(line==='@@PORT_CLOSED'){stop(new Error('Serial port disconnected.'));return;}
   if(!resetting&&/\*\*\* Terminal power (?:off|on)/i.test(line)){stop(new Error('Unexpected tracker restart or replacement. Start a fresh workflow.'));return;}
   const current=identity(line);
   if(original&&current&&(current.model!==original.model||(!sameNumber(current.sn,original.sn)&&!sameNumber(current.sn,input.sn))||(current.imei!==original.imei&&current.imei!==input.imei))){stop(new Error('Tracker identity changed unexpectedly during configuration.'));return;}
   if(errorReply.test(line)&&wait){stop(new Error('Device rejected command: '+line));return;}
   if(wait)try{if(wait.match(line)){const finished=wait;wait=undefined;finished.resolve();}}catch(e){stop(e instanceof Error?e:new Error(String(e)));}
 });
 transport.signal.addEventListener('abort',abort,{once:true});
 function check(){if(transport.signal.aborted)abort();if(failure)throw failure;}
 // Install matcher before writing: USB/serial can reply before the write promise resolves.
 async function exchange(command:string,match:Match,timeout=10000){
   check();
   let timer:ReturnType<typeof setTimeout>|undefined;
   const response=new Promise<void>(resolve=>{
     wait={match,resolve};timer=setTimeout(()=>stop(new Error('Timed out waiting for '+command.split(' ')[0]+' response. No automatic retry.')),timeout*(transport.timeoutScale??1));
   });
   try{
     const interrupted=new Promise<never>((_,reject)=>{rejectExchange=reject;});
     await Promise.race([interrupted,Promise.all([response,(async()=>{if(!await transport.send(command))throw new Error('Command not confirmed as sent: '+command.split(' ')[0]);})()])]);
     check();
   }finally{clearTimeout(timer);wait=undefined;rejectExchange=undefined;}
 }
 const report=(state:StageState,detail:string)=>transport.progress({stage,state,detail});
 async function task(index:number,detail:string,work:()=>Promise<void>){stage=index;check();report('running',detail);await work();check();report('verified','Verified');}
 try{
   await task(0,'Waiting for fresh getver response',async()=>{
     await transport.prepare?.();check();
     await exchange('getver',line=>{
       const id=identity(line);if(!id)return false;
       if(!supportedModel(id.model))throw new Error('Unsupported tracker model: '+id.model);
       if(!sameNumber(id.sn,'0')&&!sameNumber(id.sn,input.sn))throw new Error('Tracker already has a different SN ('+id.sn+'). Check the physical device.');
       model=id.model;original=id;return true;
     });
   });
   await task(1,'Waiting for module acknowledgment',()=>exchange(plan[0].command,ok));
   const base=plan[1].command.split('\n');
   await task(2,'Writing template',async()=>{
     for(let i=0;i<base.length;i++){const command=base[i];report('running',(i+1)+' / '+base.length+' · '+command.split(' ').slice(0,2).join(' '));await exchange(command,command.startsWith('debug ')?ok:parameterReply(param(command)));}
   });
   const individual=plan[2].command.split('\n');
   await task(3,'Writing device parameters',async()=>{for(const command of individual)await exchange(command,parameterReply(param(command)));});
   if(erase){
     await task(4,'Waiting for journal erase completion',async()=>{
       let acknowledged=false,complete=false;
       await exchange('deleterecords',line=>{acknowledged||=ok(line);complete||=/\bJRN:\s*erase complete\b/i.test(line);return acknowledged&&complete;},30000);
     });
   }else{stage=4;report('skipped','Not selected');}
   await task(5,'Waiting for power off, boot and init complete',async()=>{
     resetting=true;let off=false,on=false;
     try{await exchange('cpureset',line=>{
       if(/\*\*\* Terminal power off/i.test(line)){off=true;on=false;}
       if(off&&/\*\*\* Terminal power on/i.test(line))on=true;
       if(on&&/^\*\*\* IMEI:/i.test(line)){
         const fields=parseLine(line).fields;
         if(fields.imei!==input.imei||!sameNumber(fields.sn??'',input.sn))throw new Error('Boot identity does not match the configured tracker.');
       }
       return on&&/\bMAIN:\s*init complete\b/i.test(line);
     },60000);}finally{resetting=false;}
   });
   const expected=[...individual,...base.filter(line=>line.startsWith('setparam '))];
   await task(6,'Reading identity after restart',async()=>{
     await exchange('getver',line=>{
       const id=identity(line);if(!id)return false;
       if(id.model!==model||!sameNumber(id.sn,input.sn)||id.imei!==input.imei)throw new Error('Post-restart identity does not match the intended tracker.');
       return true;
     });
     for(let i=0;i<expected.length;i++){const p=param(expected[i]);report('running',(i+1)+' / '+expected.length+' · parameter '+p.id);await exchange('getparam '+expected[i].split(' ')[1],parameterReply(p));}
   });
 }catch(e){report('error',e instanceof Error?e.message:String(e));throw e;}
 finally{transport.signal.removeEventListener('abort',abort);unsubscribe();}
}
