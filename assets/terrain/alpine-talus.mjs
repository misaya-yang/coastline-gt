import {canLoadCoastal, coastalTexture, decodeCoastalGeometry} from './coastal-scans.mjs';
import {seeded95} from './natural-cuts.mjs';

const TAU = Math.PI * 2;
const mix = (a,b,t) => a + (b - a) * t;

// Each entry is a source gully and its downhill fan. Distance is measured from
// the road to the head of the gully. Most clasts are hand-sized at the toe.
const fans = [
  [45, -1, 56, 31], [89, 1, 68, 44], [122, -1, 62, 39], [170, 1, 68, 33],
  [341, 1, 67, 52], [505, -1, 54, 38], [689, 1, 46, 26], [863, -1, 63, 33],
  [1008, -1, 78, 43], [1058, -1, 91, 38], [1131, 1, 61, 49], [1237, 1, 61, 33],
  [1340, -1, 75, 34], [1498, 1, 65, 44], [1720, -1, 61, 34], [1801, 1, 68, 41],
  [1940, -1, 49, 35], [2132, 1, 51, 51], [2290, -1, 72, 40],
];

// The mapped slope heads are followed downhill to talus toes. In the open
// valleys the existing moraine drops off more gently into grass and colluvium.
const slopeFans = [
  [-274,51,-249,25,17], [-165,343,-141,304,16], [-134,385,-111,362,21],
  [28,201,55,178,19], [60,178,94,169,24],
  [219,-52,222,-91,20], [122,-457,84,-413,22], [-235,-393,-200,-338,28],
];

function stoneGeometry(T, variant) {
  const random = seeded95(1901 + variant * 271);
  const sides = 7, rings = [], radius = [...Array(sides)].map(() => .52 + .26 * random());
  const skew = [...Array(sides)].map(() => .32 * random() - .16);
  for (const [level, width, cx, cz] of [
    [-.56, .56, .09, -.06], [-.31, 1, 0, 0], [.21, .94, -.04, .04], [.45, .49, -.07, .13],
  ]) {
    rings.push(radius.map((r,i) => {
      const a = TAU * i / sides + skew[i] + level * .13;
      const x = cx + width * r * Math.cos(a), z = cz + width * r * Math.sin(a);
      const y = level + .17 * x - .12 * z + .14 * (random() - .5);
      return [x,y,z];
    }));
  }
  const positions = [], uv = [], colors = [];
  const triangle = (a,b,c) => {
    const age = .75 + .21 * random();
    const lateral = Math.abs(b[1] - a[1]) + Math.abs(c[1] - a[1]) > .28;
    for (const [x,y,z] of [a,b,c]) {
      positions.push(x,y,z);
      uv.push(.32 * x + .27 * z + variant * .14, lateral ? .65 * y - .11 * z : .61 * z + .14 * x);
      const c = age * (.89 + .20 * (y + .48));
      colors.push(c,c*.994,c*.968);
    }
  };
  for (let j = 0; j < rings.length - 1; j++) {
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      triangle(rings[j][i], rings[j + 1][i], rings[j][next]);
      triangle(rings[j][next], rings[j + 1][i], rings[j + 1][next]);
    }
  }
  const top = rings[rings.length - 1];
  for (let i = 0; i < sides; i++) triangle(top[(i + 1) % sides], top[i], [-.065,.49,.108]);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return geometry;
}

function mountBatches(T, parent, geometry, material, plants, name, range, shadowRange=0) {
  const bins = new Map(), obj = new T.Object3D(), color = new T.Color(), meshes = [];
  for (const item of plants) {
    const key = Math.floor(item.p[0] / 86) + ':' + Math.floor(item.p[2] / 86);
    if (!bins.has(key)) bins.set(key, []);
    bins.get(key).push(item);
  }
  for (const bin of bins.values()) {
    const mesh = new T.InstancedMesh(geometry, material, bin.length);
    for (let i = 0; i < bin.length; i++) {
      const {p, size, rotation, tint, luma} = bin[i];
      obj.position.fromArray(p);
      obj.scale.fromArray(size);
      obj.rotation.fromArray(rotation);
      obj.updateMatrix();
      mesh.setMatrixAt(i, obj.matrix);
      mesh.setColorAt(i, color.setHex(tint).multiplyScalar(luma));
    }
    mesh.name = name;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    parent.add(mesh);
    meshes.push(mesh);
  }
  return camera => {
    for (const mesh of meshes) {
      const {center, radius} = mesh.boundingSphere;
      const distance = Math.hypot(camera.position.x - center.x, camera.position.z - center.z);
      mesh.visible = distance < range + radius;
      if(shadowRange)mesh.castShadow=distance<shadowRange+radius;
    }
  };
}

