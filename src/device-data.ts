import type {Observations,Observation} from './protocol.ts';
export type DeviceGroupId='identity'|'network'|'power'|'location'|'journal'|'system'|'configuration-network'|'configuration'|'flush-unclassified'|'other';
export type DeviceGroup={id:DeviceGroupId;title:string;rows:DeviceRow[]};
export type DeviceRow={key:string;label:string;observation:Observation};
const groups:ReadonlyArray<{id:DeviceGroupId;title:string;fields:Record<string,string>}>=[
 {id:'identity',title:'Device identity',fields:{model:'Model',sn:'Serial number',imei:'Current IMEI',hw:'Hardware version',sw:'Firmware version'}},
 {id:'network',title:'Network & SIM',fields:{Link:'Link',GPRS:'GPRS',IP:'Assigned IP address',GSM:'GSM',Roaming:'Roaming',ccid:'ICCID',imsi:'IMSI',pinState:'SIM PIN state',gsmRegistration:'GSM registration',gprsRegistration:'GPRS registration'}},
 {id:'power',title:'I/O & power',fields:{DIN:'DIN',DOUT:'DOUT',AIN:'AIN',PSV:'Supply voltage (PSV)',VBAT:'Battery voltage (VBAT)',systemPowerMv:'Startup system voltage (mV)',systemChargePercent:'Startup charge (%)',mainPowerSupply:'Main supply (reported)',ignition:'Ignition (reported)'}},
 {id:'location',title:'Position & GNSS',fields:{GPS:'GPS',JAM:'JAM',SV:'SV',SR:'SR',SU:'SU',SL:'SL',Lat:'Latitude',Lng:'Longitude',Alt:'Altitude',Spd:'Speed',Dir:'Direction',Time:'GNSS time (device-reported)'}},
 {id:'journal',title:'Journal',fields:{journalEdgeStart:'Edge start',journalEdgeNew:'Edge new',journalEdgeCurrent:'Edge current',journalSizeNew:'New records',journalSizeCurrent:'Current records',journalSizeTotal:'Total capacity',journalTimeStart:'Start time',journalTimeNew:'New time',journalTimeCurrent:'Current time'}},
 {id:'system',title:'Runtime & system',fields:{deviceTime:'Device time',modemOs:'Modem OS',heapTotal:'Heap total',heapCount:'Heap count',heapMax:'Heap max',heapUsed:'Heap used',heapFree:'Heap free',parameterCount:'Parameter count',parameterStorage:'Parameter storage (reported)',variableCount:'Variable count'}},
 {id:'configuration-network',title:'Network configuration',fields:{'param:0242':'APN (0242)','param:0245':'Server address (0245)','param:0246':'Server port (0246)'}},
 {id:'configuration',title:'Other configuration parameters',fields:{}},
 {id:'flush-unclassified',title:'Unclassified flush fields',fields:{'flush:4':'Field 4 — meaning unconfirmed','flush:5':'Field 5 — meaning unconfirmed','flush:8':'Field 8 — meaning unconfirmed'}},
 {id:'other',title:'Other observed fields',fields:{}},
];
function groupId(key:string,o:Observation):DeviceGroupId {
 if(o.group)return o.group;
 for(const g of groups)if(Object.hasOwn(g.fields,key))return g.id;
 return 'other';
}
export function groupDeviceData(observations:Observations,query=''):DeviceGroup[]{
 const result=groups.map(g=>({id:g.id,title:g.title,rows:[] as DeviceRow[]}));
 const needle=query.trim().toLowerCase();
 for(const [key,observation] of Object.entries(observations)){
   const id=groupId(key,observation),definition=groups.find(g=>g.id===id)!;
   const label=definition.fields[key]??(key.startsWith('param:')?'Parameter '+key.slice(6):key);
   if(needle&&!(key+' '+label+' '+observation.value+' '+definition.title).toLowerCase().includes(needle))continue;
   result.find(g=>g.id===id)!.rows.push({key,label,observation});
 }
 return result.filter(g=>g.rows.length>0);
}

export function isConfigurationGroup(id:DeviceGroupId):boolean{return id==='configuration-network'||id==='configuration'||id==='flush-unclassified';}
