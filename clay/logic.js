// ゲームのルールだけを書いたファイル。画面には触らないので、単体でテストできる。
// 盤面(grid)は「行の配列」。grid[行][列] が null なら空き、物があれば { k: 種類, ... }。

const COLS = 8;
const ROWS = 10;
const CLAY_HIT = 10;   // クレー1枚を撃ち落とした点
const CLAY_LINE = 100; // そろった列の中のクレー1枚の点

function emptyGrid() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

// cells（[横ずれ, 縦ずれ]の一覧）を col 列・row 行に置けるか。
// row がマイナス（盤面より上の空）は、壁さえ越えなければ置ける扱い。
function fits(grid, cells, col, row) {
  return cells.every(([dx, dy]) => {
    const c = col + dx, r = row + dy;
    return c >= 0 && c < COLS && r < ROWS && (r < 0 || !grid[r][c]);
  });
}

// 今の高さ row からまっすぐ落ちたとき、止まる行を返す。
function landingRow(grid, cells, col, row) {
  let r = Math.ceil(row);
  while (!fits(grid, cells, col, r)) r--; // 重なっていたら上へ逃がす
  while (fits(grid, cells, col, r + 1)) r++;
  return r;
}

// 盤面に固定する。上にはみ出したら true（ゲームオーバー）を返す。
function lockPiece(grid, piece, row) {
  let over = false;
  for (const [dx, dy] of piece.cells) {
    const r = row + dy;
    if (r < 0) { over = true; continue; }
    grid[r][piece.col + dx] = { k: piece.k, dx, dy, w: piece.w, h: piece.h, tone: piece.tone };
  }
  return over;
}

function fullRows(grid) {
  return grid.flatMap((row, i) => (row.every(Boolean) ? [i] : []));
}

// 得点になるのはクレーだけ。全部クレーの列は2倍、同時に消した列数も掛ける。
function lineScore(grid, rows) {
  let sum = 0;
  for (const i of rows) {
    const clays = grid[i].filter(c => c.k === 'clay').length;
    sum += clays * CLAY_LINE * (clays === COLS ? 2 : 1);
  }
  return sum * rows.length;
}

function removeRows(grid, rows) {
  const rest = grid.filter((_, i) => !rows.includes(i));
  while (rest.length < ROWS) rest.unshift(Array(COLS).fill(null));
  return rest;
}

// 下から土の列がせり上がる。gap 列だけ空ける。一番上が埋まっていたら over。
function raiseRow(grid, gap) {
  const over = grid[0].some(Boolean);
  const dirt = Array.from({ length: COLS }, (_, c) =>
    c === gap ? null : { k: 'dirt', dx: 0, dy: 0, w: 1, h: 1 });
  return { grid: [...grid.slice(1), dirt], over };
}

if (typeof module !== 'undefined') {
  module.exports = { COLS, ROWS, CLAY_HIT, CLAY_LINE, emptyGrid, fits, landingRow, lockPiece, fullRows, lineScore, removeRows, raiseRow };
}
