import {seatFeeder} from './feeder.mjs';
import { canLoadCoastal, coastalTexture } from '../coastal-scans.mjs';

const TOWER = 0, LOOKOUT = 1, LUMINAIRE = 2;
const descriptors = [
  ['Rusted painted steel', .71, .32],
  ['Galvanised fittings', .61, .49],
  ['Cast concrete foundations', .94, 0],
  ['Worn grey timber planks', .82, 0],
  ['Oil-stained rail and joists', .88, 0],
  ['Dark enamel and gaskets', .76, .22],
  ['Tempered luminaire glass', .25, .04],
  ['Faded enamel', .72, .14],
];

export function readHarunaStructures(T, buffer) {
  const input = new DataView(buffer);
  if (buffer.byteLength < 8 || input.getUint32(0) !== 0x48524e41) throw Error('Invalid Haruna mesh pack');
  const count = input.getUint32(4,true);
  const models = [[], [], []];
  const tint = new T.Color();
  let offset = 8;
  for (let i = 0; i < count; ++i) {
    const model = input.getUint8(offset), slot = input.getUint8(offset+1);
    const vertexCount = input.getUint16(offset+2,true), indexCount = input.getUint32(offset+4,true);
    offset += 8;
    if (!models[model] || !descriptors[slot] || !vertexCount || !indexCount || indexCount % 3 ||
        offset + vertexCount*16 + indexCount*2 > buffer.byteLength) throw Error('Invalid Haruna mesh chunk');
    const xyz = new Float32Array(vertexCount * 3), normal = new Int8Array(vertexCount * 3);
    const rgb = new Float32Array(vertexCount * 3), uv = new Float32Array(vertexCount * 2);
    for (let j = 0; j < vertexCount; ++j, offset += 16) {
      for (let k = 0; k < 3; ++k) {
        xyz[j*3+k] = input.getInt16(offset+k*2,true)/1000;
        normal[j*3+k] = input.getInt8(offset+6+k);
      }
      tint.setRGB(input.getUint8(offset+9)/255,input.getUint8(offset+10)/255,
                  input.getUint8(offset+11)/255,T.SRGBColorSpace).toArray(rgb,j*3);
      uv[j*2] = input.getInt16(offset+12,true)/4096;
      uv[j*2+1] = input.getInt16(offset+14,true)/4096;
    }
    const indices = new Uint16Array(indexCount);
    for (let j = 0; j < indexCount; ++j, offset += 2) {
      const index = input.getUint16(offset,true);
      if (index >= vertexCount) throw Error('Haruna mesh index out of range');
      indices[j] = index;
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(xyz,3));
    geometry.setAttribute('normal',new T.BufferAttribute(normal,3,true));
    geometry.setAttribute('color',new T.BufferAttribute(rgb,3));
    geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
    geometry.setIndex(new T.BufferAttribute(indices,1));
    geometry.computeBoundingSphere();
    models[model].push({slot,geometry});
  }
  if (offset !== buffer.byteLength || models.some(model => !model.length)) throw Error('Incomplete Haruna mesh pack');
  return models;
}

function finishes(T, wet) {
  const mats = descriptors.map(([name,roughness,metalness],i) => new T.MeshStandardMaterial({
    name, vertexColors:true, roughness:wet ? roughness * (i===6 ? .86 : .80) : roughness,
    metalness, envMapIntensity:i===6 ? .52 : .86,
  }));
  const loadSurface = (file,slots,n) => Promise.all([
    coastalTexture(T,'haruna-architecture/'+file+'-color.webp',true,true),
    coastalTexture(T,'haruna-architecture/'+file+'-normal.webp',false,true),
    coastalTexture(T,'haruna-architecture/'+file+'-rough.webp',false,true),
  ]).then(([color,normal,roughness]) => {
    for (const index of slots) {
      const material = mats[index];
      material.map=color;material.normalMap=normal;material.roughnessMap=roughness;
      material.normalScale.setScalar(n);material.needsUpdate=true;
    }
  });
  const ready = Promise.allSettled([
    loadSurface('plank',[3,4],.51),
    loadSurface('oxide',[0],.56),
    Promise.all([
      coastalTexture(T,'regions/bedrock-albedo.webp',true,true),
      coastalTexture(T,'regions/bedrock-normal.webp',false,true),
    ]).then(([color,normal]) => {
      mats[2].map=color;mats[2].normalMap=normal;mats[2].normalScale.setScalar(.43);mats[2].needsUpdate=true;
    }),
  ]).then(results => {
    for (const item of results) if (item.status==='rejected') console.warn('Optional Haruna structure finish unavailable',item.reason);
  });
  return {mats,ready};
}

