// Small, terrain-seated oak leaves and spruce twigs gathered at the edge of
// the drained embankment. Kept behind the sealed run-off and spread by tree
// shade, slope and leaf-catching pockets, with no decals in the travel lane.
import { clearHarunaPlanting } from './reserves.mjs';
const mix = (a, b, t) => a + (b - a) * t;
const randomSequence = seed => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);

function litterBands(stems) {
  const size = 16, grid = new Map();
  for (const item of stems) {
    const key = Math.floor(item[0] / size) + 8192 * Math.floor(item[2] / size);
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(item);
  }
  return (x, z) => {
    let shelter = 0, oak = 0;
    const gx = Math.floor(x / size), gz = Math.floor(z / size);
    for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) {
      for (const [tx, , tz, h, , broadleaf] of grid.get(gx + u + 8192 * (gz + v)) ?? []) {
        const radius = .32 * h + 9, d = Math.hypot(x - tx, z - tz);
        const overlap = Math.max(0, 1 - d / radius);
        shelter += overlap;
        oak += broadleaf ? overlap : 0;
      }
    }
    return { shade: Math.min(1, shelter), deciduous: shelter ? oak / shelter : 0 };
  };
}

export function planHarunaDuff(track, surface, datum, stems, low) {
  const random = randomSequence(1069157), sample = litterBands(stems), patches = [];
  for (let s = 6; s < track.length; s += mix(5.2, 18.9, random())) {
    for (const side of [-1, 1]) {
      const p = track.sample(s);
      // Spread laterally across 4 m of the lower bank. Width of the
      // near edge varies where the concrete or branch drains begin.
      const d = track.width + mix(4.0, 8.6, random() ** 1.4);
      if (!clearHarunaPlanting(s, side * d, 2.6)) continue;
      const x = p.x + side * Math.cos(p.yaw) * d, z = p.z - side * Math.sin(p.yaw) * d;
      const { shade, deciduous } = sample(x, z);
      const dx = (surface(x + .75, z) - surface(x - .75, z)) / 1.5;
      const dz = (surface(x, z + .75) - surface(x, z - .75)) / 1.5;
      const slope = Math.hypot(dx, dz);
      if (shade < .23 || slope > 1.09 || (random() > .72 && shade < .65)) continue;
      const long = mix(1.9, 5.3, random()), width = mix(.52, 2.45, random());
      const old = random() < .65, radius = .55 + .60 * random();
      const leaves = [];
      const count = Math.floor(mix(23, 60, shade) * (low ? .43 : 1));
      for (let i = 0; i < count; i++) {
        const along = (random() + random() - 1) * long;
        const off = (random() + random() - 1) * width;
        const lx = x + along * Math.sin(p.yaw) + off * Math.cos(p.yaw);
        const lz = z + along * Math.cos(p.yaw) - off * Math.sin(p.yaw);
        if (datum.near(lx, lz).d <= track.width + 3.52) continue;
        const broad = random() < mix(.08, .88, deciduous);
        const length = mix(.027, broad ? .138 : .076, random() ** 1.25) * radius;
        const leafWidth = broad ? mix(.38, .67, random()) * length : mix(.13, .26, random()) * length;
        const curl = mix(.010, .045, random()) * radius;
        leaves.push([lx, lz, length, leafWidth, curl, random() * Math.PI * 2, +broad, +old, random()]);
      }
      if (leaves.length) patches.push({ s, leaves });
    }
  }
  return patches;
}

export function mountHarunaDuff(T, root, track, surface, datum, stems, low) {
  const patches = planHarunaDuff(track, surface, datum, stems, low);
  const old = new T.Color(0x492c1c), oak = new T.Color(0x9a724d);
  const cedar = new T.Color(0x60462d), faded = new T.Color(0x807c5f), leaf = new T.Color();
  const cloth = new T.MeshStandardMaterial({
    vertexColors: true, roughness: .94, side: T.DoubleSide, envMapIntensity: .16,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    name: 'Weathered leaves and cedar litter',
  });
  const cells = new Map();
  for (const { s, leaves } of patches) {
    const sector = Math.floor(s / 127);
    if (!cells.has(sector)) cells.set(sector, { position: [], colors: [], index: [] });
    const { position, colors, index } = cells.get(sector);
    for (const [x, z, len, width, curl, yaw, broad, stale, age] of leaves) {
      const sy = Math.sin(yaw), cy = Math.cos(yaw), start = position.length / 3;
      leaf.copy(broad ? oak : cedar).lerp(stale ? old : faded, .23 + .72 * age);
      const profile = broad && !low ? [
        [-.52, 0, .27],[-.22, -.43, .11],[.18, -.50, 0],[.53, -.022, 1.0],[.22, .37, .19],
        [-.14, .49, .4],[.01, .02, .38],
      ] : [[-.53,0,.16],[-.09,-.48,.11],[.52,0,.88],[-.01,.43,.16]];
      const segments = profile.length - 1;
      for (const [i, [u, v, lift]] of profile.entries()) {
        const px = x + u * len * cy - v * width * sy, pz = z + u * len * sy + v * width * cy;
        position.push(px, surface(px, pz) + .011 + curl * lift, pz);
        const sun = .65 + .47 * Math.sin(1.4 * i + age * 1.2) ** 2;
        colors.push(leaf.r * sun, leaf.g * sun, leaf.b * sun);
      }
      if (profile.length === 7) {
        for (let i = 0; i < segments; i++) index.push(start + i, start + (i + 1) % segments, start + segments);
      } else {
        index.push(start, start + 1, start + 2, start, start + 2, start + 3);
      }
    }
  }
  for (const {position, colors, index} of cells.values()) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const mesh = new T.Mesh(geometry, cloth);
    mesh.name = 'Haruna / trapped branches, cedar needles and oak litter';
    mesh.userData.range = low ? 37 : 53;
    mesh.receiveShadow = true;
    mesh.visible = false;
    root.add(mesh);
  }
  return patches.length;
}
