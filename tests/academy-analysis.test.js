const {test}=require('node:test');const assert=require('node:assert/strict');const e=require('../src/checkers.js'),A=require('../src/academy-analysis.js');
const notation=n=>n.move&&e.notation(n.move);
const signature=tree=>{function at(id){const n=tree.nodes[id];return {fen:e.boardToFen(n.board,n.turn),move:notation(n),children:n.children.map(at)};}return at(0);};
test('strict FEN and PDN FEN reject duplicates, light squares, unsupported positions',()=>{
 for(const value of ['w:wMa8','w:wMb8','w:wMa1,wKa1','q:wMa1','w:wMa10'])assert.throws(()=>A.strictFen(value,e));
 assert.equal(e.boardToFen(A.strictFen('w:wMa3,bMb6',e).board,'w'),'w:bMb6,wMa3');
 assert.equal(A.numberedSquare(1,e),'b8');assert.equal(A.numberedSquare(32,e),'g1');assert.throws(()=>A.numberedSquare(33,e));
 const p=A.parsePdnFen('W:W21,K32:B1,4',e);assert.equal(p.turn,'w');assert.equal(p.board[7][6].king,true);assert.throws(()=>A.parsePdnFen('W:W1-3:B4',e));
});
test('legal branch navigation retains all explored variations and exports roundtrip PDN',()=>{
 const t=A.createTree(null,e);const a=A.addMove(t,'a3-b4');const reply=A.addMove(t,e.notation(e.legalMoves(a.board,a.turn)[0]));A.jump(t,0);const b=A.addMove(t,'c3-d4');A.addMove(t,e.notation(e.legalMoves(b.board,b.turn)[0]));A.jump(t,a.id);const extra=e.legalMoves(a.board,a.turn).find(m=>e.notation(m)!==notation(reply));A.addMove(t,e.notation(extra));
 const nodes=t.nodes.length;A.jump(t,0);assert.equal(A.addMove(t,'a3-b4').id,a.id);assert.equal(t.nodes.length,nodes);assert.equal(A.jump(t,100),false);
 const pdn=A.exportPdn(t);assert.match(pdn,/\(/);assert.deepEqual(signature(A.importPdn(pdn,e)),signature(t));
});
test('PDN supports numeric/algebraic moves, complete capture chains, black starts and comments',()=>{
 const numeric=A.importPdn('1. 21-17 {fixture} 9-13 *',e);assert.equal(numeric.nodes[1].move.from[0],5);assert.equal(notation(numeric.nodes[1]),'a3-b4');
 const capture=A.importPdn('[FEN "W:Wb2:Bc3,e5"]\n1. b2:d4:f6 *',e);assert.equal(capture.nodes[1].move.captures.length,2);
 const black=A.importPdn('[FEN "B:Wa3:Bb6"]\n1... b6-c5 *',e);assert.equal(black.nodes[1].turn,'w');assert.deepEqual(signature(A.importPdn(A.exportPdn(black),e)),signature(black));
});
test('reject illegal or abbreviated capture route, corrupted variation, wrong move number and bounded input',()=>{
 for(const pdn of ['1. a3-a4 *','1. a3-b4 ( 1. a3-a4 ) *','1. a3-b4 ( 1. c3-d4 *','1. a3-b4 () *','2. a3-b4 *','1... a3-b4 *','1. a3-b4 * trailing','[FEN "W:Wb2:Bc3,e5"]\n1. b2xf6 *','[GameType "20"]\n*','a'.repeat(100001)])assert.throws(()=>A.importPdn(pdn,e),pdn.slice(0,100));
});
test('explicit route hash imported separately and fully validated',()=>{
 const fen=e.boardToFen(e.initialBoard(),'w');const hash='#analysis?fen='+encodeURIComponent(fen)+'&moves='+encodeURIComponent('a3-b4 b6-c5');const original=e.initialBoard();const imported=A.importRouteHash(hash,e);assert.equal(imported.nodes.length,3);assert.equal(imported.current,2);assert.deepEqual(e.initialBoard(),original);
 assert.throws(()=>A.importRouteHash(hash+'%20bad',e));assert.throws(()=>A.importRouteHash(hash+'&fen='+encodeURIComponent(fen),e));assert.throws(()=>A.importRouteHash('#analysis?moves=a3-b4',e));
});
