export interface Port {
 readable:ReadableStream<Uint8Array>|null; writable:WritableStream<Uint8Array>|null;
 open(options:{baudRate:number;dataBits:7|8;stopBits:1|2;parity:'none'|'even'|'odd';flowControl:'none'|'hardware'}):Promise<void>;
 close():Promise<void>;
}
export type Settings=Parameters<Port['open']>[0];
interface SerialApi extends EventTarget {requestPort():Promise<Port>}
export function browserSerial():SerialApi|undefined{return (navigator as Navigator&{serial?:SerialApi}).serial;}
export class SerialSession {
 private port:Port|null=null; private reader:ReadableStreamDefaultReader<Uint8Array>|null=null;
 private loop:Promise<void>|null=null; private closing=false; private writing:Promise<void>|null=null;
 private onBytes:(data:Uint8Array)=>void; private onEnd:(reason:string)=>void;
 constructor(onBytes:(data:Uint8Array)=>void,onEnd:(reason:string)=>void){this.onBytes=onBytes;this.onEnd=onEnd;}
 get active(){return this.port!==null&&!this.closing;}
 async open(port:Port,settings:Settings){if(this.port)throw new Error('Already connected');await port.open(settings);this.port=port;this.closing=false;this.loop=this.read(port);}
 private async read(port:Port){let reason='Port closed';try{
    if(!port.readable)throw new Error('Port is not readable');
    const reader=port.readable.getReader();this.reader=reader;
    try{while(!this.closing){const {done,value}=await reader.read();if(done)break;if(value)this.onBytes(value);}}
    finally{reader.releaseLock();this.reader=null;}
  }catch(e){reason=String(e);}
  finally{if(!this.closing){this.closing=true;try{await this.writing?.catch(()=>{});await port.close();}catch{}this.port=null;this.closing=false;this.onEnd(reason);}}
 }
 async send(bytes:Uint8Array){if(!this.active||!this.port?.writable)throw new Error('No writable port');if(this.writing)throw new Error('A write is already in progress');const writer=this.port.writable.getWriter();const task=(async()=>{try{await writer.write(bytes);}finally{writer.releaseLock();}})();this.writing=task;try{await task;}finally{this.writing=null;}}
 async close(){const port=this.port;if(!port||this.closing)return;this.closing=true;try{await this.reader?.cancel().catch(()=>{});await this.loop;await this.writing?.catch(()=>{});await port.close();}finally{this.port=null;this.closing=false;this.loop=null;this.onEnd('Disconnected');}}
}
