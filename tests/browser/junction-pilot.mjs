// Playwright loads this expression in the running game. The pilot follows a
// separate route survey. It never writes positions, timers or race state.
async ({run, speed, hz, seconds, coast}) => {
  const [T, {createTrack}, {VEHICLE_DYNAMICS}, {GAME_CATALOG}] = await Promise.all([
    import('three'), import('/src/world/track.mjs'), import('/src/driving/vehicle-specs.mjs'),
    import('/src/catalog/game-catalog.mjs')
  ]);
  const initial = __coastState();
  const {circuitId, layout, carModel: carId, weather, handling, grip} = initial;
  const track = createTrack(T, null, {circuitId, layout});
  const branches = track.branches ?? [];
  const car = VEHICLE_DYNAMICS[carId];
  const chosen = run === 'guard' ? branches.filter(b=>!b.deadEnd).slice(0,1) :
    branches.filter(b => run === 'main' ? false : ['recovery','return'].includes(run) ? b.deadEnd :
    ['shortcuts', 'race'].includes(run) ? !b.deadEnd : b.id === run);
  if (!branches.length || (run !== 'main' && !chosen.length)) throw Error('No matching branch for ' + run);
  if (circuitId === 'yunling' && (branches.filter(b => !b.deadEnd).length < 3 || !branches.some(b => b.deadEnd)))
    throw Error('Yunling requires at least three through routes and a signed dead end');
  if (circuitId === 'akina' && layout === 'grand' &&
      !['cedar','ridge'].every(id=>branches.some(b=>b.id===id && !b.deadEnd)))
    throw Error('Akina Twin Ridges needs both through routes');
  if (!hz && run !== 'return' && chosen.some(b=>b.deadEnd))
    throw Error('Use controlled input for a manual dead-end reset');
  const eventId = GAME_CATALOG.events.find(e=>e.circuitId===circuitId && e.mode==='time-trial').id;
  const key = GAME_CATALOG.recordKey({eventId, carId, weather, weatherSeed:initial.weatherSeed, handling, layout,
    wheelDynamics: grip === 'wheel', advanced: grip === 'advanced'});
  const edges = branches.map(({id, name, start, end, length, width, deadEnd, surface, sample}) =>
    ({id, name, start, end, length, width, deadEnd: !!deadEnd, surface, midpoint: sample(length / 2)}));
  const plan = {edges, key, selected: chosen.map(b => b.id), length: track.length, gates: track.checkpoints};
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const angle = v => Math.atan2(Math.sin(v), Math.cos(v));
  const distance = (a, b) => Math.hypot(a.x-b.x, a.z-b.z);
  // A metre-spaced road book, spliced in *physical* distance. In particular,
  // a dead end can be hundreds of metres deep while lap progress is frozen.
  function survey(take) {
    const path = [];
    let offset = 0;
    const append = (road, from, to) => {
      while (path.length < offset + to - from) {
        const s = from + path.length - offset;
        path.push({...road.sample(s), surface: road === track ? road.surfaceType?.(s) : road.surface});
      }
      offset += to - from;
    };
    // Return under forward power without resetting. Round the turning apron,
    // retrace its actual lane, then fit a tangent hairpin across the open Y.
    function turnaround(b) {
      const offsetBy = (p,d,yaw=p.yaw) => ({x:p.x+d*Math.cos(yaw), z:p.z-d*Math.sin(yaw)});
      const section = (length,sample) => append({surface:b.surface,sample},0,length);
      const radius = 6.7, top = b.length-16, apex = b.sample(top);
      if (b.halfWidthAt(top) < radius+car.half) throw Error('No turning apron on '+b.id);
      function taper(s,side) {
        const t = clamp(1-(top-s)/28, 0, 1);
        return offsetBy(b.sample(s), side*radius*t*t*(3-2*t));
      }
      section(top, d=>taper(d,-1));
      section(Math.PI*radius, d=>offsetBy(apex, radius, apex.yaw+Math.PI+d/radius));
      const r = 6;
      for (let d=0; d<=b.mouths[0].d; d+=.1) {
        const p=b.sample(d), centre=offsetBy(p,-b.side*r);
        const exit=track.projectMain(centre.x,centre.z);
        if (exit.lateral*b.side < r) continue;
        section(top-d, u=>taper(top-u,1));
        const start=p.yaw+Math.PI, sweep=angle(exit.yaw-start);
        section(r*Math.abs(sweep), u=>offsetBy(centre,-b.side*r,start+Math.sign(sweep)*u/r));
        return exit.s;
      }
      throw Error('No tangent into the shared roadway at '+b.id);
    }
    let s = 0;
    for (const b of take) {
      append(track, s, b.start);
      if (b.deadEnd && run === 'return') {s = turnaround(b); continue;}
      append(b, 0, b.length);
      if (b.deadEnd) return finish(true);
      s = b.end;
    }
    append(track, s, track.length+85);
    if (run === 'return') plan.returnDistance = offset-85;
    return finish(false);
    function finish(stopping) {
      const point = i => path[clamp(i, 0, path.length-1)];
      const heading = i => Math.atan2(point(i+3).x-point(i-3).x, point(i+3).z-point(i-3).z);
      // Back-propagate the braking distance ahead of each bend. The preview
      // changes only the pedal command, not speed or tyre grip.
      let limit = stopping ? 8 : speed/3.6;
      for (let i=path.length-1; i>=0; --i) {
        const turn = Math.abs(angle(heading(i+4)-heading(i-4))) / 8;
        const gravel = /gravel/i.test(path[i].surface);
        const lateral = (gravel ? 4.05 : 5.5) * (weather === 'rain' || weather === 'dynamic' ? .78 : 1);
        limit = Math.min(speed/3.6, Math.sqrt(lateral/Math.max(.0001, turn)), Math.sqrt(limit*limit + 7));
        path[i].limit = limit;
      }
      return {path, point};
    }
  }
  let route = survey(chosen), cursor = Math.round(initial.s);
  const pad = {id:'Junction standard gamepad', connected:true, index:0, mapping:'standard',
    axes:[0,0,0,0], buttons:Array.from({length:17}, () => ({value:0, pressed:false}))};
  Object.defineProperty(navigator, 'getGamepads', {configurable:true, value:()=>[pad,null,null,null]});
  function steer(q) {
    const [x,,z] = q.position, u = q.speed/3.6;
    let nearest = Infinity;
    for (let i=Math.max(0, cursor-4), stop=Math.min(route.path.length, cursor+16); i<stop; ++i) {
      const d = distance(route.path[i], {x,z});
      if (d < nearest) {cursor = i; nearest = d;}
    }
    const aim = route.point(cursor + Math.round((run === 'return' && u<8 ? 3.7 : 6)+.42*u));
    const error = angle(Math.atan2(aim.x-x, aim.z-z) - q.yaw);
    const curve = 2*Math.sin(error) / Math.max(4, distance(aim, {x,z}));
    const lock = .045 + car.lock/(1+(u/10.3)**1.42);
    const turn = clamp(-Math.atan(car.wheelbase*curve)/lock, -1, 1);
    const ahead = route.point(cursor + 6);
    const dv = Math.min(route.point(cursor).limit, ahead.limit) - u;
    let throttle = clamp(.11 + dv*.24, 0, 1), brake = clamp((-dv-.2)*.30, 0, .95);
    // Approach matched coasting tests under ordinary pedal control. Use
    // physical speed, never progress/time ratios on the shorter branch.
    for (const at of coast ?? []) {
      const gap = at-q.s;
      if (gap > 0 && gap < 120) {
        const diff = 15-u;
        throttle = Math.min(throttle, clamp(.09+.76*diff,0,1));
        brake = Math.max(brake, clamp(-.47*diff,0,.80));
      } else if (gap <= 0 && gap > -75) {
        const test = data.coasts[at] ??= [];
        if (!test.length || q.time-test[0].time < 2) {
          test.push({time:q.time, s:q.s, d:q.branchS, v:u, gear:q.gear, surface:q.roadSurface,
            position:q.position, throttle:q.throttle, brake:q.brake});
          throttle=brake=0;
        }
      }
    }
    pad.axes[0] = Math.abs(turn)<.002 ? 0 : Math.sign(turn)*(.13+.87*Math.abs(turn));
    for (const [i, value] of [[6,brake],[7,brake ? 0 : throttle]]) Object.assign(pad.buttons[i], {value,pressed:value>.5});
    return nearest;
  }
  const data = {plan, events:[], trace:[], segments:{}, coasts:{}, samples:[], pathMetres:0,
    maxPathError:0, peakImpact:0, maxAltitude:-Infinity, minAltitude:Infinity, surfaces:{}};
  const visited = new Set();
  const recovery = chosen.find(b=>b.deadEnd || run === 'guard');
  let last = null, lastStamp = null, pending = null, finished = false, restored = false;
  function poll(stamp) {
    const q = __coastState();
    if (q.mode === 'drive' && q.countdown > 0) {steer(q); return;}
    if (!['drive','finished'].includes(q.mode)) throw Error('Unexpected mode '+q.mode);
    if (!hz && lastStamp !== null) data.samples.push(stamp-lastStamp);
    lastStamp = stamp;
    const pathError = steer(q);
    const row = {time:q.time, s:q.s, branch:q.branchId, d:q.branchS, kmh:q.speed, position:q.position,
      checkpoint:q.checkpoint, progress:q.lapProgress, surface:q.roadSurface, flatMetres:q.telemetry.distance,
      impact:q.impact, throttle:q.throttle, brake:q.brake, steer:q.steer, accel:q.longitudinalAccel,
      camera:q.camera, pitch:q.cameraPitch, road:q.roadPitch, fov:q.cameraFov, seat:q.cockpit?.seat,
      wipe:q.cockpit?.wiper?.angle, rain:q.precipitation, wet:q.wetness, film:q.roadFilm,
      pools:q.puddles, pickup:q.waterPickup, sky:q.weatherLight?.sun, buffer:q.drawingBuffer, draws:q.drawCalls, triangles:q.triangles};
    const emit = (name, photo=false, detail={}) => {
      if (visited.has(name)) return;
      visited.add(name);
      const item = {name,...row,distance:data.pathMetres,...detail};
      data.events.push(item);
      if (hz && photo) {
        const cue = document.querySelector('#junctionCue');
        item.cue = cue && {visible:cue.checkVisibility({opacityProperty:true,visibilityProperty:true}),
          id:cue.dataset.branch, phase:cue.dataset.phase, text:cue.innerText};
        if (name.endsWith('-middle')) {
          if (circuitId === 'akina') {
            const road = track.branchById.get(q.branchId);
            const grade = (road.sample(q.branchS+5).y-road.sample(q.branchS-5).y)*10;
            item.terrain = {grade, height:q.altitude,
              label:document.getElementById('stageLabel').textContent,
              detail:document.getElementById('stageDetail').textContent};
          }
          const group = document.querySelector('#routeMap [data-map="branch"][data-branch="'+q.branchId+'"]');
          const line = group?.querySelector('path'), pin = document.getElementById('playerPin');
          if (line && pin) {
            const car = new DOMPoint().matrixTransform(pin.getScreenCTM());
            const scale = line.getScreenCTM(), length = line.getTotalLength();
            item.pinErrorPx = Math.min(...Array.from({length:129}, (_,i)=>{
              const p = line.getPointAtLength(i*length/128).matrixTransform(scale);
              return Math.hypot(car.x-p.x, car.y-p.y);
            }));
          }
        }
        pending = name;
      }
    };
    if (last) {
      const move = Math.hypot(...q.position.map((v,i)=>v-last.position[i]));
      if (move > 1.5+Math.max(q.speed,last.speed)/3.6*(q.time-last.time)) throw Error('Uncommanded relocation at '+q.s);
      data.pathMetres += move;
      if (q.checkpoint !== last.checkpoint) {
        const mark = track.checkpoints[last.checkpoint];
        const gateError = distance(track.sample(mark), {x:q.position[0],z:q.position[2]});
        if (q.checkpoint !== last.checkpoint+1 || gateError > 9 || q.branchId)
          throw Error('Gate skipped or credited remotely at '+q.s+' error '+gateError);
        emit('gate-'+q.checkpoint, false, {gateError, split:q.splitTime, clean:q.sector?.clean});
      }
      if (last.branchId !== q.branchId) {
        if (last.branchId) emit(last.branchId+'-left');
        if (q.branchId) emit(q.branchId+'-entered');
      }
    }
    row.distance = data.pathMetres;
    if (!data.trace.length || q.time-data.trace.at(-1).time >= .25) data.trace.push(row);
    data.maxPathError = Math.max(data.maxPathError, pathError);
    data.peakImpact = Math.max(data.peakImpact, q.impact);
    data.minAltitude = Math.min(data.minAltitude, q.altitude);
    data.maxAltitude = Math.max(data.maxAltitude, q.altitude);
    data.surfaces[q.roadSurface] = (data.surfaces[q.roadSurface]??0)+1;
    const active = branches.find(b=>b.id===q.branchId);
    if (active && !chosen.includes(active)) throw Error('Unintended detour into '+active.id);
    if (q.routeBlocked) throw Error('Legal route was disallowed at '+q.s+' on '+q.branchId);
    if (q.wrongWay || !q.onCourse || q.telemetry.offroad || q.postHits)
      throw Error('Wrong way, off road or post contact at '+q.s);
    if (q.impact > .05 && q.impactType !== 'car' && !(run !== 'return' && active?.deadEnd && q.branchS >= active.length-6))
      throw Error('Unexpected '+q.impactType+' impact at '+q.s);
    if (pathError > 6 || q.time > track.length/7) throw Error('Driver lost the intended line near '+q.s);
    for (const b of branches) {
      const measure = data.segments[b.id] ??= {};
      if (!measure.in && q.s >= b.start-45) {
        measure.in = row;
        emit(b.id+'-approach', run === 'main' || (run !== 'race' && chosen.includes(b)));
      }
      if (!b.deadEnd && !measure.out && q.s >= b.end+45) measure.out = row;
      if (active !== b) continue;
      if (q.branchS >= .50*b.length) emit(b.id+'-middle', run !== 'race');
      if (!b.deadEnd && q.branchS >= b.length-52) emit(b.id+'-merge', run !== 'race');
      if (b.deadEnd) {
        if (q.s > b.start+1 || q.checkpoint !== measure.in.checkpoint) throw Error('Dead end awarded lap progress');
        if (run === 'return') {
          if (q.branchS > b.length-12) emit(b.id+'-turn', true);
          if (q.branchS < b.length*.55 && Math.cos(q.yaw-b.sample(q.branchS).yaw) < -.7)
            emit(b.id+'-return', true);
        } else if (q.impact > .05) emit(b.id+'-stop', true, {material:q.impactType});
      }
    }
    last = q;
    if (q.mode === 'finished' || (seconds && q.time >= seconds)) {
      finished = true;
      data.end = q;
    }
  }
  window.junction = {
    data,
    resetAfterKey() {
      const q = __coastState();
      if (!recovery || restored || q.routeBlocked || q.branchId || q.s > recovery.start || q.s < recovery.start-25 ||
          q.checkpoint !== last.checkpoint || q.time < last.time || q.speed > .1)
        throw Error('Recovery left the branch at invalid station '+q.s);
      const expected = (q.s-initial.s)/(track.length-initial.s);
      if (Math.abs(q.lapProgress-expected)>1e-6)
        throw Error('Progress still credits the abandoned branch: '+q.lapProgress+' instead of '+expected);
      data.reset = {s:q.s, checkpoint:q.checkpoint, time:q.time, progress:q.lapProgress, position:q.position};
      if (run === 'guard') {data.end = q; finished = true; return;}
      route = survey([]); cursor = Math.round(q.s); restored = true; last = q;
    },
    tick() {
      pending = null;
      for (let i=0; i<50 && !finished && !pending; ++i) { advance(1, 1000/hz); poll(); }
      return {pending, finished};
    },
    live() {
      return new Promise((resolve,reject)=>{
        function frame(now) {
          try {
            poll(now);
            if (finished) resolve(); else requestAnimationFrame(frame);
          } catch (error) {reject(error);}
        }
        requestAnimationFrame(frame);
      });
    }
  };
  return plan;
}
