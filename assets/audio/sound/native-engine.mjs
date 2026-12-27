// Runtime mixer for locally packaged Sound effects. Only a selected car is
// decoded. Playback never needs access to the generation service.
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
const smooth = (a, b, x) => {
  const f = clamp((x - a) / (b - a), 0, 1);
  return f * f * (3 - 2 * f);
};
const power = Math.sqrt;

// Keep a real section from the source and overlap a short, phase-matched edge.
// The last sample in the output leads directly into the first source sample
// after the head overlap, including stereo phase and nonperiodic texture.
export function prepareSlice(ctx, bank, region, loop) {
  const sampleRate = bank.sampleRate;
  const start = Math.round(region?.start * sampleRate);
  const end = Math.min(bank.length, Math.round(region?.end * sampleRate));
  const length = end - start;
  if (!Number.isInteger(start) || start < 0 || length < sampleRate * (loop ? .15 : .025) ||
      region.end > bank.duration + .035 ||
      (loop && (!Number.isFinite(region.rpm) || region.rpm < 500 || region.rpm > 11000)) ||
      (region.gain !== undefined && (!Number.isFinite(region.gain) || region.gain <= 0 || region.gain > 4))) {
    throw new Error('Invalid engine sound slice');
  }
  const channels = Array.from({length: Math.min(2, bank.numberOfChannels)}, (_, index) => bank.getChannelData(index));
  if (!loop) {
    const effect = ctx.createBuffer(channels.length, length, sampleRate);
    const attack = Math.max(1, Math.floor(.004 * sampleRate));
    const tail = Math.max(1, Math.floor(.022 * sampleRate));
    for (const [channel, source] of channels.entries()) {
      const output = effect.getChannelData(channel);
      for (let i = 0; i < length; i++) {
        const envelope = smooth(0, attack, i) * smooth(0, tail, length - 1 - i);
        output[i] = source[start + i] * envelope;
      }
    }
    return effect;
  }
  const overlap = Math.floor(.040 * sampleRate);
  const search = Math.floor(.038 * sampleRate);
  const step = Math.max(1, Math.round(sampleRate / 9600));
  const head = channels[0];
  let referencePower = 0;
  for (let i = 0; i < overlap; i += step) referencePower += head[start + i] ** 2;
  let join = end - overlap;
  let best = -Infinity;
  for (let trim = 0; trim <= search; trim += step) {
    const candidate = end - overlap - trim;
    let correlation = 0;
    let tailPower = 0;
    for (let i = 0; i < overlap; i += step) {
      const sample = head[candidate + i];
      correlation += head[start + i] * sample;
      tailPower += sample ** 2;
    }
    // Prefer a similar amplitude as well as phase, and settle ties near the end.
    const score = 2 * correlation / (referencePower + tailPower + 1e-12) - trim / search * .05;
    if (score > best) {
      join = candidate;
      best = score;
    }
  }
  const outputLength = join - start;
  const loopBuffer = ctx.createBuffer(channels.length, outputLength, sampleRate);
  const body = outputLength - overlap;
  for (const [channel, source] of channels.entries()) {
    const output = loopBuffer.getChannelData(channel);
    output.set(source.subarray(start + overlap, join));
    for (let i = 0; i < overlap; i++) {
      const f = .5 - .5 * Math.cos(Math.PI * i / (overlap - 1));
      output[body + i] = source[join + i] * (1 - f) + source[start + i] * f;
    }
  }
  return loopBuffer;
}

function regionWeights(group, rpm) {
  // Interpolate over RPM ratios. Both samples follow the live rpm even when
  // crossfading, so the transition changes timbre without two engine pitches.
  let right = group.findIndex(node => node.rpm > rpm);
  if (right < 0) right = group.length;
  if (right === 0) return [0, 0, 0];
  if (right === group.length) return [right - 1, right - 1, 0];
  const left = right - 1;
  const a = group[left].rpm;
  const b = group[right].rpm;
  return [left, right, smooth(0, 1, Math.log(rpm / a) / Math.log(b / a))];
}

