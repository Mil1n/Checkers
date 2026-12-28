const http = require('node:http');
const fs = require('node:fs/promises');
const {randomUUID} = require('node:crypto');
const {initialBoard, legalMoves, applyMove, opponent, notation, boardToFen} = require('./src/checkers');

const rooms = new Map();
const ratings = new Map();
const rating = token => ratings.get(token) ?? 1200;

function reset(room) {
  Object.assign(room, {
    board: initialBoard(), turn: 'w', moves: [], votes: new Set(),
    clocks: {w: 300000, b: 300000}, last: Date.now(), result: null,
    game: room.game + 1, positions: new Map([[boardToFen(initialBoard()),1]])
  });
}

function finish(room, result) {
  room.result = result;
  const white = rating(room.w), black = rating(room.b);
  const score = result === 'draw' ? .5 : Number(result === 'w');
  const delta = Math.round(32 * (score - 1/(1+10**((black-white)/400))));
  ratings.set(room.w,white+delta);
  ratings.set(room.b,black-delta);
}

function action({id, token, type, move, game, ply}) {
  if (!/^[a-f0-9-]{36}$/.test(String(token)) || typeof token !== 'string') throw Error();
  if (type === 'create') {
    id = randomUUID();
    const room = {w: token, game: 0};
    reset(room);
    rooms.set(id,room);
  }
  const room = rooms.get(id);
  if (!room) throw Error();
  if (type === 'join' && !room.b && token !== room.w) {
    room.b = token;
    room.last = Date.now();
  }
  const side = token === room.w ? 'w' : token === room.b ? 'b' : null;
  if (!side) throw Error();
  const now = Date.now();
  if (room.b && !room.result) {
    room.clocks[room.turn] -= now - room.last;
    if (room.clocks[room.turn] <= 0) finish(room,opponent(room.turn));
  }
  room.last = now;
  if (type === 'move' && room.b && !room.result) {
    if (side !== room.turn || game !== room.game || ply !== room.moves.length) throw Error();
    const legal = legalMoves(room.board,side).find(m => notation(m) === move);
    if (!legal) throw Error();
    room.moves.push(legal);
    room.board = applyMove(room.board,legal);
    room.turn = opponent(side);
    const key = boardToFen(room.board,room.turn);
    room.positions.set(key,(room.positions.get(key)||0)+1);
    if (!legalMoves(room.board,room.turn).length) finish(room,side);
    else if (room.positions.get(key) >= 3) finish(room,'draw');
  }
  if (type === 'resign' && room.b && !room.result && game === room.game) finish(room,opponent(side));
  if (type === 'again' && room.result && game === room.game) {
    room.votes.add(side);
    if (room.votes.size === 2) {
      [room.w,room.b] = [room.b,room.w];
      reset(room);
    }
  }
  return {id, side: token === room.w ? 'w':'b', ready: !!room.b, moves: room.moves,
    clocks: room.clocks, result: room.result, game: room.game, votes: room.votes.size,
    ratings: [rating(room.w),rating(room.b)]};
}

setInterval(() => {
  for (const [id,room] of rooms) if (Date.now()-room.last > 3600000) rooms.delete(id);
},60000).unref();

const server = http.createServer(async (req,res) => {
  res.setHeader('Cache-Control','no-store');
  try {
    if (req.url === '/room' && req.method === 'POST' && req.headers['content-type'] === 'application/json') {
      let body = '';
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 2048) throw Error();
      }
      res.setHeader('Content-Type','application/json');
      return res.end(JSON.stringify(action(JSON.parse(body))));
    }
    const pathname = (req.url || '/').split('?')[0];
    const path = pathname === '/' ? '/index.html' : pathname;
    if (!/^\/((?:index|academy)\.html|icon\.svg|src\/[a-z.-]+\.(js|css))$/.test(path)) throw Error();
    res.setHeader('Content-Type',({'js':'text/javascript','css':'text/css','html':'text/html','svg':'image/svg+xml'})[path.split('.').pop()]+'; charset=utf-8');
    res.end(await fs.readFile(__dirname+path));
  } catch {
    res.writeHead(400).end();
  }
});
if (require.main === module) server.listen(Number(process.env.PORT || 8080));
module.exports = {action};
