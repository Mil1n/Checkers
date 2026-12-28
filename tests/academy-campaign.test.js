const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('../src/checkers');
const C=require('../src/academy-campaign');
const expected=[
 ['a3xc5'],['d4xb2'],['c5xe3'],['a3xc5xe7'],['c7-b8','c7-d8'],
 ['b2xd4xf6'],['a1xc3xe5xg7'],['b6xd8xg5','b6xd8xh4'],['a1xh8'],['g3xe1xa5','g3xe1xb4'],
 ['b2-a3','b2-c3','d4-c5'],['a1xc3xe5xg7','a1xc3xe5xh8'],['a1xf6'],['a3-b4'],['d4xf6','d4xg7','d4xh8']
];
test('all 15 curated puzzles use legal unique playable positions, published expected solutions and actual engine moves',()=>{
 assert.equal(C.puzzles.length,15);
 assert.equal(new Set(C.puzzles.map(p=>p.id)).size,15);
 assert.deepEqual(C.puzzles.reduce((a,p)=>(a[p.tier-1]++,a),[0,0,0]),[5,5,5]);
 for(const [index,puzzle] of C.puzzles.entries()){
   assert.match(puzzle.fen,/^[wb]:(?:[wb][KM][a-h][1-8](?:,[wb][KM][a-h][1-8])*)$/);
   const squares=puzzle.fen.slice(2).split(',').map(p=>p.slice(2));
   assert.equal(squares.length,new Set(squares).size);
   assert.ok(squares.every(s=>E.isPlayable(...E.parseSquare(s))));
   const {board,turn}=C.position(puzzle),legal=E.legalMoves(board,turn);
   const accepted=C.solutions(puzzle).map(E.notation).sort();
   assert.deepEqual(accepted,expected[index].slice().sort(),puzzle.id);
   assert.ok(accepted.every(s=>legal.some(move=>E.notation(move)===s)));
   for(const move of legal)assert.equal(C.accepted(puzzle,move),accepted.includes(E.notation(move)));
   const run=C.createRun(puzzle),answer=run.answers[0];
   assert.deepEqual(C.attempt(run,answer),{valid:true,correct:true,stars:3});
   assert.equal(run.done,true);
   assert.deepEqual(run.board,E.applyMove(board,answer));
   assert.equal(run.turn,E.opponent(turn));
 }
});
test('wrong legal move leaves position intact, hints cost stars, full-chain completion required',()=>{
 const run=C.createRun(C.puzzles[3]);
 const before=E.boardToFen(run.board,run.turn);
 const wrong=E.legalMoves(run.board,run.turn).find(move=>move.captures.length===1);
 assert.deepEqual(C.attempt(run,wrong),{valid:true,correct:false});
 assert.equal(E.boardToFen(run.board,run.turn),before);assert.equal(run.attempts,1);
 C.hint(run);assert.equal(run.highlight.length,1);assert.equal(run.hints,1);
 C.hint(run);assert.ok(run.highlight.length>=3);assert.equal(run.hints,2);
 const result=C.attempt(run,run.answers[0]);
 assert.equal(result.stars,1);assert.equal(run.attempts,2);
 assert.deepEqual(C.attempt(run,run.answers[0]),{valid:false,correct:false});
 const chain=C.createRun(C.puzzles[7]);
 assert.deepEqual(C.attempt(chain,{from:[2,1],to:[0,3],captures:[[1,2]]}),{valid:false,correct:false});
 assert.equal(chain.attempts,0);
});
test('forced two goal checks all replies and a winning follow-up, while best-depth goals accept ties',()=>{
 const p=C.puzzles[12],{board,turn}=C.position(p);
 const [win]=C.solutions(p),next=E.applyMove(board,win),enemy=E.opponent(turn);
 assert.ok(E.legalMoves(next,enemy).length>0);
 for(const reply of E.legalMoves(next,enemy)){
   const after=E.applyMove(next,reply);
   assert.ok(E.legalMoves(after,turn).some(m=>E.legalMoves(E.applyMove(after,m),enemy).length===0));
 }
 assert.equal(C.solutions(C.puzzles[14]).length,3);
 const run=C.createRun(p);C.attempt(run,win);assert.match(run.feedback,/Возможные ответы/);
});
test('daily selection deterministic by UTC day, full cycle covers each verified task',()=>{
 const a=C.dailyPuzzle('2026-12-28T00:01:00Z'),b=C.dailyPuzzle('2026-12-28T23:59:59Z');
 assert.deepEqual(a,b);assert.equal(a.date,'2026-12-28');
 assert.equal(C.dailyPuzzle('2026-12-29T02:59:59+03:00').date,a.date);
 assert.notEqual(C.dailyPuzzle('2026-12-29T00:00:00Z').puzzle.id,a.puzzle.id);
 const ids=new Set(Array.from({length:15},(_,i)=>C.dailyPuzzle(new Date(Date.UTC(2026,11,28+i))).puzzle.id));
 assert.equal(ids.size,15);assert.throws(()=>C.dailyPuzzle('bad'));
});
test('unlock sequence and stars depend on contiguous progress, not unrelated daily result',()=>{
 assert.equal(C.unlocked({puzzles:{},daily:{'2026-12-28':{stars:3}}}),1);
 assert.equal(C.unlocked({puzzles:{'academy-01':{stars:1},'academy-03':{stars:3}}}),2);
 assert.equal(C.unlocked({puzzles:{'academy-01':{stars:3},'academy-02':{stars:2}}}),3);
 assert.equal(C.award(1,0),3);assert.equal(C.award(2,0),2);assert.equal(C.award(1,1),2);assert.equal(C.award(4,0),1);assert.equal(C.award(1,2),1);
});
