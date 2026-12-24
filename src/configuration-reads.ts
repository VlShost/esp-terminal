import type {Observation,Observations} from './protocol.ts';
import type {DeviceGroupId} from './device-data.ts';

const TTL_MS=15000;
function parameterId(value:string):string {
 const n=Number(value);
 return n<0?'-'+String(-n).padStart(3,'0'):String(n).padStart(4,'0');
}
const networkIds=new Set(['0242','0245','0246']);
function parameterGroup(id:string):DeviceGroupId{return networkIds.has(id)?'configuration-network':'configuration';}
type Pending={expires:number;txId:number};
export class ConfigurationReads {
 private params=new Map<string,Pending>();
 private flush:Pending|null=null;
 reset(){this.params.clear();this.flush=null;}
 noteTx(text:string,txId:number,at:number,mode:'block'|'raw'){
   if(mode!=='block')return;
   this.expire(at);
   // Semicolon-separated syntax occurs in the supplied command lists.
   for(const line of text.split(/[\r\n;]+/)){
     const m=line.trim().match(/^getparam\s+(-?\d{1,9})$/i);
     if(m)this.params.set(parameterId(m[1]),{expires:at+TTL_MS,txId});
     else if(/^flush$/i.test(line.trim()))this.flush={expires:at+TTL_MS,txId};
   }
 }
 cancel(txId:number){
   for(const [id,p] of this.params)if(p.txId===txId)this.params.delete(id);
   if(this.flush?.txId===txId)this.flush=null;
 }
 private expire(at:number){
   for(const [id,p] of this.params)if(p.expires<at)this.params.delete(id);
   if(this.flush&&this.flush.expires<at)this.flush=null;
 }
 observe(line:string,receivedAt:string):Observations {
   const time=Date.parse(receivedAt);this.expire(time);
   const out:Observations={};
   const add=(key:string,value:string,group:DeviceGroupId,command:string)=>{
     const o:Observation={value,source:line,receivedAt,group,command};out[key]=o;
   };
   // Confirmed on R3: "0246 7285". Only accept the ID of a pending read.
   const param=line.match(/^\s*(-?\d{1,9})[ \t]+(.*)$/);
   if(param){
     const id=parameterId(param[1]);
     if(this.params.has(id)){
       this.params.delete(id);
       add('param:'+id,param[2],parameterGroup(id),'getparam '+id);
       return out;
     }
   }
   if(this.flush){
     const f=line.split(',').map(s=>s.trim());
     // Exact observed shape; do not guess what unknown positions mean.
     if(f.length===8&&/^\d{15}$/.test(f[0])&&/^\d{19,22}$/.test(f[1])&&/^\d{1,5}$/.test(f[6])&&Number(f[6])<=65535&&/^\d+$/.test(f[7])){
       this.flush=null;
       add('imei',f[0],'identity','flush');add('ccid',f[1],'network','flush');
       add('param:0242',f[2],'configuration-network','flush');
       add('param:0245',f[5],'configuration-network','flush');
       add('param:0246',f[6],'configuration-network','flush');
       add('flush:4',f[3],'flush-unclassified','flush');add('flush:5',f[4],'flush-unclassified','flush');add('flush:8',f[7],'flush-unclassified','flush');
     }
   }
   return out;
 }
}
