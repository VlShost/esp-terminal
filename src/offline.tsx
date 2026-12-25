/// <reference types="vite/client" />
import {useEffect,useState} from 'react';
export function OfflineStatus(){
 const [state,setState]=useState(import.meta.env.PROD?'Preparing offline access…':'Development mode');
 useEffect(()=>{
   if(!import.meta.env.PROD)return;
   if(!('serviceWorker' in navigator)){setState('Offline cache unavailable');return;}
   let cancelled=false;
   const update=()=>{if(!cancelled&&navigator.serviceWorker.controller)setState('Offline ready');};
   navigator.serviceWorker.addEventListener('controllerchange',update);
   void navigator.serviceWorker.register(new URL('sw.js',document.baseURI)).then(()=>navigator.serviceWorker.ready).then(update).catch(()=>{if(!cancelled&&!navigator.serviceWorker.controller)setState('Offline cache unavailable');});
   update();
   return ()=>{cancelled=true;navigator.serviceWorker.removeEventListener('controllerchange',update);};
 },[]);
 return <><span role="status">{state}</span>{import.meta.env.PROD&&location.hostname.endsWith('.github.io')&&<> · <a className="offline-link" href="./device-studio-offline.zip" download>Download offline copy</a></>}</>;
}
