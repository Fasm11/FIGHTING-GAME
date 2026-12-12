// Menu, networking (PeerJS), input and drawing. The Host runs sim.js; the Guest only sends input and draws.
const $ = id => document.getElementById(id);
const PREFIX = 'two-player-fight-';
const COLORS = ['#e74c3c', '#3498db'];
let peer = null, conn = null, me = 0, state = null, ended = false, lastHeard = 0, watching = false;
const inputs = [blankInput(), blankInput()];

// ---------- Menu + network ----------

function makeCode() {
  const c = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no look-alikes (0/O, 1/I/L)
  return Array.from({ length: 4 }, () => c[Math.floor(Math.random() * c.length)]).join('');
}

function say(t) { $('msg').textContent = t; }

function createRoom() {
  const code = makeCode();
  peer = new Peer(PREFIX + code);
  say('Connecting…');
  peer.on('open', () => {
    say('');
    $('start').hidden = true;
    $('waiting').hidden = false;
    $('code').textContent = code;
  });
  peer.on('error', e => {
    if (e.type === 'unavailable-id') { peer.destroy(); createRoom(); return; } // code taken: pick another
    if (!conn) say('Could not create room: ' + e.type);
  });
  peer.on('connection', c => {
    if (conn) { c.on('open', () => c.close()); return; } // room full
    conn = c;
    c.on('open', () => { me = 0; startHost(); });
    c.on('data', m => { lastHeard = performance.now(); onGuestData(m); });
    c.on('close', otherLeft);
  });
}

function joinRoom() {
  const code = $('joinCode').value.trim().toUpperCase();
  if (!/^[A-Z0-9]{4}$/.test(code)) { say('Type the 4-letter room code.'); return; }
  say('Joining…');
  peer = new Peer();
  peer.on('open', () => {
    conn = peer.connect(PREFIX + code, { serialization: 'json', reliable: true });
    conn.on('open', () => { me = 1; showGame(); });
    conn.on('data', m => { lastHeard = performance.now(); if (m && m.t === 's') state = m.s; });
    conn.on('close', otherLeft);
  });
  peer.on('error', e => {
    if (conn && conn.open) return; // broker hiccup mid-match: the direct link still works
    say(e.type === 'peer-unavailable' ? 'No room with that code.' : 'Could not join: ' + e.type);
    peer.destroy(); peer = null; conn = null;
  });
}

// Guest messages arrive from another browser: validate everything.
function onGuestData(m) {
  if (!m || !state) return;
  const g = inputs[1];
  if (m.t === 'in') { g.x = Math.sign(m.x) || 0; g.up = !!m.up; g.down = !!m.down; }
  else if (m.t === 'atk' && (m.k === 'punch' || m.k === 'kick')) g.atk = { k: m.k, up: !!m.up };
  else if (m.t === 'dash') g.dash = Math.sign(m.dir) || 0;
  else if (m.t === 'rm' && state.phase === 'matchEnd') state.rematch[1] = true;
}

function otherLeft() {
  if (ended) return;
  ended = true;
  $('rematch').hidden = true;
  $('overMsg').textContent = state ? 'The other player left. You win!' : 'The other player left.';
  $('over').hidden = false;
  showGame();
}

function showGame() {
  $('menu').hidden = true;
  $('game').hidden = false;
  if (!watching) { watching = true; watchLink(); }
}

// A closed tab often fires no 'close' event, so 5 seconds of silence counts as leaving.
function watchLink() {
  lastHeard = performance.now();
  setInterval(() => {
    if (me === 1) send({ t: 'ping' }); // the Host sends state 30 times a second; the Guest only on input
    if (performance.now() - lastHeard > 5000) otherLeft();
  }, 1000);
}

function startHost() {
  state = newMatch();
  showGame();
  // setInterval (not rAF) so the fight keeps running; browsers still slow it if the Host tab is hidden.
  let last = performance.now(), acc = 0, n = 0;
  setInterval(() => {
    const now = performance.now();
    acc = Math.min(acc + now - last, 100);
    last = now;
    while (acc >= 1000 / 60) {
      acc -= 1000 / 60;
      step(state, inputs);
      if (++n % 2 === 0 && conn && conn.open) conn.send({ t: 's', s: state });
    }
  }, 1000 / 60);
}

$('create').onclick = createRoom;
$('join').onclick = joinRoom;
$('joinCode').addEventListener('keydown', e => { if (e.key === 'Enter') joinRoom(); });

// ---------- Input (keyboard + touch share one path) ----------

const send = m => { if (conn && conn.open) conn.send(m); };
let cur = { x: 0, up: false, down: false }, lastTap = { x: 0, t: -1e9 };

