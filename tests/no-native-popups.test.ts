import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
test('active application has no blocking native dialog calls',()=>{
 for(const file of readdirSync(new URL('../src/',import.meta.url),{recursive:true}).filter(name=>typeof name==='string'&&/\.tsx?$/.test(name))){
  const source=readFileSync(new URL('../src/'+file,import.meta.url),'utf8');
  assert.doesNotMatch(source,/\b(?:alert|confirm|prompt)\s*\(/,file);
 }
});
