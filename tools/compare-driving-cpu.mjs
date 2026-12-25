#!/usr/bin/env node
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync, writeFileSync} from 'node:fs';
import {arch, cpus, platform} from 'node:os';
import {dirname, resolve} from 'node:path';
import {performance} from 'node:perf_hooks';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const SELF = fileURLToPath(import.meta.url);
const FORMAT = 'coastline-gt.driving-cpu-v1';
const HZ = 120;
const dt = 1 / HZ;
const scenarios = [
  {id:'ginestre-classic', circuit:'ginestre', layout:'classic', car:'930', weather:'clear', advanced:false},
  {id:'ginestre-grand', circuit:'ginestre', layout:'grand', car:'f40', weather:'rain', advanced:true},
  {id:'bayin-grand', circuit:'bayin', layout:'grand', car:'r8', weather:'rain', advanced:true},
  {id:'akina-classic', circuit:'akina', layout:'classic', car:'gtr', weather:'fog', advanced:false},
  {id:'city-grand', circuit:'city', layout:'grand', car:'gt3', weather:'clear', advanced:true},
];

const canonical = value => JSON.stringify(value, (_, item) => {
  if (typeof item!=='number') return item;
  if (Object.is(item,-0)) return '<-0>';
  if (!Number.isFinite(item)) return '<'+String(item)+'>';
  return item;
});
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

async function fixture(root, selected, wheelDynamics) {
  const moduleAt = filename => import(pathToFileURL(resolve(root, filename)));
  const [T, {createVehicle}, {createTrack}, {postRegistry}] = await Promise.all([
    moduleAt('vendor/three/build/three.module.js'), moduleAt('src/driving/physics.mjs'),
    moduleAt('src/world/track.mjs'), moduleAt('src/world/roadside-posts.mjs'),
  ]);
  return selected.map(({id, circuit, layout, car, weather, advanced}) => {
    const track = createTrack(T, null, {circuitId:circuit, layout});
    assert.equal(track.layout, layout, id + ' did not load the requested layout');
    const posts = postRegistry(track);
    function stake(id, station, offset, height) {
      const p = track.sample(station);
      posts.add({id, x:p.x+offset*Math.cos(p.yaw), z:p.z-offset*Math.sin(p.yaw),
                 minY:p.y, maxY:p.y+height, radius:.0745, hit:false, hitBy(){}});
    }
    for (let i=0; i<Math.floor(track.length/20); i++) {
      for (const offset of [-7.1, 7.1]) stake(`${i}:${offset}`, 20*i+12, offset, .95);
    }
    // Fixture posts near the line exercise swept contacts without loading scenery.
    for (let i=0; i<8; i++) stake('contact:'+i, 32+i*9, i%2 ? -.25 : 1.3, 1);
    const assists = advanced ? {abs:true, tcs:true, esp:true, manual:false} : undefined;
    const build = advanced ? {suspension:'track', aero:'track', tires:'track', tune:{finalDrive:1.07}} : undefined;
    const vehicle = createVehicle(track, {model:car, weather, assists, build, roadsidePosts:true,wheelDynamics});
    assert.ok(Number.isInteger(vehicle.state.postHits), id + ' did not enable roadside contact');
    if (wheelDynamics) assert.equal(vehicle.state.wheels?.length,4,id+' did not enable four-wheel contact');
    return {id, track, posts, vehicle};
  });
}

function drive({track, posts, vehicle}, steps, digest) {
  let contacts=0, impactTicks=0, travel=0;
  const state = vehicle.state;
  const input = {throttle:0, brake:0, steer:0, handbrake:false, digitalSteer:false, boost:false};
  for (let j=0; j<steps; j++) {
    const leg = j%1536, i = Math.floor(j/1536);
    if (!leg) {
      posts.reset();
      vehicle.reset(i%5===0 ? 10 : track.length*((i*79)%100)/100);
    }
    const ahead = track.sample(state.s+12+Math.max(0,state.speed)*.45);
    const steer = Math.max(-1,Math.min(1,-wrap(Math.atan2(ahead.x-state.x,ahead.z-state.z)-state.yaw)*1.65));
    const target = 17+10*(Math.cos(leg/181)+1);
    input.steer = leg<480||leg>700 ? steer : Math.min(1,steer+.45);
    input.throttle = state.speed<target ? 1 : .22;
    input.brake = state.speed>target+3 ? .44 : 0;
    input.handbrake = leg===597||leg>632&&leg<639;
    input.boost = leg>530&&leg<555;
    const previous = state.postHits;
    vehicle.update(dt,input);
    contacts += Math.max(0,state.postHits-previous);
    if (state.impact>.1) impactTicks++;
    travel += Math.abs(state.speed)*dt;
    if (digest) digest.update(canonical(state));
  }
  return {contacts, impactTicks, travel};
}

function trace(pack, {traceSteps, projectionPoints}) {
  const hash = createHash('sha256');
  const stats = drive(pack, traceSteps, hash);
  for (let i=0; i<projectionPoints; i++) {
    const p = pack.track.sample(pack.track.length*i/projectionPoints);
    const side = (i*137%173)-86;
    hash.update(canonical(pack.track.project(p.x+side*Math.cos(p.yaw),p.z-side*Math.sin(p.yaw))));
  }
  return {scenario:pack.id, ...stats, digest:hash.digest('hex')};
}

async function worker(root, kind, options) {
  const packs = await fixture(root,options.scenarios,options.wheelDynamics);
  if (kind==='trace') return packs.map(pack => trace(pack,options));
  for (const pack of packs) drive(pack,options.warmup);
  const ms = [];
  for (let run=0; run<options.samples; run++) {
    const start=performance.now();
    for (const pack of packs) drive(pack,options.steps);
    ms.push(performance.now()-start);
  }
  return ms;
}