function putModel(T,parent,parts,materials,site,label) {
  const model = new T.Group();
  model.name=label;
  model.position.set(site.x,site.y,site.z);model.rotation.y=site.yaw;
  for (const {slot,geometry} of parts) {
    const mesh=new T.Mesh(geometry,materials[slot]);
    mesh.name=materials[slot].name;mesh.receiveShadow=true;mesh.castShadow=true;
    model.add(mesh);
  }
  parent.add(model);
  return model;
}

function seatYaseoneFoundation(T, model, ground, material) {
  const positions=[],uvs=[],colors=[],indices=[];
  model.updateWorldMatrix(true,false);
  const tint=new T.Color(),at=new T.Vector3();
  // A continuous battered base rises out of the grade. Keep the cast edges of
  // the two concrete pads, each below its actual room or steel portal.
  for(const [cx,cz,w,l] of [[0,0,3.69,3.52],[.30,3.28,3.02,2.43]]) {
    const border=[[-w/2,-l/2],[-w/2,l/2],[w/2,l/2],[w/2,-l/2]];
    for(let k=0;k<4;k++) {
      const a=border[k],b=border[(k+1)%4],span=Math.hypot(b[0]-a[0],b[1]-a[1]);
      const start=positions.length/3,steps=Math.ceil(span/.36);
      const normalX=(a[1]-b[1])/span,normalZ=(b[0]-a[0])/span;
      for(let j=0;j<=steps;j++) {
        const mix=j/steps,x=cx+a[0]+(b[0]-a[0])*mix,z=cz+a[1]+(b[1]-a[1])*mix;
        const toeX=x+normalX*.085,toeZ=z+normalZ*.085;
        model.localToWorld(at.set(toeX,0,toeZ));
        const bed=ground(at.x,at.z)-model.position.y;
        const floor=Math.min(-.26,bed-.26);
        positions.push(toeX,floor,toeZ,x,-.14,z);
        uvs.push((k*.7+j/steps*span)*.68,floor*.68,(k*.7+j/steps*span)*.68,-.095);
        tint.setHex(0x67685e).multiplyScalar(.85+.11*Math.sin(k+j*.93));
        colors.push(tint.r,tint.g,tint.b);
        tint.setHex(0x979287).multiplyScalar(.91+.06*Math.sin(k+j*.61));
        colors.push(tint.r,tint.g,tint.b);
        if(j){const n=start+j*2;indices.push(n-2,n+1,n-1,n-2,n,n+1);}
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const mesh=new T.Mesh(geometry,material);
  mesh.name='Continuous concrete footing with buried toe';mesh.receiveShadow=true;mesh.castShadow=true;
  model.add(mesh);
}

function supportBoardwalk(T, model, ground) {
  const solid = new T.MeshStandardMaterial({color:0x807e73,roughness:.93,envMapIntensity:.42});
  const wood = new T.MeshStandardMaterial({color:0x645345,roughness:.88});
  const coords=[-5.72,-2.91,-.08,2.76,5.60].flatMap(z=>[-2.3,0,2.3].map(x=>[x,z]));
  const shape=new T.BoxGeometry(1,1,1);
  const foot=new T.InstancedMesh(shape,solid,coords.length);
  const post=new T.InstancedMesh(shape,wood,coords.length);
  model.updateWorldMatrix(true,false);
  const world=new T.Vector3(),part=new T.Object3D();
  for (const [i,[x,z]] of coords.entries()) {
    model.localToWorld(world.set(x,0,z));
    const bed=ground(world.x,world.z)-model.position.y;
    const top=Math.min(-.26,bed+.19);
    part.position.set(x,(top+bed-.36)*.5,z);
    part.scale.set(.46,Math.max(.2,top-bed+.36),.48);
    part.updateMatrix();foot.setMatrixAt(i,part.matrix);
    part.position.set(x,(top-.20)*.5,z);
    part.scale.set(.167,Math.max(.08,-.20-top),.177);
    part.updateMatrix();post.setMatrixAt(i,part.matrix);
  }
  for (const mesh of [foot,post]) {
    mesh.computeBoundingSphere();mesh.castShadow=true;mesh.receiveShadow=true;
    model.add(mesh);
  }
}

function placePullOff(T,model,site,track,ground,wet) {
  const pivot=track.sample(site.s);
  const at=(s,d)=>{const p=track.sample(site.s+s);return [p.x+Math.cos(p.yaw)*d,p.z-Math.sin(p.yaw)*d];};
  const points=[],colors=[],index=[],uvs=[];
  // Taper the ends gradually so the paved area meets the verge rather than
  // placing an elevated rectangular slab across the hillside.
  const sections=66, rows=12;
  for (let i=0;i<=sections;i++) {
    const s=-22+i*61/sections,approach=T.MathUtils.smoothstep(s,13,39);
    const inner=9.35+8.4*approach;
    const width=T.MathUtils.smoothstep(s,-22,-15)*(5.02-2.13*approach)
      *(1-T.MathUtils.smoothstep(s,34,39));
    for (let j=0;j<=rows;j++) {
      const t=j/rows,d=inner+width*t,[x,z]=at(s,d);
      const y=ground(x,z)-pivot.y+.032;
      const a=.72+.10*Math.sin(s*.31+d*.69)+.11*Math.min(1,t*4,(1-t)*4);
      points.push(x-pivot.x,y,z-pivot.z);colors.push(a,a*.974,a*.942);uvs.push(x*.49,z*.49);
      if (i && j && width>.005) {
        const n=i*(rows+1)+j, k=rows+1;
        index.push(n-k-1,n-1,n,n-k-1,n,n-k);
      }
    }
  }
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geom.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geom.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  geom.setIndex(index);geom.computeVertexNormals();
  const material=new T.MeshStandardMaterial({vertexColors:true,color:0x605f5c,roughness:wet?.71:.91,
    polygonOffset:true,polygonOffsetFactor:-1,side:T.DoubleSide});
  const slab=new T.Mesh(geom,material);
  slab.name='Graded asphalt lay-by with tapered ends';slab.receiveShadow=true;
  slab.position.set(pivot.x,pivot.y,pivot.z);
  const assembly=new T.Group();assembly.add(slab);
  model.parent.add(assembly);
  const markPosition=[],markIndex=[];
  function line(s0,s1,d0,d1) {
    const length=Math.hypot(s1-s0,d1-d0),sd=(d0-d1)/length,dd=(s1-s0)/length;
    const steps=Math.max(4,Math.ceil(length/.27));
    for (let step=0;step<=steps;step++) {
      const s=s0+(s1-s0)*step/steps,x0=markPosition.length/3,d=d0+(d1-d0)*step/steps;
      for (const delta of [-.055,.055]) {
        const [x,z]=at(s+sd*delta,d+dd*delta);
        markPosition.push(x-pivot.x,ground(x,z)-pivot.y+.055,z-pivot.z);
      }
      if (step) markIndex.push(x0-2,x0-1,x0,x0+1,x0,x0-1);
    }
  }
  // Parallel bays leave a clear 2.7 m aisle. The dropped end of the lane
  // curves toward the maintenance track behind the scenic turnout.
  for(const [from,to] of [[-12.95,-7.15],[-7.15,-1.35],[1.35,7.15],[7.15,12.95]]) {
    line(from,to,12.03,12.03);
    line(from,from,12.03,14.18);
  }
  for(const end of [-1.35,12.95]) line(end,end,12.03,14.18);
  const marks=new T.BufferGeometry();
  marks.setAttribute('position',new T.Float32BufferAttribute(markPosition,3));
  marks.setIndex(markIndex);marks.computeVertexNormals();
  const lines=new T.Mesh(marks,new T.MeshStandardMaterial({color:0xa9a79d,roughness:.90,
    side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2}));
  lines.position.copy(slab.position);lines.receiveShadow=true;assembly.add(lines);

  // Treads sit on twin strings plus handrails. Bury the bottom junction
  // into the surveyed grade and leave space under the stair flight.
  const shape=new T.BoxGeometry(1,1,1),wood=new T.MeshStandardMaterial({color:0x7c7061,roughness:.93});
  const steel=new T.MeshStandardMaterial({color:0x807c70,roughness:.69,metalness:.30});
  function boxAt(a,b,thickness,width,material) {
    const line=new T.Vector3().subVectors(b,a),p=new T.Mesh(shape,material);
    p.position.copy(a).lerp(b,.5);
    p.scale.set(width,thickness,line.length());
    p.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),line.normalize());
    p.receiveShadow=true;p.castShadow=true;model.add(p);
  }
  let count=0;
  for(let i=0; i<8; i++) {
    const x=-2.78-(i+.5)*.31,y=-(i+1)*.147;
    const world=model.localToWorld(new T.Vector3(x,y,0)),bed=ground(world.x,world.z)-site.y;
    if (y<bed+.065) break;
    const tread=new T.Mesh(shape,wood);
    tread.position.set(x,y-.051,0);tread.scale.set(.317,.103,1.85);
    tread.receiveShadow=true;model.add(tread);count++;
  }
  if(count) {
    const x=-2.78-count*.31,y=-count*.147;
    const from=new T.Vector3(-2.70,0,0),to=new T.Vector3(x,y,0);
    for(const z of [-.83,.83]) {
      from.z=to.z=z;
      boxAt(from.clone().add(new T.Vector3(0,-.208,0)),to.clone().add(new T.Vector3(-.078,-.208,0)),
        .156,.096,wood);
      boxAt(from.clone().add(new T.Vector3(0,.949,0)),to.clone().add(new T.Vector3(0,.949,0)),
        .081,.075,wood);
      const posts=count>4?[0,.5,1]:[0,1];
      for(const t of posts) {
        const base=from.clone().lerp(to,t);
        boxAt(base,base.clone().add(new T.Vector3(0,.95,0)),.058,.066,steel);
      }
    }
  }
  const ready=coastalTexture(T,'../track/asphalt/woodland-course.webp',true,true).then(tex=>{
    material.map=tex;material.color.setHex(0x96958d);material.needsUpdate=true;
  }).catch(()=>{});
  return {assembly,ready};
}

async function loadParts(T,url){
  const response = await fetch(url,{signal:AbortSignal.timeout(16000)});
  if (!response.ok || !response.body) throw Error('Haruna structure meshes: '+response.status);
  const raw = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return readHarunaStructures(T,raw);
}

export async function installHarunaStructures(T, parent, { track, ground, sites, wet=false, low=false }) {
  if (!canLoadCoastal()) return null;
  const url = low ? new URL('./structures-low.bin.gz',import.meta.url) : new URL('./structures-high.bin.gz',import.meta.url);
  const poles = low ? new URL('./feeder-low.bin.gz',import.meta.url) : new URL('./feeder-high.bin.gz',import.meta.url);
  const [models,feeders]=await Promise.all([loadParts(T,url),loadParts(T,poles).catch(error=>{
    console.warn('Haruna distribution poles unavailable',error);return null;
  })]);
  const {mats,ready}=finishes(T,wet);
  const lines=feeders&&seatFeeder(T,parent,feeders,track,ground,mats,low);
  const [tower,lookout]=sites;
  const yard=putModel(T,parent,models[TOWER],mats,tower,'Yaseone / steel water tower and valve room');
  seatYaseoneFoundation(T,yard,ground,mats[2]);
  const terrace=putModel(T,parent,models[LOOKOUT],mats,lookout,'Takane / open hillside overlook');
  supportBoardwalk(T,terrace,ground);
  const pullOff=placePullOff(T,terrace,lookout,track,ground,wet);
  parent.userData.harunaLuminaires=models[LUMINAIRE].map(({slot,geometry})=>({slot,geometry,material:mats[slot]}));
  parent.userData.harunaArchitecture={structures:models.map(parts=>parts.reduce((n,p)=>n+p.geometry.index.count/3,0))};
  const layers=[[yard,tower,480],[terrace,lookout,250],[pullOff.assembly,lookout,260]];
  return {ready:Promise.allSettled([ready,pullOff.ready]),update(camera) {
    lines?.(camera);
    for (const [object,site,range] of layers) object.visible=(camera.position.x-site.x)**2+(camera.position.z-site.z)**2<range**2;
  }};
}
