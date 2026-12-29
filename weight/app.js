{
// ===== 準備 =====
const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2, '0');
// Date → "2026-01-05"。toISOString は世界標準時になり日付がずれるので使わない
const toKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toDate = key => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };
const shift = (key, n) => { const d = toDate(key); d.setDate(d.getDate() + n); return toKey(d); };
const todayKey = () => toKey(new Date());
const label = key => { const d = toDate(key); return `${d.getMonth() + 1}/${d.getDate()}(${'日月火水木金土'[d.getDay()]})`; };
const round1 = n => Math.round(n * 10) / 10;
const isNum = v => typeof v === 'number' && Number.isFinite(v);
// 全角の「６２．５」も半角に直してから数値にする
const parse = text => { const s = text.normalize('NFKC').replace(/[,\s]/g, ''); return s && isNum(+s) ? +s : null; };

// ===== データ =====
// docs["2026-01-05"] = {weight, water, pee, out}。null は「まだ入力していない」
// docs.settings = {goal}
const DAY = /^\d{4}-\d\d-\d\d$/, LOCAL = 'karada-note';
let docs = {};
let today = todayKey(), current = today;
let ready = false, range = 14, shown = 14;
let history = [];               // 「元に戻す」用に、変更前の内容をためる
const getDay = key => {
  const d = docs[key] || {};
  return { weight: isNum(d.weight) ? d.weight : null, water: isNum(d.water) ? d.water : null,
           pee: isNum(d.pee) ? d.pee : null, out: typeof d.out === 'boolean' ? d.out : null };
};
const isEmpty = d => [d.weight, d.water, d.pee, d.out].every(v => v === null);
const dayKeys = () => Object.keys(docs).filter(k => DAY.test(k) && !isEmpty(getDay(k))).sort();
const goal = () => docs.settings?.goal > 0 ? docs.settings.goal : 1500;

// ===== 保存 =====
let store = null;               // claude.ai 上での自分専用の保存場所。なければブラウザに保存
let lastSnap = null;
const writing = new Set(), again = new Set(), failed = new Set();

const say = (text, bad) => { $('status').textContent = text; $('status').className = bad ? 'bad' : ''; $('retry').hidden = !failed.size; };

async function save(id) {
  if (!store) {
    try { localStorage.setItem(LOCAL, JSON.stringify(docs)); say('このブラウザに保存しました'); }
    catch { say('このブラウザでは保存できません', true); }
    return;
  }
  // 同じ日の書き込みは1つずつ。途中で変わったら、終わってからもう一度書く
  if (writing.has(id)) { again.add(id); return; }
  writing.add(id); say('保存中…');
  try {
    do { again.delete(id); await (docs[id] ? store.doc(id).set({ ...docs[id] }) : store.doc(id).delete()); } while (again.has(id));
    failed.delete(id);
  } catch { failed.add(id); }
  writing.delete(id); again.delete(id);
  if (failed.size) say('保存できませんでした', true);
  else if (!writing.size) { say('保存しました'); applySnap(); }
}
function applySnap() {
  if (!lastSnap || writing.size || failed.size) return;
  docs = Object.fromEntries(lastSnap.docs.map(d => [d.id, d.data()]));
  render();
}
function open(message) { ready = true; $('form').disabled = false; say(message); render(); }

function startLocal() {
  store = null;
  try { docs = JSON.parse(localStorage.getItem(LOCAL)) || {}; } catch { docs = {}; }
  open('このブラウザだけに保存されます');
}
async function start() {
  if (!window.claude?.use) return startLocal();
  const slow = setTimeout(() => say('保存先につながりません。通信を確認してください', true), 10000);
  try {
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
    const id = db && await user?.id();
    if (!id) { clearTimeout(slow); return startLocal(); }
    store = db.collection('data/users/' + id);   // 本人だけが読める場所
    store.onSnapshot(snap => {
      if (snap.metadata.fromCache) return;       // 古い控えの可能性があるので待つ
      clearTimeout(slow);
      lastSnap = snap; applySnap();
      if (!ready) open('自分だけに見えます');
    }, () => { clearTimeout(slow); ready = false; $('form').disabled = true; render(); say('保存先との接続が切れました。ページを開き直してください', true); });
  } catch { clearTimeout(slow); say('保存先につながりません。ページを開き直してください', true); }
}

// ===== 変更 =====
function write(key, day) { if (isEmpty(day)) delete docs[key]; else docs[key] = day; render(); save(key); }
function change(key, patch) {
  const before = getDay(key), after = { ...before, ...patch };
  if (!ready || JSON.stringify(before) === JSON.stringify(after)) return;
  history.push([key, before]);
  write(key, after);
}
function go(key) { if (DAY.test(key) && key <= today) { current = key; render(); } else render(); }

