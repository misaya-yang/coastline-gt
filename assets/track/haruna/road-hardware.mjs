const modelURL = new URL('./hardware.bin', import.meta.url);
const models = new WeakMap();

export function decodeHarunaHardware(T, buffer) {
  const view = new DataView(buffer);
  // Little-endian HRD1. Three parts, in the order written by Blender.
  if (view.byteLength < 28 || view.getUint32(0, true) !== 0x31445248)
    throw new Error('Haruna road hardware header');
  let offset = 4;
  const decode = () => {
    const count = view.getUint32(offset, true), indexCount = view.getUint32(offset + 4, true);
    offset += 8;
    if (!count || count > 6000 || indexCount % 3 || offset + count * 12 + indexCount * 2 > view.byteLength)
      throw new Error('Haruna road hardware size');
    const positions = new Float32Array(count * 3), normals = new Int16Array(count * 3);
    const indices = new Uint16Array(indexCount);
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < 3; j++) {
        positions[i * 3 + j] = view.getInt16(offset + j * 2, true) * .0001;
        normals[i * 3 + j] = view.getInt16(offset + 6 + j * 2, true);
      }
      offset += 12;
    }
    for (let i = 0; i < indexCount; i++) {
      indices[i] = view.getUint16(offset, true);
      if (indices[i] >= count) throw new Error('Haruna road hardware index');
      offset += 2;
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new T.BufferAttribute(normals, 3, true));
    geometry.setIndex(new T.BufferAttribute(indices, 1));
    geometry.computeBoundingSphere();
    return geometry;
  };
  const parts = {grate: decode(), shell: decode(), lens: decode()};
  if (offset !== view.byteLength) throw new Error('Haruna road hardware trailing bytes');
  return parts;
}

function at(track, station, lateral, elevation) {
  const p = track.sample(station);
  return [p.x + Math.cos(p.yaw) * lateral, elevation, p.z - Math.sin(p.yaw) * lateral];
}

export function mountHarunaHardware(T, group, track, {grate, shell, lens}) {
  const rail = track.railRanges, length = track.length;
  const drainPlacements = [];
  for (const q of track.gutterRanges) {
    // Existing channel bottom is 17.3 cm wide. Both grates sit inside it.
    for (const s of [q.start + 16, q.end - 14]) {
      drainPlacements.push({s, d: q.center, y: track.surfaceY(s, q.center) + .0035, pitch: true});
    }
  }
  const placed = [];
  for (const side of [-1, 1]) {
    for (const [begin, end] of rail[side]) {
      const start = begin * length, finish = end * length;
      for (let s = start + 9; s < finish - 5;) {
        const p = track.sample(s);
        const bend = Math.abs(Math.sin(track.sample(s + 10).yaw - track.sample(s - 10).yaw));
        // More frequent on the outside of a curve, fewer on the summit tangent.
        const channel = track.gutterAt(s);
        const outside = !channel || channel.side !== side;
        const tight = outside && bend > .33;
        const seat = track.reflectorSeat?.(start,finish,s,side) ??
          {s,d:side*8.11,y:p.y+.617,yaw:p.yaw};
        placed.push({...seat,amber:side===1});
        s += tight ? 10.9 : outside && bend > .14 ? 18.0 : 29.7;
      }
    }
  }
  const holder = new T.Group();
  holder.name = 'Haruna / precast drainage and reflective delineators';
  group.add(holder);
  const dummy = new T.Object3D();
  const saved = new T.Color();
  function batch(label, geometry, material, placements, visible=holder, origin=[0,0,0]) {
    const mesh = new T.InstancedMesh(geometry, material, placements.length);
    mesh.name = label;
    mesh.receiveShadow = true;
    for (let i = 0; i < placements.length; i++) {
      const {s, d, y, yaw, pitch, roll=0} = placements[i];
      const angle = yaw ?? track.sample(s).yaw;
      const slope = pitch ? Math.atan2(track.surfaceY(s + .2, d) - track.surfaceY(s - .2, d), .4) : 0;
      dummy.position.fromArray(at(track, s, d, y));
      dummy.position.x -= origin[0];
      dummy.position.y -= origin[1];
      dummy.position.z -= origin[2];
      dummy.rotation.set(-slope, angle, roll, 'YXZ');
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (pitch) {
        saved.setScalar(.76 + .24 * Math.sin(s * .83)**2);
        mesh.setColorAt(i, saved);
      }
    }
    mesh.computeBoundingSphere();
    visible.add(mesh);
  }
  batch('Haruna / seated slotted cast-iron grates', grate, new T.MeshStandardMaterial({
    color: 0x62615a, metalness: .47, roughness: .64, envMapIntensity: .37
  }), drainPlacements);
  const zinc = new T.MeshStandardMaterial({
    color: 0x999c92, metalness: .42, roughness: .68, envMapIntensity: .41
  });
  const materials = [0xdbddd2, 0xeab158].map(color => new T.MeshStandardMaterial({
    color, emissive: 0, metalness: .06, roughness: .38, envMapIntensity: .39
  }));
  const tiles = new Map();
  for (const p of placed) {
    const k = Math.floor(p.s / 142);
    if (!tiles.has(k)) tiles.set(k, []);
    tiles.get(k).push(p);
  }
  for (const [k, points] of tiles) {
    const station = track.sample((k + .5) * 142);
    const origin = [station.x,station.y,station.z];
    const part = new T.Group();
    const lod = new T.LOD();
    lod.position.fromArray(origin);
    lod.addLevel(part,0);
    lod.addLevel(new T.Group(),track.quickArt?156:211,.12);
    holder.add(lod);
    batch('Haruna / zinc reflector cups and mounting tabs',shell,zinc,points,part,origin);
    for (const amber of [false,true]) {
      batch('Glass studs and face reflectors / '+(amber?'amber':'white')+' prismatic discs',
        lens,materials[+amber],points.filter(p=>p.amber===amber),part,origin);
    }
  }
  track.harunaHardware = {grates: drainPlacements, reflectors: placed};
  return holder;
}

async function fetchModels(T) {
  const ctrl = new AbortController();
  const deadline = setTimeout(() => ctrl.abort(), 4200);
  try {
    const response = await fetch(modelURL, {signal: ctrl.signal});
    if (!response.ok) throw new Error('Haruna road hardware HTTP ' + response.status);
    return decodeHarunaHardware(T, await response.arrayBuffer());
  } finally {
    clearTimeout(deadline);
  }
}

export async function installHarunaRoadHardware(T, group, track) {
  if (!models.has(T)) models.set(T, fetchModels(T).catch(error => {
    models.delete(T);
    throw error;
  }));
  const parts = await models.get(T);
  if (group.parent) return mountHarunaHardware(T, group, track, parts);
}