export function installAlpineTalus(T, parent, {track, groundY, datum, low, landmarks, rockPhotos}) {
  const ground = groundY.rendered || groundY;
  const group = new T.Group();
  group.name = 'Galibier / schist fans and fescue islands';
  parent.add(group);
  const random = seeded95(69103), tiers = low ? 3 : 5;
  const stones = Array.from({length: tiers}, () => []);
  const sod = [[],[]];
  const buildings = Object.values(landmarks);
  const stoneColors = [0xb7b7ae, 0x9da09b, 0xb3aa97, 0x8c9089, 0xaaa59c];
  const grassColors = [0xb0aa6c, 0x7c8659, 0xa3aa78, 0x899265, 0xb5ab80];
  const updaters = [], wind = {value:0};
  let lastCamera;

  function allowed(x, z, radius) {
    if (datum.near(x, z).d < track.width + 4.9 + radius) return false;
    return buildings.every(o => Math.hypot(x - o.x, z - o.z) > (o.radius || 5) + radius);
  }
  function at(station, offset) {
    const p = track.sample(station);
    return [p.x + Math.cos(p.yaw) * offset, p.z - Math.sin(p.yaw) * offset];
  }
  function rock(x, z, scale, shape, angle, newFace=false) {
    if (!allowed(x,z,.71 * scale)) return;
    const foot = ground(x,z), s = .48 * scale;
    const dx = (ground(x + s,z) - ground(x - s,z)) / (2 * s);
    const dz = (ground(x,z + s) - ground(x,z - s)) / (2 * s);
    const grade = Math.hypot(dx,dz);
    if (grade > 1.65) return;
    stones[shape].push({
      p: [x, foot - scale * (.034 + grade * .08), z],
      size: [scale * mix(.74,1.35,random()), scale * mix(.52,.95,random()), scale * mix(.64,1.3,random())],
      rotation: [Math.min(.41,Math.max(-.41,dz * .36)), angle, Math.min(.41,Math.max(-.41,dx * -.36)), 'YXZ'],
      tint: stoneColors[Math.floor(random() * stoneColors.length)],
      luma: newFace ? mix(.98,1.77,random()) : mix(.65,1.1,random()),
    });
  }
  function meadow(x, z, size) {
    if (!allowed(x,z,size)) return;
    const a = ground(x,z), b = ground(x + .8,z), c = ground(x,z + .8);
    if (Math.hypot(b-a,c-a) > .69 || a > 147) return;
    const pale = a > 86 && random() > .43;
    sod[+pale].push({
      p: [x,a - .015,z], size: [size * .91, size * mix(.65,1.05,random()), size * .81],
      rotation: [.11 * (c-a), random() * TAU, -.13 * (b-a)], tint: grassColors[Math.floor(random() * grassColors.length)],
      luma: mix(.87,1.18,random()),
    });
  }

  for (const [start,side,head,width] of fans) {
    const bias = random() * 6 - 3, angle = track.sample(start).yaw + side * (.62 + random() * .5);
    for (let i = 0; i < (low ? 37 : 74); i++) {
      const t = random() ** 1.45;
      const along = (random() + random() - 1) * width * (.94 - t * .62) +
        bias * t + Math.sin(t * 3.0) * side * 4.6;
      const d = mix(track.width + 6.6, head, t) + 3.4 * (random() - .5);
      const [x,z] = at(start + along, side * d);
      rock(x,z,.13 + random() ** 2.1 * (1.3 + 1.73 * t),i % tiers,angle + (random() - .5) * 1.35);
    }
    for (let i = 0; i < (low ? 12 : 30); i++) {
      const d = track.width + mix(5.7,19,random() ** 1.7);
      const [x,z] = at(start + mix(-1,1,random()) * width, side * d);
      const count = (low ? 3 : 6) + Math.floor(random() * 4);
      for (let k = 0; k < count; k++) {
        const a = random() * TAU, r = Math.sqrt(random()) * (1.5 + 2.5 * random());
        meadow(x+Math.cos(a)*r,z+Math.sin(a)*r,.37+random()**1.5*.56);
      }
    }
  }

  for (const [headX,headZ,toeX,toeZ,span] of slopeFans){
    const dx=toeX-headX,dz=toeZ-headZ,run=Math.hypot(dx,dz);
    for(let i=0;i<(low?23:47);i++){
      const t=.15+.88*random(),left=(random()+random()-1)*span;
      const width=(.20+.8*t**1.58)*(1-.45*Math.abs(2*t-1));
      const cross=left*width+2.0*Math.sin(t*5+headX*.07);
      const x=headX+t*dx-cross*dz/run,z=headZ+t*dz+cross*dx/run;
      const size=.086+random()**3.0*(.57+1.35*t);
      rock(x,z,size,i%tiers,Math.atan2(dx,dz)+.79*(random()-.5),true);
      if(t>.52&&size<.19&&i%4===0)meadow(x+dx/run,z+dz/run,.22+.28*random());
    }
  }

  const schist = new T.MeshStandardMaterial({
    color: 0xffffff, roughness: .94, vertexColors: true, envMapIntensity: .41,
  });
  for (let i = 0; i < tiers; i++) {
    updaters.push(mountBatches(T, group, stoneGeometry(T,i), schist, stones[i],
      'Broken slabs / sampled fan grade', low ? 170 : 310, low?0:38));
  }
  async function addDetails() {
    if (!canLoadCoastal()) return;
    const sheets = Promise.allSettled([rockPhotos, Promise.all([
      coastalTexture(T, 'verge-grass.webp'),
      ...['grass-small.geo','grass-tall.geo'].map(async file => {
        const response = await fetch(new URL(file,import.meta.url), {signal: AbortSignal.timeout(12000)});
        if(!response.ok)throw new Error('Alpine grass HTTP ' + response.status);
        return decodeCoastalGeometry(T,await response.arrayBuffer());
      }),
    ])]);
    const [rockState, turfState] = await sheets;
    if (rockState.status === 'fulfilled' && rockState.value) {
      schist.map = rockState.value.map;
      schist.normalMap = rockState.value.normalMap;
      schist.normalScale.set(.67,.67);
      schist.needsUpdate = true;
    }
    if (turfState.status === 'fulfilled') {
      const [map,...geometries] = turfState.value;
      const turf = new T.MeshStandardMaterial({
        roughness: .96, alphaTest: .36, map, alphaToCoverage: true, side: T.DoubleSide,
        envMapIntensity: .38, forceSinglePass: true,
      });
      turf.customProgramCacheKey=()=> 'alpine-fescue-wind';
      turf.onBeforeCompile=shader=>{
        shader.uniforms.fescueTime=wind;
        shader.vertexShader=shader.vertexShader
          .replace('#include <common>','#include <common>\nuniform float fescueTime;')
          .replace('#include <begin_vertex>',`#include <begin_vertex>
           #ifdef USE_INSTANCING
           float blade=clamp(position.y*3.1,0.,1.);
           vec2 root=instanceMatrix[3].xz;
           float gust=.028+.024*sin(.11*root.x+.16*root.y-1.94*fescueTime)
                +.011*sin(.29*root.x-.12*root.y-4.13*fescueTime);
           vec2 alongRidge=normalize(vec2(.87,.49));
           vec2 localWind=vec2(dot(alongRidge,normalize(instanceMatrix[0].xz)),
              dot(alongRidge,normalize(instanceMatrix[2].xz)));
           transformed.xz+=blade*blade*gust*localWind;
           #endif
          `);
      };
      for (let i = 0; i < 2; i++) {
        updaters.push(mountBatches(T,group,geometries[i],turf,sod[i],'Fescue patches / rooted in colluvium',low?35:64));
      }
    } else console.warn('Optional alpine turf unavailable',turfState.reason);
    if (lastCamera) update(lastCamera);
  }
  function update(camera,time=wind.value) {
    wind.value=time;
    lastCamera = camera;
    for (const fn of updaters) fn(camera);
  }
  return {group, update, ready:addDetails()};
}
