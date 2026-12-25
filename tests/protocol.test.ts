import test from 'node:test';import assert from 'node:assert/strict';
import {upgradeBuiltinCards,payload,requiresReview,importLegacy,LineFramer,mergeObservations,parseLine,validateCards} from '../src/protocol.ts';
import {suggestProfile,compatibilityMatches} from '../src/identity.ts';
test('block keeps syntax and excludes comment lines',()=>{assert.equal(payload('// note\r\nsetparam 0246 x;getver\n\ngetio','block','CR'),'setparam 0246 x;getver\rgetio\r');assert.equal(payload(' // note','block','CR'),'');});
test('raw is exact text, no ending',()=>assert.equal(payload('a\r\n//x','raw','CR'),'a\r\n//x'));
test('manual unknown commands pass without review; recognized write and destructive commands retain review',()=>{for(const x of ['getver','unknown','flush','tm','ATI'])assert.equal(requiresReview(x,'block'),false);for(const x of ['cpureset','getver;cpureset','at+egmr=1,7','setparam 0246 1234','boot example','at+crwp=w,5,1,0'])assert.equal(requiresReview(x,'block'),true);assert.equal(requiresReview('unknown','raw'),false);assert.equal(requiresReview('cpureset','raw'),true);});
test('import preserves blocks, notes and duplicates',()=>{const cards=importLegacy('// note\r\ngetver\r\n\r\ngetver\n\n// only','R3',()=>String(Math.random()));assert.equal(cards.length,3);assert.equal(cards[0].body,'// note\ngetver');assert.equal(cards[2].body,'// only');});
test('framing handles split UTF-8 and CRLF',()=>{const f=new LineFramer(),e=new TextEncoder(),b=e.encode('aé\r\nb\nc\r');assert.deepEqual(f.push(b.slice(0,2)),[]);assert.deepEqual(f.push(b.slice(2,4)),['aé']);assert.deepEqual(f.push(b.slice(4)),['b','c']);});
test('parses identity and preserves padded SN',()=>{let state=mergeObservations({},'*** IMEI: 000000000000000, SN: 00042','t');state=mergeObservations(state,'Model:uTrack R2, SN:42, IMEI:000000000000000, HW:1.1, SW:1.3.000000','t2');assert.equal(state.sn.value,'00042');assert.equal(state.model.value,'uTrack R2');assert.deepEqual(mergeObservations(state,'*** Terminal power on','t3'),{});});
test('status and GPS retain fields, unknown lines ignored',()=>{assert.deepEqual(parseLine('Link:1, GPRS:0, IP:0.0.0.0, GSM:17, Roaming:0').fields,{Link:'1',GPRS:'0',IP:'0.0.0.0',GSM:'17',Roaming:'0'});assert.deepEqual(parseLine('GPS:0, Time:28/03/10,04:01:48').fields,{GPS:'0',Time:'28/03/10,04:01:48'});assert.deepEqual(parseLine('garbage').fields,{});});
test('serial classification is only a suggestion and ambiguity stays unknown',()=>{for(const [n,p] of [['2999',null],['3000','R2'],['4999','R3'],['5000','Validator (model unconfirmed)'],['5999','Validator (model unconfirmed)'],['6000','R3']] as const)assert.equal(suggestProfile(n),p);assert.equal(suggestProfile('1',[{min:0,max:null,profile:'a'},{min:1,max:1,profile:'b'}]),null);});
test('generic compatibility supports module exceptions without special case',()=>{assert.equal(compatibilityMatches({model:'X',module:'A'},{model:'X'}),'unknown');assert.equal(compatibilityMatches({model:'X',module:'A'},{model:'X',module:'B'}),'mismatch');assert.equal(compatibilityMatches({model:'X',module:'A'},{model:'X',module:'A'}),'match');});
test('validation does not run imported code or retain arbitrary fields',()=>{assert.throws(()=>validateCards([{}]));const [c]=validateCards([{id:'x',title:'test',body:'getver',notes:'',profile:'',mode:'block',quick:false,script:'alert(1)'}]);assert.equal('script' in c,false);});
test('built-in migration retains custom titles and adds a deliberate read-only block',()=>{
 const old=[{id:'builtin-0',title:'getver',body:'getver',notes:'custom',profile:'R2 / R3',mode:'block' as const,quick:true},{id:'builtin-1',title:'My network action',body:'getstatus',notes:'',profile:'',mode:'block' as const,quick:true}];
 const upgraded=upgradeBuiltinCards(old);
 assert.equal(upgraded[0].title,'Device identity');assert.equal(upgraded[0].notes,'custom');
 assert.equal(upgraded[1].title,'My network action');
 const block=upgraded.find(c=>c.id==='builtin-diagnostics')!;assert.equal(payload(block.body,block.mode,'CR'),'getver\rgetstatus\rgetio\rgetgps\r');assert.equal(requiresReview(block.body,block.mode),false);
});

test('explicit valid IMEI assignment is exempt from popup, not unrelated writes',()=>{
 const imei='at+egmr=1,7,"123456789012345"';
 assert.equal(requiresReview(imei,'block'),false);
 assert.equal(requiresReview('AT+EGMR = 1, 7, "123456789012345"\r','raw'),false);
 assert.equal(requiresReview(imei+'\ncpureset','block'),true);
 assert.equal(requiresReview(imei+';deleterecords','raw'),true);
 assert.equal(requiresReview('at+egmr=1,7,"123"','block'),true);
 assert.equal(requiresReview('at+egmr=1,8,"123456789012345"','block'),true);
});
