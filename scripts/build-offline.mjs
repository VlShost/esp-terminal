import {readFileSync,writeFileSync,readdirSync,chmodSync} from 'node:fs';
import {createHash} from 'node:crypto';
const assets=readdirSync('dist/assets').sort().map(name=>'assets/'+name);
const files=['index.html',...assets];
const hash=createHash('sha256');
for(const file of files)hash.update(file).update(readFileSync('dist/'+file));
hash.update(readFileSync(new URL(import.meta.url)));
const id=hash.digest('hex').slice(0,20);
writeFileSync('dist/sw.js', `const root=new URL(self.registration.scope);
const prefix='device-studio:'+root.href+':';
const cacheName=prefix+'${id}';
const urls=${JSON.stringify(files)}.map(file=>new URL(file,root).href);
const index=urls[0];
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(cacheName);
 await cache.addAll(urls.map(url=>new Request(url,{cache:'reload'})));
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 await Promise.all((await caches.keys()).filter(key=>key.startsWith(prefix)&&key!==cacheName).map(key=>caches.delete(key)));
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET')return;
 const url=new URL(request.url);
 const home=request.mode==='navigate'&&url.origin===root.origin&&(url.pathname===root.pathname||url.pathname===new URL(index).pathname);
 if(!home&&!urls.includes(url.href))return;
 event.respondWith((async()=>{
  const cache=await caches.open(cacheName);
  const cached=await cache.match(home?index:request);
  return cached||fetch(request);
 })());
});
`);
writeFileSync('dist/start-linux.sh', '#!/usr/bin/env bash\nset -e\ncd -- "$(dirname -- "$0")"\nprintf "Open http://localhost:8765/ in Chromium or Chrome. Ctrl+C stops the server.\\n"\npython3 -m http.server 8765 --bind 127.0.0.1\n');
chmodSync('dist/start-linux.sh',0o755);
writeFileSync('dist/start-windows.cmd','@echo off\r\ncd /d "%~dp0"\r\necho Open http://localhost:8765/ in Chrome or Edge. Ctrl+C stops the server.\r\npy -3 -m http.server 8765 --bind 127.0.0.1\r\npause\r\n');
writeFileSync('dist/OFFLINE-README.txt','Device Studio offline copy\n\nExtract the entire archive. Linux: bash start-linux.sh (requires Python 3). Windows: start-windows.cmd (requires Python 3 and py launcher). Open http://localhost:8765/ in a Web Serial-compatible browser; no internet or npm required. Do not open index.html directly. Keep the server running while working. Browser-local profiles/templates/cards are distinct per origin. The archive contains no client data.\n');
