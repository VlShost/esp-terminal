export const SNAPSHOT_COMMANDS='flush\ngetver\ngetstatus\ngetgps\ngetio\njrninfo\ntm';
export const PROBE_COMMAND='getver';
export type DiscoveryState='off'|'waiting'|'identified'|'requesting'|'requested'|'unsupported'|'failed';
export type DiscoveryAction='probe'|'snapshot';
export function supportedModel(model:string|undefined):'R2'|'R3'|undefined {
 const match=model?.trim().match(/^uTrack\s+(R[23])$/i);
 return match?match[1].toUpperCase() as 'R2'|'R3':undefined;
}
// The serial port can be opened before a tracker is physically attached.
// Probe only with getver; a complete recognized identity gates the snapshot.
export class Discovery {
 state:DiscoveryState='off';
 private nextProbe=0;
 private manualUntil=0;
 private model:string|undefined;
 private generation=0;
 start(enabled:boolean,now:number){this.generation++;this.state=enabled?'waiting':'off';this.nextProbe=now;this.manualUntil=0;this.model=undefined;}
 stop(){this.generation++;this.state='off';this.model=undefined;}
 setEnabled(enabled:boolean,now:number){
   if(!enabled){this.generation++;this.state='off';return;}
   if(this.state==='off'){this.generation++;this.state=this.model?(supportedModel(this.model)?'identified':'unsupported'):'waiting';this.nextProbe=now;}
 }
 observeIdentity(model:string){
   this.model=model;
   if(this.state==='waiting')this.state=supportedModel(model)?'identified':'unsupported';
 }
 manualSnapshot(success:boolean){if(this.state!=='off'&&this.state!=='unsupported')this.state=success?'requested':'failed';}
 deferManual(now:number){this.manualUntil=now+2000;}
 take(now:number,idle:boolean):{action:DiscoveryAction;generation:number}|null{
   if(!idle||now<this.manualUntil)return null;
   if(this.state==='identified'){this.state='requesting';return {action:'snapshot',generation:this.generation};}
   if(this.state==='waiting'&&now>=this.nextProbe){this.nextProbe=now+3000;return {action:'probe',generation:this.generation};}
   return null;
 }
 complete(action:DiscoveryAction,generation:number,success:boolean){
   if(generation!==this.generation)return;
   if(action==='snapshot'&&this.state==='requesting')this.state=success?'requested':'failed';
 }
}
