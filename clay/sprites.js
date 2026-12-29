// 絵を描くファイル。1マス = 1 の座標で描き、呼び出し側が拡大する。光は左上から。

const TONES = [ // クレーの色: 本体, 影, 光
  ['#f2561d', '#a93208', '#ff9a5c'],
  ['#ffc21f', '#c07a00', '#ffe68a'],
  ['#f0437a', '#a3154a', '#ff9dbd'],
];

function ell(g, x, y, rx, ry, fill, rot = 0) {
  g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, 7); g.fill();
}
function shape(g, d, fill, stroke, lw) {
  const p = new Path2D(d);
  if (fill) { g.fillStyle = fill; g.fill(p); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.lineCap = g.lineJoin = 'round'; g.stroke(p); }
}
function eye(g, x, y, r, dead) {
  if (dead) shape(g, `M${x - r} ${y - r}l${2 * r} ${2 * r}m0 ${-2 * r}l${-2 * r} ${2 * r}`, null, '#1b2430', r * .7);
  else { ell(g, x, y, r * 1.3, r * 1.3, '#fff'); ell(g, x + r * .3, y, r * .7, r * .7, '#1b2430'); }
}

function drawClay(g, cells, tone) {
  const [base, dark, light] = TONES[tone];
  // となり合う皿をつなぐ金具
  g.fillStyle = dark;
  for (const [x, y] of cells) for (const [a, b] of cells) {
    if (a === x + 1 && b === y) g.fillRect(x + .5, y + .36, 1, .28);
    if (b === y + 1 && a === x) g.fillRect(x + .36, y + .5, .28, 1);
  }
  for (const [x, y] of cells) {
    const cx = x + .5, cy = y + .5;
    ell(g, cx, cy, .47, .47, dark);
    ell(g, cx - .015, cy - .025, .435, .435, base);
    g.lineWidth = .035; g.strokeStyle = dark;
    for (const r of [.33, .2]) { g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); }
    g.lineWidth = .06; g.strokeStyle = light; g.lineCap = 'round';
    g.beginPath(); g.arc(cx, cy, .385, 3.5, 4.8); g.stroke();
  }
}