function driveGroup(group, rpm, volume, slide) {
  const [left, right, ratio] = regionWeights(group, rpm);
  const trim = 1 + .16 * power(ratio * (1 - ratio));
  for (let i = 0; i < group.length; i++) {
    const node = group[i];
    const blend = i === left ? power(1 - ratio) : i === right ? power(ratio) : 0;
    if (blend > 0) slide(node.source.playbackRate, clamp(rpm / node.rpm, .52, 2.48), .018);
    slide(node.level.gain, blend * volume * node.gain / trim, .031);
  }
}

export function mountNativeEngine(ctx, bedOutput, eventOutput, spec, tuning = null) {
  const loaded = [];
  const unloaded = [];
  const active = new Set();
  const shots = new Map();
  const request = new AbortController();
  const induction = tuning?.induction ?? (spec.spool ? 'turbo' : 'na');
  const exhaust = tuning?.exhaust;
  let status = 'unloaded';
  let spoolNode,passSample=null;
  let reflectionTime = 0;
  const reflections = [];
  // The two return paths reuse the decoded engine. Predelay and absorption
  // follow the measured height of the nearest bank on each side of the car.
  // There is no feedback loop, and no delay buffers on the low path.
  function reflect(side, distance) {
    const delay = ctx.createDelay(.18);
    const wall = ctx.createBiquadFilter();
    wall.type = 'lowpass';
    wall.frequency.value = 1750;
    wall.Q.value = .55;
    const fader = ctx.createGain(), channel = ctx.createStereoPanner();
    fader.gain.value = 0;
    delay.delayTime.value = distance * 2 / 343;
    // The ground query below uses car-local positive x (driver's left).
    channel.pan.value = -.67 * side;
    body.connect(delay);
    delay.connect(wall);
    wall.connect(fader);
    fader.connect(channel);
    channel.connect(bedOutput);
    return {delay, wall, fader, channel};
  }
  function hillside(pose, ground, slide) {
    if (!ground || !ctx.createDelay || !ctx.createStereoPanner || ctx.currentTime < reflectionTime || !Number.isFinite(pose?.x)) return;
    reflectionTime = ctx.currentTime + .08;
    const dx = Math.cos(pose.yaw), dz = -Math.sin(pose.yaw);
    for (let i=0; i<2; ++i) {
      const side = i ? 1 : -1;
      let top = 0, distance = 19;
      for (const range of [8, 12, 18, 25]) {
        const y = ground(pose.x + side*dx*range,pose.z + side*dz*range);
        const obstruction = (y - pose.y - .45) / range;
        if (obstruction > top) { top=obstruction; distance=range; }
      }
      if (!reflections[i] && top <= .05) continue;
      const {delay, wall, fader} = reflections[i] ??= reflect(side, distance);
      const strength = smooth(.04, .48, top);
      if (strength) slide(delay.delayTime, 2*distance/343, .26);
      slide(wall.frequency, 1280+1120*strength, .18);
      slide(fader.gain, .16*strength*12/(distance+3), .14);
    }
  }
  const cutoff = ctx.createBiquadFilter();
  cutoff.type = 'lowpass';
  cutoff.frequency.value = 4500;
  cutoff.Q.value = .63;
  const presence = ctx.createBiquadFilter();
  presence.type = 'highshelf';
  presence.frequency.value = 2850;
  presence.gain.value = -1.5;
  const body = ctx.createBiquadFilter();
  body.type = 'highpass';
  body.frequency.value = 31;
  body.Q.value = .62;
  const impulseColour = ctx.createBiquadFilter();
  impulseColour.type = 'lowpass';
  impulseColour.frequency.value = 4800;
  impulseColour.Q.value = .63;
  const pan = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
  const eventPan = pan ? ctx.createStereoPanner() : null;
  const compressor = tuning && tuning.intakeId !== 'stock' && induction !== 'na' ? ctx.createBiquadFilter() : null;
  if (compressor) {
    compressor.type = 'bandpass';
    compressor.frequency.value = 3150;
    compressor.Q.value = .60;
    compressor.connect(cutoff);
  }
  cutoff.connect(presence);
  presence.connect(body);
  body.connect(pan ?? bedOutput);
  impulseColour.connect(eventPan ?? eventOutput);
  pan?.connect(bedOutput);
  eventPan?.connect(eventOutput);

  function loopNode(buffer, {rpm, gain = 1}, output = cutoff) {
    const source = ctx.createBufferSource();
    const level = ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    level.gain.value = 0;
    source.connect(level);
    level.connect(output);
    source.start();
    return {source, level, rpm, gain};
  }
  function clearLoops() {
    for (const node of [...loaded, ...unloaded, spoolNode]) {
      if (!node) continue;
      node.source.stop();
      node.source.disconnect();
      node.level.disconnect();
    }
    spoolNode = undefined;
    passSample = null;
    loaded.length = 0;
    unloaded.length = 0;
  }
  async function decode(source) {
    const response = await fetch(source.url, {signal: request.signal});
    if (!response.ok) throw new Error('Missing engine bank');
    const bytes = await response.arrayBuffer();
    if (request.signal.aborted || ctx.state === 'closed') return null;
    return ctx.decodeAudioData(bytes);
  }
  async function start() {
    if (status !== 'unloaded') return status;
    status = 'loading';
    try {
      const [bank, supplementary] = await Promise.all([
        decode(spec),
        tuning?.airBank ? decode(tuning.airBank).catch(() => null) : null
      ]);
      if (!bank || request.signal.aborted || ctx.state === 'closed') return status;
      const prepared = region => loopNode(prepareSlice(ctx, bank, region, true), region);
      for (const key of ['idle', 'low', 'mid', 'high']) {
        loaded.push(prepared(spec[key]));
      }
      const coasting = [spec.coast, ...(spec.unloaded ?? [])].sort((a, b) => a.rpm - b.rpm);
      for (const region of coasting) unloaded.push(prepared(region));
      for (const group of [loaded, unloaded]) {
        for (let i = 1; i < group.length; i++) {
          if (group[i].rpm <= group[i - 1].rpm) throw new Error('Engine sound RPM anchors overlap');
        }
      }
      for (const key of ['up', 'down', 'lift']) {
        const region = spec[key];
        shots.set(key, {buffer: prepareSlice(ctx, bank, region, false), gain: region.gain ?? 1});
      }
      const airSpec = supplementary ? tuning.airBank : spec;
      const airPCM = supplementary ?? bank;
      if (induction === 'turbo' && airSpec.vent) {
        const region = airSpec.vent;
        shots.set('vent', {buffer: prepareSlice(ctx, airPCM, region, false), gain: region.gain ?? 1});
      }
      if (induction !== 'na' && airSpec.spool) {
        spoolNode = loopNode(prepareSlice(ctx, airPCM, airSpec.spool, true), airSpec.spool, compressor ?? cutoff);
      }
      // A nearby car with this exact powerplant may tap the same decoded
      // loop, never the player's changing gain, pitch or source node.
      passSample = {buffer: loaded[2].source.buffer, rpm: loaded[2].rpm};
      status = 'ready';
    } catch {
      clearLoops();
      shots.clear();
      if (!request.signal.aborted) status = 'unavailable';
    }
    return status;
  }
  function update({rpm, redline, load, engineBrake, boostPressure, injection = 0, frontMounted, view, pose, ground, stagedTurboRpm}, slide) {
    if (status !== 'ready') return;
    hillside(pose,ground,slide);
    const nearIdle = .28 + .72 * smooth(loaded[0].rpm * 1.03, loaded[1].rpm, rpm);
    const rev = smooth(loaded[0].rpm, redline, rpm);
    const pedal = smooth(.04, .87, load);
    // A lightly loaded lift retains actual RPM, with the coast region replacing
    // part of the exhaust pressure. Keep idle stable under tiny pedal inputs.
    const first = unloaded[0].rpm;
    const last = unloaded.at(-1).rpm;
    const coverage = smooth(first * .57, first * .83, rpm) * (1 - smooth(last * 1.65, last * 2.3, rpm));
    const coastMix = .96 * coverage * smooth(.08, .55, engineBrake);
    // A metered bottle changes combustion load even on an NA engine.
    // Keep the donor's own firing clock and the separate turbo spool.
    const extraLoad = clamp(injection, 0, 1) * (.58 + .42 * pedal);
    const exhaustLevel = (.35 + .68 * pedal + .12 * engineBrake + .132 * extraLoad) * (.8 + .37 * rev);
    const close = view === 'low';
    const hood = view === 'hood', cabin = view === 'cockpit';
    const quarter = view === 'quarter';
    const distance = cabin ? .63 : hood ? (frontMounted ? .78 : .55) : close ? 1.10 : quarter ? .94 : 1;
    const volume = distance * exhaustLevel * (.70 + .30 * nearIdle) * (exhaust?.level ?? 1);
    driveGroup(loaded, rpm, volume * power(1 - coastMix), slide);
    driveGroup(unloaded, rpm, volume * power(coastMix), slide);
    if (spoolNode) {
      const second = stagedTurboRpm ? smooth(stagedTurboRpm-330,stagedTurboRpm+260,rpm) : 1;
      const boost = smooth(.10, .92, boostPressure)*(.57+.43*second);
      const belt = induction === 'supercharger';
      const custom = tuning && tuning.intakeId !== 'stock';
      const airLevel = custom ? (hood ? .50 : .38) : (hood ? .35 : .24);
      slide(spoolNode.level.gain, volume * boost * spoolNode.gain * airLevel, belt ? .033 : .053);
      const speed = belt ? clamp(rpm / (spoolNode.rpm * .82), .58, 1.63) : .76 + .27 * boost + .08 * second;
      slide(spoolNode.source.playbackRate, speed, belt ? .032 : .065);
      if (compressor) slide(compressor.frequency, belt ? 2050 + 2350 * rev : 2600 + 1040 * boost, .072);
    }
    const transmission = cabin ? .43 : hood ? (frontMounted ? .78 : .47) : close ? 1.06 : 1;
    slide(cutoff.frequency, transmission * (1900 + 3800 * pedal + 1150 * rev + 810 * extraLoad) * (exhaust?.cutoff ?? 1), .075);
    slide(presence.gain, -2.1 - 1.9 * rev - (cabin ? 2.4 : hood && !frontMounted ? 1.4 : 0) + (exhaust?.presence ?? 0), .12);
    slide(impulseColour.frequency, 4800 * transmission * (exhaust?.cutoff ?? 1), .075);
    if (pan) {
      const azimuth = cabin ? .055 : quarter ? -.22 : 0;
      slide(pan.pan, azimuth, .096);
      slide(eventPan.pan, azimuth, .096);
    }
  }
  function event(key, strength, delay, rate = 1) {
    const shot = shots.get(key);
    if (status !== 'ready' || !shot || strength <= 0 || active.size >= 5) return;
    const node = ctx.createBufferSource();
    const level = ctx.createGain();
    const entry = {node, level};
    const amount = key === 'vent' ? strength : strength * (exhaust?.transient ?? 1);
    level.gain.value = clamp(amount * shot.gain, 0, .92);
    node.playbackRate.value = rate;
    node.buffer = shot.buffer;
    node.connect(level);
    level.connect(impulseColour);
    node.onended = () => {
      active.delete(entry);
      node.disconnect();
      level.disconnect();
    };
    active.add(entry);
    node.start(ctx.currentTime + delay);
  }
  function clearEvents() {
    // A vent or downshift can outlive the pause fade and be frozen partway
    // through its clip. Retire the shot, keeping the decoded loop bank.
    const now = ctx.currentTime;
    for (const {node, level} of active) {
      level.gain.setTargetAtTime(0, now, .006);
      node.stop(now + .045);
    }
  }
  function dispose() {
    request.abort();
    status = 'disposed';
    clearLoops();
    for (const {node, level} of active) {
      node.onended = null;
      node.stop();
      node.disconnect();
      level.disconnect();
    }
    active.clear();
    shots.clear();
    for (const path of reflections) if (path) for (const node of Object.values(path)) node.disconnect();
    for (const node of [cutoff, presence, body, impulseColour, pan, eventPan, compressor]) node?.disconnect();
  }
  return {start, update, event, clearEvents, dispose, get status() { return status; }, get passSample() { return passSample; }};
}
