import {readFileSync,existsSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const root='https://example.test/esp-terminal/';
const cachesByName=new Map(),listeners=new Map();
let offline=false,claimed=false,waiting=false;
const cacheApi={
 async open(name){
  if(!cachesByName.has(name))cachesByName.set(name,new Map());
  const entries=cachesByName.get(name);
  return {async addAll(reqs){for(const req of reqs){const res=await network(req);entries.set(req.url,res);}},async match(req){return entries.get(typeof req==='string'?req:req.url);}};
 },
 async keys(){return [...cachesByName.keys()];},
 async delete(name){return cachesByName.delete(name);}
};
async function network(req){if(offline)throw Error('offline');const url=new URL(typeof req==='string'?req:req.url);return readFileSync('dist/'+url.pathname.slice('/esp-terminal/'.length),'utf8');}
const self={registration:{scope:root},addEventListener:(name,fn)=>listeners.set(name,fn),skipWaiting:async()=>{waiting=true;},clients:{claim:async()=>{claimed=true;}}};
vm.runInNewContext(readFileSync('dist/sw.js','utf8'),{self,caches:cacheApi,URL,Request,fetch:network});
const dispatchWait=async name=>{let promise;listeners.get(name)({waitUntil(p){promise=p;}});await promise;};
await dispatchWait('install');assert.equal(waiting,true);
await dispatchWait('activate');assert.equal(claimed,true);
offline=true;
async function fetchCached(url,mode='cors'){let response;listeners.get('fetch')({request:{url,method:'GET',mode},respondWith(p){response=p;}});return await response;}
const html=await fetchCached(root,'navigate');
assert.match(html,/Device Studio/);
for(const match of html.matchAll(/(?:src|href)="\.\/([^"]+)"/g))assert.ok((await fetchCached(root+match[1])).length);
assert.equal(await fetchCached(root+'api/other'),undefined);
for(const file of ['start-linux.sh','start-windows.cmd','OFFLINE-README.txt'])assert.ok(existsSync('dist/'+file));
console.log('Offline shell, hashed assets, isolated scope and offline launch files verified.');