// f は羽ばたきの位相、dead は撃たれた後か
const SPRITES = {
  pants(g) { // 2×1
    shape(g, 'M.1 .1H1.9L1.95 .5Q1.45 .55 1.22 .95H.78Q.55 .55 .05 .5Z', '#fff');
    g.save(); g.clip(new Path2D('M.1 .1H1.9L1.95 .5Q1.45 .55 1.22 .95H.78Q.55 .55 .05 .5Z'));
    for (const [x, y] of [[.35, .4], [.75, .45], [1.15, .4], [1.55, .43], [.98, .75], [.55, .62], [1.4, .62]]) {
      shape(g, `M${x} ${y + .07}C${x - .16} ${y - .06} ${x - .05} ${y - .13} ${x} ${y - .04}C${x + .05} ${y - .13} ${x + .16} ${y - .06} ${x} ${y + .07}`, '#ec3f6d');
    }
    g.fillStyle = '#4b79d8'; g.fillRect(0, .08, 2, .15);
    shape(g, 'M1.95 .5Q1.45 .55 1.22 .95H1Q1.3 .5 1.9 .2Z', '#0c344022');
    g.restore();
    shape(g, 'M.1 .1H1.9L1.95 .5Q1.45 .55 1.22 .95H.78Q.55 .55 .05 .5Z', null, '#25457f', .05);
  },
  bird(g, f, dead) { // 1×1
    shape(g, 'M.2 .55L.02 .38L.04 .68Z', '#2b4a8f');
    ell(g, .5, .57, .36, .34, '#3f6fd1'); ell(g, .54, .7, .24, .19, '#fff3d6');
    shape(g, 'M.8 .42L.99 .5L.8 .58Z', '#ffb327');
    const w = dead ? .12 : Math.sin(f * 14) * .28;
    shape(g, `M.28 .5Q.35 ${.35 - w} .16 ${.3 - w}Q.5 ${.2 - w * .5} .62 .55Z`, '#2b4a8f');
    eye(g, .68, .42, .07, dead);
  },
  daruma(g, f, dead) { // 1×1
    ell(g, .5, .53, .46, .45, '#8f1420'); ell(g, .48, .5, .44, .43, '#d8232f');
    ell(g, .5, .43, .3, .24, '#ffe9cf');
    shape(g, 'M.25 .33Q.34 .24 .45 .33M.55 .33Q.66 .24 .75 .33M.42 .58Q.5 .54 .58 .58', null, '#1b2430', .055);
    eye(g, .37, .43, .06, dead); eye(g, .63, .43, .06, dead);
    shape(g, 'M.3 .78Q.5 .68 .7 .78M.38 .87Q.5 .8 .62 .87', null, '#ffc21f', .05);
  },
  boot(g) { // 1×2
    const d = 'M.12 .1H.62V1.25Q.95 1.3 .96 1.62V1.82H.12Z';
    shape(g, d, '#ffd12e');
    shape(g, 'M.48 .1H.62V1.25Q.95 1.3 .96 1.62V1.82H.75V1.6Q.7 1.4 .48 1.36Z', '#d99a00');
    shape(g, 'M.08 .06H.66V.24H.08ZM.1 1.78H.98V1.95H.1Z', '#2d6b57');
    shape(g, 'M.22 .4V1.2', null, '#fff3b0', .06);
  },
  fish(g, f, dead) { // 2×1
    const s = dead ? 0 : Math.sin(f * 10) * .08;
    shape(g, `M.5 .5L.05 ${.15 + s}Q.2 .5 .05 ${.85 + s}Z`, '#1d6f7a');
    shape(g, 'M.4 .5Q1.1 -.12 1.94 .5Q1.1 1.12 .4 .5Z', '#48b7a8');
    shape(g, 'M.55 .56Q1.1 1.08 1.92 .52Q1.2 .8 .55 .56Z', '#e8f7e6');
    shape(g, 'M1.4 .25Q1.28 .5 1.4 .76M.85 .4q.1 .1 0 .2M1.08 .32q.1 .1 0 .2', null, '#1d6f7a', .05);
    eye(g, 1.62, .42, .07, dead);
  },
  ufo(g, f) { // 3×1
    shape(g, 'M1 .5Q1.05 .04 1.5 .04T2 .5Z', '#bdf3ff'); shape(g, 'M1.15 .42Q1.18 .17 1.4 .14', null, '#fff', .05);
    ell(g, 1.5, .62, 1.45, .32, '#5a4a8c'); ell(g, 1.5, .54, 1.45, .27, '#a596dd');
    [.5, 1, 1.5, 2, 2.5].forEach((x, i) => ell(g, x, .6 + (i % 4 ? .05 : -.02), .1, .08, (Math.floor(f * 6) + i) % 2 ? '#ffd12e' : '#fff'));
  },
  dirt(g) {
    g.fillStyle = '#6d4630'; g.fillRect(.02, .02, .96, .96);
    g.fillStyle = '#8a5b3d'; g.fillRect(.02, .02, .96, .2);
    for (const [x, y, r] of [[.25, .5, .08], [.68, .42, .06], [.55, .75, .1]]) ell(g, x, y, r * 1.3, r, '#4e301f');
  },
};

// 1つの物をまるごと描く
function drawItem(g, it, f, dead) {
  if (it.k === 'clay') drawClay(g, it.cells, it.tone);
  else SPRITES[it.k](g, f, dead);
}

// 積もった1マスだけ描く。大きい絵はマスの形に切り抜くので、列が消えると半分だけ残る。
function drawCell(g, c) {
  if (c.k === 'clay') return drawClay(g, [[0, 0]], c.tone);
  g.save(); g.beginPath(); g.rect(0, 0, 1, 1); g.clip();
  g.translate(-c.dx, -c.dy); SPRITES[c.k](g, 0, true); g.restore();
}

