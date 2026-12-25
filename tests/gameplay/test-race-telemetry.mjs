import assert from 'node:assert/strict';
import {createTelemetry} from '../../src/race/race-telemetry.mjs';
const t=createTelemetry();const base={x:0,z:0,speed:25,surface:'asphalt',impact:0};
for(let i=0;i<120;i++)t.tick({...base,z:i*25/120,drifting:i<60,boostActive:i<30,impact:i>40&&i<70?.2:0},1/120);
let m=t.snapshot();assert.equal(m.rail,1);assert.equal(m.peak,90);assert.ok(Math.abs(m.drift-.5)<1e-8);assert.ok(Math.abs(m.usedBoost-.25)<1e-8);assert.equal(m.offroad,0);
t.tick({...base,impact:.45,impactMaterial:'car'},1/120);assert.equal(t.snapshot().rail,1);
t.tick({...base,x:10000,surface:'grass'},1/120);assert.ok(t.snapshot().distance<26);assert.ok(t.snapshot().offroad>0);
t.reset();assert.deepEqual(t.snapshot(),{peak:0,rail:0,offroad:0,drift:0,distance:0,usedBoost:0});console.log('Race summaries: peak speed, event-debounced contact, drift, boost, off-road and reset PASS');
