const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('../src/checkers');
const T=require('../src/academy-tournament');
const players=n=>Array.from({length:n},(_,i)=>({name:'Player '+(i+1),type:i?'bot':'human'}));
test('round robin schedules every pair exactly once, no same-round double bookings, balanced colors',()=>{
 for(let n=2;n<=6;n++){
  const p=T.normalizePlayers(players(n)),matches=T.roundRobin(p);
  assert.equal(matches.length,n*(n-1)/2);
  assert.equal(new Set(matches.map(m=>[m.white,m.black].sort().join(':'))).size,matches.length);
  for(const player of p){
    const white=matches.filter(m=>m.white===player.id).length,black=matches.filter(m=>m.black===player.id).length;
    assert.equal(white+black,n-1);assert.ok(Math.abs(white-black)<=1);
    const rounds=matches.filter(m=>m.white===player.id||m.black===player.id).map(m=>m.round);
    assert.equal(new Set(rounds).size,rounds.length);
  }
 }
});
test('bounds names/player count/types, duplicate names and tracked index',()=>{
 for(const bad of [players(1),players(7),[{name:'A',type:'bot'},{name:'a',type:'human'}],[{name:' ',type:'bot'},{name:'B',type:'human'}],[{name:'A',type:'other'},{name:'B',type:'human'}]]){
  assert.throws(()=>T.startTournament(bad));
 }
 assert.throws(()=>T.startTournament(players(2),2));
});
test('all played actions canonicalized by engine; illegal move rejected without mutation',()=>{
 const g=T.createGame(E);
 const before=E.boardToFen(g.board,g.turn);
 assert.throws(()=>T.playGame(g,'a1-h8',E));
 const legal=E.legalMoves(g.board,g.turn)[0],next=T.playGame(g,E.notation(legal),E);
 assert.equal(next.plies,1);assert.equal(next.turn,'b');
 assert.deepEqual(next.board,E.applyMove(g.board,legal));
 assert.equal(E.boardToFen(g.board,g.turn),before);
 // Malformed candidate cannot supply a different capture or board: actual engine move used.
 assert.equal(T.legalCandidate(g.board,g.turn,{from:[7,7],to:[0,0],captures:[]},E),null);
});
test('third identical board+turn occurrence triggers house draw',()=>{
 const board=E.createEmptyBoard();board[7][0]={color:'w',king:true};board[2][7]={color:'b',king:true};
 let g=T.createGame(E,board,'w');
 for(const move of ['a1-b2','h6-g5','b2-a1','g5-h6','a1-b2','h6-g5','b2-a1','g5-h6'])g=T.playGame(g,move,E);
 assert.equal(g.result,'draw');assert.equal(g.reason,'repetition');assert.equal(g.plies,8);
});
test('160-ply house draw; no-legal-move outcome takes precedence',()=>{
 let game=T.createGame(E);game={...game,plies:T.MAX_PLY-1};
 game=T.playGame(game,E.legalMoves(game.board,'w')[0],E);
 assert.equal(game.result,'draw');assert.equal(game.reason,'limit');
 const board=E.createEmptyBoard();board[6][1]={color:'w',king:false};board[5][2]={color:'b',king:false};
 let forced=T.createGame(E,board,'w');forced={...forced,plies:T.MAX_PLY-1};
 forced=T.playGame(forced,E.legalMoves(forced.board,'w')[0],E);
 assert.equal(forced.result,'w');assert.equal(forced.reason,'no_moves');
});
test('standings count only completed actual matches, tie-place and selected participant record',()=>{
 let state=T.startTournament(players(3),1,E,'league-fixture');
 assert.equal(T.resultRecord(state),null);
 const [first,second,third]=state.matches;
 state={...state,matches:[{...first,result:'w'},{...second,result:'draw'},{...third,result:'b'}],finished:true};
 const rows=T.standings(state);
 assert.equal(rows.reduce((n,r)=>n+r.played,0),6);
 assert.equal(rows.reduce((n,r)=>n+r.points,0),3);
 assert.equal(rows.reduce((n,r)=>n+r.wins,0),2);
 assert.equal(rows.reduce((n,r)=>n+r.losses,0),2);
 const selected=rows.find(p=>p.id==='p2');
 assert.deepEqual(T.resultRecord(state),{kind:'tournament',id:'league-fixture',wins:selected.wins,draws:selected.draws,losses:selected.losses,completed:true});
});
test('full tournament completes only after all legal games; explicit next match',()=>{
 let state=T.startTournament(players(3),0,E,'full');
 assert.throws(()=>T.nextMatch(state,E));
 for(let match=0;match<3;match++){
  while(state.game.result===null){
    const legal=E.legalMoves(state.game.board,state.game.turn);
    assert.ok(legal.length);
    state=T.tournamentMove(state,legal[0],E);
    assert.ok(state.game.plies<=T.MAX_PLY);
  }
  assert.ok(state.matches[match].result);
  if(match<2){assert.equal(state.finished,false);state=T.nextMatch(state,E);}
 }
 assert.equal(state.finished,true);
 assert.equal(T.resultRecord(state).wins+T.resultRecord(state).draws+T.resultRecord(state).losses,2);
 assert.throws(()=>T.nextMatch(state,E));
});
