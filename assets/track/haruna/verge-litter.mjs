import {coastalTexture} from '../../terrain/coastal-scans.mjs';
import {harunaEdgeOffset} from './road-section.mjs';

const photo = new WeakMap();
const random = seed => () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const palette = [0xdccd9f, 0xe2bd8c, 0xc4b685, 0xf0d7a3, 0xafba89, 0xaea28f, 0xd5c7ad];

export function scatterHarunaLitter(T, group, track, map, low) {
  const rand = random(213947);
  const colors = palette.map(c => new T.Color(c));
  const material = new T.MeshStandardMaterial({
    map, roughness: .92, metalness: 0, envMapIntensity: .20, vertexColors: true,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
  });
  const bins = new Map();
  let pieces = 0;
  for (const side of [-1, 1]) {
    for (let station = 9; station < track.length - 7; station += 1.5 + rand() * 4.3) {
      const q = track.gutterAt(station);
      const edge = Math.abs(harunaEdgeOffset(track, station, side));
      const toe = .5+.5*Math.sin(station*.071+side*.84+.71*Math.sin(station*.133-side));
      const channel = q?.side === side;
      const sweeps = 1 + Math.floor((channel?1.7:1.1)*rand()+.4*toe);
      if (rand() > .27 + toe*.69) continue;
      for (let j = 0; j < sweeps; j++) {
        const centre = station + 1.21*(rand()-.5);
        const begin = (channel?5.55:edge+.20) + rand()*(channel?.32:.46);
        const loose = (low?2:4) + Math.floor((low?6:12)*toe*rand()) + (channel?(low?1:5):0);
        for (let i = 0; i < loose; i++) {
          const s = centre + (rand()-.5)*(1.22+toe*2.84);
          const d = side * (begin + (rand()-.3)*.40);
          if (Math.abs(d) > 6.08) continue;
          const n = track.sample(s);
          const phase = rand() * Math.PI * 2;
          const sn = Math.sin(phase), cs = Math.cos(phase);
          const length = .018 + rand()**1.32 * .061;
          const width = length * (.31 + rand()*.40);
          const arch = length * (.043 + .052*rand());
          const color = colors[Math.floor(rand()*colors.length)];
          const spot = Math.floor(s/151);
          if (!bins.has(spot)) bins.set(spot,{pos:[], uv:[], color:[], index:[]});
          const tile = bins.get(spot);
          const start = tile.pos.length / 3;
          const light = .73 + .26*rand();
          const tx = rand(), ty = rand();
          // Irregular pressed leaves and small slivers. Each individual polygon
          // follows the underlying camber before adding millimetres of curled lip.
          const corners = [[-.57,0,.12],[-.17,.47,0],[.23,.50,.15],
                           [.57,.04,.34],[.27,-.45,.45],[-.22,-.49,.25],[0,0,1]];
          for (const [x,z,t] of corners) {
            const v = x*length, u = z*width;
            const dz = v*sn + u*cs, dx = v*cs - u*sn;
            const cross = dx * Math.cos(n.yaw) - dz * Math.sin(n.yaw);
            const along = dx * Math.sin(n.yaw) + dz * Math.cos(n.yaw);
            const onDeck = track.surfaceY(s+along,d+cross);
            tile.pos.push(n.x + Math.cos(n.yaw)*d + dx, .008 + t*arch + onDeck,
                          n.z - Math.sin(n.yaw)*d + dz);
            tile.uv.push(tx + v/3, ty + u/3);
            const value = light * (.88+.17*t);
            tile.color.push(color.r*value,color.g*value,color.b*value);
          }
          for (let k = 0; k < 6; k++) tile.index.push(start+6,start+k,start+(k+1)%6);
          pieces++;
        }
      }
    }
  }
  for (const [station,tile] of bins) {
    const geometry = new T.BufferGeometry();
    const origin = track.sample((station+.5)*151);
    for (let i = 0; i < tile.pos.length; i += 3) {
      tile.pos[i] -= origin.x;
      tile.pos[i+1] -= origin.y;
      tile.pos[i+2] -= origin.z;
    }
    geometry.setAttribute('position', new T.Float32BufferAttribute(tile.pos, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(tile.uv, 2));
    geometry.setAttribute('color', new T.Float32BufferAttribute(tile.color, 3));
    geometry.setIndex(tile.index);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const mesh = new T.Mesh(geometry, material);
    mesh.name = 'Haruna / swept leaves and slivers';
    mesh.receiveShadow = true;
    const lod = new T.LOD();
    lod.position.set(origin.x,origin.y,origin.z);
    lod.addLevel(mesh,0);
    lod.addLevel(new T.Group(), low?90:122,.13);
    group.add(lod);
  }
  return pieces;
}

export async function addHarunaLitter(T, group, track) {
  if (!photo.has(T)) photo.set(T,coastalTexture(T,'woodland-v98/leaf-litter-color.webp',true,true));
  const map = await photo.get(T);
  if (group.parent) track.harunaLeafCount = scatterHarunaLitter(T,group,track,map,track.quickArt);
}