// 背景: 空・雲・山・林・射撃場の塔。サイズが変わったときだけ描き直す。
function drawScene(g, W, H, v) {
  const sky = g.createLinearGradient(0, 0, 0, H * .75);
  sky.addColorStop(0, '#1f9fc4'); sky.addColorStop(1, '#c9efe2');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  const u = v.cell, hz = v.top + u * 3;
  ell(g, W * .82, 64 + v.top * .3, u * 1.5, u * 1.5, '#fff0b8');
  const cloud = (x, y, s) => {
    for (const [a, b, r] of [[-1.3, .1, .6], [-.5, -.25, .85], [.5, -.1, .7], [1.3, .15, .5]]) ell(g, x + a * s, y + b * s, r * s, r * s * .75, '#eef9f5');
    g.fillStyle = '#eef9f5'; g.fillRect(x - 1.5 * s, y + .1 * s, 3 * s, .5 * s);
  };
  cloud(W * .16, 64 + v.top * .32, u * .8); cloud(W * .56, 64 + v.top * .16, u * .5); cloud(W * .93, 64 + v.top * .6, u * .7);
  const ridge = (y, amp, step, col, ph) => {
    g.fillStyle = col; g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W + 8; x += 8) g.lineTo(x, y - amp * (Math.sin(x / step + ph) * .6 + Math.sin(x / step * 2.3 + ph * 2) * .4));
    g.lineTo(W + 8, H); g.fill();
  };
  ridge(hz - u * 1.6, u * 1.1, 130, '#7cc4bf', 1);
  ridge(hz, u * .7, 170, '#3f9a86', 3);
  for (let i = 0, x = -10; x < W + 40; i++, x += u * (.8 + (i * 37 % 10) / 14)) { // 林
    const h = u * (1.6 + (i * 53 % 10) / 7), y = hz + u * 2;
    ell(g, x, y - h * .4, u * .6, h * .75, i % 3 ? '#1f7264' : '#2a8570');
    ell(g, x - u * .16, y - h * .55, u * .28, h * .42, i % 3 ? '#2a8570' : '#3b9a7e');
  }
  const gy = hz + u * 1.7, gr = g.createLinearGradient(0, gy, 0, H);
  gr.addColorStop(0, '#8cc756'); gr.addColorStop(1, '#4e9a3c');
  g.fillStyle = gr; g.fillRect(0, gy, W, H - gy);
  for (let x = 20, i = 0; x < W; x += 74, i++) shape(g, `M${x} ${gy + 40 + i * 61 % Math.max(60, H - gy - 60)}l-4 -11m4 11l1 -14m-1 14l6 -10`, null, '#3c8433', 2.5);
  // クレーを飛ばす塔（左右）
  for (const s of [-1, 1]) {
    const w = u * 1.7, x = s < 0 ? v.left - u * .45 - w : v.left + COLS * u + u * .45, y = v.top - u * 1.7;
    ell(g, x + w / 2 + u * .5, H - 16, w * .9, 11, '#2f6e2c88');
    g.fillStyle = '#fff8e6'; g.fillRect(x, y, w, H - 14 - y);
    g.fillStyle = '#d9c9a4'; g.fillRect(x + w * .72, y, w * .28, H - 14 - y);
    g.fillStyle = '#d8232f'; for (let k = 1; k < 9; k += 2) g.fillRect(x, y + (k + 1) * u * 1.1, w, u * .5);
    shape(g, `M${x - u * .25} ${y}H${x + w + u * .25}L${x + w * .5} ${y - u * .8}Z`, '#0c3440');
    g.fillStyle = '#0c3440'; g.fillRect(x + w * .22, y + u * .4, w * .56, u * .8);
  }
}
