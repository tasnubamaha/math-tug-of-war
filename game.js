(() => {
'use strict';
const $ = s => document.querySelector(s), $$ = s => document.querySelectorAll(s);
const rnd = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a, one = a => a[rnd(0, a.length - 1)];
const sym = o => (o === '-' ? '−' : o);

// ---- Saved progress (local to this browser) ----
const KEY = 'mathTugOfWar.v1';
let save = { st: {}, best: 0, auto: 1, run: 0, cw: 0 };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) {}
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} };

// ---- State ----
const S = { mode: 'robot', input: 'choice', level: 1, words: false, ops: new Set(['+', '-']),
  pos: 0, streak: [0, 0], lock: [0, 0], q: [], typed: ['', ''], ok: [0, 0], n: [0, 0], over: true, prog: 0, timer: null };
const level = () => (S.level === 3 ? save.auto : S.level);   // Auto adapts to the player
const LIM = () => (S.mode === 'practice' ? 10 : 5);
const names = () => ({ robot: ['Robot', 'You'], two: ['Red team', 'Blue team'], practice: ['', 'You'] }[S.mode]);

let ac;
function beep(f, d = .12) { try { ac = ac || new AudioContext(); const o = ac.createOscillator(), g = ac.createGain();
  o.frequency.value = f; g.gain.value = .07; o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + d); } catch (e) {} }

// ---- Setup screen ----
function sync() { $$('.chip[data-g]').forEach(b => { const g = b.dataset.g, v = b.dataset.v;
  b.setAttribute('aria-pressed', g === 'ops' ? S.ops.has(v) : g === 'words' ? S.words : String(S[g]) === v); }); }
$$('.chip[data-g]').forEach(b => b.onclick = () => { const g = b.dataset.g, v = b.dataset.v;
  if (g === 'ops') { if (S.ops.has(v)) { if (S.ops.size > 1) S.ops.delete(v); } else S.ops.add(v); }
  else if (g === 'words') S.words = !S.words;
  else S[g] = g === 'level' ? +v : v;
  sync(); });

function renderProg() {
  const el = $('#prog'), e = Object.entries(save.st);
  if (!e.length) { el.textContent = 'Play a round and your progress will show up here.'; return; }
  const pct = ([r, n]) => Math.round(r / n * 100);
  const rows = e.map(([o, v]) => `<div class="pr"><span>${sym(o)}</span><i><u style="width:${pct(v)}%"></u></i><span>${pct(v)}%</span></div>`).join('');
  const weak = e.filter(([, v]) => v[1] >= 5).sort((a, b) => pct(a[1]) - pct(b[1]))[0];
  el.innerHTML = rows + `<p class="tip">Best streak: ${save.best}` + (weak ? ` · Practice next: <b>${sym(weak[0])}</b>` : '') + '</p>';
}
$('#reset').onclick = () => { if (confirm('Erase saved progress?')) { save = { st: {}, best: 0, auto: 1, run: 0, cw: 0 }; persist(); renderProg(); } };