function commitWeight() {
  const text = $('weight').value.trim(), v = parse(text);
  const ok = !text || (v !== null && v >= 20 && v <= 300);
  $('weight-note').className = ok ? 'note' : 'note bad';
  if (!ok) { $('weight-note').textContent = '20〜300の数字で入力してください'; return; }
  change(current, { weight: text ? round1(v) : null });
  render();
}
const weightBefore = key => { const k = dayKeys().filter(k => k < key && getDay(k).weight !== null).pop(); return k ? [k, getDay(k).weight] : null; };

// ===== 画面に反映 =====
function render() {
  const d = getDay(current);
  $('date').value = current; $('date').max = today;
  $('next').disabled = current >= today; $('today').hidden = current === today;
  if (document.activeElement !== $('weight')) {
    $('weight').value = d.weight === null ? '' : d.weight.toFixed(1);
    const p = weightBefore(current), diff = p && d.weight !== null ? round1(d.weight - p[1]) : null;
    $('weight-note').className = 'note';
    $('weight-note').textContent = diff !== null ? `前回 ${label(p[0])} から ${signed(diff)} kg` : p ? `前回 ${label(p[0])} は ${p[1].toFixed(1)} kg` : '';
  }
  $('water').textContent = (d.water ?? 0).toLocaleString();
  $('pee').textContent = d.pee ?? 0;
  if (document.activeElement !== $('goal')) $('goal').value = goal();
  const rate = (d.water ?? 0) / goal();
  $('goal-note').textContent = ` の ${Math.round(rate * 100)}%`;
  $('water-fill').style.height = Math.min(rate, 1) * 88 + '%';
  document.querySelectorAll('[data-out]').forEach(b => b.setAttribute('aria-pressed', String(d.out) === b.dataset.out));
  $('undo').disabled = !ready || !history.length;
  $('clear').disabled = !ready || isEmpty(d);

  const keys = dayKeys();
  $('empty').hidden = !ready || keys.length > 0; $('review').hidden = !keys.length;
  if (!keys.length) return;
  $('rows').innerHTML = keys.slice(-shown).reverse().map(k => {
    const x = getDay(k);
    return `<tr><td><button data-go="${k}">${label(k)}</button></td><td>${x.weight === null ? '–' : x.weight.toFixed(1)}</td><td>${x.water === null ? '–' : x.water.toLocaleString()}</td><td>${x.pee ?? '–'}</td><td class="${x.out ? 'out' : ''}">${x.out === null ? '–' : x.out ? 'した' : 'なし'}</td></tr>`;
  }).join('');
  $('more').hidden = keys.length <= shown;
  compare(keys); draw();
}
const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n).toFixed(1);

// 「その日の体重 → 翌日の体重」の差を、外食した日・しなかった日で平均する
function compare(keys) {
  const diffs = { true: [], false: [] };
  for (const k of keys) {
    const a = getDay(k), b = getDay(shift(k, 1));
    if (a.out !== null && a.weight !== null && b.weight !== null) diffs[a.out].push(b.weight - a.weight);
  }
  $('compare').innerHTML = [['true', '外食した翌日'], ['false', '外食しなかった翌日']].map(([k, t]) => {
    const v = diffs[k], avg = v.length ? round1(v.reduce((s, n) => s + n, 0) / v.length) : null;
    return `<div><dt>${t}</dt><dd>${avg === null ? '–' : signed(avg) + ' kg'}<small>${v.length ? v.length + '回の平均' : '2日続けて体重を入れると出ます'}</small></dd></div>`;
  }).join('');
}

