// Battered volcanic masonry and runoff channels on the outside of the
// fictional route's retained switchbacks. All positions use drawn terrain.
import { canLoadCoastal, coastalTexture } from './coastal-scans.mjs';

const mix = (a, b, t) => a + (b - a) * t;
const clamp = (x, low, high) => Math.max(low, Math.min(high, x));
const cross = ({ x, z, yaw }, offset) => [x + Math.cos(yaw) * offset, z - Math.sin(yaw) * offset];
const randomFor = seed => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const configurations = [
  { turn: 0, begin: -33, end: 22, reach: 2.7, drains: [-23, -8, 11] },
  { turn: 2, begin: -23, end: 27, reach: 2.1, drains: [-15, 6, 20] },
  { turn: 4, begin: -32, end: 30, reach: 2.9, drains: [-25, -7, 17] },
  // Footer below the exposed northeast cut, clear of the existing frames.
  { turn: 5, apex: 3322, side: 1, begin: -19, end: 24, reach: 3.9, drains: [-10, 14] },
];

export function planHarunaRetaining(track, surface, datum) {
  if (track.circuitId !== 'akina') return [];
  return configurations.flatMap(({ turn, begin, end, reach, drains, ...cut }) => {
    const { apex, side } = track.gutterRanges[turn] ?? cut, outward = -side;
    const start = apex + begin, finish = apex + end;
    const bankAt = s => {
      const sample = track.sample(s);
      const footOffset = 12.15 + .48 * Math.sin((s - apex) / 12 + turn * .7);
      const [x, z] = cross(sample, footOffset * outward);
      const [bx, bz] = cross(sample, (footOffset + reach) * outward);
      return { foot: surface(x, z), back: surface(bx, bz), sample, offset: footOffset };
    };
    const sections = Math.ceil((finish - start) / 2.15);
    const spacing = (finish - start) / sections;
    // The survey beneath the wall often jumps at the two legs of a
    // hairpin. Fit the masonry coping to the longitudinal road grade and
    // bury its footing into the short dips instead of lifting the cut.
    const beds = Array.from({ length: sections + 1 }, (_, i) => bankAt(start + spacing * i));
    const offsets = beds.map(({ back, sample }) => back - sample.y).sort((a, b) => a - b);
    const reveal = clamp(offsets[Math.floor(offsets.length * .70)] + .26, -.84, .88);
    const station = s => {
      const { foot, back, sample, offset } = bankAt(s);
      const endDist = Math.min(s - start, finish - s);
      const t = clamp(endDist / 7.6, 0, 1);
      const crest = mix(foot - .14, sample.y + reveal, t * t * (3 - 2 * t));
      return { foot: Math.min(foot - .18, crest - .035), crest, back: back - .10, sample, offset };
    };
    // Guard against a nearby leg when track geometry is edited. Both faces,
    // the drain tread, and the buried end return stay beyond the paved road.
    for (let s = start; s <= finish; s += 1.4) {
      const { offset, sample } = station(s);
      for (const d of [offset - .85, offset + reach]) {
        const [x, z] = cross(sample, d * outward);
        if (datum.near(x, z).d < track.width + 3.1) return [];
      }
    }
    return [{ turn, start, finish, outward, reach, station, outlets: drains.map(d => apex + d) }];
  });
}

