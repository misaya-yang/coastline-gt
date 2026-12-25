// Hardware-free checks of the actual Coastline GT circuit. The fixture follows
// the road with keyboard commands and starts each probe from a stationary car.
// No direct state injection, spline-bound motion, or rendering/performance claim.
import assert from 'node:assert/strict';
import * as T from '../../vendor/three/build/three.module.js';
import { createTrack } from '../../src/world/track.mjs';
import { createVehicle } from '../../src/driving/physics.mjs';

const track = createTrack(T), hz = 120, dt = 1 / hz;
const degrees = radians => radians * 180 / Math.PI;
const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
const delta = (a, b) => ((a - b + 1.5 * track.length) % track.length) - .5 * track.length;
const rnd = n => +n.toFixed(2);
const tick = (car, input) => car.update(dt, { digitalSteer: true, ...input });
function keyboardFollower(q, target, longer = 0) {
  const aim = track.sample(q.s + 9 + longer + .52 * Math.max(0, q.speed));
  const err = angle(q.yaw - Math.atan2(aim.x - q.x, aim.z - q.z));
  return { steer: Math.abs(err) < .010 ? 0 : Math.sign(err),
    throttle: q.speed < target ? 1 : 0, brake: q.speed > target + 2 ? 1 : 0 };
}
function turnAt(entry) {
  return -Math.sign(angle(track.sample(entry + 22).yaw - track.sample(entry + 2).yaw));
}
function drift(model, entry, { shift = true, gas = true, catchSlide = true } = {}) {
  const car = createVehicle(track, { model }), q = car.state;
  car.reset(entry - 106);
  const target = 19.8;
  let key = 0;
  for (let i = 0; delta(q.s, entry) < 0 && i < 1600; i++) {
    const input = keyboardFollower(q, target);
    if (i % 12 === 0) key = input.steer;
    tick(car, { ...input, steer: key });
  }
  assert.ok(delta(q.s, entry) >= 0 && q.speed > 17, 'must drive to corner entry');
  const kmh = q.speed * 3.6;
  const turn = turnAt(entry);
  assert.notEqual(turn, 0, 'fixture contains a real bend');
  const startShift = 9, endShift = 45, counterAt = 86, endCounter = 150;
  let peak = 0, release = 0, balance = 0, aboveNine = 0, driftHUD = 0, recover = -1, calm = 0, overshoot = 0,
    impact = 0, edge = 0, kmhBeforeCounter = 0;
  for (let i = 0; i < 390; i++) {
    // Boolean inputs only: turn in, pull Shift for 0.30s, then keep W.
    // Stay on the same steering key for 100ms more; let the slide develop
    // briefly on gas, then countersteer out. No duty-cycle tapping needed.
    let input = { throttle: 1, steer: turn, handbrake: shift && i >= startShift };
    if (i >= endShift && i < counterAt) input = { throttle: Number(gas), steer: i < endShift + 12 ? turn : 0 };
    if (i >= counterAt && i < endCounter) input = { throttle: Number(gas), steer: catchSlide ? -turn : 0 };
    if (i >= endCounter) {
      input = keyboardFollower(q, target + 2);
      if ((i - endCounter) % 12 === 0) key = input.steer;
      input.steer = key;
    }
    const before = q.s;
    tick(car, input);
    assert.ok(Math.abs(delta(q.s, before)) < 3, 'no resets during the manoeuvre');
    const slip = degrees(q.driftAngle), abs = Math.abs(slip);
    if (i < counterAt) peak = Math.max(peak, abs);
    if (i === endShift - 1) release = abs;
    if (i === counterAt - 1) { balance = abs; kmhBeforeCounter = q.speed * 3.6; }
    if (i >= endShift && i < counterAt) { aboveNine += Number(abs > 9); driftHUD += Number(q.drifting); }
    if (i >= counterAt) {
      calm = abs < 3 ? calm + 1 : 0;
      if (calm === 15 && recover < 0) recover = (i - counterAt - calm + 1) * dt;
      if (i < endCounter) overshoot = Math.max(overshoot, slip * turn);
    }
    impact = Math.max(impact, q.impact);
    edge = Math.max(edge, Math.abs(q.lateral));
  }
  return { model, entry, turn, kmh, peak, release, balance, kmhBeforeCounter, sustain: aboveNine * dt, driftHUD: driftHUD * dt,
    recover, overshoot, impact, edge };
}

