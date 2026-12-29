// 画面・操作・時間の進行を受け持つファイル。ルールは logic.js、絵は sprites.js。

const $ = id => document.getElementById(id);
const cv = $('cv'), g = cv.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MISS_MAX = 5, RELOAD = 0.55, HUD = 64;

// クレーの形: [出やすさ, マスの一覧]
const CLAYS = [
  [34, [[0, 0]]],
  [20, [[0, 0], [1, 0]]],
  [9, [[0, 0], [0, 1]]],
  [9, [[0, 0], [1, 0], [2, 0]]],
  [6, [[0, 0], [0, 1], [1, 1]]],
  [6, [[1, 0], [0, 1], [1, 1]]],
  [6, [[0, 0], [1, 0], [0, 1], [1, 1]]],
  [5, [[1, 0], [0, 1], [1, 1], [2, 1]]],
  [5, [[0, 0], [1, 0], [2, 0], [3, 0]]],
];
// じゃまもの: [出やすさ, 名前, 横, 縦]
const JUNK = [[30, 'pants', 2, 1], [28, 'bird', 1, 1], [14, 'daruma', 1, 1], [10, 'boot', 1, 2], [10, 'fish', 2, 1], [8, 'ufo', 3, 1]];

function pick(list) {
  let r = Math.random() * list.reduce((s, x) => s + x[0], 0);
  return list.find(x => (r -= x[0]) < 0) || list[0];
}

// ---- ゲームの状態。全部ただの値なので、そのまま保存・復元できる ----
let S, mode = 'title'; // title / play / pause / over
let fx = [], shake = 0, last = 0, clock = 0;
const mouse = { x: -99, y: -99, touch: false };
let best = 0, muted = false;
try { best = +localStorage.getItem('clay-best') || 0; muted = localStorage.getItem('clay-mute') === '1'; } catch {}

function newGame() {
  return { grid: emptyGrid(), fly: [], fall: [], score: 0, lines: 0, miss: 0, shells: 2, reload: 0, spawn: 0.4, clear: null };
}
const level = () => Math.min(10, Math.floor(S.lines / 4));

// ---- 画面の大きさ ----
let W, H, dpr, v, scene;
function resize() {
  W = innerWidth; H = innerHeight; dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = W * dpr; cv.height = H * dpr;
  const cell = Math.max(12, Math.min((W - 20) / COLS, (H - HUD - 14) * .6 / ROWS));
  v = { cell, left: (W - cell * COLS) / 2, top: H - 14 - cell * ROWS };
  scene = document.createElement('canvas'); scene.width = cv.width; scene.height = cv.height;
  const s = scene.getContext('2d'); s.scale(dpr, dpr); drawScene(s, W, H, v);
}

// ---- 飛んでくる物 ----
// 位置は「マス」単位。x=0 が盤面の左端、y=0 が盤面の上端（空はマイナス）。
function spawn() {
  let it;
  if (Math.random() < .64) {
    const cells = pick(CLAYS)[1];
    it = { k: 'clay', cells, tone: Math.floor(Math.random() * 3), w: Math.max(...cells.map(c => c[0])) + 1, h: Math.max(...cells.map(c => c[1])) + 1 };
  } else {
    const [, k, w, h] = pick(JUNK);
    it = { k, w, h, tone: 0, cells: Array.from({ length: w * h }, (_, i) => [i % w, Math.floor(i / w)]) };
  }
  it.dir = Math.random() < .5 ? 1 : -1;
  it.u = 0; it.age = Math.random() * 9;
  it.time = (4.1 - level() * .2) * (.9 + Math.random() * .25) * (it.k === 'ufo' ? .8 : 1);
  it.base = .05 + Math.random() * .3; it.arc = .35 + Math.random() * .3;
  S.fly.push(place(it));
}
function place(it) {
  const a = -it.w - .8, b = COLS + .8, u = it.dir > 0 ? it.u : 1 - it.u;
  it.x = a + (b - a) * u;
  const room = Math.max(.5, (v.top - HUD) / v.cell - it.h - .5);
  let up = it.base + it.arc * 4 * it.u * (1 - it.u);
  if (it.k !== 'clay') up += Math.sin(it.age * (it.k === 'ufo' ? 6 : 3.5)) * .08; // じゃまものはふらふら飛ぶ
  it.y = -it.h - .3 - room * Math.max(0, Math.min(1, up));
  return it;
}
// 今撃ったら入る列。盤面の外なら null
function columnOf(it) {
  const c = Math.round(it.x);
  return c >= 0 && c + it.w <= COLS ? c : null;
}
function targetAt(px, py) {
  const x = (px - v.left) / v.cell, y = (py - v.top) / v.cell, pad = mouse.touch ? .7 : .4;
  let hit = null, d = 1e9;
  for (const it of S.fly) {
    if (x < it.x - pad || x > it.x + it.w + pad || y < it.y - pad || y > it.y + it.h + pad) continue;
    const e = Math.hypot(x - it.x - it.w / 2, y - it.y - it.h / 2);
    if (e < d) { d = e; hit = it; }
  }
  return hit;
}