function wallMesh(T, buffers) {
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(buffers.p, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(buffers.c, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(buffers.uv, 2));
  geo.setIndex(buffers.i);
  if (buffers.wallFaces) geo.userData.wallFaces = new Uint32Array(buffers.wallFaces);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function retainingGeometry(T, plan, surface) {
  const rock = { p: [], c: [], uv: [], i: [] }, core = { p: [], c: [], uv: [], i: [], wallFaces: [] };
  const ironwork = { p: [], c: [], uv: [], i: [] };
  const fill = { p: [], c: [], uv: [], i: [] };
  const stonePalette = [0xc3c5b4, 0xb9bcae, 0xcbc4b5, 0xaab3a7, 0xb7baa7, 0xbab6a6].map(n => new T.Color(n));
  const concrete = new T.Color(0x6a6e64), mortar = new T.Color(0x56594e);
  const steel = new T.Color(0x5b6360), wet = new T.Color(0x373e3c), soil = new T.Color(0x535447);
  const rnd = randomFor(85234 + 9071 * plan.turn);
  const { start, finish, station, reach, outward } = plan;
  function corner(s, fraction, shift = 0) {
    const { foot, crest, sample, offset } = station(s);
    const height = mix(foot, crest, fraction);
    const d = offset + .19 * (height - foot) + shift;
    const [x, z] = cross(sample, d * outward);
    return [x, height, z];
  }
  function add(buffers, points, s, color, shade, tile = -1, inset = .12) {
    const base = buffers.p.length / 3;
    for (const [i, [x, y, z]] of points.entries()) {
      buffers.p.push(x, y, z);
      buffers.c.push(color.r * shade[i], color.g * shade[i], color.b * shade[i]);
      if(tile>=0){
        const u=i===1||i===2?1-inset:inset;
        const v=i>=2?inset:1-inset;
        buffers.uv.push((tile%4+u)*.25,1-(Math.floor(tile/4)+v)*.5);
      }else{
        buffers.uv.push((s + (i === 1 || i === 2 ? .6 * Math.hypot(x - points[0][0], z - points[0][2]) : 0)) * .53, y * .83);
      }
    }
    buffers.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const count = Math.ceil((finish - start) / .66);
  const bins = Array.from({ length: count + 1 }, (_, i) => {
    const s = mix(start, finish, i / count);
    const f = station(s), [bx, bz] = cross(f.sample, (f.offset + reach) * outward);
    const bottom = corner(s, 0, .068), top = corner(s, 1, .018);
    const copingFront = [top[0], top[1] + .065, top[2]];
    const capBack = corner(s, 1, .315);
    capBack[1] += .055;
    const back = [bx, f.back, bz];
    // V-pan picks up wall runoff, with a raised curb at the apron edge.
    const channel = [-.82, -.72, -.47, -.30, -.22].map((q, i) => {
      const [x, z] = cross(f.sample, (f.offset + q) * outward);
      const y = surface(x, z) + [.075, .120, .016, .030, .101][i];
      return [x, y, z];
    });
    return { s, core: [bottom, top, copingFront, capBack], back, channel };
  });
  for (let i = 1; i < bins.length; i++) {
    const a = bins[i - 1], b = bins[i];
    const first = core.p.length / 3;
    core.wallFaces.push(first, first+1, first+3, first+2);
    const stains = s => .87 + .18 * Math.sin(s * .153) + .08 * Math.sin(s * 1.58);
    for (let j = 1; j < 4; j++) {
      add(core, [a.core[j - 1], b.core[j - 1], b.core[j], a.core[j]], a.s, j === 1 ? mortar : concrete,
        j === 1 ? [.61, .61, .87, .87] : [stains(a.s), stains(b.s), stains(b.s) * .91, stains(a.s) * .91]);
    }
    add(fill, [a.core[3], b.core[3], b.back, a.back], a.s, soil,
      [stains(a.s) * .84, stains(b.s) * .84, .88, .88]);
    for (let j = 1; j < 5; j++) {
      add(core, [a.channel[j - 1], b.channel[j - 1], b.channel[j], a.channel[j]], a.s,
        j === 3 ? wet : concrete, j === 3 ? [.68, .78, .82, .70] : [1.20, 1.14, .82, .85]);
    }
  }
  // Stones follow the wall batter with irregular running bond and chipped
  // bevels. A low stepped connection is exposed where the terrain drops away.
  const layers = 6;
  for (let row = 0; row < layers; row++) {
    let s = start + .10 + (row % 2) * .29;
    while (s < finish - .22) {
      const length = Math.min(finish - s - .13, mix(.32, .91, rnd()));
      const j = .008 + rnd() * .017, h = .009 + rnd() * .013;
      const outset = .052 + .064 * rnd();
      const color = stonePalette[Math.floor(rnd() * stonePalette.length)];
      const foot = (row + .058) / layers + j, head = (row + .935) / layers - j;
      const middle = s + length * .50;
      const supports = station(middle);
      if (length > .15 && supports.crest - supports.foot > .31) {
        const base = [
          corner(s + .02, foot + h),
          corner(s + length - .02, foot),
          corner(s + length - .02, head - h),
          corner(s + .02, head),
        ];
        const shear = (rnd() - .5) * Math.min(.20, length * .24);
        const facet = [
          corner(s + .045 - shear * .22, foot + .024 + h, -outset),
          corner(s + length - .040 - shear * .12, foot + .025, -outset),
          corner(s + length - .091 + shear, head - .026 - h, -outset * .90),
          corner(s + .092 + shear * .51, head - .026, -outset * .82),
        ];
        const tint = (.93 + .16 * rnd()) * (row === 0 ? .76 : 1);
        const tile=Math.floor(rnd()*8);
        add(rock, facet, s, color, [tint * .88, tint * .90, tint * 1.08, tint * 1.04], tile);
        for (let k = 0; k < 4; k++) {
          const next = (k + 1) % 4;
          const face = k === 2 ? tint * 1.22 : tint * .64;
          add(rock, [base[k], base[next], facet[next], facet[k]], s, color,
            [face, face, face * .96, face * .96], tile,.23);
        }
      }
      s += length + .018 + .046 * rnd();
    }
  }
  for (const s of plan.outlets) {
    const f = station(s);
    const channelPoint = (u, d, rise) => {
      const k = station(s + u), [x, z] = cross(k.sample, (k.offset + d) * outward);
      return [x, surface(x, z) + rise, z];
    };
    // Recessed cast-iron bars interrupt the open channel at each inlet.
    // They remain clear of the original roadside U-channel inside the turn.
    for (let j = -4; j <= 4; j++) {
      const a = j * .074, b = a + .030;
      add(ironwork, [channelPoint(a, -.71, .102), channelPoint(b, -.71, .102),
        channelPoint(b, -.24, .095), channelPoint(a, -.24, .095)], s + a, steel, [.87, .89, 1, 1]);
    }
    const height = clamp(.31 / (f.crest - f.foot), .11, .46);
    const center = corner(s, height, -.139);
    const ring = Array.from({ length: 10 }, (_, i) => {
      const angle = i * Math.PI / 5, p = corner(s + .116 * Math.cos(angle), height, -.145);
      p[1] += .071 * Math.sin(angle);
      return p;
    });
    const dark = new T.Color(0x1d2726);
    for (let i = 0; i < 10; i++) {
      const a = ring[i], b = ring[(i + 1) % 10];
      const collar = p => p.map((x, j) => mix(center[j], x, 1.21));
      add(ironwork, [center, a, b, center], s, dark, [1, 1, 1, 1]);
      add(ironwork, [a, collar(a), collar(b), b], s, steel, [.72, 1.05, 1.05, .75]);
    }
  }
  return [wallMesh(T, core), wallMesh(T, rock), wallMesh(T, ironwork), wallMesh(T, fill)];
}

export function installHarunaRetaining(T, parent, { track, groundY, datum }) {
  const surface = groundY.rendered || groundY;
  const plan = planHarunaRetaining(track, surface, datum);
  const root = new T.Group();
  root.name = 'Haruna / masonry and cut drainage';
  parent.add(root);
  const material = opts => new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, ...opts });
  const backing = material({ roughness: .96, envMapIntensity: .24 });
  const stone = material({ roughness: .92, envMapIntensity: .27 });
  const drains = material({ roughness: .63, metalness: .38, envMapIntensity: .33 });
  const backfill = material({ roughness: .99, envMapIntensity: .16 });
  const panels = plan.map(wall => {
    const objects = retainingGeometry(T, wall, surface).map((geometry, i) => {
      const mesh = new T.Mesh(geometry, [backing, stone, drains, backfill][i]);
      mesh.name = ['Haruna bank / seated coping and drain', 'Haruna bank / battered volcanic masonry',
        'Haruna bank / grilles and weep mouths', 'Haruna bank / weathered soil and rock backfill'][i];
      mesh.receiveShadow = true;
      root.add(mesh);
      return mesh;
    });
    return { objects, center: objects[0].geometry.boundingSphere };
  });
  const ready = canLoadCoastal() && plan.length
    ? Promise.all([
      coastalTexture(T, 'regions/bedrock-albedo.webp', true, true),
      coastalTexture(T, 'regions/bedrock-normal.webp', false, true),
      coastalTexture(T, 'haruna-masonry/volcanic-color.webp'),
      coastalTexture(T, 'haruna-masonry/volcanic-normal.webp', false),
      coastalTexture(T, 'haruna-masonry/volcanic-rough.webp', false),
    ]).then(([map, normal, color, basalt, roughness]) => {
      stone.map = color;
      stone.normalMap = basalt;
      stone.roughnessMap = roughness;
      stone.normalScale.set(.66, .66);
      stone.needsUpdate = true;
      backfill.map = map;
      backfill.normalMap = normal;
      backfill.normalScale.set(.32,.32);
      backfill.needsUpdate = true;
    }).catch(err => console.warn('Haruna stone maps unavailable', err)) : Promise.resolve();
  function update(camera) {
    if (!camera?.position) return;
    const p = camera.position;
    for (const { objects, center: { center, radius } } of panels) {
      const distance = Math.hypot(center.x - p.x, center.z - p.z) - radius;
      for (let i = 0; i < objects.length; i++) objects[i].visible = distance < [192, 112, 78, 153][i];
    }
  }
  return { root, plan, update, ready };
}