function draw() {
  const W = $('chart').clientWidth; if (!W) return;
  const L = 46, step = (W - L - 6) / range, x = i => L + step * (i + .5);
  const days = Array.from({ length: range }, (_, i) => { const k = shift(today, i - range + 1); return { k, ...getDay(k) }; });
  let s = '';
  const line = (y, text) => `<line x1="${L}" x2="${W}" y1="${y}" y2="${y}" stroke="var(--line)"/><text x="${L - 6}" y="${y + 4}" text-anchor="end">${text}</text>`;
  // 体重：折れ線。外食した日は赤い点
  const ws = days.filter(d => d.weight !== null).map(d => d.weight);
  s += '<text class="t" x="0" y="14">体重 kg</text>';
  if (ws.length) {
    const mid = (Math.min(...ws) + Math.max(...ws)) / 2, half = Math.max(1, Math.ceil(Math.max(...ws) - mid + .2));
    const y = v => 95 - (v - mid) / half * 60;
    s += line(y(mid + half), (mid + half).toFixed(1)) + line(y(mid), mid.toFixed(1)) + line(y(mid - half), (mid - half).toFixed(1));
    const p = days.map((d, i) => d.weight === null ? null : [x(i), y(d.weight), d.out]).filter(Boolean);
    s += `<polyline fill="none" stroke="var(--blue)" stroke-width="2.5" stroke-linejoin="round" points="${p.map(q => q[0] + ',' + q[1]).join(' ')}"/>`;
    s += p.map(q => `<circle cx="${q[0]}" cy="${q[1]}" r="${range > 30 ? 2.5 : 4.5}" fill="var(--${q[2] ? 'red' : 'blue'})"/>`).join('');
  } else s += `<text x="${L}" y="95">この期間の体重はまだありません</text>`;
  // 水分量・おしっこ：棒グラフ
  const bars = (field, title, base, floor) => {
    const max = Math.max(floor, ...days.map(d => d[field] ?? 0)), bw = Math.max(1.5, Math.min(step * .7, 26));
    return `<text class="t" x="0" y="${base - 80}">${title}</text>` + line(base - 60, max.toLocaleString()) + line(base, 0) +
      days.map((d, i) => d[field] ? `<rect x="${x(i) - bw / 2}" y="${base - d[field] / max * 60}" width="${bw}" height="${d[field] / max * 60}" rx="2" fill="var(--blue)"/>` : '').join('');
  };
  s += bars('water', '水分量 mL', 275, goal()) + bars('pee', 'おしっこ 回', 385, 8);
  // 外食の印と日付
  s += '<text x="0" y="410" style="fill:var(--red)">外食</text>' + days.map((d, i) => d.out ? `<circle cx="${x(i)}" cy="405" r="${range > 30 ? 2.5 : 4.5}" fill="var(--red)"/>` : '').join('');
  const every = Math.ceil(44 / step);
  s += days.map((d, i) => (range - 1 - i) % every ? '' : `<text x="${Math.min(x(i), W - 21)}" y="428" text-anchor="middle">${d.k.slice(5).split('-').map(Number).join('/')}</text>`).join('');
  s += days.map((d, i) => `<rect class="hit" data-go="${d.k}" x="${x(i) - step / 2}" y="20" width="${step}" height="395"><title>${label(d.k)}</title></rect>`).join('');
  $('chart').innerHTML = s;
}

// ===== ボタンの動き =====
document.addEventListener('click', e => {
  const b = e.target.closest('[data-weight],[data-water],[data-pee],[data-out],[data-range],[data-go]');
  if (!b) return;
  const d = getDay(current), s = b.dataset;
  if (s.weight) {
    const from = d.weight ?? weightBefore(current)?.[1];
    if (from === undefined) $('weight').focus();         // 初回は手入力してもらう
    else change(current, { weight: Math.min(300, Math.max(20, d.weight === null ? from : round1(from + +s.weight))) });
  }
  if (s.water) change(current, { water: Math.min(20000, Math.max(0, (d.water ?? 0) + +s.water)) });
  if (s.pee) change(current, { pee: Math.min(99, Math.max(0, (d.pee ?? 0) + +s.pee)) });
  if (s.out) { const v = s.out === 'true'; change(current, { out: d.out === v ? null : v }); }
  if (s.range) { range = +s.range; document.querySelectorAll('[data-range]').forEach(r => r.setAttribute('aria-pressed', r === b)); draw(); }
  if (s.go) { go(s.go); scrollTo({ top: 0 }); }
});
$('weight').addEventListener('change', commitWeight);
$('weight').addEventListener('blur', () => { if ($('weight-note').className === 'note') render(); });
$('weight').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) e.target.blur(); });
$('goal').addEventListener('change', () => {
  const v = parse($('goal').value);
  if (v >= 100 && v <= 10000) { docs.settings = { goal: Math.round(v) }; save('settings'); }
  $('goal').value = goal(); render();
});
$('prev').onclick = () => go(shift(current, -1));
$('next').onclick = () => go(shift(current, 1));
$('today').onclick = () => go(today);
$('date').onchange = e => go(e.target.value);
$('clear').onclick = () => change(current, { weight: null, water: null, pee: null, out: null });
$('undo').onclick = () => { const h = history.pop(); if (h) { current = h[0]; write(...h); } };
$('retry').onclick = () => [...failed].forEach(save);
$('more').onclick = () => { shown += 30; render(); };

// 開きっぱなしで日付が変わったら、今日へ進める
setInterval(() => { const t = todayKey(); if (t !== today) { if (current === today && document.activeElement !== $('weight')) current = t; today = t; render(); } }, 20000);
const watchSize = new ResizeObserver(draw); watchSize.observe($('chart'));

// ページ更新時に、見ていた日と入力途中の体重を引き継ぐ
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ current, weight: document.activeElement === $('weight') ? $('weight').value : null }));
const boot = s => { if (s?.current <= today && DAY.test(s.current)) current = s.current; render(); if (s?.weight) { $('weight').value = s.weight; } start(); };
hot?.ready ? hot.ready(boot) : boot(hot?.data);
}
