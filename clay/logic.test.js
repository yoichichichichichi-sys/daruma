// 実行方法: node --test clay/logic.test.js
const test = require('node:test');
const assert = require('node:assert');
const L = require('./logic.js');

const one = [[0, 0]];
const put = (g, r, c, k = 'clay') => { g[r][c] = { k }; };

test('空の盤面では一番下まで落ちる', () => {
  assert.equal(L.landingRow(L.emptyGrid(), one, 3, -4.2), L.ROWS - 1);
});

test('下に物があればその上で止まる', () => {
  const g = L.emptyGrid(); put(g, 9, 3);
  assert.equal(L.landingRow(g, one, 3, -2), 8);
  assert.equal(L.landingRow(g, one, 4, -2), 9);
});

test('複数マスの形は、最初にぶつかる列で止まる', () => {
  const g = L.emptyGrid(); put(g, 9, 4);
  assert.equal(L.landingRow(g, [[0, 0], [1, 0]], 3, -2), 8);
});

test('落下中に足場がせり上がって重なっても、上に逃げて置ける', () => {
  const g = L.emptyGrid(); put(g, 8, 0); put(g, 9, 0);
  assert.equal(L.landingRow(g, one, 0, 8), 7);
});

test('壁の外には置けない', () => {
  assert.equal(L.fits(L.emptyGrid(), [[0, 0], [1, 0]], L.COLS - 1, -1), false);
});

test('横一列がそろうと消え、上の段が下がる', () => {
  const g = L.emptyGrid();
  for (let c = 0; c < L.COLS; c++) put(g, 9, c);
  put(g, 8, 2, 'pants');
  assert.deepEqual(L.fullRows(g), [9]);
  const n = L.removeRows(g, [9]);
  assert.equal(n.length, L.ROWS);
  assert.equal(n[9][2].k, 'pants');
  assert.equal(n[9].filter(Boolean).length, 1);
});

test('得点はクレーの分だけ', () => {
  const g = L.emptyGrid();
  for (let c = 0; c < L.COLS; c++) { put(g, 9, c, c < 3 ? 'clay' : 'pants'); put(g, 8, c, 'bird'); put(g, 7, c); }
  assert.equal(L.lineScore(g, [8]), 0);
  assert.equal(L.lineScore(g, [9]), 300);
  assert.equal(L.lineScore(g, [7]), 1600);
  assert.equal(L.lineScore(g, [8, 9]), 600);
});

test('盤面の上にはみ出して止まるとゲームオーバー', () => {
  const g = L.emptyGrid();
  for (let r = 0; r < L.ROWS; r++) put(g, r, 0);
  const p = { k: 'clay', cells: one, col: 0, w: 1, h: 1 };
  assert.equal(L.lockPiece(g, p, L.landingRow(g, one, 0, -3)), true);
});

test('せり上がりは1列だけ空き、上端が埋まっていれば終わり', () => {
  const g = L.emptyGrid();
  const a = L.raiseRow(g, 5);
  assert.equal(a.over, false);
  assert.equal(a.grid[9][5], null);
  assert.equal(a.grid[9].filter(Boolean).length, L.COLS - 1);
  put(g, 0, 1);
  assert.equal(L.raiseRow(g, 5).over, true);
});
