const assert = require('assert');
const {
  BLACK,
  WHITE,
  applyMove,
  bestMoves,
  boardToFen,
  coachReport,
  createEmptyBoard,
  dangerReport,
  fenToBoard,
  generatePuzzle,
  initialBoard,
  legalMoves,
  notation,
  openingHint,
  replayFrames,
  trainingPosition,
} = require('../src/checkers');

const board = initialBoard();
assert.strictEqual(board.flat().filter(Boolean).length, 24, 'initial position has 24 pieces');
assert(legalMoves(board, WHITE).length > 0, 'white has legal moves');

const quietMove = legalMoves(board, WHITE)[0];
const afterQuietMove = applyMove(board, quietMove);
assert.strictEqual(afterQuietMove.flat().filter(Boolean).length, 24, 'quiet move keeps material');
assert(bestMoves(afterQuietMove, BLACK, 2).length > 0, 'bot finds candidate moves');
assert(/^[a-h][1-8][-x][a-h][1-8]$/.test(notation(quietMove)), 'notation is readable');

const captureBoard = createEmptyBoard();
captureBoard[5][0] = { color: WHITE, king: false };
captureBoard[4][1] = { color: BLACK, king: false };
assert.strictEqual(legalMoves(captureBoard, WHITE)[0].captures.length, 1, 'captures are mandatory');

const maxCaptureBoard = createEmptyBoard();
maxCaptureBoard[5][0] = { color: WHITE, king: false };
maxCaptureBoard[4][1] = { color: BLACK, king: false };
maxCaptureBoard[2][3] = { color: BLACK, king: false };
maxCaptureBoard[4][5] = { color: WHITE, king: false };
maxCaptureBoard[3][6] = { color: BLACK, king: false };
assert.deepStrictEqual(legalMoves(maxCaptureBoard, WHITE).map(m => m.captures.length).sort(), [1,2]);

const fen = boardToFen(board, WHITE);
const imported = fenToBoard(fen);
assert.strictEqual(imported.turn, WHITE, 'FEN keeps side to move');
assert.strictEqual(imported.board.flat().filter(Boolean).length, 24, 'FEN restores material');

const training = trainingPosition();
assert.strictEqual(training.turn, WHITE, 'training position starts with white');
assert(dangerReport(board, WHITE, quietMove) === null || typeof dangerReport(board, WHITE, quietMove) === 'string', 'danger report is nullable text');
const history = [{ move: quietMove, color: WHITE }];
assert(coachReport(history, afterQuietMove, WHITE).summary.includes('Сыграно ходов'), 'coach report summarizes history');
assert(openingHint(history).length > 0, 'opening hint returns text');
assert(generatePuzzle(afterQuietMove, BLACK).answer, 'puzzle generator returns an answer');
assert.strictEqual(replayFrames(history)[0].notation, notation(quietMove), 'replay frames include move notation');


const promotion = fenToBoard('w:wMb6,bMc7,bMf6').board;
const chain = legalMoves(promotion, WHITE);
assert.deepStrictEqual(chain.map(notation), ['b6xd8xg5','b6xd8xh4']);
assert(applyMove(promotion, chain[0])[3][6].king);
const blocked = fenToBoard('w:wKd4,bMc3,bMe5').board;
assert(legalMoves(blocked, WHITE).every(m => m.captures.length === 1));
assert.strictEqual(bestMoves(captureBoard, WHITE, 2)[0].score,1000);
for (const style of ['attack','safe','center','trap']) {
  const [move] = bestMoves(board, WHITE, 2, style);
  assert(legalMoves(board, WHITE).some(m => notation(m) === notation(move)));
}
console.log('checkers engine tests passed');

const { readPositionLibrary }=require('../src/checkers');
const entry={createdAt:'2026-01-01T00:00:00Z',fen:boardToFen(initialBoard())};
assert.deepStrictEqual(readPositionLibrary(JSON.stringify([entry])),[entry]);
assert.deepStrictEqual(readPositionLibrary('malformed'),[]);
assert.deepStrictEqual(readPositionLibrary(JSON.stringify([{...entry,fen:'w:wMa8'},{...entry,fen:'w:wMb8,bMb8'}])),[]);

const {academyLessons,academyAccept}=require('../src/checkers');
for(const lesson of academyLessons){const {board,turn}=fenToBoard(lesson.fen);assert(legalMoves(board,turn).some(m=>academyAccept(lesson,m)));}
assert(legalMoves(fenToBoard(academyLessons[1].fen).board,WHITE).some(m=>!academyAccept(academyLessons[1],m)));
