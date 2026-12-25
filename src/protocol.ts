import type {DeviceGroupId} from './device-data.ts';
export type Ending = 'CR' | 'LF' | 'CRLF' | 'None';
export type Mode = 'block' | 'raw';
export type Card = {id:string; title:string; body:string; notes:string; profile:string; mode:Mode; quick:boolean};
export const endings: Record<Ending,string> = {CR:'\r', LF:'\n', CRLF:'\r\n', None:''};
export function payload(body:string,mode:Mode,ending:Ending):string {
  if (mode==='raw') return body;
  const lines=body.split(/\r\n|\r|\n/).filter(s=>s.trim()&&!s.trimStart().startsWith('//'));
  return lines.length ? lines.join(endings[ending])+endings[ending] : '';
}
// Manual terminal is deliberately unrestricted. Confirm only recognized destructive
// or modifying operations; unknown commands are not presumed dangerous.
const risky=/^(?:(?:(?:[^\s]+\s+){2})?boot\b|cpureset\b|poweroff\b|deleterecords\b|flashtest\b|setparam\b|setp\b|setval\b|setv\b|setdigout\b|(?:AT\+EGMR|AT\+CPIN)\s*=|AT\+(?:CRWP|CDEV)\s*=\s*[wse])/i;
// A deliberate, syntactically valid IMEI assignment does not need an extra modal.
// Other EGMR writes and other modifying/destructive commands still do.
const explicitImeiAssignment=/^AT\+EGMR\s*=\s*1\s*,\s*7\s*,\s*"\d{15}"$/i;
export function requiresReview(body:string,mode:Mode):boolean {
 return body.split(/[\r\n;]+/).some(line=>{const s=line.trim();return !!s&&(mode==='raw'||!s.startsWith('//'))&&!explicitImeiAssignment.test(s)&&risky.test(s+' ');});
}
export function importLegacy(text:string,profile:string,makeId=()=>crypto.randomUUID()):Card[] {
  return text.split(/\r\n|\r|\n/).reduce<string[][]>((acc,line)=>{if(!line.trim()){if(acc.at(-1)?.length)acc.push([]);}else acc.at(-1)!.push(line);return acc;},[[]]).filter(b=>b.length).map(b=>{
    const commands=b.filter(s=>!s.trimStart().startsWith('//'));
    const notes=b.filter(s=>s.trimStart().startsWith('//')).join('\n');
    return {id:makeId(),title:(commands[0]??notes).slice(0,80),body:b.join('\n'),notes,profile,mode:'block',quick:false};
  });
}
const builtinDefinitions = [
  ['getver','Device identity','Read model, serial number, IMEI and hardware / software versions.'],
  ['getstatus','Network status','Read link, GPRS, IP, GSM and roaming status.'],
  ['getio','I/O and power','Read inputs, outputs and supply / battery measurements.'],
  ['getgps','GPS status','Read GPS status and navigation fields.'],
  ['jrninfo','Journal information','Read information about the device journal.'],
] as const;
export const defaultCards:Card[]=builtinDefinitions.map(([body,title,notes],i)=>({id:'builtin-'+i,title,body,notes,profile:'R2 / R3',mode:'block',quick:true}));
defaultCards.push({id:'builtin-diagnostics',title:'Basic diagnostics',body:'getver\ngetstatus\ngetio\ngetgps',notes:'Read identity, network, I/O and GPS as one native command block.',profile:'R2 / R3',mode:'block',quick:true});
export function upgradeBuiltinCards(cards:Card[]):Card[]{
 const migrated=cards.map(c=>{const d=defaultCards.find(x=>x.id===c.id&&x.body===c.body);
   if(!d||c.title!==c.body)return c;
   return {...c,title:d.title,notes:c.notes==='Read command observed in tracker terminal workflows. Verify support on other models.'?d.notes:c.notes};
 });
 if(!migrated.some(c=>c.id==='builtin-diagnostics'))migrated.push({...defaultCards[defaultCards.length-1]});
 return migrated;
}
export function validateCards(data:unknown, preserveIds=false):Card[] {
  if(!Array.isArray(data)||data.length>5000)throw new Error('Expected an array of at most 5000 cards');
  const ids=new Set<string>();
  return data.map((x:unknown)=>{if(!x||typeof x!=='object')throw new Error('Invalid card');const c=x as Record<string,unknown>;
    if(!['id','title','body','notes','profile'].every(k=>typeof c[k]==='string')||!['block','raw'].includes(String(c.mode))||typeof c.quick!=='boolean')throw new Error('Invalid card fields');
    const id=preserveIds?c.id as string:crypto.randomUUID();if(!id||ids.has(id))throw new Error('Duplicate or empty card ID');ids.add(id);
    return {id,title:c.title as string,body:c.body as string,notes:c.notes as string,profile:c.profile as string,mode:c.mode as Mode,quick:c.quick};});
}
export type Observation={value:string; source:string; receivedAt:string; group?:DeviceGroupId; command?:string};
export type Observations=Record<string,Observation>;
export function parseLine(line:string):{fields:Record<string,string>; reboot?:boolean;group?:DeviceGroupId} {
  let m:RegExpMatchArray|null;
  if(/\*\*\* Terminal power on/i.test(line))return {fields:{},reboot:true};
  if((m=line.match(/Model:\s*(.*?),\s*SN:\s*(\d+),\s*IMEI:\s*([^,]+),\s*HW:\s*([^,]+),\s*SW:\s*(\S+)/i)))return {fields:{model:m[1],sn:m[2],imei:m[3].trim(),hw:m[4],sw:m[5]}};
  if((m=line.match(/\*\*\* Model:\s*"([^"]+)",\s*HW:\s*([^,]+),\s*SW:\s*(\S+)/i)))return {fields:{model:m[1],hw:m[2],sw:m[3]}};
  if((m=line.match(/\*\*\* IMEI:\s*([^,]+),\s*SN:\s*(\d+)/i)))return {fields:{imei:m[1].trim(),sn:m[2]}};
  if((m=line.match(/^\s*(sn|imei|ccid):\s*(\d+)\s*$/i)))return {fields:{[m[1].toLowerCase()]:m[2]}};
  if((m=line.match(/sim card CCID:\s*(\d+)/i)))return {fields:{ccid:m[1]}};
  if((m=line.match(/sim card PIN state:\s*(\S+)/i)))return {fields:{pinState:m[1]}};
  if((m=line.match(/\b(GSM|GPRS) reg status:\s*(\S+)/i)))return {fields:{[m[1].toLowerCase()+'Registration']:m[2]}};
  if((m=line.match(/System power:\s*(\d+)mV\((\d+)%\),\s*time:\s*(.+)/i)))return {fields:{systemPowerMv:m[1],systemChargePercent:m[2],deviceTime:m[3]}};
  if((m=line.match(/^edge start:\s*(\d+),\s*new:\s*(\d+),\s*curr:\s*(\d+)\s*$/i)))return {fields:{journalEdgeStart:m[1],journalEdgeNew:m[2],journalEdgeCurrent:m[3]},group:'journal'};
  if((m=line.match(/^size new:\s*(\d+),\s*curr:\s*(\d+),\s*total:\s*(\d+)\s*$/i)))return {fields:{journalSizeNew:m[1],journalSizeCurrent:m[2],journalSizeTotal:m[3]},group:'journal'};
  if((m=line.match(/^time start:\s*(.+?),\s*new:\s*(.+?),\s*curr:\s*(.+)$/i)))return {fields:{journalTimeStart:m[1],journalTimeNew:m[2],journalTimeCurrent:m[3]},group:'journal'};
  if((m=line.match(/\*\*\* Heap total:\s*(\d+),\s*count:\s*(\d+),\s*max:\s*(\d+),\s*used:\s*(\d+),\s*free:\s*(\d+)/i)))return {fields:{heapTotal:m[1],heapCount:m[2],heapMax:m[3],heapUsed:m[4],heapFree:m[5]},group:'system'};
  if((m=line.match(/^Current time:\s*(.+)$/i)))return {fields:{deviceTime:m[1]},group:'system'};
  if((m=line.match(/\bMAIN: OS:\s*(.+)$/i)))return {fields:{modemOs:m[1]},group:'system'};
  if((m=line.match(/\bMAIN: main power supply:\s*(.+)$/i)))return {fields:{mainPowerSupply:m[1]},group:'power'};
  if((m=line.match(/\bMAIN: ignition (on|off)\b/i)))return {fields:{ignition:m[1]},group:'power'};
  if((m=line.match(/\bPARA: dev \d+ open:\s*(\d+) params,\s*(.+)$/i)))return {fields:{parameterCount:m[1],parameterStorage:m[2]},group:'system'};
  if((m=line.match(/\bVAR: dev \d+ open:\s*(\d+) variables/i)))return {fields:{variableCount:m[1]},group:'system'};
  if(/^(Link|DIN|GPS):/i.test(line)){const fields:Record<string,string>={};for(const piece of line.split(/,\s*(?=[A-Za-z][A-Za-z0-9_]*:)/)){const p=piece.match(/^\s*(\w+):\s*(.+)$/);if(p)fields[p[1]]=p[2];}return {fields,group:/^Link:/i.test(line)?'network':/^DIN:/i.test(line)?'power':'location'};}
  return {fields:{}};
}
export function mergeObservations(previous:Observations,line:string,receivedAt:string):Observations{
 const r=parseLine(line);if(r.reboot)return {};const next={...previous};for(const [key,value] of Object.entries(r.fields)){let observed=value;if(key==='sn'&&next.sn&&next.sn.value.replace(/^0+(?=\d)/,'')===value.replace(/^0+(?=\d)/,''))observed=next.sn.value.length>value.length?next.sn.value:value; next[key]={value:observed,source:line,receivedAt,...(r.group?{group:r.group}:{})};}return next;
}
export class LineFramer {
 private pending=''; private decoder=new TextDecoder(); private lastCR=false;
 push(bytes:Uint8Array):string[]{const lines:string[]=[];for(const ch of this.decoder.decode(bytes,{stream:true})){if(ch==='\n'&&this.lastCR){this.lastCR=false;continue;}this.lastCR=ch==='\r';if(ch==='\r'||ch==='\n'){lines.push(this.pending);this.pending='';}else{this.pending+=ch;if(this.pending.length>65536){this.pending='';}}}return lines;}
}
export function hex(bytes:Uint8Array):string{return Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join(' ');}
