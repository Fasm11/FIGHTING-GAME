// Run: node test/sim.test.js
const assert = require('assert');
const { newMatch, blankInput, step, SPECIAL_CD } = require('../sim.js');

function fight() {
  const s = newMatch();
  s.phase = 'fight';
  return { s, inp: [blankInput(), blankInput()] };
}
const run = (s, inp, n) => { for (let i = 0; i < n; i++) step(s, inp); };

// Punch in range hits for 5 and stuns.
{
  const { s, inp } = fight();
  s.f[0].x = 300; s.f[1].x = 360;
  inp[0].atk = { k: 'punch', up: false };
  run(s, inp, 20);
  assert.strictEqual(s.f[1].hp, 95);
  assert.strictEqual(s.f[0].act, null, 'punch finished');
}

// Punch out of range misses.
{
  const { s, inp } = fight();
  inp[0].atk = { k: 'punch', up: false };
  run(s, inp, 20);
  assert.strictEqual(s.f[1].hp, 100);
}

// Shield blocks a normal hit with no knockback; a Special on a Shield knocks back.
{
  const { s, inp } = fight();
  s.f[0].x = 300; s.f[1].x = 360;
  inp[1].down = true;
  inp[0].atk = { k: 'kick', up: false };
  run(s, inp, 30);
  assert.strictEqual(s.f[1].hp, 100);
  assert.strictEqual(s.f[1].x, 360, 'no knockback from normal hit');
  inp[0].atk = { k: 'kick', up: true };
  run(s, inp, 50);
  assert.strictEqual(s.f[1].hp, 100);
  assert.ok(s.f[1].x > 400, 'Special pushed shielded fighter back, x=' + s.f[1].x);
}

// Special hits harder; a second Special on cooldown comes out normal.
{
  const { s, inp } = fight();
  s.f[0].x = 300; s.f[1].x = 360;
  inp[0].atk = { k: 'punch', up: true };
  run(s, inp, 40);
  assert.strictEqual(s.f[1].hp, 85);
  s.f[1].x = 360;
  inp[0].atk = { k: 'punch', up: true };
  run(s, inp, 20);
  assert.strictEqual(s.f[1].hp, 80, 'cooldown -> normal punch');
  assert.ok(SPECIAL_CD > 60);
}

// Dashing into each other never crosses.
{
  const { s, inp } = fight();
  s.f[0].x = 380; s.f[1].x = 440;
  inp[0].dash = 1; inp[1].dash = -1;
  run(s, inp, 15);
  assert.ok(s.f[0].x < s.f[1].x);
  assert.ok(s.f[1].x - s.f[0].x >= 50 - 1e-9);
}

// KO wins the Round; two Round wins end the Match; both rematch -> new Match.
{
  const { s, inp } = fight();
  s.f[1].hp = 0;
  step(s, inp);
  assert.deepStrictEqual(s.wins, [1, 0]);
  run(s, inp, 200); // round end + intro
  s.phase = 'fight'; s.f[1].hp = 0;
  step(s, inp);
  run(s, inp, 130);
  assert.strictEqual(s.phase, 'matchEnd');
  s.rematch = [true, true];
  step(s, inp);
  assert.deepStrictEqual(s.wins, [0, 0]);
  assert.strictEqual(s.phase, 'intro');
}

// Time out: more Health wins.
{
  const { s, inp } = fight();
  s.timer = 1; s.f[0].hp = 40; s.f[1].hp = 60;
  step(s, inp);
  assert.strictEqual(s.winner, 1);
}

console.log('all sim tests pass');