// ---- 撃つ ----
function shoot(px, py) {
  if (S.shells < 1) return beep(180, .05, 'square', .04);
  S.shells--; if (!S.shells) S.reload = RELOAD;
  bang(); if (!calm) shake = 5;
  fx.push({ t: 0, life: .22, kind: 'ring', x: px, y: py });
  const it = targetAt(px, py);
  if (it) {
    const col = columnOf(it);
    S.fly.splice(S.fly.indexOf(it), 1);
    burst(v.left + (it.x + it.w / 2) * v.cell, v.top + (it.y + it.h / 2) * v.cell, it.k === 'clay' ? TONES[it.tone][0] : '#fff');
    if (col === null) { // 盤面の外で撃った分は捨てる
      text(px, py, '場外！'); if (it.k === 'clay') addMiss();
    } else {
      S.fall.push({ ...it, col, vy: -3 });
      if (it.k === 'clay') { const n = it.cells.length * CLAY_HIT; S.score += n; text(px, py - 20, '+' + n); }
      else text(px, py - 20, '0点');
      beep(it.k === 'clay' ? 720 : 240, .12, 'triangle', .12);
    }
  }
  hud();
}
function addMiss() {
  if (++S.miss < MISS_MAX) return;
  S.miss = 0;
  const r = raiseRow(S.grid, Math.floor(Math.random() * COLS));
  S.grid = r.grid; if (!calm) shake = 9; beep(90, .3, 'sawtooth', .1);
  text(W / 2, v.top + v.cell * 5, '土がせり上がった！');
  if (r.over) gameOver();
}

// ---- 1コマ分進める ----
function step(dt) {
  const demo = mode === 'title';
  S.spawn -= dt;
  if (S.spawn <= 0) { spawn(); S.spawn = Math.max(.75, 1.75 - level() * .1) * (.8 + Math.random() * .4); }
  for (const it of [...S.fly]) {
    it.u += dt / it.time; it.age += dt; place(it);
    if (it.u >= 1) {
      S.fly.splice(S.fly.indexOf(it), 1);
      if (!demo && it.k === 'clay') { addMiss(); hud(); if (mode === 'over') return; }
    }
  }
  if (S.reload > 0 && (S.reload -= dt) <= 0) { S.shells = 2; beep(420, .04, 'square', .05); hud(); }

  if (S.clear) { // 列が消える演出の間は落下を止める
    if ((S.clear.t += dt) > .38) { S.grid = removeRows(S.grid, S.clear.rows); S.clear = null; }
    return;
  }
  for (const p of [...S.fall]) {
    p.x += (p.col - p.x) * Math.min(1, dt * 18); // 一番近い列にそろえる
    const stop = landingRow(S.grid, p.cells, p.col, p.y);
    p.vy += 42 * dt; p.y += p.vy * dt;
    if (p.y < stop) continue;
    S.fall.splice(S.fall.indexOf(p), 1);
    const over = lockPiece(S.grid, p, stop);
    beep(130, .07, 'sine', .2);
    if (over) return gameOver();
    const rows = fullRows(S.grid);
    if (rows.length) {
      const pts = lineScore(S.grid, rows);
      S.clear = { rows, t: 0 }; S.score += pts; S.lines += rows.length;
      text(W / 2, v.top + rows[0] * v.cell - 8, pts ? '+' + pts : 'クレーなし 0点', 1.3);
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(beep, i * 70, f, .14, 'triangle', .14));
      hud(); return;
    }
  }
}

// ---- 演出 ----
function text(x, y, s, life = .9) { fx.push({ t: 0, life, kind: 'text', x: Math.max(70, Math.min(W - 70, x)), y: Math.max(HUD + 30, y), s }); }
function burst(x, y, col) {
  if (!calm) for (let i = 0; i < 12; i++) {
    const a = Math.random() * 6.3, p = 60 + Math.random() * 190;
    fx.push({ t: 0, life: .5, kind: 'bit', x, y, vx: Math.cos(a) * p, vy: Math.sin(a) * p, col, r: 2 + Math.random() * 4 });
  }
}