// ---- Questions ----
const NAMES = ['Sara', 'Rafi', 'Mim', 'Nabil', 'Tania', 'Arif'], ITEMS = ['apples', 'stickers', 'marbles', 'pencils', 'books', 'mangoes'];
function story(op, a, b) {
  const n = one(NAMES), i = one(ITEMS);
  return { '+': `${n} has ${a} ${i}. A friend gives ${n} ${b} more. How many ${i} now?`,
    '-': `${n} had ${a} ${i} and gave ${b} away. How many ${i} are left?`,
    '×': `There are ${a} bags with ${b} ${i} in each bag. How many ${i} in all?`,
    '÷': `${a} ${i} are shared equally among ${b} friends. How many does each friend get?` }[op];
}
function makeQ() {
  const op = one([...S.ops]), L = level(); let a, b, ans, txt;
  if (op === '+') { const m = [10, 50, 99][L]; a = rnd(1, m); b = rnd(1, m); ans = a + b; txt = a + ' + ' + b; }
  else if (op === '-') { const m = [15, 60, 120][L]; a = rnd(5, m); b = rnd(1, a); ans = a - b; txt = a + ' − ' + b; }
  else if (op === '×') { const m = [5, 9, 12][L]; a = rnd(2, m); b = rnd(2, m); ans = a * b; txt = a + ' × ' + b; }
  else { const m = [5, 9, 12][L]; b = rnd(2, m); ans = rnd(2, m); a = b * ans; txt = a + ' ÷ ' + b; }
  const set = new Set([ans]), d = [-10, -2, -1, 1, 2, 10, -3, 3];
  while (set.size < 3) { const c = ans + one(d); if (c >= 0) set.add(c); }
  return { op, ans, txt: S.words ? story(op, a, b) : txt, story: S.words, ch: [...set].sort(() => Math.random() - .5) };
}
function paint(t) {
  const q = S.q[t], el = $('#q' + t), typing = S.input === 'type', v = S.typed[t] || '?';
  el.className = 'q' + (q.story ? ' long' : '');
  el.textContent = q.story ? q.txt + (typing ? '\n' + v : '') : q.txt + ' = ' + (typing ? v : '?');
}
function nextQ(t) {
  $('#p' + t).classList.remove('lock');
  const c = $('#c' + t); c.innerHTML = ''; c.className = 'ch';
  if (t === 0 && S.mode === 'robot') { $('#q0').className = 'q'; $('#q0').textContent = '🤖 Robot is pulling'; c.innerHTML = '<div class="bar"><i id="bar"></i></div>'; return; }
  const q = S.q[t] = makeQ(); S.typed[t] = ''; paint(t);
  if (S.input === 'type') {
    c.className = 'ch pad';
    ['1', '2', '3', '4', '5', 'del', '6', '7', '8', '9', '0', 'ok'].forEach(k => { const b = document.createElement('button');
      b.textContent = k === 'del' ? '⌫' : k === 'ok' ? '✓' : k;
      b.setAttribute('aria-label', k === 'del' ? 'Delete' : k === 'ok' ? 'Check answer' : k);
      b.onclick = () => key(t, k); c.appendChild(b); });
  } else q.ch.forEach(v => { const b = document.createElement('button'); b.textContent = v; b.onclick = () => answer(t, v === q.ans); c.appendChild(b); });
}

// ---- Answering ----
function key(t, k) {
  if (S.over || S.lock[t]) return;
  if (k === 'del') S.typed[t] = S.typed[t].slice(0, -1);
  else if (k === 'ok') { if (S.typed[t]) return answer(t, Number(S.typed[t]) === S.q[t].ans); }
  else if (S.typed[t].length < 4) S.typed[t] += k;
  paint(t);
}
function record(t, ok) {
  S.n[t]++; if (ok) S.ok[t]++;
  if (S.mode === 'two') return;
  const q = S.q[t], r = save.st[q.op] = save.st[q.op] || [0, 0]; r[1]++; if (ok) r[0]++;
  if (S.level === 3) {   // Auto level: 5 right in a row = harder, 2 wrong in a row = easier
    if (ok) { save.cw = 0; if (++save.run >= 5 && save.auto < 2) { save.auto++; save.run = 0; } }
    else { save.run = 0; if (++save.cw >= 2 && save.auto > 0) { save.auto--; save.cw = 0; } }
  }
  persist();
}
function say(t, s, k) { const m = $('#m' + t); m.textContent = s; m.className = 'msg ' + k; }
function answer(t, ok) {
  if (S.over || S.lock[t]) return;
  const q = S.q[t]; record(t, ok);
  if (ok) {
    const n = ++S.streak[t], amt = n % 3 === 0 ? 2 : 1; save.best = Math.max(save.best, n);
    say(t, amt === 2 ? 'Double pull! 🔥' : 'Great pull! 💪', 'ok'); beep(amt === 2 ? 880 : 660);
    pull(t, amt); if (!S.over) nextQ(t);
  } else {
    S.streak[t] = 0; S.lock[t] = 1; $('#p' + t).classList.add('lock');
    say(t, q.story ? 'The answer is ' + q.ans : q.txt + ' = ' + q.ans, 'bad'); beep(200, .25);
    setTimeout(() => { if (!S.over) { S.lock[t] = 0; say(t, '', ''); nextQ(t); } }, 1800);
  }
  render();
}
function pull(t, amt) { const L = LIM(); S.pos = Math.max(-L, Math.min(L, S.pos + (t === 0 ? -amt : amt))); render(); if (Math.abs(S.pos) === L) end(S.pos > 0 ? 1 : 0); }
function render() {
  $('#rig').style.transform = 'translateX(' + S.pos / LIM() * 20 + '%)';
  [0, 1].forEach(t => { const n = S.streak[t]; $('#s' + t).textContent = n ? '🔥 ' + n + ' in a row' + (n % 3 === 2 ? ' · next pull is double!' : '') : ''; });
}
function tick() {
  if (S.over) return; S.prog += 100;
  const per = [4800, 3400, 2400][level()], bar = $('#bar');
  if (bar) bar.style.width = Math.min(100, S.prog / per * 100) + '%';
  if (S.prog >= per) { S.prog = 0; if (Math.random() < [.6, .7, .8][level()]) pull(0, 1); }
}

