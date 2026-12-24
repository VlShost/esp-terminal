export type SerialRule={min:number;max:number|null;profile:string};
export const currentRules:SerialRule[]=[
 {min:3000,max:3999,profile:'R2'},
 {min:4000,max:4999,profile:'R3'},
 {min:5000,max:5999,profile:'Validator (model unconfirmed)'},
 {min:6000,max:null,profile:'R3'}
];
export function suggestProfile(sn:string,rules:SerialRule[]=currentRules):string|null{
 if(!/^\d+$/.test(sn))return null;const n=Number(sn);if(!Number.isSafeInteger(n))return null;
 const matches=rules.filter(r=>n>=r.min&&(r.max===null||n<=r.max));return matches.length===1?matches[0].profile:null;
}
export type Compatibility={model:string;hardware?:string;module?:string;firmware?:string};
export function compatibilityMatches(rule:Compatibility,observed:Compatibility):'match'|'mismatch'|'unknown'{
 let missing=false;
 for(const key of ['model','hardware','module','firmware'] as const){if(rule[key]===undefined)continue;if(observed[key]===undefined)missing=true;else if(rule[key]!==observed[key])return 'mismatch';}
 return missing?'unknown':'match';
}
