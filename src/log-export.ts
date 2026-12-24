import type {Entry} from './transcript.ts';

function timestamp(at:string,zone:string):string {
 const value=new Date(at);
 if(!Number.isFinite(value.getTime()))return at;
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',fractionalSecondDigits:3,hourCycle:'h23'}).formatToParts(value);
 const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));
 return p.year+'-'+p.month+'-'+p.day+' '+p.hour+':'+p.minute+':'+p.second+'.'+p.fractionalSecond;
}
export function formatTextLog(entries:Entry[],options:{includeEcho?:boolean;timeZone?:string}={}):string {
 const zone=options.timeZone??Intl.DateTimeFormat().resolvedOptions().timeZone??'UTC';
 const title=['Device Studio — terminal log','Time zone: '+zone,'Command echo: '+(options.includeEcho?'included':'hidden')+'; blank rows omitted.','Raw byte capture available as separate JSON export.',''];
 const rows:string[]=[];
 for(const e of entries){
   if(!e.text.trim()||(e.direction==='RX'&&e.echo&&!options.includeEcho))continue;
   const prefix=timestamp(e.at,zone)+'  '+e.direction.padEnd(4)+' ';
   const status=e.txState&&e.txState!=='sent'?'['+e.txState+'] ':e.partial?'[partial] ':'';
   const content=e.text.replace(/\r\n|\r/g,'\n').replace(/\n$/,'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g,c=>'\\x'+c.charCodeAt(0).toString(16).padStart(2,'0'));
   const lines=content.split('\n');
   rows.push(prefix+status+lines[0],...lines.slice(1).map(x=>' '.repeat(prefix.length)+'  '+x));
 }
 return [...title,...rows,''].join('\n');
}
export function logFilename(at=new Date(),extension:'txt'|'json'='txt'):string {
 return 'terminal-'+at.toISOString().replace(/[:.]/g,'-')+'.'+extension;
}
