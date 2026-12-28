'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const GM=require('../src/academy-profile');
function mem(){
 const data=new Map(),touches=[];
 return {data,touches,getItem(k){touches.push(k);return data.get(k)??null;},setItem(k,v){touches.push(k);data.set(k,v);},removeItem(k){touches.push(k);data.delete(k);}};
}
const puzzle=(id,stars=3,attempts=1,hints=0,dailyDate)=>({kind:'puzzle',id,stars,attempts,hints,...(dailyDate===undefined?{}:{dailyDate})});
test('dedupe puzzle best results, keep efficient ties, do not multiply stats',()=>{
 const s=mem();
 for(const event of [puzzle('p',1,5,4),puzzle('p',3,4,2),puzzle('p',3,3,1),puzzle('p',3,3,1),puzzle('p',2,1,0)])assert.ok(GM.record(event,s).ok);
 assert.deepEqual(GM.read(s).puzzles.p,{stars:3,attempts:3,hints:1});
 assert.deepEqual(GM.totals(GM.read(s)),{solved:1,stars:3,perfect:1,attempts:3,hints:1,days:0,tournaments:0,wins:0,draws:0,losses:0,workshop:0,analyses:0,xp:60});
});
test('daily date UTC valid, immutable day identity and best result',()=>{
 const s=mem();
 for(const d of ['2025-02-29','2026-02-31','2026-1-01','2026-01-01T00:00:00Z','2026-13-01'])assert.equal(GM.validDailyDate(d),false);
 assert.equal(GM.validDailyDate('2024-02-29'),true);
 assert.ok(GM.record(puzzle('daily-a',1,2,1,'2026-02-01'),s).ok);
 assert.ok(GM.record(puzzle('daily-a',3,1,0,'2026-02-01'),s).ok);
 assert.equal(GM.record(puzzle('daily-b',3,1,0,'2026-02-01'),s).error,'daily-conflict');
 assert.deepEqual(GM.read(s).daily['2026-02-01'],{id:'daily-a',stars:3,attempts:1,hints:0});
 assert.equal(GM.totals(GM.read(s)).days,1);
});
test('completed tournaments, workshop and analyses deduped; conflicting tournament rejected',()=>{
 const s=mem(), event={kind:'tournament',id:'t-1',wins:2,draws:1,losses:2,completed:true};
 assert.ok(GM.record(event,s).ok);assert.ok(GM.record(event,s).ok);
 assert.equal(GM.record({...event,wins:3},s).error,'tournament-conflict');
 assert.equal(GM.record({...event,id:'t-2',completed:false},s).error,'invalid-event');
 for(const kind of ['workshop','analysis'])for(let i=0;i<2;i++)assert.ok(GM.record({kind,id:'same'},s).ok);
 assert.deepEqual(GM.totals(GM.read(s)),{solved:0,stars:0,perfect:0,attempts:0,hints:0,days:0,tournaments:1,wins:2,draws:1,losses:2,workshop:1,analyses:1,xp:90});
});
test('validation rejects malformed and oversized records incl prototype-like IDs',()=>{
 const s=mem();
 for(const event of [puzzle('__proto__'),puzzle('constructor'),puzzle('x',4),puzzle('x',2,0),puzzle('x',2,1,-1),puzzle('x',2,1,1,'2026-02-30'),{kind:'tournament',id:'zero',wins:0,draws:0,losses:0,completed:true}])assert.equal(GM.record(event,s).ok,false);
 assert.deepEqual(GM.read(s),GM.empty());
 const state=GM.empty();
 for(let i=0;i<=GM.LIMITS.workshop;i++)state.workshop['w'+i]=true;
 assert.equal(GM.validateState(state),null);
 assert.equal(GM.validateState({...GM.empty(),workshop:JSON.parse('{"__proto__":true}')}),null);
});
test('corrupt storage preserved and errors clear; original coach/theme/profile keys untouched',()=>{
 const s=mem();
 s.data.set('coach-v1','old');s.data.set('board-theme','walnut');s.data.set('checkers-academy-v1','legacy');
 s.data.set(GM.KEY,'{corrupt');
 assert.deepEqual(GM.read(s),GM.empty());
 assert.equal(GM.readResult(s).error,'storage-corrupt');
 assert.equal(GM.record(puzzle('p'),s).error,'storage-corrupt');
 assert.equal(s.data.get(GM.KEY),'{corrupt');
 assert.ok(s.touches.every(k=>k===GM.KEY));
 assert.equal(s.data.get('coach-v1'),'old');
 const fail=()=>{throw Error('denied');};
 const denied={getItem:fail,setItem:fail};
 assert.equal(GM.record(puzzle('p'),denied).error,'storage-unavailable');
 const quota={getItem:()=>null,setItem:fail};
 assert.equal(GM.record(puzzle('p'),quota).error,'storage-write-failed');
});
test('validated backup merge is idempotent and preserves existing best results',()=>{
 const s=mem(), incoming=mem();
 GM.record(puzzle('p',3,1,0),s);GM.record(puzzle('p',2,4,1),incoming);GM.record(puzzle('q',2,2,0,'2026-04-04'),incoming);
 GM.record({kind:'workshop',id:'w'},incoming);
 const backup=GM.exportBackup(GM.read(incoming));
 assert.ok(GM.parseBackup(backup));
 assert.ok(GM.importBackup(backup,s).ok);const first=GM.read(s);
 assert.ok(GM.importBackup(backup,s).ok);assert.deepEqual(GM.read(s),first);
 assert.equal(first.puzzles.p.stars,3);assert.equal(first.puzzles.q.stars,2);
 assert.equal(first.workshop.w,true);
 assert.equal(GM.importBackup('{"schema":"bad","state":{}}',s).error,'invalid-backup');
 assert.deepEqual(GM.read(s),first);
});
test('conflicting backup does not write or partially merge',()=>{
 const s=mem(), incoming=mem();
 GM.record(puzzle('a',2,1,0,'2026-03-03'),s);
 GM.record(puzzle('b',3,1,0,'2026-03-03'),incoming);
 GM.record({kind:'workshop',id:'new'},incoming);
 const before=GM.read(s);
 assert.equal(GM.importBackup(GM.exportBackup(GM.read(incoming)),s).error,'daily-conflict');
 assert.deepEqual(GM.read(s),before);
});
test('local profile mount renders actual zero/record counts and no fake stats',()=>{
 class Node{
   constructor(tag){this.tagName=tag;this.children=[];this.handlers={};this.textContent='';}
   append(...children){this.children.push(...children);}
   replaceChildren(...children){this.children=children;}
   addEventListener(name,fn){this.handlers[name]=fn;}
   setAttribute(){}
 }
 const s=mem();GM.record(puzzle('first',3),s);
 const before=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:s});
 try{
   const root=new Node('root');
   const el=(tag,cls,text)=>{const n=new Node(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n;};
   GM.mount(root,{el});
   const all=node=>[node,...node.children.flatMap(all)];
   const texts=all(root).map(n=>n.textContent);
   assert.ok(texts.includes('Локальный XP'));assert.ok(texts.includes('60'));
   assert.ok(texts.includes('✓ Получено'));assert.ok(texts.includes('Ещё не получено'));
   assert.ok(texts.includes('0 / 0 / 0'));
 }finally{
   if(before)Object.defineProperty(globalThis,'localStorage',before);else delete globalThis.localStorage;
 }
});

test('backup rejects a daily result inconsistent with its puzzle record',()=>{
 const state=GM.empty();
 state.daily['2026-03-03']={id:'missing',stars:3,attempts:1,hints:0};
 assert.equal(GM.validateState(state),null);
 state.puzzles.missing={stars:1,attempts:2,hints:1};
 assert.equal(GM.validateState(state),null);
 state.puzzles.missing={stars:3,attempts:1,hints:0};
 assert.ok(GM.validateState(state));
});