function setDir(x, up, down) {
  if (x === cur.x && up === cur.up && down === cur.down) return;
  if (x !== cur.x && x !== 0) {
    const now = performance.now();
    if (lastTap.x === x && now - lastTap.t < 250) { dash(x); lastTap.t = -1e9; }
    else lastTap = { x, t: now };
  }
  cur = { x, up, down };
  if (me === 0) Object.assign(inputs[0], cur);
  else send({ t: 'in', ...cur });
}

function press(k) {
  if (!conn) return;
  if (me === 0) inputs[0].atk = { k, up: cur.up };
  else send({ t: 'atk', k, up: cur.up });
}

function dash(dir) {
  if (me === 0) inputs[0].dash = dir;
  else send({ t: 'dash', dir });
}

const keys = {};
const DIR_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
const keyDir = () => setDir((keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0), !!keys.ArrowUp, !!keys.ArrowDown);
addEventListener('keydown', e => {
  if (!conn || e.repeat) return;
  if (e.code === 'KeyZ') press('punch');
  else if (e.code === 'KeyX') press('kick');
  else if (DIR_KEYS.includes(e.code)) { keys[e.code] = true; keyDir(); e.preventDefault(); }
});
addEventListener('keyup', e => { if (DIR_KEYS.includes(e.code)) { keys[e.code] = false; keyDir(); } });
addEventListener('blur', () => { for (const k of DIR_KEYS) keys[k] = false; keyDir(); });

const stick = $('stick'), knob = $('knob');
let stickId = null;
function stickMove(e) {
  const r = stick.getBoundingClientRect(), max = r.width / 2;
  let dx = e.clientX - (r.left + max), dy = e.clientY - (r.top + max);
  const d = Math.hypot(dx, dy);
  if (d > max) { dx *= max / d; dy *= max / d; }
  knob.style.transform = `translate(${dx}px, ${dy}px)`;
  const t = max * 0.4; // dead zone
  setDir(dx > t ? 1 : dx < -t ? -1 : 0, dy < -t, dy > t);
}
function stickEnd(e) {
  if (e.pointerId !== stickId) return;
  stickId = null;
  knob.style.transform = '';
  setDir(0, false, false);
}
stick.addEventListener('pointerdown', e => { stickId = e.pointerId; stick.setPointerCapture(stickId); stickMove(e); });
stick.addEventListener('pointermove', e => { if (e.pointerId === stickId) stickMove(e); });
stick.addEventListener('pointerup', stickEnd);
stick.addEventListener('pointercancel', stickEnd);
$('btnA').addEventListener('pointerdown', e => { e.preventDefault(); press('punch'); });
$('btnB').addEventListener('pointerdown', e => { e.preventDefault(); press('kick'); });

$('rematch').onclick = () => {
  if (me === 0) state.rematch[0] = true;
  else send({ t: 'rm' });
  $('rematch').textContent = 'Waiting for other player…';
  $('rematch').disabled = true;
};

// ---------- Drawing ----------

const cv = $('cv'), ctx = cv.getContext('2d');
const FEET = 270, S = 2, FW = 96, FH = 63, ANCHOR = 45; // ANCHOR: body center x inside a 96px frame
const img = src => Object.assign(new Image(), { src });
const sheets = [img('assets/p1.png'), img('assets/p2.png')], stageImg = img('assets/stage.png'), shadowImg = img('assets/shadow.png');
// [atlas row, frame count]; rows set by tools/make_assets.py
const ANIMS = { idle: [0, 4], walk: [1, 10], jab: [2, 3], punch: [3, 3], kick: [4, 5], jump_kick: [5, 3], hurt: [6, 2] };
// Move -> [animation, frame shown while the hit is active]
const MOVE_ANIM = { punch: ['jab', 1], kick: ['kick', 3], spunch: ['punch', 1], skick: ['jump_kick', 1] };

function pose(f, s) {
  const tick = performance.now() / (1000 / 12);
  if (f.hp === 0 && s.phase !== 'fight') return ['hurt', 1];
  if (f.stun > 0) return ['hurt', f.stun > 9 ? 0 : 1];
  if (f.act) {
    const [name, hit] = MOVE_ANIM[f.act.k], m = MOVES[f.act.k], n = ANIMS[name][1], t = f.act.t;
    if (t <= m.start) return [name, Math.floor(t / (m.start + 1) * hit)];
    if (t <= m.start + m.active) return [name, hit];
    return [name, Math.min(n - 1, hit + 1 + Math.floor((t - m.start - m.active) / (m.rec + 1) * (n - 1 - hit)))];
  }
  if (f.dash > 0) return ['walk', Math.floor(tick * 2) % 10];
  if (f.vx) return ['walk', Math.floor(tick) % 10];
  return ['idle', Math.floor(tick / 2) % 4];
}