// ---- Game flow ----
function end(w) {
  S.over = true; clearInterval(S.timer);
  $('#tl').textContent = w === 0 ? '🎉🎉🎉' : '😵😵😵'; $('#tr').textContent = w === 1 ? '🎉🎉🎉' : '😵😵😵';
  $('#ot').textContent = S.mode === 'practice' ? 'You pulled the flag all the way! 🎉'
    : S.mode === 'robot' ? (w === 1 ? 'You win! 🎉' : 'The robot wins this time. Try again!') : names()[w] + ' wins! 🎉';
  $('#od').textContent = S.mode === 'two' ? names().map((n, t) => `${n}: ${S.ok[t]} of ${S.n[t]} right`).join('  ·  ') : `You got ${S.ok[1]} of ${S.n[1]} right.`;
  $('#over').hidden = false; beep(w === 1 ? 990 : 330, .4); renderProg();
}
function start() {
  Object.assign(S, { pos: 0, streak: [0, 0], lock: [0, 0], typed: ['', ''], ok: [0, 0], n: [0, 0], over: false, prog: 0 }); clearInterval(S.timer);
  $('#setup').hidden = true; $('#game').hidden = false; $('#over').hidden = true;
  $('#tl').textContent = S.mode === 'practice' ? '🐢🐢🐢' : '🧒🧒🧒'; $('#tr').textContent = '🧒🧒🧒';
  const n = names(); $('#n0').textContent = n[0]; $('#n1').textContent = n[1];
  $('#p0').hidden = S.mode === 'practice'; $('#p0').classList.toggle('flip', S.mode === 'two');
  say(0, '', ''); say(1, '', ''); nextQ(0); nextQ(1); render();
  if (S.mode === 'robot') S.timer = setInterval(tick, 100);
}
function menu() { S.over = true; clearInterval(S.timer); $('#game').hidden = true; $('#over').hidden = true; $('#setup').hidden = false; renderProg(); }
$('#start').onclick = start; $('#again').onclick = start; $('#menu2').onclick = menu; $('#fab').onclick = menu;

// Physical keyboard for the bottom player when typing answers
document.addEventListener('keydown', e => {
  if (S.over || S.mode === 'two' || S.input !== 'type') return;
  if (/^[0-9]$/.test(e.key)) key(1, e.key); else if (e.key === 'Backspace') key(1, 'del'); else if (e.key === 'Enter') key(1, 'ok');
});

sync(); renderProg();
})();