// ---- 描く ----
const at = (x, y, fn) => { g.save(); g.translate(v.left + x * v.cell, v.top + y * v.cell); g.scale(v.cell, v.cell); fn(); g.restore(); };
function draw(dt) {
  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(scene, 0, 0);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (shake > .3) { g.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake); shake *= .85; }
  const w = COLS * v.cell, h = ROWS * v.cell;
  g.fillStyle = '#8b5a34'; g.fillRect(v.left - 7, v.top, w + 14, h + 7);
  g.fillStyle = '#0c3440'; g.fillRect(v.left, v.top, w, h);
  g.fillStyle = '#ffffff0b'; for (let c = 0; c < COLS; c += 2) g.fillRect(v.left + c * v.cell, v.top, v.cell, h);
  g.strokeStyle = '#ffb327'; g.lineWidth = 3; g.setLineDash([10, 7]); g.beginPath(); g.moveTo(v.left, v.top); g.lineTo(v.left + w, v.top); g.stroke(); g.setLineDash([]);

  S.grid.forEach((row, r) => row.forEach((c, x) => {
    if (!c) return;
    const gone = S.clear && S.clear.rows.includes(r);
    at(x, r, () => {
      if (gone) { const s = Math.max(0, 1 - S.clear.t / .38); g.translate(.5, .5); g.scale(s, s); g.translate(-.5, -.5); }
      drawCell(g, c);
    });
  }));
  if (S.clear) { g.fillStyle = `rgba(255,248,230,${Math.max(0, .8 - S.clear.t * 2.2)})`; for (const r of S.clear.rows) g.fillRect(v.left, v.top + r * v.cell, w, v.cell); }

  // 着地予想: 照準を合わせた物は濃く、ほかのクレーは薄く
  const aim = targetAt(mouse.x, mouse.y);
  if (mode === 'play') for (const it of S.fly) {
    const col = columnOf(it); if (col === null || (it !== aim && it.k !== 'clay')) continue;
    const r = landingRow(S.grid, it.cells, col, it.y);
    g.globalAlpha = it === aim ? .95 : .4; g.strokeStyle = it.k === 'clay' ? TONES[it.tone][2] : '#fff'; g.lineWidth = it === aim ? 3 : 2;
    for (const [dx, dy] of it.cells) if (r + dy >= 0) g.strokeRect(v.left + (col + dx) * v.cell + 4, v.top + (r + dy) * v.cell + 4, v.cell - 8, v.cell - 8);
    if (it === aim) { g.globalAlpha = .13; g.fillStyle = '#fff'; g.fillRect(v.left + col * v.cell, v.top + it.y * v.cell, it.w * v.cell, (r - it.y) * v.cell); }
    g.globalAlpha = 1;
  }
  for (const p of S.fall) at(p.x, p.y, () => drawItem(g, p, 0, true));
  for (const it of S.fly) at(it.x, it.y, () => {
    if (it.dir < 0 && (it.k === 'bird' || it.k === 'fish')) { g.translate(it.w, 0); g.scale(-1, 1); }
    drawItem(g, it, it.age, false);
  });

  fx = fx.filter(e => (e.t += dt) < e.life);
  for (const e of fx) {
    const k = e.t / e.life; g.globalAlpha = 1 - k * k;
    if (e.kind === 'ring') { g.strokeStyle = '#fff'; g.lineWidth = 4 * (1 - k); g.beginPath(); g.arc(e.x, e.y, 10 + 30 * k, 0, 7); g.stroke(); }
    else if (e.kind === 'bit') { e.vy += 500 * dt; e.x += e.vx * dt; e.y += e.vy * dt; g.fillStyle = e.col; g.fillRect(e.x, e.y, e.r, e.r); }
    else {
      g.font = '400 22px "Dela Gothic One","M PLUS Rounded 1c",sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round';
      g.lineWidth = 6; g.strokeStyle = '#0c3440'; g.fillStyle = '#fff'; const y = e.y - 26 * k; g.strokeText(e.s, e.x, y); g.fillText(e.s, e.x, y);
    }
    g.globalAlpha = 1;
  }
  if (!mouse.touch && mode === 'play') { // 照準
    const { x, y } = mouse, c = S.shells ? '#fff' : '#ffb327';
    for (const [col, lw] of [['#0c3440', 6], [c, 2.5]]) {
      g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.arc(x, y, 15, 0, 7);
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(x + a * 9, y + b * 9); g.lineTo(x + a * 23, y + b * 23); }
      g.stroke();
    }
  }
}