function drawFighter(f, i) {
  const [name, fr] = pose(f, state);
  ctx.drawImage(shadowImg, f.x - 20, FEET - 8, 40, 16);
  ctx.save();
  ctx.translate(Math.round(f.x), FEET);
  ctx.scale(f.face * S, S);
  if (f.act && f.act.special) { ctx.shadowColor = '#f1c40f'; ctx.shadowBlur = 8; }
  ctx.drawImage(sheets[i], fr * FW, ANIMS[name][0] * FH, FW, FH, -ANCHOR, -FH, FW, FH);
  ctx.restore();
  if (f.shield) {
    ctx.strokeStyle = 'rgba(120,200,255,.85)'; ctx.fillStyle = 'rgba(120,200,255,.15)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(f.x, FEET - 48, 56, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
}

function bigText(t, size = 64) {
  ctx.font = `bold ${size}px system-ui, sans-serif`; ctx.textAlign = 'center';
  ctx.lineWidth = 6; ctx.strokeStyle = '#000'; ctx.fillStyle = '#fff';
  ctx.strokeText(t, 400, 190); ctx.fillText(t, 400, 190);
}

function drawHud(s) {
  ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(0, 0, 800, 80);
  for (let i = 0; i < 2; i++) {
    const f = s.f[i], x0 = i ? 450 : 20, w = 330;
    ctx.fillStyle = '#400'; ctx.fillRect(x0, 20, w, 22);
    ctx.fillStyle = COLORS[i];
    const hw = w * f.hp / 100;
    ctx.fillRect(i ? x0 + w - hw : x0, 20, hw, 22);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 16px system-ui, sans-serif'; ctx.textAlign = i ? 'right' : 'left';
    ctx.fillText(`P${i + 1}${i === me ? ' (you)' : ''}`, i ? x0 + w : x0, 60);
    for (let k = 0; k < s.wins[i]; k++) {
      ctx.beginPath(); ctx.arc(i ? x0 + w - 110 - k * 20 : x0 + 110 + k * 20, 55, 6, 0, Math.PI * 2); ctx.fillStyle = '#f1c40f'; ctx.fill();
    }
    if (i === me) { // Special cooldown bar
      ctx.fillStyle = '#333'; ctx.fillRect(x0, 68, 120, 6);
      ctx.fillStyle = f.cd ? '#888' : '#f1c40f';
      ctx.fillRect(x0, 68, 120 * (1 - f.cd / SPECIAL_CD), 6);
    }
  }
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = 'bold 32px system-ui, sans-serif';
  ctx.fillText(Math.ceil(s.timer / 60), 400, 44);
  const who = w => `P${w + 1}${w === me ? ' (you)' : ''}`;
  if (s.phase === 'intro') bigText(s.phaseT > 30 ? `Round ${s.round}` : 'FIGHT!');
  else if (s.phase === 'roundEnd') bigText(s.winner < 0 ? 'Draw' : `${who(s.winner)} wins the round`, 44);
  else if (s.phase === 'matchEnd') bigText(`${who(s.wins[0] >= 2 ? 0 : 1)} WINS!`);
}

function draw() {
  requestAnimationFrame(draw);
  ctx.imageSmoothingEnabled = false;
  if (stageImg.complete) ctx.drawImage(stageImg, 0, 0, 800, 450);
  if (!state) return;
  state.f.forEach(drawFighter);
  drawHud(state);
  const rm = $('rematch'), showRm = state.phase === 'matchEnd' && !ended;
  if (showRm && rm.hidden) { rm.hidden = false; rm.disabled = false; rm.textContent = 'Rematch'; }
  if (!showRm) rm.hidden = true;
}
draw();

// ---------- Phone lock: no zoom, scroll, selection or long-press menu ----------
// iOS ignores user-scalable=no and touch-action for pinch, so block the gestures directly.
const block = e => e.preventDefault();
for (const ev of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick', 'contextmenu']) document.addEventListener(ev, block, { passive: false });
document.addEventListener('touchmove', block, { passive: false });
// Blocking touchstart stops every browser gesture (double-tap zoom when mashing A/B, two-finger pinch
// with stick + button). Game controls use pointer events, which still fire. Menu buttons and the code box need taps.
document.addEventListener('touchstart', e => {
  if (!e.target.closest('input, #menu button, #rematch, #over button')) e.preventDefault();
}, { passive: false });
document.addEventListener('selectstart', e => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
let lastTouchEnd = 0;
document.addEventListener('touchend', e => { // double-tap zoom
  const now = performance.now();
  if (now - lastTouchEnd < 300 && e.target.tagName !== 'INPUT') e.preventDefault();
  lastTouchEnd = now;
}, { passive: false });
