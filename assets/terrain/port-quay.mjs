import {assembly} from './port-industrial/geometry.mjs';
import {portConcreteTextures} from './region-light.mjs';

// The fixed pier coordinates are shared by the original rail apron and the
// cellular feeder. The vessel sits against the fender faces at the tidal datum.
export const MERIDIAN_BERTH = Object.freeze({
  deck: 1.435, pierFace: -316.5, tide: -.55, vesselX: -329.55, vesselY: -.64, vesselZ: 49
});

const zinc = 0x747b73;
const timber = 0x555244;
const ochre = 0xac9258;
const railBlack = 0x424645;

export function finishMeridianFeeder(T, feeder) {
  feeder.traverse(mesh=>{
    if (!mesh.isMesh) return;
    const source=mesh.material;
    const material=source.clone();
    mesh.material=material;
    if (source.name==='glass') {
      material.color.setHex(0x405453);
      material.roughness=.32;
      material.envMapIntensity=.62;
      return;
    }
    if (!source.name.startsWith('container-ship_body')) return;
    material.roughness=.82;
    material.envMapIntensity=.59;
    material.customProgramCacheKey=()=>source.customProgramCacheKey()+'|meridian-painted-feeder';
    material.onBeforeCompile=(shader,renderer)=>{
      source.onBeforeCompile(shader,renderer);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vShipPlate;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShipPlate=position;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec3 vShipPlate;
float shipPlateHash(float n){return fract(sin(n*127.1+19.7)*43758.5453123);}
`)
        .replace('#include <map_fragment>', `#include <map_fragment>
// Retain the vessel's source atlas. The exposed steel strakes share their
// dimensions across the hull. Residue collects above the antifouling band.
vec3 shipPaint=diffuseColor.rgb;
float shipLuma=dot(shipPaint,vec3(.2126,.7152,.0722));
float hull=(1.-smoothstep(4.95,6.1,vShipPlate.y))*smoothstep(7.5,10.9,abs(vShipPlate.x));
float plate=shipPlateHash(floor((vShipPlate.z+2.3*floor(vShipPlate.y*.51))/7.6));
float seam=1.-smoothstep(.013,.075,abs(fract(vShipPlate.y*.51)-.5));
float runoff=.52+.48*sin(vShipPlate.z*5.1+.41*sin(vShipPlate.z*2.9));
float tideDeposit=smoothstep(-.40,.0,vShipPlate.y)*(1.-smoothstep(.32,1.17+.48*runoff,vShipPlate.y));
float salt=(.76+.24*plate)*(.94-.14*seam);
shipPaint*=mix(1.,salt,hull);
shipPaint=mix(shipPaint,vec3(.085,.067,.042),hull*tideDeposit*(.32+.17*runoff));
float superstructure=smoothstep(6.60,11.5,vShipPlate.y)*(1.-smoothstep(-47.,-37.,vShipPlate.z));
float chalk=smoothstep(.27,.59,shipLuma)*superstructure;
float gain=.87+.09*shipPlateHash(floor(vShipPlate.z*1.16)+floor(vShipPlate.x*.7)*17.);
shipPaint*=mix(vec3(1.),vec3(.67,.69,.61)*gain,chalk);
diffuseColor.rgb=shipPaint;
`);
    };
  });
  feeder.userData.meridianFeeder = MERIDIAN_BERTH;
}

export function portConcreteFinish(T) {
  const material = new T.MeshStandardMaterial({
    name: 'Quay / rough cast concrete and curb repairs',
    vertexColors: true, roughness: .89, envMapIntensity: .50
  });
  const scan = {value: null};
  material.userData.loadScan = () => portConcreteTextures(T).then(([color]) => {
    scan.value = color;
    material.needsUpdate = true;
  });
  material.customProgramCacheKey = () => 'meridian-quay-concrete-' + Boolean(scan.value);
  material.onBeforeCompile = shader => {
    if (scan.value) shader.uniforms.quayScan = scan;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPortCast;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPortCast=(modelMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vPortCast;
${scan.value ? 'uniform sampler2D quayScan;' : ''}
float quayCastHash(vec2 p) {
  vec3 h=fract(vec3(p.xyx)*.1031);
  h+=dot(h,h.yzx+33.33);
  return fract((h.x+h.y)*h.z);
}
float quayCastNoise(vec2 p) {
  vec2 i=floor(p), t=fract(p);
  t=t*t*(3.-2.*t);
  return mix(mix(quayCastHash(i),quayCastHash(i+vec2(1.,0.)),t.x),
             mix(quayCastHash(i+vec2(0.,1.)),quayCastHash(i+vec2(1.)),t.x),t.y);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
// Green and dark mineral deposits around the actual water line. Runoff on
// the side faces is vertical and stays at a fixed scale in world space.
vec3 pCast=vPortCast;
float tideBand=smoothstep(-1.08,-.52,pCast.y)*(1.-smoothstep(.25,.97,pCast.y));
float seaward=1.-smoothstep(-316.95,-315.6,pCast.x);
float tideGrain=quayCastNoise(vec2(pCast.z*.83,pCast.y*3.4));
float runoff=quayCastNoise(vec2(pCast.z*1.7,pCast.y*.38));
float repair=quayCastNoise(vec2(pCast.z*.19,pCast.x*.61)+3.9);
diffuseColor.rgb*=.79+.22*repair+.16*runoff;
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.046,.055,.037),seaward*tideBand*(.50+.39*tideGrain));
${scan.value ? `vec3 N=normalize(inverseTransformDirection(normalize(vNormal),viewMatrix));
vec2 castUV=vec2(abs(N.y)>.66?pCast.x:pCast.y,pCast.z)/2.10;
float scanLuma=dot(texture2D(quayScan,castUV).rgb,vec3(.2126,.7152,.0722));
diffuseColor.rgb*=clamp(.47+scanLuma*1.85,.6,1.22);` : ''}
`);
  };
  return material;
}

function fenceMaterial(T) {
  const material = new T.MeshStandardMaterial({
    name: 'Quay / galvanized chain-link fabric', color: 0x767f72,
    side: T.DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true,
    roughness: .71, metalness: .24, envMapIntensity: .50
  });
  material.customProgramCacheKey = () => 'meridian-chain-link';
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWireMetres;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWireMetres=uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWireMetres;')
      .replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
// 50 mm diamond and 4 mm galvanized wire. Blend analytical pixel coverage
// to the mesh's open-area ratio as the pattern moves below one pixel.
vec2 strands=vec2(vWireMetres.x+vWireMetres.y,vWireMetres.x-vWireMetres.y)/.076;
vec2 fp=max(fwidth(strands),vec2(.002));
vec2 distToWire=abs(fract(strands+.5)-.5);
vec2 wire=clamp((.039+.5*fp-distToWire)/fp,0.,1.);
wire=mix(wire,vec2(.078),smoothstep(vec2(.50),vec2(.94),fp));
diffuseColor.a*=1.-(1.-wire.x)*(1.-wire.y);
`);
  };
  return material;
}

const fences = [
  // Approach, reefer lane, cellular berth and outbound inspection. Entrances
  // open again at the marked crossings through the apron.
  {edge: 'pier', from: -151.5, to: -134.7},
  {edge: 'pier', from: -120.9, to: -73.2},
  {edge: 'pier', from: -61.6, to: 18.2},
  {edge: 'pier', from: 32.0, to: 111.8},
  {edge: 'pier', from: 125.4, to: 148.0},
  {edge: 'exchange', from: 1515.0, to: 1540.0},
  {edge: 'exchange', from: 1557.0, to: 1593.5},
  {edge: 'exchange', from: 1606.0, to: 1625.5}
];

function measuredRouteClearance(track, x, z) {
  const {s} = track.project(x, z);
  const p = track.sample(s);
  return Math.hypot(x - p.x, z - p.z) - track.width;
}

function securityEdge(T, materials, track, groundY, config, low) {
  const {edge, from, to} = config;
  const dock = edge === 'pier';
  const kit = assembly(T, materials, {segments: low ? 6 : 10});
  const spacing = dock ? 3.66 : 3.24;
  const height = dock ? 2.22 : 1.92;
  const steps = Math.max(1, Math.ceil((to - from) / spacing));
  const origin = dock ? [-266.72, 1.435, from] : (() => {
    const p = track.sample(from);
    return [p.x, groundY(p.x,p.z), p.z];
  })();
  const posts = [];
  let minimum = Infinity;

  for (let i = 0; i <= steps; i++) {
    const station = from + (to - from) * i / steps;
    let x = -266.72, z = station;
    if (!dock) {
      const p = track.sample(station);
      x = p.x - Math.cos(p.yaw) * 15.05;
      z = p.z + Math.sin(p.yaw) * 15.05;
    }
    minimum = Math.min(minimum, measuredRouteClearance(track, x, z));
    const y = (dock ? Math.max(MERIDIAN_BERTH.deck, groundY(x,z)) : groundY(x,z));
    posts.push([x - origin[0], y - origin[1], z - origin[2]]);
  }
  if (minimum < 3.4) return null;

  const meshVertices = [], meshUV = [], meshIndices = [];
  for (const [i, base] of posts.entries()) {
    const [x, y, z] = base;
    const terminal = i === 0 || i === steps;
    kit.slab('concrete', terminal ? 0x79756a : 0x868378, [x,y+.062,z], [terminal?.38:.26,.26,.31]);
    kit.round('metal', terminal ? 0x606b62 : zinc, [x,y+.10,z],[x,y+height+.077,z],terminal?.059:.042);
    kit.round('metal', 0x6e756a, [x,y+height+.022,z],[x,y+height+.037,z],terminal?.067:.051);
    if (!i) continue;
    const previous = posts[i-1];
    const run = Math.hypot(x-previous[0], z-previous[2]);
    const tension = Math.max(previous[1],y)-Math.min(previous[1],y);
    const meshBase = tension>.38 ? .17 : .10;
    const point = (p, h) => [p[0],p[1]+h,p[2]];
    const offset = meshVertices.length/3;
    meshVertices.push(...point(previous,meshBase),...point(base,meshBase),
      ...point(base,height-.055),...point(previous,height-.055));
    meshUV.push(0,meshBase,run,meshBase,run,height-.055,0,height-.055);
    meshIndices.push(offset,offset+1,offset+2,offset,offset+2,offset+3);
    kit.round('metal',zinc,point(previous,height),point(base,height),.021);
    if (!low) kit.round('metal',railBlack,point(previous,.142),point(base,.142),.005);
    if (i===1 || i===steps) {
      const end = i===1 ? previous : base, far = i===1 ? base : previous;
      const mid = end.map((v,j)=>v+(far[j]-v)*.56);
      kit.round('metal',zinc,point(end,height-.65),point(mid,.18),.025);
    }
    if (dock && i%2===0) {
      const p = previous.map((v,j)=>(v+base[j])*.5);
      // Chipped precast barrier in front of the fence, interrupted at gates.
      kit.slab('concrete', i%6===0?0x949181:0x858075,[p[0]+.20,p[1]-.08,p[2]],
        [.58,.25,Math.min(2.4,run-.1)]);
    }
  }
  const model = kit.finish(`Meridian / ${dock?'berth access boundary':'dispatch perimeter'} ${Math.round(from)}`);
  const panel = new T.BufferGeometry();
  // Preserve every individual fenced run. The streets in between stay open.
  const runs=[];
  for(let j=0;j<meshVertices.length/3;j+=4)runs.push(j,j+1,j+3,j+2);
  panel.userData.wallFaces=new Uint32Array(runs);
  panel.setAttribute('position',new T.Float32BufferAttribute(meshVertices,3));
  panel.setAttribute('uv',new T.Float32BufferAttribute(meshUV,2));
  panel.setIndex(meshIndices);
  panel.computeVertexNormals();
  panel.computeBoundingSphere();
  const fabric = new T.Mesh(panel,materials.fence);
  fabric.name = 'Meridian / open chain-link mesh';
  model.add(fabric);
  model.position.fromArray(origin);
  model.userData.portBoundary = {edge,from,to,height,minimum,posts:posts.length};
  return model;
}

function berthFurniture(T, materials, low) {
  const kit = assembly(T,materials,{segments:low?8:12});
  const {deck,pierFace,tide,vesselX,vesselZ,vesselY} = MERIDIAN_BERTH;
  const face = pierFace - .16;
  const upperEnd = 131.9, lowerEnd = -27.3;
  kit.slab('concrete',0x8a8477,[face+.04,deck-.135,52.3],[.60,.33,160.2]);
  const fenders = [5.5,24.6,45.4,65.1,86.9,107.3];
  for (const z of fenders) {
    const c = z < 55 ? 0x444847 : 0x4d504b;
    kit.slab('steel',0x6a695a,[face-.12,deck-.82,z],[.34,2.47,1.46]);
    kit.round('rubber',0x383b38,[face-.17,tide+.985,z],[face-1.10,tide+.985,z],.66);
    kit.slab('rubber',c,[face-1.16,tide+.93,z],[.33,2.36,1.86]);
    kit.slab('rubber',0x373d3a,[face-1.34,tide+.92,z],[.053,2.13,1.67]);
    for (const side of [-1,1]) {
      kit.beam('steel',0x5d5649,[face-.13,deck-.16,z+side*.79],[face-1.13,tide+1.94,z+side*.76],.063,.072);
      if (!low) for (const y of [tide+.22,tide+1.44]) {
        kit.round('steel',0x747167,[face-1.345,y,z+side*.617],[face-1.382,y,z+side*.617],.057);
      }
    }
  }
  const ropes = [
    {deckZ:lowerEnd, fairleadZ:vesselZ-61.0, vesselEdge:9.88, height:4.4, sag:.58},
    {deckZ:-13.8, fairleadZ:vesselZ-44.8, vesselEdge:8.38, height:5.25, sag:.72},
    {deckZ:116.2, fairleadZ:vesselZ+62.2, vesselEdge:5.70, height:5.12, sag:.74},
    {deckZ:upperEnd, fairleadZ:vesselZ+54.5, vesselEdge:7.75, height:5.11, sag:.81}
  ];
  for (const {deckZ,fairleadZ,vesselEdge,height,sag} of ropes) {
    const x=pierFace+.81, y=deck;
    kit.slab('concrete',0x8b8373,[x,y+.058,deckZ],[1.29,.23,1.69]);
    kit.slab('steel',railBlack,[x,y+.191,deckZ],[.94,.15,1.0]);
    kit.round('steel',0x534943,[x,y+.19,deckZ],[x-.09,y+.78,deckZ],.218);
    kit.round('steel',ochre,[x-.12,y+.74,deckZ],[x-.12,y+.88,deckZ],.29);
    const from=[x-.31,y+.58,deckZ], to=[vesselX+vesselEdge,vesselY+height,fairleadZ];
    kit.round('steel',railBlack,to,[to[0]+.10,to[1],to[2]],.137);
    const count=low?6:10;
    const sagged=t=>from.map((v,j)=>v+(to[j]-v)*t-(j===1?4*sag*t*(1-t):0));
    for (let i=0;i<count;i++) kit.round('rope',timber,sagged(i/count),sagged((i+1)/count),.045);
  }
  for (const z of [-18.4,75.5,124.8]) {
    for (const side of [-1,1]) {
      kit.round('steel',zinc,[face-.39,tide-.68,z+side*.26],[face-.39,deck+.70,z+side*.26],.035);
      kit.beam('steel',railBlack,[face-.06,deck-1.04,z+side*.26],[face-.39,deck-1.04,z+side*.26],.09);
    }
    for (let y=tide-.55;y<deck+.68;y+=.276) {
      kit.round('steel',ochre,[face-.39,y,z-.26],[face-.39,y,z+.26],.031);
    }
  }
  const model = kit.finish('Meridian / berth 03 fenders, working ropes and tide ladders');
  model.userData.fenders = fenders;
  model.userData.moorings = ropes;
  return model;
}

export function buildMeridianQuay(T, track, groundY, {low=false, loadTextures=false, moored=false}={}) {
  const finish=(name,roughness,metalness=0)=>new T.MeshStandardMaterial({
    name,roughness,metalness,vertexColors:true,envMapIntensity:.52
  });
  const materials={
    concrete:portConcreteFinish(T),
    metal:finish('Quay / weathered galvanized steel',.74,.38),
    steel:finish('Quay / bolted and oxidized marine hardware',.72,.36),
    rope:finish('Quay / wet mooring braids',.98),
    rubber:finish('Quay / solid cell fenders',.94),
    fence:fenceMaterial(T)
  };
  if (loadTextures && !low) materials.concrete.userData.loadScan().catch(()=>{});
  const group = new T.Group();
  group.name='Meridian / working pier and yard boundaries';
  const edges = fences.map(config=>securityEdge(T,materials,track,groundY,config,low)).filter(Boolean);
  group.add(...edges);
  const furniture = moored ? berthFurniture(T,materials,low) : null;
  if (furniture) group.add(furniture);
  const update=(camera)=>{
    for (const node of edges) {
      const {edge,from,to}=node.userData.portBoundary;
      const p=node.position, z=edge==='pier'?p.z+(to-from)*.5:p.z;
      node.visible=(camera.x-p.x)**2+(camera.z-z)**2<(edge==='pier'?178:125)**2;
    }
    if (furniture) furniture.visible=(camera.x-MERIDIAN_BERTH.pierFace)**2+(camera.z-52.3)**2<315**2;
  };
  return {group,edges,furniture,update};
}
