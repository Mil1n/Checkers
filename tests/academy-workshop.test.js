const test=require('node:test');
const assert=require('node:assert/strict');
const engine=require('../src/checkers');
const W=require('../src/academy-workshop');

const make=(fen,goal,solution)=>W.createPuzzle({title:'Учебный пример',fen,goal,solution});
test('strict FEN rejects invalid side, duplicated/light squares, overfull/empty and unpromoted edge men',()=>{
  const valid=W.strictFen('w:bMe5,wMb2,bMc3');
  assert.equal(valid.fen,'w:bMe5,bMc3,wMb2');
  for(const fen of ['x:wMb2,bMc3','w:wMb2,bMb2','w:wMa8,bMc3','w:wMb8,bMc3','b:wMb2,bMa1','w:','w:wMb2','w:wMb2,bMc3,junk','w:wMb2,,bMc3','w:wMb2,bMc3,']){
    assert.throws(()=>W.strictFen(fen),undefined,fen);
  }
  const crowded=engine.boardToFen(engine.initialBoard(),'w');
  assert.throws(()=>W.strictFen(crowded),/12/);
});
test('capture goal accepts only maximal legal complete routes, not any capture',()=>{
  const puzzle=make('w:wMa3,bMb4,bMd6,wMf4,bMg5','capture');
  const prepared=W.verifyPuzzle(puzzle);
  assert.equal(prepared.maxCapture,2);
  assert.ok(prepared.moves.some(move=>move.captures.length===1));
  assert.ok(prepared.solutions.every(move=>move.captures.length===2));
  const short=prepared.moves.find(move=>move.captures.length===1);
  assert.deepEqual(W.solvePuzzle(puzzle,short).legal,true);
  assert.equal(W.solvePuzzle(puzzle,short).solved,false);
  const win=W.solvePuzzle(puzzle,prepared.solutions[0]);
  assert.equal(win.solved,true);
  assert.equal(win.board.flat().filter(p=>p?.color==='b').length,1);
});
test('capture/promotion require actual solver exists, not fake best move',()=>{
  assert.throws(()=>make('w:wMb2,bMh8','capture'),/нет взятия/);
  assert.throws(()=>make('w:wKb2,bMh8','promotion'),/не превращает/);
  const puzzle=make('w:wMb6,bMc7,bMf6','promotion');
  const checked=W.verifyPuzzle(puzzle);
  assert.ok(checked.solutions.length>0);
  assert.ok(checked.solutions.every(move=>engine.applyMove(checked.board,move)[move.to[0]][move.to[1]].king));
  // Engine handles promotion during a capture route even if landing isn't on last row.
  assert.ok(checked.solutions.some(move=>move.to[0]!==0));
  assert.ok(W.solvePuzzle(puzzle,checked.solutions[0]).solved);
});
test('author goal chooses exact full legal route and rejects forged routes',()=>{
  const fen='w:wMb6,bMc7,bMf6';
  const checked=W.legalPuzzleMoves(fen,'author');
  assert.deepEqual(checked.moves.map(engine.notation),['b6xd8xg5','b6xd8xh4']);
  const puzzle=make(fen,'author','b6xd8xg5');
  assert.equal(W.solvePuzzle(puzzle,checked.moves[1]).solved,false);
  assert.equal(W.solvePuzzle(puzzle,checked.moves[0]).solved,true);
  assert.throws(()=>make(fen,'author','b6xd8'),/не является/);
  const forged={...checked.moves[0],captures:[]};
  assert.deepEqual(W.solvePuzzle(puzzle,forged),{legal:false,solved:false});
});
test('black promotion and no legal moves checked using same engine',()=>{
  const puzzle=make('b:bMb2,wMh2','promotion');
  const prepared=W.verifyPuzzle(puzzle);
  assert.ok(prepared.solutions.every(move=>engine.applyMove(prepared.board,move)[move.to[0]][move.to[1]].color==='b'));
  // An isolated white king is already blocked by the opposing pieces and has no move.
  assert.throws(()=>make('w:wKa1,bKb2,bKc3','author','a1xb2'),/нет легальных ходов/);
});
test('verified JSON and base64url roundtrip canonical position and UTF-8 title; stable puzzle ID',()=>{
  const puzzle=W.createPuzzle({title:'<Синтетика> ⚡',fen:'w:wMb2,bMc3,bMe5',goal:'capture'});
  const code=W.encodePuzzle(puzzle);
  assert.match(code,/^[A-Za-z0-9_-]+$/);
  assert.deepEqual(W.decodePuzzle(code),puzzle);
  assert.deepEqual(W.parsePuzzleFile(JSON.stringify(puzzle)),puzzle);
  assert.equal(W.puzzleId(puzzle),W.puzzleId({...puzzle,title:'Другое название'}));
  assert.throws(()=>W.decodePuzzle('%%%'));
  assert.throws(()=>W.decodePuzzle('a'.repeat(6000)));
  assert.throws(()=>W.parsePuzzleFile('x'.repeat(4097)),/4 КиБ/);
  assert.throws(()=>W.verifyPuzzle({...puzzle,goal:'best'}));
  assert.throws(()=>W.verifyPuzzle({...puzzle,solution:'fake'}));
  assert.throws(()=>W.verifyPuzzle({...puzzle,title:'x\u202e'}));
  assert.throws(()=>W.verifyPuzzle({...puzzle,unexpected:true}));
});
