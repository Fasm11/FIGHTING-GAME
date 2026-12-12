// Fight simulation. No DOM: runs on the Host (60 steps a second) and in tests.
const W = 800, HALF = 25, WALK = 4, DASH_V = 12, DASH_T = 10,
  STUN = 18, SPECIAL_CD = 180, ROUND_T = 60 * 60, INTRO_T = 90, END_T = 120, KB_V = 14;

// Reaches are the Brawler Girl sprites at 2x plus 10px of leeway.
const MOVES = {
  punch:  { start: 5,  active: 4, rec: 8,  reach: 55, dmg: 5 },
  kick:   { start: 9,  active: 5, rec: 12, reach: 65, dmg: 8 },
  spunch: { start: 14, active: 5, rec: 16, reach: 65, dmg: 15 },
  skick:  { start: 18, active: 6, rec: 20, reach: 55, dmg: 20 },
};

function newFighter(x) {
  return { x, vx: 0, kb: 0, face: x < W / 2 ? 1 : -1, hp: 100, act: null, stun: 0, shield: false, cd: 0, dash: 0 };
}

function newRound(s) {
  s.f = [newFighter(250), newFighter(550)];
  s.timer = ROUND_T;
  s.phase = 'intro';
  s.phaseT = INTRO_T;
}

function newMatch() {
  const s = { round: 1, wins: [0, 0], rematch: [false, false], winner: -1 };
  newRound(s);
  return s;
}

// Held input (x, up, down) persists; atk and dash are one-shot and cleared each step.
function blankInput() { return { x: 0, up: false, down: false, atk: null, dash: 0 }; }

function step(s, inp) {
  if (s.phase === 'intro') {
    if (--s.phaseT <= 0) s.phase = 'fight';
  } else if (s.phase === 'roundEnd') {
    if (--s.phaseT <= 0) {
      if (Math.max(...s.wins) >= 2) s.phase = 'matchEnd';
      else { s.round++; newRound(s); }
    }
  } else if (s.phase === 'matchEnd') {
    if (s.rematch[0] && s.rematch[1]) Object.assign(s, newMatch());
  } else {
    control(s.f[0], inp[0]);
    control(s.f[1], inp[1]);
    // Check both hits before applying either, so a trade on the same frame is fair.
    const h0 = checkHit(s.f[0], s.f[1]), h1 = checkHit(s.f[1], s.f[0]);
    if (h0) applyHit(s.f[0], s.f[1], h0);
    if (h1) applyHit(s.f[1], s.f[0], h1);
    move(s.f);
    if (--s.timer <= 0 || s.f[0].hp <= 0 || s.f[1].hp <= 0) endRound(s);
  }
  for (const i of inp) { i.atk = null; i.dash = 0; }
}

function control(f, i) {
  if (f.cd > 0) f.cd--;
  f.shield = false;
  if (f.stun > 0) { f.stun--; return; }
  if (f.act) return;
  if (f.dash > 0) { f.dash--; return; }
  f.vx = 0;
  if (i.down) { f.shield = true; return; }
  if (i.dash) { f.dash = DASH_T; f.vx = i.dash * DASH_V; return; }
  if (i.atk) {
    // A Special still on cooldown comes out as the normal attack.
    const special = i.atk.up && f.cd === 0;
    f.act = { k: (special ? 's' : '') + i.atk.k, special, t: 0, hit: false };
    if (special) f.cd = SPECIAL_CD;
    return;
  }
  f.vx = i.x * WALK;
}

// Advances the attack and returns its move if it connects this frame.
function checkHit(a, d) {
  if (!a.act) return null;
  const m = MOVES[a.act.k], t = ++a.act.t;
  const act = a.act;
  if (t >= m.start + m.active + m.rec) a.act = null;
  if (!act.hit && t > m.start && t <= m.start + m.active && Math.abs(d.x - a.x) <= HALF + m.reach) {
    act.hit = true;
    return { m, special: act.special };
  }
  return null;
}

function applyHit(a, d, { m, special }) {
  if (d.shield) {
    if (special) d.kb = a.face * KB_V;
    return;
  }
  d.hp = Math.max(0, d.hp - m.dmg);
  d.stun = STUN;
  d.act = null;
  d.dash = 0;
  d.vx = 0;
  d.kb = a.face * 4;
}

function move(fs) {
  const l = fs[0].x <= fs[1].x ? 0 : 1, L = fs[l], R = fs[1 - l];
  for (const f of fs) {
    f.x += f.vx + f.kb;
    f.kb *= 0.85;
    if (Math.abs(f.kb) < 0.5) f.kb = 0;
  }
  // Keep left/right order from before the move: Fighters never pass through each other.
  if (R.x - L.x < 2 * HALF) { const mid = (L.x + R.x) / 2; L.x = mid - HALF; R.x = mid + HALF; }
  if (L.x < HALF) { L.x = HALF; R.x = Math.max(R.x, 3 * HALF); }
  if (R.x > W - HALF) { R.x = W - HALF; L.x = Math.min(L.x, W - 3 * HALF); }
  L.face = 1;
  R.face = -1;
}

function endRound(s) {
  const a = s.f[0].hp, b = s.f[1].hp;
  s.winner = a === b ? -1 : a > b ? 0 : 1;
  if (s.winner >= 0) s.wins[s.winner]++;
  s.phase = 'roundEnd';
  s.phaseT = END_T;
}

if (typeof module !== 'undefined') module.exports = { newMatch, blankInput, step, MOVES, SPECIAL_CD, ROUND_T, W, HALF };
