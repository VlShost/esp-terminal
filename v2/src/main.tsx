import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {defaultCards,hex,importLegacy,LineFramer,mergeObservations,payload,requiresReview,validateCards,type Card,type Ending,type Mode,type Observations} from './protocol.ts';
import {browserSerial,SerialSession,type Settings} from './serial.ts';
import {suggestProfile} from './identity.ts';
import './style.css';
type Entry={at:string;direction:'RX'|'TX'|'INFO';text:string;hex?:string};
const key='device-studio.cards.v1';
function loadCards():Card[]{try{const raw=localStorage.getItem(key);return raw?validateCards(JSON.parse(raw),true):defaultCards;}catch{return defaultCards;}}
function saveFile(name:string,content:string){const u=URL.createObjectURL(new Blob([content],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
function App(){
 const [cards,setCards]=useState(loadCards),[query,setQuery]=useState(''),[profile,setProfile]=useState(''),[editing,setEditing]=useState<Card|null>(null);
 const [body,setBody]=useState(''),[mode,setMode]=useState<Mode>('block'),[ending,setEnding]=useState<Ending>('CR');
 const [settings,setSettings]=useState<Settings>({baudRate:115200,dataBits:8,stopBits:1,parity:'none',flowControl:'none'});
 const [status,setStatus]=useState('Disconnected'),[connected,setConnected]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [logs,setLogs]=useState<Entry[]>([]),[obs,setObs]=useState<Observations>({}),[hexMode,setHexMode]=useState(false),[auto,setAuto]=useState(true),[times,setTimes]=useState(true);
 const logEnd=useRef<HTMLDivElement>(null),frame=useRef(new LineFramer()),displayDecoder=useRef(new TextDecoder()),session=useRef<SerialSession|null>(null),fileInput=useRef<HTMLInputElement>(null);
 const add=(e:Entry)=>setLogs(v=>[...v,e].slice(-4000));
 useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(cards));}catch{setError('Local storage unavailable; export your cards before closing.');}},[cards]);
 useEffect(()=>{if(auto)logEnd.current?.scrollIntoView({block:'end'});},[logs,auto]);
 function receive(bytes:Uint8Array){const at=new Date().toISOString();add({at,direction:'RX',text:displayDecoder.current.decode(bytes,{stream:true}),hex:hex(bytes)});const lines=frame.current.push(bytes);if(lines.length)setObs(v=>lines.reduce((state,line)=>mergeObservations(state,line,at),v));}
 function info(text:string){add({at:new Date().toISOString(),direction:'INFO',text});}
 async function connect(){setError('');const api=browserSerial();if(!api){setError('Web Serial unavailable. Use Chrome or Chromium on localhost or HTTPS.');return;}setBusy(true);try{
   const port=await api.requestPort();frame.current=new LineFramer();displayDecoder.current=new TextDecoder();setObs({});setStatus('Connecting');
   const current=new SerialSession(receive,reason=>{setConnected(false);setStatus(reason);info(reason);});
   session.current=current;await current.open(port,settings);setConnected(current.active);setStatus(current.active?'Connected':'Port unavailable');info('Port session started');
 }catch(e){setStatus('Disconnected');setConnected(false);setError(String(e));}finally{setBusy(false);}}
 async function disconnect(){setBusy(true);try{await session.current?.close();}catch(e){setError(String(e));}finally{setBusy(false);}}
 function prepare(c:Card){setBody(c.body);setMode(c.mode);}
 async function send(){const data=payload(body,mode,ending);if(!data||!connected||busy)return;
   if(requiresReview(body,mode)&&!window.confirm('Unverified or potentially modifying command. Send the exact preview to the connected device?'))return;
   setBusy(true);setError('');try{const bytes=new TextEncoder().encode(data);await session.current!.send(bytes);add({at:new Date().toISOString(),direction:'TX',text:data,hex:hex(bytes)});}catch(e){setError(String(e));}finally{setBusy(false);}
 }
 function newCard(){setEditing({id:crypto.randomUUID(),title:'',body,notes:'',profile,mode,quick:false});}
 function commitCard(){if(!editing?.title.trim())return;const c=editing;setCards(v=>v.some(x=>x.id===c.id)?v.map(x=>x.id===c.id?c:x):[...v,c]);setEditing(null);}
 async function importFile(file:File){try{if(file.size>5_000_000)throw new Error('File exceeds 5 MB');const data=await file.text();const loaded=file.name.toLowerCase().endsWith('.json')?validateCards(JSON.parse(data)):importLegacy(data,profile||'Unclassified');setCards(v=>[...v,...loaded]);info('Imported '+loaded.length+' cards; review compatibility before sending.');}catch(e){setError(String(e));}}
 const filtered=cards.filter(c=>(!profile||c.profile===profile)&&[c.title,c.body,c.notes,c.profile].join(' ').toLowerCase().includes(query.toLowerCase()));
 const preview=payload(body,mode,ending),symbolic=JSON.stringify(preview),sn=obs.sn?.value;
 const profileSuggestion=sn?suggestProfile(sn):null;
 const identityConflict=!!(profileSuggestion&&obs.model&&['R2','R3'].includes(profileSuggestion)&&!obs.model.value.endsWith(' '+profileSuggestion));
 return <div className="app">
 <header><div><h1>Device Studio <small>v0.1</small></h1><p>Serial terminal</p></div><span className={'status '+(connected?'online':'')}>{status}</span></header>
 <section className="connection panel">
 <label>Baud<input type="number" min="1" value={settings.baudRate} disabled={connected||busy} onChange={e=>setSettings({...settings,baudRate:Number(e.target.value)})}/></label>
 <label>Data bits<select disabled={connected||busy} value={settings.dataBits} onChange={e=>setSettings({...settings,dataBits:Number(e.target.value) as 7|8})}><option>8</option><option>7</option></select></label>
 <label>Parity<select disabled={connected||busy} value={settings.parity} onChange={e=>setSettings({...settings,parity:e.target.value as Settings['parity']})}><option>none</option><option>even</option><option>odd</option></select></label>
 <label>Stop bits<select disabled={connected||busy} value={settings.stopBits} onChange={e=>setSettings({...settings,stopBits:Number(e.target.value) as 1|2})}><option>1</option><option>2</option></select></label>
 <label>Flow control<select disabled={connected||busy} value={settings.flowControl} onChange={e=>setSettings({...settings,flowControl:e.target.value as Settings['flowControl']})}><option>none</option><option>hardware</option></select></label>
 <button className="primary" disabled={busy||(!connected&&(!Number.isSafeInteger(settings.baudRate)||settings.baudRate<1))} onClick={connected?disconnect:connect}>{connected?'Disconnect':'Connect port'}</button>
 </section>
 {error&&<div role="alert" className="error">{error} <button onClick={()=>setError('')}>Dismiss</button></div>}
 <main className="workspace">
 <div className="left">
 <section className="panel terminal"><div className="bar"><h2>Terminal log</h2><div className="actions"><label className="check"><input type="checkbox" checked={times} onChange={e=>setTimes(e.target.checked)}/>Time</label><label className="check"><input type="checkbox" checked={hexMode} onChange={e=>setHexMode(e.target.checked)}/>Hex</label><label className="check"><input type="checkbox" checked={auto} onChange={e=>setAuto(e.target.checked)}/>Follow</label><button onClick={()=>saveFile('terminal-log.json',JSON.stringify(logs,null,2))}>Export</button><button onClick={()=>{setLogs([]);}}>Clear</button></div></div>
 <div className="log" role="log" aria-live="off">{logs.length===0&&<div className="muted">Connect a serial port to receive data.</div>}{logs.map((e,i)=><div key={i} className={'entry '+e.direction}><span>{times?e.at.slice(11,23)+' ':''}{e.direction}</span><pre>{hexMode&&e.hex!==undefined?e.hex:e.text}</pre></div>)}<div ref={logEnd}/></div><p className="muted note">Latest 4,000 chunks retained. Export includes byte hex and timestamps.</p></section>
 <section className="panel compose"><div className="bar"><h2>Command</h2><div className="actions"><select aria-label="Input mode" value={mode} onChange={e=>setMode(e.target.value as Mode)}><option value="block">Command block</option><option value="raw">Raw text (UTF-8)</option></select><select aria-label="Line ending" disabled={mode==='raw'} value={ending} onChange={e=>setEnding(e.target.value as Ending)}>{['CR','LF','CRLF','None'].map(x=><option key={x}>{x}</option>)}</select></div></div>
 <textarea aria-label="Command text" rows={5} value={body} onChange={e=>setBody(e.target.value)} placeholder="getver"/>
 <div className="preview"><span>Payload preview · {new TextEncoder().encode(preview).length} bytes</span><code>{symbolic}</code></div>
 <div className="actions"><button onClick={newCard}>Save as card</button><button className="primary" disabled={!connected||busy||!preview} onClick={send}>Send</button></div>
 <div className="quick">{cards.filter(c=>c.quick).map(c=><button title={c.profile} key={c.id} onClick={()=>prepare(c)}>{c.title}</button>)}</div>
 </section>
 </div>
 <aside className="right">
 <section className="panel"><h2>Device observations</h2>{Object.keys(obs).length===0?<p className="muted">No parsed data in this session.</p>:<dl>{Object.entries(obs).map(([k,o])=><React.Fragment key={k}><dt title={o.receivedAt+' · '+o.source}>{k}</dt><dd title={o.receivedAt+' · '+o.source}>{o.value}</dd></React.Fragment>)}</dl>}
 {profileSuggestion&&<p className={identityConflict?'error':'notice'}>SN profile suggestion: {profileSuggestion}{identityConflict?' — differs from reported model. Verify manually.':' — confirm before use.'}</p>}
 </section>
 <section className="panel cards"><div className="bar"><h2>Cheatsheet</h2><button onClick={newCard}>+ Card</button></div><input aria-label="Search cards" placeholder="Search commands, notes…" value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label="Filter profile" value={profile} onChange={e=>setProfile(e.target.value)}><option value="">All profiles</option>{[...new Set(cards.map(c=>c.profile))].map(p=><option key={p} value={p}>{p}</option>)}</select>
 <div className="actions"><button onClick={()=>fileInput.current?.click()}>Import TXT / JSON</button><button onClick={()=>saveFile('command-cards.json',JSON.stringify(cards,null,2))}>Export cards</button><input ref={fileInput} type="file" accept=".txt,.json" hidden onChange={e=>{if(e.target.files?.[0])void importFile(e.target.files[0]);e.target.value='';}}/></div>
 <div className="cardlist">{filtered.map(c=><article key={c.id}><div className="bar"><strong>{c.title}</strong><small>{c.profile||'Unclassified'}</small></div><pre>{c.body}</pre>{c.notes&&<p>{c.notes}</p>}<div className="actions"><button onClick={()=>prepare(c)}>Insert</button><button onClick={()=>setEditing({...c})}>Edit</button><button onClick={()=>setCards(v=>v.map(x=>x.id===c.id?{...x,quick:!x.quick}:x))}>{c.quick?'Unpin':'Pin'}</button></div></article>)}</div>
 </section>
 </aside>
 </main>
 {editing&&<div className="overlay"><section className="panel editor" role="dialog" aria-modal="true" aria-label="Edit command card"><h2>Command card</h2><label>Title<input value={editing.title} onChange={e=>setEditing({...editing,title:e.target.value})}/></label><label>Profile<input value={editing.profile} onChange={e=>setEditing({...editing,profile:e.target.value})}/></label><label>Mode<select value={editing.mode} onChange={e=>setEditing({...editing,mode:e.target.value as Mode})}><option value="block">Block</option><option value="raw">Raw text</option></select></label><label>Command<textarea rows={5} value={editing.body} onChange={e=>setEditing({...editing,body:e.target.value})}/></label><label>Notes<textarea rows={3} value={editing.notes} onChange={e=>setEditing({...editing,notes:e.target.value})}/></label><label className="check"><input type="checkbox" checked={editing.quick} onChange={e=>setEditing({...editing,quick:e.target.checked})}/>Pin quick action</label><div className="actions"><button onClick={()=>{if(window.confirm('Delete this card?')){setCards(v=>v.filter(c=>c.id!==editing.id));setEditing(null);}}}>Delete</button><button onClick={()=>setEditing(null)}>Cancel</button><button className="primary" disabled={!editing.title.trim()} onClick={commitCard}>Save</button></div></section></div>}
 </div>;
}
createRoot(document.getElementById('root')!).render(<App/>);
