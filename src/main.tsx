import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {defaultCards,upgradeBuiltinCards,hex,importLegacy,LineFramer,mergeObservations,parseLine,payload,validateCards,type Card,type Ending,type Mode,type Observations} from './protocol.ts';
import {browserSerial,SerialSession,type Settings} from './serial.ts';
import {suggestProfile} from './identity.ts';
import {Transcript,cleanLines} from './transcript.ts';
import {formatTextLog,logFilename} from './log-export.ts';
import {groupDeviceData,isConfigurationGroup} from './device-data.ts';
import {ConfigurationReads} from './configuration-reads.ts';
import {Discovery,SNAPSHOT_COMMANDS,PROBE_COMMAND,supportedModel,type DiscoveryState} from './discovery.ts';
import {ProfilePanel} from './profile-panel.tsx';
import {ProvisioningPanel} from './provisioning-panel.tsx';
import {OfflineStatus} from './offline.tsx';
import './style.css';
const key='device-studio.cards.v1';
function loadCards():Card[]{try{const raw=localStorage.getItem(key);if(!raw)return defaultCards;const cards=validateCards(JSON.parse(raw),true);return localStorage.getItem(key+'.schema')==='3'?cards:upgradeBuiltinCards(cards);}catch{return defaultCards;}}
function saveFile(name:string,content:string){const u=URL.createObjectURL(new Blob([content],{type:name.endsWith('.json')?'application/json':'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
function App(){
 const [cards,setCards]=useState(loadCards),[query,setQuery]=useState(''),[profile,setProfile]=useState(''),[editing,setEditing]=useState<Card|null>(null);
 const [workspaceMode,setWorkspaceMode]=useState<'terminal'|'provisioning'>('terminal'),[sessionId,setSessionId]=useState(0);
 const provisioning=workspaceMode==='provisioning';
 const provisioningRef=useRef(provisioning);provisioningRef.current=provisioning;
 const rxListeners=useRef(new Set<(line:string)=>void>()),lastTxAt=useRef(0);
 const [composerSettings,setComposerSettings]=useState(false),composerSettingsRef=useRef<HTMLDivElement>(null);
 function subscribeRx(listener:(line:string)=>void){rxListeners.current.add(listener);return ()=>{rxListeners.current.delete(listener);};}
 const [body,setBody]=useState(''),[mode,setMode]=useState<Mode>('block'),[ending,setEnding]=useState<Ending>('CR');
 const [settings,setSettings]=useState<Settings>({baudRate:115200,dataBits:8,stopBits:1,parity:'none',flowControl:'none'});
 const [status,setStatus]=useState('Disconnected'),[connected,setConnected]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const transcript=useRef(new Transcript());
 const [logs,setLogs]=useState(()=>transcript.current.snapshot()),[obs,setObs]=useState<Observations>({}),[hexMode,setHexMode]=useState(false),[auto,setAuto]=useState(true),[times,setTimes]=useState(true),[detail,setDetail]=useState(false),[hideEcho,setHideEcho]=useState(true),[portOpen,setPortOpen]=useState(false);
 const logRef=useRef<HTMLDivElement>(null),frame=useRef(new LineFramer()),session=useRef<SerialSession|null>(null),fileInput=useRef<HTMLInputElement>(null);
 const configDialog=useRef<HTMLDialogElement>(null),[configQuery,setConfigQuery]=useState(''),[dataTab,setDataTab]=useState<'configuration'|'diagnostics'|'profiles'>('configuration');
 const configReads=useRef(new ConfigurationReads());
 const discovery=useRef(new Discovery()),[discoveryState,setDiscoveryState]=useState<DiscoveryState>('off'),[autoRead,setAutoRead]=useState(()=>{try{return localStorage.getItem('device-studio.auto-read')!=='off';}catch{return true;}});
 const syncDiscovery=()=>setDiscoveryState(discovery.current.state);
 const cardsDialog=useRef<HTMLDialogElement>(null),editorDialog=useRef<HTMLDialogElement>(null),composerRef=useRef<HTMLTextAreaElement>(null),writing=useRef(false);
 const showCards=()=>cardsDialog.current?.showModal();
 useLayoutEffect(()=>{const el=composerRef.current;if(!el)return;const fit=()=>{el.style.height='0px';el.style.height=(el.scrollHeight+2)+'px';};fit();window.addEventListener('resize',fit);return ()=>window.removeEventListener('resize',fit);},[body]);
 useEffect(()=>{if(!composerSettings)return;const close=(e:PointerEvent)=>{if(!composerSettingsRef.current?.contains(e.target as Node))setComposerSettings(false);};const key=(e:KeyboardEvent)=>{if(e.key==='Escape')setComposerSettings(false);};document.addEventListener('pointerdown',close);document.addEventListener('keydown',key);return ()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',key);};},[composerSettings]);

 const refreshLog=()=>setLogs(transcript.current.snapshot());
 function add(direction:'TX'|'INFO',text:string,bytesHex?:string){transcript.current.append(direction,new Date().toISOString(),text,bytesHex);refreshLog();}
 function showConfig(){setConfigQuery('');setDataTab('configuration');configDialog.current?.showModal();}

 useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(cards));localStorage.setItem(key+'.schema','3');}catch{setError('Local storage unavailable; export your cards before closing.');}},[cards]);
 useEffect(()=>{try{localStorage.setItem('device-studio.auto-read',autoRead?'on':'off');}catch{}if(connected){discovery.current.setEnabled(autoRead,Date.now());syncDiscovery();}},[autoRead,connected]);
 useEffect(()=>{if(auto&&logRef.current)logRef.current.scrollTop=logRef.current.scrollHeight;},[logs,auto,hexMode,detail,hideEcho]);
 useEffect(()=>{const dialog=editorDialog.current;if(editing&&dialog&&!dialog.open)dialog.showModal();else if(!editing&&dialog?.open)dialog.close();},[editing]);
 function receive(bytes:Uint8Array){const at=new Date().toISOString();transcript.current.receive(bytes,at);refreshLog();const lines=frame.current.push(bytes);
  for(const line of lines)for(const listener of rxListeners.current)listener(line);
  const processed=lines.map(line=>{if(/\*\*\* Terminal power on/i.test(line))configReads.current.reset();if(/^Model:/i.test(line)){const model=parseLine(line).fields.model;if(model){discovery.current.observeIdentity(model);syncDiscovery();}}return {line,configuration:configReads.current.observe(line,at)};});
  if(processed.length)setObs(v=>processed.reduce((state,entry)=>({...mergeObservations(state,entry.line,at),...entry.configuration}),v));
 }
 function info(text:string){add('INFO',text);}
 async function connect(){setError('');const api=browserSerial();if(!api){setError('Web Serial unavailable. Use Chrome or Chromium on localhost or HTTPS.');return;}setBusy(true);try{
   const port=await api.requestPort();frame.current=new LineFramer();configReads.current.reset();discovery.current.start(autoRead,Date.now());syncDiscovery();transcript.current.endSession(new Date().toISOString());refreshLog();setObs({});setStatus('Connecting');
   const current=new SerialSession(receive,reason=>{for(const listener of rxListeners.current)listener('@@PORT_CLOSED');discovery.current.stop();syncDiscovery();configReads.current.reset();transcript.current.endSession(new Date().toISOString());setConnected(false);setStatus(reason);info(reason);});
   session.current=current;await current.open(port,settings);setSessionId(v=>v+1);setConnected(current.active);setStatus(current.active?'Connected':'Port unavailable');info('Port session started');
 }catch(e){discovery.current.stop();syncDiscovery();setStatus('Disconnected');setConnected(false);setError(String(e));}finally{setBusy(false);}}
 async function disconnect(){setBusy(true);try{await session.current?.close();}catch(e){setError(String(e));}finally{setBusy(false);}}
 function prepare(c:Card){setBody(c.body);setMode(c.mode);cardsDialog.current?.close();composerRef.current?.focus();}
 async function sendCommand(commandBody:string,commandMode:Mode,options:{automatic?:boolean;ending?:Ending;provisioning?:boolean}={}):Promise<boolean>{
   const data=payload(commandBody,commandMode,options.ending??ending);
   if(!data||!connected||busy||writing.current||!session.current?.active||(provisioningRef.current&&!options.provisioning))return false;
   if(!options.automatic)discovery.current.deferManual(Date.now());
   writing.current=true;setBusy(true);setError('');
   const bytes=new TextEncoder().encode(data);
   const txAt=new Date();lastTxAt.current=txAt.getTime();const txId=transcript.current.startTx(txAt.toISOString(),data,hex(bytes),commandMode==='block');configReads.current.noteTx(data,txId,txAt.getTime(),commandMode);refreshLog();
   try{await session.current!.send(bytes);transcript.current.finishTx(txId,true);return true;}
   catch(e){configReads.current.cancel(txId);transcript.current.finishTx(txId,false);setError(String(e));return false;}
   finally{refreshLog();writing.current=false;setBusy(false);}
 }
 useEffect(()=>{
   if(!connected||!autoRead||busy||provisioning)return;
   const tick=()=>{
     const next=discovery.current.take(Date.now(),!writing.current&&!!session.current?.active);
     if(!next)return;
     syncDiscovery();
     const command=next.action==='probe'?PROBE_COMMAND:SNAPSHOT_COMMANDS;
     void sendCommand(command,'block',{automatic:true,ending:'CR'}).then(success=>{discovery.current.complete(next.action,next.generation,success);syncDiscovery();});
   };
   tick();const timer=window.setInterval(tick,250);return ()=>window.clearInterval(timer);
 },[connected,autoRead,busy,provisioning]);
 async function refreshDevice(){const ok=await sendCommand(SNAPSHOT_COMMANDS,'block',{ending:'CR'});discovery.current.manualSnapshot(ok);syncDiscovery();}
 const send=()=>{if(!provisioning)void sendCommand(body,mode);};
 async function prepareProvisioning(signal:AbortSignal){
   // Avoid consuming late replies from the previous discovery/manual batch.
   const delay=Math.max(0,1500-(Date.now()-lastTxAt.current));
   if(delay)await new Promise<void>((resolve,reject)=>{
     if(signal.aborted){reject(new Error('Aborted.'));return;}
     const abort=()=>{clearTimeout(timer);reject(new Error('Aborted.'));};
     const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},delay);
     signal.addEventListener('abort',abort,{once:true});
   });
 }
 function sendProvisioning(text:string){return sendCommand(text,'block',{ending:'CR',provisioning:true});}
 function newCard(fromComposer=false){setEditing({id:crypto.randomUUID(),title:'',body:fromComposer?body:'',notes:'',profile,mode:fromComposer?mode:'block',quick:fromComposer});}
 function commitCard(){if(!editing?.title.trim())return;const c=editing;setCards(v=>v.some(x=>x.id===c.id)?v.map(x=>x.id===c.id?c:x):[...v,c]);setEditing(null);}
 async function importFile(file:File){try{if(file.size>5_000_000)throw new Error('File exceeds 5 MB');const data=await file.text();const loaded=file.name.toLowerCase().endsWith('.json')?validateCards(JSON.parse(data)):importLegacy(data,profile||'Unclassified');setCards(v=>[...v,...loaded]);info('Imported '+loaded.length+' cards; review compatibility before sending.');}catch(e){setError(String(e));}}
 const filtered=cards.filter(c=>(!profile||c.profile===profile)&&[c.title,c.body,c.notes,c.profile].join(' ').toLowerCase().includes(query.toLowerCase()));
 const preview=payload(body,mode,ending),symbolic=JSON.stringify(preview),sn=obs.sn?.value;
 const profileSuggestion=sn?suggestProfile(sn):null;
 const visibleLogs=detail?(hexMode?logs.chunks:logs.lines):cleanLines(logs.lines,hideEcho);
 const commandAvailable=(c:Card)=>connected&&!busy&&!provisioning&&!!payload(c.body,c.mode,ending);
 const tooltip=(c:Card)=>[c.notes,c.profile,'Command payload:',JSON.stringify(payload(c.body,c.mode,ending))].filter(Boolean).join('\n');
 const allGroups=groupDeviceData(obs);
 const grouped=groupDeviceData(obs,configQuery).filter(g=>isConfigurationGroup(g.id)===(dataTab==='configuration'));
 const configCount=allGroups.filter(g=>isConfigurationGroup(g.id)).reduce((sum,g)=>sum+g.rows.length,0);
 const diagnosticsCount=Object.keys(obs).length-configCount;
 const exportText=()=>{saveFile(logFilename(),formatTextLog(logs.lines,{includeEcho:detail||!hideEcho}));};
 const exportRaw=()=>{saveFile(logFilename(new Date(),'json'),JSON.stringify({schemaVersion:3,...logs},null,2));};

 const identityConflict=!!(profileSuggestion&&obs.model&&['R2','R3'].includes(profileSuggestion)&&!obs.model.value.endsWith(' '+profileSuggestion));
 return <div className="app">
 <header><div><h1>Device Studio <small>v0.6.0</small></h1><p>Serial terminal · <OfflineStatus/></p></div><div className="header-actions"><button aria-expanded={portOpen} aria-controls="port-settings" onClick={()=>setPortOpen(v=>!v)}>Port settings <span aria-hidden="true">{portOpen?'▴':'▾'}</span></button><button disabled={provisioning} onClick={showCards}>Command Library</button><button aria-pressed={provisioning} disabled={busy||provisioning} onClick={()=>setWorkspaceMode('provisioning')}>Initial configuration</button><button className="device-button" disabled={provisioning} onClick={showConfig}>Device data <span className="count">{Object.keys(obs).length}</span></button><button className="primary" disabled={busy||(!connected&&(!Number.isSafeInteger(settings.baudRate)||settings.baudRate<1))} onClick={connected?disconnect:connect}>{connected?'Disconnect':'Connect port'}</button></div></header>
 {portOpen&&<section id="port-settings" className="connection panel">
 <label>Baud<input type="number" min="1" value={settings.baudRate} disabled={connected||busy} onChange={e=>setSettings({...settings,baudRate:Number(e.target.value)})}/></label>
 <label>Data bits<select disabled={connected||busy} value={settings.dataBits} onChange={e=>setSettings({...settings,dataBits:Number(e.target.value) as 7|8})}><option>8</option><option>7</option></select></label>
 <label>Parity<select disabled={connected||busy} value={settings.parity} onChange={e=>setSettings({...settings,parity:e.target.value as Settings['parity']})}><option>none</option><option>even</option><option>odd</option></select></label>
 <label>Stop bits<select disabled={connected||busy} value={settings.stopBits} onChange={e=>setSettings({...settings,stopBits:Number(e.target.value) as 1|2})}><option>1</option><option>2</option></select></label>
 <label>Flow control<select disabled={connected||busy} value={settings.flowControl} onChange={e=>setSettings({...settings,flowControl:e.target.value as Settings['flowControl']})}><option>none</option><option>hardware</option></select></label>
 <label className="check auto-read-setting"><input type="checkbox" checked={autoRead} onChange={e=>setAutoRead(e.target.checked)}/>Auto-read connected R2/R3</label>
 </section>}
 {error&&<div role="alert" className="error">{error} <button onClick={()=>setError('')}>Dismiss</button></div>}
 <main className="workspace">
 <div className="left">
 <section className="panel terminal"><div className="bar"><h2>Terminal</h2><div className="actions"><label className="check"><input type="checkbox" checked={detail} onChange={e=>setDetail(e.target.checked)}/>Details</label>{detail?<><label className="check"><input type="checkbox" checked={times} onChange={e=>setTimes(e.target.checked)}/>Time</label><label className="check"><input type="checkbox" checked={hexMode} onChange={e=>setHexMode(e.target.checked)}/>Hex</label></>:<label className="check"><input type="checkbox" checked={hideEcho} onChange={e=>setHideEcho(e.target.checked)}/>Hide echo</label>}<label className="check"><input type="checkbox" checked={auto} onChange={e=>setAuto(e.target.checked)}/>Follow</label><button onClick={exportText} title='Readable text log'>Export TXT</button>{detail&&<button onClick={exportRaw} title='Full raw capture'>Raw JSON</button>}<button onClick={()=>{transcript.current.clear();refreshLog();}}>Clear</button></div></div>
 <div className={'log '+(!detail?'clean-log':'')} ref={logRef} role="log" aria-live="off">{visibleLogs.length===0&&<div className="muted">{connected?'Waiting for device output…':'Connect a serial port to receive data.'}</div>}{visibleLogs.map(e=><div key={e.id} className={'entry '+e.direction+(e.partial?' partial':'')}>{detail&&<span>{times?e.at.slice(11,23)+' ':''}{e.direction}{e.txState&&e.txState!=='sent'?' ('+e.txState+')':''}</span>}<pre>{detail&&hexMode&&e.hex!==undefined?e.hex:e.text}</pre></div>)}</div>
 {detail&&<p className="muted note">Text follows line endings; Hex shows wire chunks. Latest 4,000 entries per view.</p>}</section>
 <section className="panel compose" aria-label="Command composer">
 <div className="compose-row">
 <div className="command-input-wrap"><textarea ref={composerRef} aria-label="Command text" rows={1} value={body} onChange={e=>setBody(e.target.value)} onKeyDown={e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();send();}}} placeholder="Enter command…" spellCheck={false}/><button className="add-card-button" title="Save as command card" aria-label="Save as command card" onClick={()=>newCard(true)} disabled={provisioning}>+</button></div>
 <button className="primary send-button" disabled={!connected||busy||provisioning||!preview} onClick={send} title="Ctrl+Enter">Send</button>
 <div className="composer-settings-anchor" ref={composerSettingsRef}><button className="settings-button" aria-label="Command settings" title="Command settings" aria-expanded={composerSettings} onClick={()=>setComposerSettings(v=>!v)}>⚙</button>
 {composerSettings&&<div className="composer-settings panel"><h2>Command settings</h2><label>Input mode<select aria-label="Input mode" value={mode} onChange={e=>setMode(e.target.value as Mode)}><option value="block">Command block</option><option value="raw">Raw text (UTF-8)</option></select></label><label>Line ending<select aria-label="Line ending" disabled={mode==='raw'} value={ending} onChange={e=>setEnding(e.target.value as Ending)}>{['CR','LF','CRLF','None'].map(x=><option key={x}>{x}</option>)}</select></label><div className="preview"><span>{mode==='block'?'One command per line · ':'Raw UTF-8 · '}{new TextEncoder().encode(preview).length} bytes</span><code>{symbolic}</code></div></div>}
 </div></div>
 </section>
 </div>
 <aside className={'right right-workspace mode-'+workspaceMode} aria-label={provisioning?'Initial configuration workspace':'Device workspace'}>
 {provisioning?<ProvisioningPanel connected={connected} busy={busy} sessionId={sessionId} onSend={sendProvisioning} onSubscribe={subscribeRx} onPrepare={prepareProvisioning} onClose={()=>setWorkspaceMode('terminal')}/>:<>
 <section className="panel summary"><div className="bar"><h2>Device & connection</h2><span className={'status '+(connected?'online':'')}>{status}</span></div>
 <p className="serial-summary">{settings.baudRate} baud · {settings.dataBits}{settings.parity==='none'?'N':settings.parity==='even'?'E':'O'}{settings.stopBits} · {settings.flowControl==='none'?'No flow control':'Hardware flow control'}</p>
 <div className="summary-body"><div className="device-title"><strong>{obs.model?.value??'Unknown device'}</strong><span>{obs.sn?'SN '+obs.sn.value:'SN —'}{!connected&&Object.keys(obs).length>0?' · last session':''}</span></div>
 <dl>{[['HW','hw'],['SW','sw'],['Link','Link'],['GPRS','GPRS'],['GSM','GSM'],['Roaming','Roaming']].map(([label,k])=><React.Fragment key={k}><dt>{label}</dt><dd title={obs[k]?.source}>{obs[k]?.value??'—'}</dd></React.Fragment>)}</dl></div>
 <div className="auto-read-row"><span className="muted">{connected?(provisioning?'Auto-read paused for configuration':({off:'Auto-read off',waiting:'Waiting for tracker…',identified:'Tracker detected',requesting:'Requesting snapshot…',requested:'Snapshot requested',unsupported:'Unsupported model',failed:'Snapshot failed — retry manually'}[discoveryState])):'Port closed'}</span><button disabled={!connected||busy||provisioning||!supportedModel(obs.model?.value)} onClick={()=>void refreshDevice()} title="flush, getver, getstatus, getgps, getio, jrninfo, tm · CR">Refresh data</button></div>
 </section>
 <section className="panel quick-panel"><div className="bar"><h2>Quick commands</h2><button disabled={provisioning} onClick={showCards}>Manage</button></div>
 <div className="quick-grid">{cards.filter(c=>c.quick).map(c=><div key={c.id} className="quick-action" title={tooltip(c)}><button disabled={!commandAvailable(c)} onClick={()=>void sendCommand(c.body,c.mode)}>{c.title}</button></div>)}</div>
 {!cards.some(c=>c.quick)&&<p className="muted">Pin commands in the Command Library to show them here.</p>}
 </section>
 </>}
 </aside>
 </main>
 <dialog ref={cardsDialog} className="device-dialog cards-dialog" onClick={e=>{if(e.target===e.currentTarget)e.currentTarget.close();}}>
 <section className="device-dialog-content cards-dialog-content"><div className="bar dialog-header"><h2>Command Library</h2><div className="actions"><button onClick={()=>newCard()}>+ Card</button><button onClick={()=>cardsDialog.current?.close()}>Close</button></div></div>
 <div className="command-filters"><input aria-label="Search cards" placeholder="Search commands, notes…" value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label="Filter profile" value={profile} onChange={e=>setProfile(e.target.value)}><option value="">All profiles</option>{[...new Set(cards.map(c=>c.profile))].map(p=><option key={p} value={p}>{p}</option>)}</select></div>
 <div className="actions"><button onClick={()=>fileInput.current?.click()}>Import TXT / JSON</button><button onClick={()=>saveFile('command-cards.json',JSON.stringify(cards,null,2))}>Export cards</button><input ref={fileInput} type="file" accept=".txt,.json" hidden onChange={e=>{if(e.target.files?.[0])void importFile(e.target.files[0]);e.target.value='';}}/></div>
 <div className="cardlist">{filtered.length===0&&<p className="muted">No matching commands.</p>}{filtered.map(c=><article key={c.id}><div className="bar"><strong>{c.title}</strong><small>{c.profile||'Unclassified'}</small></div><pre>{c.body}</pre>{c.notes&&<p>{c.notes}</p>}<div className="actions"><button onClick={()=>prepare(c)}>Insert</button><button disabled={!commandAvailable(c)} onClick={()=>void sendCommand(c.body,c.mode)}>Send</button><button onClick={()=>setEditing({...c})}>Edit</button><button onClick={()=>setCards(v=>v.map(x=>x.id===c.id?{...x,quick:!x.quick}:x))}>{c.quick?'Unpin':'Pin'}</button></div></article>)}</div>

 </section></dialog>
 <dialog ref={configDialog} className="device-dialog device-data-dialog" onClick={e=>{if(e.target===e.currentTarget)e.currentTarget.close();}}>
 <section className="device-dialog-content">
 <div className="bar dialog-header"><div><h2>Device data</h2><p className="muted note">{connected?'Connected device':'Last session'} · {Object.keys(obs).length} observed fields</p></div><button onClick={()=>configDialog.current?.close()} aria-label="Close device data">Close</button></div>
 <div className="data-tabs" role="tablist" aria-label="Device data categories"><button role="tab" aria-selected={dataTab==='configuration'} className={dataTab==='configuration'?'active':''} onClick={()=>{setDataTab('configuration');setConfigQuery('');}}>Configuration <span className="count">{configCount}</span></button><button role="tab" aria-selected={dataTab==='diagnostics'} className={dataTab==='diagnostics'?'active':''} onClick={()=>{setDataTab('diagnostics');setConfigQuery('');}}>Diagnostics <span className="count">{diagnosticsCount}</span></button><button role="tab" aria-selected={dataTab==='profiles'} className={dataTab==='profiles'?'active':''} onClick={()=>setDataTab('profiles')}>Profiles</button></div>
 {dataTab!=='profiles'&&<>{dataTab==='configuration'?<div className="data-toolbar">
 <div className="actions"><button disabled={!connected||busy} onClick={()=>void sendCommand('getparam 0242\ngetparam 0245\ngetparam 0246','block')}>Read network settings</button><button disabled={!connected||busy} onClick={()=>void sendCommand('flush','block')} title="May initiate journal transmission">Read flush snapshot</button></div>
 <p className="muted note">Observed settings only. No configuration is written. Other getparam reads appear here by parameter ID.</p>
 </div>:<>{profileSuggestion&&<p className={identityConflict?'error':'notice'}>SN profile suggestion: {profileSuggestion}{identityConflict?' — differs from reported model. Verify manually.':' — confirm before use.'}</p>}</>}
 <input aria-label="Search device fields" placeholder={dataTab==='configuration'?'Search configuration…':'Search diagnostics…'} value={configQuery} onChange={e=>setConfigQuery(e.target.value)}/>
 <div className="device-fields grouped-fields" role="tabpanel" aria-label={dataTab==='configuration'?'Configuration':'Diagnostics'}>
 {grouped.length===0?<p className="muted">{configQuery?'No matching fields.':dataTab==='configuration'?'No settings read yet. Read network settings, use getparam, or explicitly request a flush snapshot.':'No diagnostic data read in this session.'}</p>:grouped.map(g=><details key={g.id} className="data-group" open><summary>{g.title}<span className="count">{g.rows.length}</span></summary>{g.id==='flush-unclassified'&&<p className="muted note group-note">Positions from the observed flush response. Meaning not verified; not editable.</p>}<table><thead><tr><th>Parameter</th><th>Value</th><th>{dataTab==='configuration'?'Source':'Received (local)'}</th></tr></thead><tbody>{g.rows.map(({key,label,observation:o})=><tr key={key} title={o.source}><td>{label}</td><td>{o.value}</td><td>{dataTab==='configuration'?<><span>{o.command??'Observed'}</span><small className="cell-time">{new Date(o.receivedAt).toLocaleTimeString()}</small></>:new Date(o.receivedAt).toLocaleTimeString()}</td></tr>)}</tbody></table></details>)}
 </div></>}
 <div className="profiles-tab" hidden={dataTab!=='profiles'}><ProfilePanel obs={obs} connected={connected} busy={busy} onRead={text=>void sendCommand(text,'block',{ending:'CR'})}/></div>
 <div className="actions dialog-footer"><button disabled={!Object.keys(obs).length} onClick={()=>saveFile('device-observations.json',JSON.stringify({schemaVersion:2,groups:allGroups},null,2))}>Export device data</button><button onClick={()=>configDialog.current?.close()}>Done</button></div>
 </section></dialog>
 <dialog ref={editorDialog} className="editor-dialog" aria-label="Edit command card" onClose={()=>setEditing(null)}>{editing&&<section className="panel editor"><h2>Command card</h2><label>Title<input value={editing.title} onChange={e=>setEditing({...editing,title:e.target.value})}/></label><label>Profile<input value={editing.profile} onChange={e=>setEditing({...editing,profile:e.target.value})}/></label><label>Mode<select value={editing.mode} onChange={e=>setEditing({...editing,mode:e.target.value as Mode})}><option value="block">Block</option><option value="raw">Raw text</option></select></label><label>Command<textarea rows={5} value={editing.body} onChange={e=>setEditing({...editing,body:e.target.value})}/></label><label>Notes<textarea rows={3} value={editing.notes} onChange={e=>setEditing({...editing,notes:e.target.value})}/></label><label className="check"><input type="checkbox" checked={editing.quick} onChange={e=>setEditing({...editing,quick:e.target.checked})}/>Pin quick action</label><div className="actions"><button onClick={()=>{setCards(v=>v.filter(c=>c.id!==editing.id));setEditing(null);}}>Delete</button><button onClick={()=>setEditing(null)}>Cancel</button><button className="primary" disabled={!editing.title.trim()} onClick={commitCard}>Save</button></div></section>}</dialog>
 </div>;
}
createRoot(document.getElementById('root')!).render(<App/>);
