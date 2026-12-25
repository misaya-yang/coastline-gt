import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { mountVehicleCaptures } from '../../../assets/audio/captures/loader.mjs';
import { R8_CAPTURE } from '../../../assets/audio/captures/r8-engine.mjs';
import { parseEnginePCM, validateRecordedProfile } from '../../../assets/audio/recorded-engine.mjs';

const wav = await readFile(new URL('../../../assets/audio/captures/vehicle-events.wav', import.meta.url));
assert.equal(createHash('sha256').update(wav).digest('hex'),
  'accfe4c147fa56cbfea9a371203d3ae6fd919c93c4936873acd4a07db96f610d');
assert.equal(wav.readUInt32LE(24), 24000);
assert.equal(wav.readUInt32LE(40), 41472);
for (const frame of [0, 5375, 5376, 10655, 10656, 20735]) {
  assert.equal(wav.readInt16LE(44 + frame * 2), 0, 'Each edit has a zero-valued boundary');
}

const r8 = await readFile(new URL(R8_CAPTURE.url));
assert.equal(createHash('sha256').update(r8).digest('hex'),
  'c0580d63d6ced42e1a80d1fdc43485b6697c4f22dbb7004f209e9f2273c62fcb');
const pcm = r8.buffer.slice(r8.byteOffset, r8.byteOffset + r8.byteLength);
const r8Loops = parseEnginePCM(pcm, validateRecordedProfile(R8_CAPTURE), false);
assert.equal(r8Loops.length, 4);
for (const { hz, wave } of r8Loops) {
  const cycleCount = hz * wave.length / R8_CAPTURE.sampleRate;
  assert.ok(Math.abs(cycleCount - Math.round(cycleCount)) < 1e-5);
  const adjacentSteps = Array.from(wave.slice(1), (sample, i) => Math.abs(sample - wave[i]));
  adjacentSteps.sort((a, b) => a - b);
  const seam = Math.abs(wave[0] - wave.at(-1));
  assert.ok(seam < 1.25 * adjacentSteps[Math.floor(adjacentSteps.length * .99)]);
}

class Node {
  constructor() {
    this.playbackRate = { value: 1 };
    this.frequency = { value: 0 };
    this.Q = { value: 0 };
    this.gain = { value: 0 };
  }
  connect(output) { this.output = output; }
  disconnect() { this.output = null; }
  start(...args) { this.started = args; }
  stop() { this.stopped = true; }
}

const nodes = [];
const makeNode = () => {
  const node = new Node();
  nodes.push(node);
  return node;
};
const output = new Node();
const ctx = {
  currentTime: 3,
  async decodeAudioData() { return { numberOfChannels: 1, duration: .864, sampleRate: 48000 }; },
  createBufferSource: makeNode,
  createBiquadFilter: makeNode,
  createGain: makeNode,
};
const oldFetch = globalThis.fetch;
let loads = 0;
try {
  globalThis.fetch = async (url) => {
    assert.equal(url.href, new URL('../../../assets/audio/captures/vehicle-events.wav', import.meta.url).href);
    loads += 1;
    return { ok: true, arrayBuffer: async () => wav };
  };

  const capture = mountVehicleCaptures(ctx, output);
  assert.equal(loads, 0);
  assert.equal(capture.shift(.5), false, 'Can synthesize while capture is still loading');
  await Promise.all([capture.start(), capture.start()]);
  assert.equal(loads, 1);
  assert.equal(capture.shift(.5, true), true);
  assert.deepEqual(nodes[0].started, [3, 0, .224]);
  assert.equal(nodes[1].frequency.value, 4700);
  assert.equal(nodes[2].gain.value, .115);
  assert.equal(capture.shift(.5), false, 'One selector stroke at a time');
  nodes[0].onended();
  assert.equal(nodes[2].output, null);
  assert.equal(capture.shift(.5), true);
  assert.deepEqual(nodes[3].started, [3, .224, .220]);
  assert.equal(nodes[4].frequency.value, 3050);
  assert.equal(capture.release(.5), true);
  assert.deepEqual(nodes[6].started, [3, .444, .420]);
  assert.equal(nodes[7].frequency.value, 8400);

  capture.dispose();
  assert.equal(nodes[3].stopped, true);
  assert.equal(nodes[6].stopped, true);
  assert.equal(nodes[8].output, null);
  assert.equal(capture.release(1), false);

  globalThis.fetch = () => Promise.reject(new Error('offline'));
  const unavailable = mountVehicleCaptures(ctx, output);
  await unavailable.start();
  assert.equal(unavailable.release(1), false);
  unavailable.dispose();
} finally {
  globalThis.fetch = oldFetch;
}

console.log('V98 vehicle recordings verified — event boundaries, R8 loop seams, routing and disposal');