function median(samples) {
  const sorted = samples.slice().sort((a,b) => a-b), middle = Math.floor(sorted.length/2);
  return sorted.length%2 ? sorted[middle] : (sorted[middle-1]+sorted[middle])/2;
}

function measure(roots, options) {
  // Each worker warms its own V8 process. Trace hashing and module loading
  // sit outside the stopwatch, and ABBA balances order effects on the host.
  function run(key, kind) {
    const wheelDynamics=options.wheelOverhead&&key==='candidate';
    const result = execFileSync(process.execPath,[SELF,'--worker',roots[key],kind,
      JSON.stringify({...options,wheelDynamics})],{encoding:'utf8'});
    return JSON.parse(result);
  }
  const baseline = run('baseline','trace'), candidate = run('candidate','trace');
  const mismatches = baseline.flatMap((trace,i) => canonical(trace)===canonical(candidate[i]) ? [] : [trace.scenario]);
  const parity = {equal:mismatches.length===0, mismatches, baseline, candidate};
  if ((!parity.equal&&!options.wheelOverhead) || options.traceOnly) return {parity, timing:null};

  const repetitions = {baseline:[],candidate:[]};
  const order = ['baseline','candidate','candidate','baseline'].map(build => {
    const samples = run(build,'timings');
    repetitions[build].push(...samples);
    return {build, samplesMs:samples};
  });
  const stepsPerSample = options.steps*options.scenarios.length;
  function stats(build) {
    const ms = median(repetitions[build]);
    return {medianMs:ms, medianUsPerStep:ms*1000/stepsPerSample};
  }
  const baselineTiming=stats('baseline'), candidateTiming=stats('candidate');
  return {parity, timing:{
    stepsPerSample, order, baseline:baselineTiming, candidate:candidateTiming,
    medianPercentChange:100*(candidateTiming.medianMs/baselineTiming.medianMs-1),
  }};
}

function positive(name, value, allowZero=false) {
  const result = Number(value);
  if (!Number.isSafeInteger(result) || result<(allowZero?0:1)) throw new Error(`Invalid --${name}: ${value}`);
  return result;
}

function main() {
  const {values} = parseArgs({options:{
    baseline:{type:'string'}, candidate:{type:'string',default:REPO}, output:{type:'string'},
    scenario:{type:'string',multiple:true}, samples:{type:'string',default:'7'},
    steps:{type:'string',default:'36864'}, warmup:{type:'string',default:'18432'},
    'trace-steps':{type:'string',default:'18432'}, 'projection-points':{type:'string',default:'12000'},
    'trace-only':{type:'boolean'}, 'wheel-overhead':{type:'boolean'}, help:{type:'boolean'},
  }});
  if (values.help) {
    console.log(`Usage: node tools/compare-driving-cpu.mjs --baseline <checkout or static snapshot> [options]

--candidate <path>            Candidate tree (default: this repository)
--scenario <id>               Repeat to restrict the comparison
  ${scenarios.map(({id})=>id).join(', ')}
--samples <n>                 Samples in each ABBA block (default: 7)
--steps <n>                   Timed steps per scenario in a sample (default: 36864)
--warmup <n>                  Warm-up steps per scenario (default: 18432)
--trace-steps <n>              State updates per scenario hashed for parity (default: 18432)
--projection-points <n>        Point projections per scenario hashed for parity (default: 12000)
--trace-only                  Compare state and projection digests only
--wheel-overhead              Compare advanced and wheel modes within the candidate tree
--output <file>               Write driving-cpu-v1 JSON to a file (default: stdout)

Uses both trees' production routes and 120 Hz vehicle solver, including swept
contacts against fixture posts. Timings include the deterministic input loop.
The report includes scenario inputs, trace digests, raw ABBA timings and medians.
Behavior mismatches skip timing and return exit status 1 in snapshot comparisons.
Mode comparisons retain both different traces and run advanced against four-wheel physics.`);
    return;
  }
  const wheelOverhead=!!values['wheel-overhead'];
  if (wheelOverhead&&values.baseline) throw new Error('Use --candidate with --wheel-overhead.');
  if (!wheelOverhead&&!values.baseline) throw new Error('Pass --baseline <checkout or static snapshot>.');
  const ids = new Set(values.scenario ?? scenarios.map(({id})=>id));
  const selected = scenarios.filter(({id}) => ids.has(id));
  if (selected.length!==ids.size) throw new Error('Unknown scenario. Run with --help for the five IDs.');
  const roots = {baseline:resolve(values.baseline??values.candidate), candidate:resolve(values.candidate)};
  const options = {
    wheelOverhead, scenarios:wheelOverhead?selected.map(s=>({...s,advanced:true})):selected,
    steps:positive('steps',values.steps), samples:positive('samples',values.samples),
    warmup:positive('warmup',values.warmup,true), traceSteps:positive('trace-steps',values['trace-steps']),
    projectionPoints:positive('projection-points',values['projection-points'],true), traceOnly:!!values['trace-only'],
  };
  const result = {
    format:FORMAT, hz:HZ, roots, options,
    environment:{node:process.version, platform:platform(), arch:arch(), cpu:cpus()[0]?.model??null},
    ...measure(roots,options),
  };
  const json = JSON.stringify(result,null,2)+'\n';
  if (values.output) {
    mkdirSync(dirname(resolve(values.output)),{recursive:true});
    writeFileSync(values.output,json);
  } else {
    process.stdout.write(json);
  }
  if (!result.parity.equal&&!wheelOverhead) process.exitCode=1;
}

if (process.argv[2]==='--worker') {
  const [root,kind,json] = process.argv.slice(3);
  console.log(JSON.stringify(await worker(root,kind,JSON.parse(json))));
} else {
  main();
}
