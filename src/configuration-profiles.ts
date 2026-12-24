import type {Observations} from './protocol.ts';
import {supportedModel} from './discovery.ts';
export const profileFields=[
 {id:'0242',label:'APN'},
 {id:'0245',label:'Server address'},
 {id:'0246',label:'Server port'},
] as const;
export type FieldId=typeof profileFields[number]['id'];
export type ConfigProfile={id:string;name:string;model:'R2'|'R3'|'R2 / R3';values:Partial<Record<FieldId,string>>};
const fields=new Set<string>(profileFields.map(f=>f.id));
export function validProfileValue(id:FieldId,value:string):boolean {
 if(/[\r\n;\x00-\x1f]/.test(value)||value.length>255)return false;
 if(id==='0246')return /^\d{1,5}$/.test(value)&&Number(value)>0&&Number(value)<=65535;
 return value.trim().length>0;
}
export function validateProfiles(data:unknown):ConfigProfile[]{
 if(!Array.isArray(data)||data.length>200)throw new Error('Expected up to 200 configuration profiles');
 const ids=new Set<string>();
 return data.map(x=>{
   if(!x||typeof x!=='object'||typeof x.id!=='string'||!x.id||ids.has(x.id)||typeof x.name!=='string'||!x.name.trim()||x.name.length>100||!['R2','R3','R2 / R3'].includes(x.model)||!x.values||typeof x.values!=='object'||Array.isArray(x.values))throw new Error('Invalid profile');
   const values:ConfigProfile['values']={};
   for(const [id,value] of Object.entries(x.values)){
    if(!fields.has(id)||typeof value!=='string'||!validProfileValue(id as FieldId,value))throw new Error('Unrecognized or invalid profile field: '+id);
    values[id as FieldId]=value;
   }
   if(!Object.keys(values).length)throw new Error('Profile contains no managed parameters');
   ids.add(x.id);return {id:x.id,name:x.name.trim(),model:x.model,values};
 });
}
export function profileApplicable(profile:ConfigProfile|undefined,model:string|undefined):boolean{
 const current=supportedModel(model);return !!profile&&!!current&&(profile.model===current||profile.model==='R2 / R3');
}
export function compareProfile(profile:ConfigProfile,obs:Observations,connected:boolean){
 const compatible=connected&&profileApplicable(profile,obs.model?.value);
 return profileFields.map(field=>{
   const expected=profile.values[field.id],observed=obs['param:'+field.id];
   const actual=compatible?observed?.value:undefined;
   const status=expected===undefined?'unmanaged':!compatible?'unavailable':actual===undefined?'unread':actual===expected?'match':'different';
   return {...field,expected,actual,status};
 });
}
export function readPlan(profile:ConfigProfile):string{return profileFields.filter(f=>Object.hasOwn(profile.values,f.id)).map(f=>'getparam '+f.id).join('\n');}
