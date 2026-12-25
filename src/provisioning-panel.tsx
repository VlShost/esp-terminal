import {useEffect,useRef,useState} from 'react';
import {DEFAULT_TEMPLATE,provisioningPlan,validateTemplate,type ProvisioningStep} from './provisioning.ts';
import {AUTOMATIC_STAGES,runAutomatic,validateAutomatic,type Progress,type StageState} from './provisioning-automation.ts';
const KEY='device-studio.provisioning-template.v1';
function load(){try{return validateTemplate(localStorage.getItem(KEY)??DEFAULT_TEMPLATE);}catch{return DEFAULT_TEMPLATE;}}
const emptyProgress=()=>AUTOMATIC_STAGES.map((_,stage):Progress=>({stage,state:'pending',detail:''}));
const stateLabel:Record<StageState,string>={pending:'Pending',running:'Running',verified:'Verified',skipped:'Skipped',error:'Error'};
export function ProvisioningPanel({connected,busy,sessionId,onSend,onSubscribe,onPrepare,onClose}:{connected:boolean;busy:boolean;sessionId:number;onSend:(body:string)=>Promise<boolean>;onSubscribe:(listener:(line:string)=>void)=>()=>void;onPrepare:(signal:AbortSignal)=>Promise<void>;onClose:()=>void}){
 const [template,setTemplate]=useState(load),[imei,setImei]=useState(''),[sn,setSn]=useState(''),[port,setPort]=useState('');
 const [mode,setMode]=useState<'manual'|'automatic'>('automatic'),[erase,setErase]=useState(true);
 const [plan,setPlan]=useState<ProvisioningStep[]|null>(null),[step,setStep]=useState(0),[sent,setSent]=useState(false),[pending,setPending]=useState(false),[message,setMessage]=useState(''),[confirmed,setConfirmed]=useState(false);
 const [progress,setProgress]=useState(emptyProgress),[automaticState,setAutomaticState]=useState<'idle'|'running'|'done'|'failed'>('idle');
 const controller=useRef<AbortController|null>(null),generation=useRef(0),session=useRef(sessionId),wasConnected=useRef(connected);
 const running=automaticState==='running',active=!!plan||automaticState!=='idle';
 useEffect(()=>{const changed=session.current!==sessionId;const disconnected=wasConnected.current&&!connected;if(disconnected&&!changed&&automaticState!=='idle'){controller.current?.abort();wasConnected.current=connected;return;}if(changed||disconnected){session.current=sessionId;generation.current++;controller.current?.abort();controller.current=null;setPlan(null);setStep(0);setSent(false);setConfirmed(false);setPending(false);setProgress(emptyProgress());setAutomaticState('idle');setImei('');setSn('');setPort('');setMessage(connected?'Connected. Enter the identifiers for this tracker.':'Connection changed. Start a fresh workflow for the connected tracker.');}wasConnected.current=connected;},[sessionId,connected]);
 useEffect(()=>()=>{controller.current?.abort();},[]);
 const current=plan?.[step],complete=!!plan&&step===plan.length;
 function reset(){generation.current++;controller.current?.abort();controller.current=null;setPlan(null);setStep(0);setSent(false);setConfirmed(false);setMessage('');setImei('');setSn('');setPort('');setProgress(emptyProgress());setAutomaticState('idle');}
 function save(){try{const valid=validateTemplate(template);localStorage.setItem(KEY,valid);setTemplate(valid);setMessage('Template saved in this browser.');}catch(e){setMessage(String(e));}}
 async function start(){try{
   if(!connected||!confirmed||busy||controller.current)return;
   const input={imei:imei.trim(),sn:sn.trim(),port:port.trim(),template};
   if(mode==='manual'){setPlan(provisioningPlan(input));setStep(0);setSent(false);setMessage('Review the payload, then send each stage.');return;}
   validateAutomatic(input);
   const c=new AbortController(),g=++generation.current;controller.current=c;
   setProgress(emptyProgress());setAutomaticState('running');setMessage('');
   try{
     await runAutomatic(input,erase,{send:onSend,subscribe:onSubscribe,signal:c.signal,prepare:()=>onPrepare(c.signal),progress:p=>{if(g===generation.current)setProgress(old=>old.map((item,i)=>i===p.stage?p:item));}});
     if(g===generation.current){setAutomaticState('done');setMessage('Identity and all selected parameters verified after restart.');}
   }catch(e){if(g===generation.current){setAutomaticState('failed');setMessage((e instanceof Error?e.message:String(e))+' Check the terminal before starting again.');}}
   finally{if(controller.current===c)controller.current=null;}
 }catch(e){setMessage(e instanceof Error?e.message:String(e));}}
 async function send(){if(!current||sent||pending||busy||!connected)return;const g=generation.current;setPending(true);try{const ok=await onSend(current.command);if(g!==generation.current)return;setSent(ok);setMessage(ok?'Bytes sent. Inspect the terminal; this does not prove the device accepted the commands.':'Not confirmed as sent. Check the connection and terminal before retrying.');}finally{if(g===generation.current)setPending(false);}}
 const finish=()=>{setStep(v=>v+1);setSent(false);setMessage('');};
 return <section className="panel provisioning"><div className="bar"><h2>Initial configuration</h2><button disabled={pending||busy||running} onClick={onClose}>Close</button></div>
 {!active?<><div className="provision-modes" aria-label="Configuration mode"><button aria-pressed={mode==='manual'} onClick={()=>setMode('manual')}>Manual</button><button aria-pressed={mode==='automatic'} onClick={()=>setMode('automatic')}>Automatic</button></div>
 <div className="provision-fields"><label>Module IMEI<input inputMode="numeric" maxLength={15} value={imei} onChange={e=>setImei(e.target.value)} placeholder="15 digits" autoComplete="off"/></label><label>Tracker SN<input inputMode="numeric" maxLength={10} value={sn} onChange={e=>setSn(e.target.value)} placeholder="Serial number" autoComplete="off"/></label><label>Server port (optional)<input inputMode="numeric" maxLength={5} value={port} onChange={e=>setPort(e.target.value)} placeholder="Leave unchanged" autoComplete="off"/></label></div>
 <details className="template-editor"><summary>Base configuration template</summary><textarea aria-label="Base configuration template" rows={12} value={template} onChange={e=>setTemplate(e.target.value)} spellCheck={false}/><div className="actions"><button onClick={save}>Save template</button><button onClick={()=>setTemplate(DEFAULT_TEMPLATE)}>Restore default</button></div></details>
 {mode==='automatic'&&<label className="check"><input type="checkbox" checked={erase} onChange={e=>setErase(e.target.checked)}/>Erase journal</label>}
 <label className="check provision-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>I have checked the physical tracker, its assigned IMEI and SN, and template compatibility.</label>
 <button className="primary" disabled={!connected||busy||!confirmed} onClick={()=>void start()}>{mode==='automatic'?'Start configuration':'Prepare configuration'}</button></>:automaticState!=='idle'?<>
 <div className="provision-run-meta"><strong>SN {sn.trim()}</strong><span className="muted">{port.trim()?'Port '+port.trim():'Port unchanged'}</span></div>
 <div className="auto-progress">{progress.map(p=><div className={'auto-stage '+p.state} key={p.stage}><div className="auto-stage-label"><span className="stage-indicator" aria-hidden="true">{p.state==='verified'?'✓':p.state==='error'?'!':p.state==='skipped'?'–':p.state==='running'?'●':'○'}</span><strong>{AUTOMATIC_STAGES[p.stage]}</strong><span className="stage-state">{stateLabel[p.state]}</span></div>{p.state!=='pending'&&p.detail&&<small>{p.detail}</small>}</div>)}</div>
 <progress aria-label="Configuration progress" max={progress.length} value={progress.filter(p=>p.state==='verified'||p.state==='skipped').length}/>
 {running?<button onClick={()=>controller.current?.abort()}>Abort configuration</button>:<button disabled={busy} onClick={reset}>{automaticState==='done'?'Configure next tracker':'Start fresh'}</button>}
 </>:complete?<><p className="notice">Workflow finished — operator reviewed the responses. Parameter persistence is not automatically verified.</p><button onClick={reset}>Configure next tracker</button></>:current&&<><div className="provision-progress">{plan.map((p,i)=><span key={p.title} className={i===step?'current':i<step?'reviewed':''}>{i+1}. {p.title}</span>)}</div><p className="muted">{current.note}</p><pre className="provision-payload">{current.command}</pre><div className="actions"><button className="primary" disabled={!connected||busy||pending||sent} onClick={()=>void send()}>Send stage {step+1}</button><button disabled={!sent||busy||pending} onClick={finish}>{step===plan.length-1?'Responses reviewed — finish':'Response reviewed — next stage'}</button>{step===3&&!sent&&<button disabled={busy||pending} onClick={finish}>Skip erase</button>}<button disabled={busy||pending} onClick={reset}>Abort</button></div></>}
 {message&&<p role="status" className={automaticState==='failed'?'error':automaticState==='done'?'notice':'muted note'}>{message}</p>}
 </section>;
}
