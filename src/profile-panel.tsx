import {useEffect,useState} from 'react';
import {compareProfile,profileFields,profileApplicable,readPlan,validateProfiles,type ConfigProfile,type FieldId} from './configuration-profiles.ts';
import type {Observations} from './protocol.ts';
const KEY='device-studio.configuration-profiles.v1';
function load():ConfigProfile[]{try{const raw=localStorage.getItem(KEY);return raw?validateProfiles(JSON.parse(raw)):[];}catch{return [];}}
function blank():ConfigProfile{return {id:crypto.randomUUID(),name:'',model:'R2 / R3',values:{}};}
export function ProfilePanel({obs,connected,busy,onRead}:{obs:Observations;connected:boolean;busy:boolean;onRead:(text:string)=>void}){
 const [profiles,setProfiles]=useState(load),[draft,setDraft]=useState<ConfigProfile>(blank),[notice,setNotice]=useState('');
 const [selected,setSelected]=useState('');
 useEffect(()=>{try{localStorage.setItem(KEY,JSON.stringify(profiles));}catch{setNotice('Unable to save profiles in this browser. Export a backup.');}},[profiles]);
 const rows=compareProfile(draft,obs,connected);
 const applicable=connected&&profileApplicable(draft,obs.model?.value);
 const setValue=(id:FieldId,value:string|undefined)=>setDraft(p=>{const values={...p.values};if(value===undefined)delete values[id];else values[id]=value;return {...p,values};});
 function choose(id:string){setSelected(id);const p=profiles.find(x=>x.id===id);setDraft(p?{...p,values:{...p.values}}:blank());setNotice('');}
 function save(){
  try{const validated=validateProfiles([draft])[0];if(profiles.length>=200&&!profiles.some(x=>x.id===validated.id))throw new Error('Maximum 200 profiles.');setProfiles(p=>p.some(x=>x.id===validated.id)?p.map(x=>x.id===validated.id?validated:x):[...p,validated]);setSelected(validated.id);setDraft(validated);setNotice('Profile saved locally. No device settings were changed.');}catch(e){setNotice(String(e));}
 }
 function remove(){if(!selected||!window.confirm('Delete this saved profile?'))return;setProfiles(p=>p.filter(x=>x.id!==selected));choose('');}
 function exportProfiles(){const url=URL.createObjectURL(new Blob([JSON.stringify(profiles,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='configuration-profiles.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 async function importProfiles(file:File){try{if(file.size>1e6)throw new Error('File exceeds 1 MB');const incoming=validateProfiles(JSON.parse(await file.text())).map(p=>({...p,id:crypto.randomUUID()}));if(profiles.length+incoming.length>200)throw new Error('Maximum 200 profiles. Import not applied.');setProfiles(p=>[...p,...incoming]);setNotice('Validated profiles imported locally.');}catch(e){setNotice(String(e));}}
 return <div className="profiles-workspace">
  <div className="profile-toolbar"><label>Saved profile<select value={selected} onChange={e=>choose(e.target.value)}><option value="">New profile</option>{profiles.map(p=><option key={p.id} value={p.id}>{p.name} · {p.model}</option>)}</select></label><button onClick={()=>choose('')}>New</button><button disabled={!selected} onClick={remove}>Delete</button></div>
  <div className="profile-toolbar"><label>Profile name<input value={draft.name} maxLength={100} placeholder="e.g. Network setup" onChange={e=>setDraft({...draft,name:e.target.value})}/></label><label>Applicable model<select value={draft.model} onChange={e=>setDraft({...draft,model:e.target.value as ConfigProfile['model']})}><option>R2 / R3</option><option>R2</option><option>R3</option></select></label></div>
  {!applicable&&<p className="notice">Comparison requires a connected, recognized compatible tracker. Values from a previous session are not treated as current.</p>}
  <div className="profile-rows">{rows.map(row=><article key={row.id} className="profile-row"><label className="check"><input type="checkbox" checked={row.expected!==undefined} onChange={e=>setValue(row.id,e.target.checked?'':undefined)}/><strong>{row.label} ({row.id})</strong></label><div className="profile-values"><div><span className="section-label">Actual</span><code>{row.actual??'—'}</code></div><label>Desired<input aria-label={'Desired '+row.label} disabled={row.expected===undefined} value={row.expected??''} onChange={e=>setValue(row.id,e.target.value)}/></label><button disabled={row.actual===undefined||row.expected===undefined} onClick={()=>setValue(row.id,row.actual)}>Use actual</button></div><span className={'comparison '+row.status}>{row.status==='match'?'Matched':row.status==='different'?'Different':row.status==='unread'?'Not read':row.status==='unavailable'?'Unavailable':'Not managed'}</span></article>)}</div>
  <div className="actions profile-footer"><button disabled={!applicable||busy||!readPlan(draft)} onClick={()=>onRead(readPlan(draft))}>Read managed parameters</button><button className="primary" onClick={save}>Save profile</button><button disabled={!profiles.length} onClick={exportProfiles}>Export profiles</button><label className="file-button">Import profiles<input type="file" accept=".json" onChange={e=>{if(e.target.files?.[0])void importProfiles(e.target.files[0]);e.target.value='';}}/></label></div>
  {notice&&<p role="status" className="notice">{notice}</p>}
 </div>;
}