function hud() {
  $('score').textContent = S.score.toLocaleString(); $('lines').textContent = S.lines;
  [...$('shells').children].forEach((e, i) => e.classList.toggle('off', i >= S.shells));
  [...$('miss').children].forEach((e, i) => e.classList.toggle('on', i < S.miss));
}

// ---- 音（ファイルなし。その場で波形を作る） ----
let ac;
function audio() { if (muted) return null; try { ac = ac || new (window.AudioContext || webkitAudioContext)(); ac.resume(); } catch {} return ac; }
function beep(f, len, type, vol) {
  const a = audio(); if (!a) return;
  const o = a.createOscillator(), n = a.createGain(); o.type = type; o.frequency.value = f;
  n.gain.setValueAtTime(vol, a.currentTime); n.gain.exponentialRampToValueAtTime(.0001, a.currentTime + len);
  o.connect(n).connect(a.destination); o.start(); o.stop(a.currentTime + len);
}
function bang() {
  const a = audio(); if (!a) return;
  const n = a.sampleRate * .22, b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 4) * .3;
  const s = a.createBufferSource(); s.buffer = b; s.connect(a.destination); s.start();
}

// ---- 画面の切り替え ----
function panel(title, result, button, rules) {
  $('title').textContent = title; $('result').textContent = result; $('result').hidden = !result;
  $('go').textContent = button; $('rules').hidden = !rules; $('rules').style.display = rules ? '' : 'none';
  $('panel').hidden = false; cv.style.cursor = 'default';
}
function play() { if (mode !== 'pause') { S = newGame(); fx = []; } mode = 'play'; $('panel').hidden = true; cv.style.cursor = ''; $('go').blur(); hud(); }
function pause() { if (mode === 'play') { mode = 'pause'; panel('ひと休み', '', 'つづける', true); } }
function gameOver() {
  mode = 'over'; const record = S.score > best;
  if (record) { best = S.score; try { localStorage.setItem('clay-best', best); } catch {} }
  hud(); beep(110, .6, 'sawtooth', .12);
  panel('満杯です', `得点 ${S.score.toLocaleString()}　` + (record ? '自己ベスト更新！' : `自己ベスト ${best.toLocaleString()}`), 'もう一度撃つ', false);
}

// ---- 操作 ----
const track = e => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.touch = e.pointerType === 'touch'; };
cv.addEventListener('pointermove', track);
cv.addEventListener('pointerdown', e => { track(e); if (mode === 'play') shoot(e.clientX, e.clientY); });
$('go').onclick = play;
$('pause').onclick = () => (mode === 'pause' ? play() : pause());
const showMute = () => $('mute').setAttribute('aria-pressed', muted);
$('mute').onclick = () => { muted = !muted; showMute(); try { localStorage.setItem('clay-mute', muted ? '1' : '0'); } catch {} };
addEventListener('keydown', e => { if (e.repeat) return; if (e.key === 'p' || e.key === 'Escape') $('pause').click(); if (e.key === 'm') $('mute').click(); });
document.addEventListener('visibilitychange', () => document.hidden && pause());
addEventListener('resize', resize);

function frame(now) {
  const dt = Math.min(.04, (now - last) / 1000 || 0); last = now;
  if (mode === 'play' || (mode === 'title' && !calm)) step(dt);
  draw(dt); requestAnimationFrame(frame);
}

// ---- 起動 ----
function boot(saved) {
  resize(); showMute();
  if (saved && saved.S) { S = saved.S; mode = 'pause'; panel('ひと休み', '', 'つづける', true); }
  else { // タイトル画面の背景に、少し積もった盤面を見せる
    S = newGame();
    [['clay', 0, 0], ['clay', 1, 0], ['clay', 2, 1], ['bird', 3, 0], ['clay', 5, 2], ['clay', 6, 2], ['daruma', 7, 0]].forEach(([k, c, tone]) => { S.grid[ROWS - 1][c] = { k, dx: 0, dy: 0, w: 1, h: 1, tone }; });
    spawn(); S.fly[0].u = .35; spawn(); S.fly[1].u = .65; S.fly.forEach(place);
  }
  hud(); requestAnimationFrame(frame);
}
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => (mode === 'play' || mode === 'pause' ? { S } : {}));
if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