const both = [];
for (const model of ['930', 'svj']) for (const entry of [632, 1160]) {
  const a = drift(model, entry);
  const coast = drift(model, entry, { gas: false });
  const noShift = drift(model, entry, { shift: false });
  const noCounter = drift(model, entry, { catchSlide: false });
  assert.ok(a.peak >= 16 && a.peak <= 33 && a.release > 6, JSON.stringify(a));
  assert.ok(a.sustain >= .25 && a.driftHUD > .19, 'slide visibly persists after releasing Shift');
  assert.ok(a.balance > coast.balance + 5 && a.balance > noShift.balance + 9, 'throttle sustains a real Shift slide, not ordinary turning');
  assert.ok(a.kmhBeforeCounter > a.kmh * .79, 'releasing Shift retains exit speed');
  assert.ok(a.recover > .18 && a.recover < .59 && a.overshoot < 4, 'countersteer catches, no snap into reverse slide');
  assert.ok(noCounter.recover === -1 || a.recover + .04 < noCounter.recover, 'catch is not a canned time-to-recovery');
  assert.ok(a.edge < track.width && a.impact === 0, 'complete bend without riding or crossing the guardrail');
  both.push({ car: model, atM: entry, turn: a.turn, entryKmh: rnd(a.kmh), driftDeg: rnd(a.peak), afterShiftSeconds: rnd(a.sustain),
    coastDeg: rnd(coast.balance), noShiftDeg: rnd(noShift.balance), catchSeconds: rnd(a.recover), maxLateralM: rnd(a.edge) });
}
assert.equal(turnAt(632), -turnAt(1160), 'covers both hands of corner');

function escape(start, side, direction, model) {
  const car = createVehicle(track, { model }), q = car.state;
  car.reset(start);
  let key = 0;
  for (let i = 0; delta(q.s, start) < 70 && i < 1500; i++) {
    const input = keyboardFollower(q, 14, 2);
    if (i % 12 === 0) key = input.steer;
    tick(car, { ...input, steer: key, brake: q.speed > 14.65 ? .27 : 0 });
  }
  assert.ok(delta(q.s, start) >= 69.9);
  for (let i = 0; q.impact < .06 && i < 190; i++) tick(car, { throttle: 1, steer: -side });
  assert.ok(q.impact >= .06 && Math.sign(q.lateral) === side && track.hasRail(q.s, side), 'start from a real rail impact');
  const atM = q.s, lat = q.lateral;
  let clear = -1, peakAfter = 0;
  for (let i = 0; i < 100; i++) {
    tick(car, { throttle: 1, steer: direction * side });
    assert.ok(track.hasRail(q.s, side), 'rail is present throughout and cannot explain release by ending');
    if (clear < 0 && q.lateral * side < track.width - 1) clear = (i + 1) * dt;
    if (i >= 74) peakAfter = Math.max(peakAfter, q.impact);
  }
  return { atM, lat, clear, travelled: delta(q.s, atM), after: q.lateral, peakAfter };
}
const rail = [];
for (const [start, side, model] of [[80, 1, '930'], [190, -1, 'svj'], [985, 1, '930']]) {
  const a = escape(start, side, 1, model), b = escape(start, side, -1, model);
  assert.equal(a.atM, b.atM);
  assert.ok(a.clear > 0 && a.clear < .62 && a.travelled > 6 && a.peakAfter < .04, JSON.stringify(a));
  assert.ok(b.clear === -1 && (b.after-a.after)*side > 1.5, 'holding into the rail does not achieve the escape: '+JSON.stringify({a,b}));
  rail.push({ car: model, railAtM: rnd(a.atM), side, releaseSeconds: rnd(a.clear), releaseOffsetM: rnd(a.after), continuedIntoRailM: rnd(b.after) });
}
console.log(JSON.stringify({ digitalCornerSequence: both, realGuardrail: rail }, null, 2));
