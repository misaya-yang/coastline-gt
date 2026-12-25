import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, readdir} from 'node:fs/promises';
import {join, basename} from 'node:path';
import {Box3, Matrix4, Quaternion, Vector3} from '../../vendor/three/build/three.module.js';
import {VEHICLE_DYNAMICS} from '../../src/driving/vehicle-specs.mjs';
import {triangleAreaCheck} from './transfer-area.mjs';

const [folder,referenceFile,...options]=process.argv.slice(2);
if(!folder||!referenceFile||options.some(option=>option!=='--partial')){
  throw Error('Usage: node tools/workshop/verify-transfer.mjs <export folder> <rig-fit.json> [--partial]');
}
const json=async path=>JSON.parse(await readFile(path,'utf8'));
const {cars}=await json(referenceFile);
const space={units:'metres',handedness:'right',up:'+Y',carForward:'+Z',driverLeft:'+X'};
const files=await readdir(folder);
const expected=Object.keys(cars).flatMap(id=>['car-'+id,'car-'+id+'-track']).concat('car-f40-track-low');
const available=expected.filter(name=>files.includes(name+'.glb'));
assert.ok(available.length,'No catalogued car exports to verify');
if(!options.includes('--partial'))assert.deepEqual(available,expected,'All factory, track and F40 compact exports are required');

function near(actual,expected,tolerance,label){
  assert.equal(actual.length,expected.length,label+' arity');
  for(const [i,value] of actual.entries()){
    assert.ok(Number.isFinite(value)&&Math.abs(value-expected[i])<=tolerance,
      label+' component '+i+': expected '+expected[i]+', saw '+value);
  }
}

function glb(bytes){
  assert.equal(bytes.readUInt32LE(0),0x46546c67,'GLB magic');
  assert.equal(bytes.readUInt32LE(4),2,'GLB version');
  assert.equal(bytes.readUInt32LE(8),bytes.length,'GLB file size');
  const jsonBytes=bytes.readUInt32LE(12);
  assert.equal(bytes.readUInt32LE(16),0x4e4f534a,'GLB JSON chunk');
  const doc=JSON.parse(bytes.subarray(20,20+jsonBytes).toString('utf8'));
  const bin=20+jsonBytes;
  assert.equal(bytes.readUInt32LE(bin+4),0x004e4942,'GLB BIN chunk');
  const data=new DataView(bytes.buffer,bytes.byteOffset+bin+8,bytes.readUInt32LE(bin));
  const nodes=new Map();
  const vec=(value,fallback)=>new Vector3().fromArray(value||fallback);
  function visit(index,parent){
    assert.ok(!nodes.has(index),'GLB node must have one parent');
    const node=doc.nodes[index];
    const local=node.matrix?new Matrix4().fromArray(node.matrix):new Matrix4().compose(
      vec(node.translation,[0,0,0]),new Quaternion().fromArray(node.rotation||[0,0,0,1]),vec(node.scale,[1,1,1]));
    const world=parent?parent.world.clone().multiply(local):local.clone();
    const item={node,local,world,parent,children:[]};
    nodes.set(index,item);
    item.children=(node.children||[]).map(child=>visit(child,item));
    return item;
  }
  const roots=doc.scenes[doc.scene??0].nodes.map(index=>visit(index));
  const unique=name=>{
    const matches=[...nodes.values()].filter(item=>item.node.name===name);
    assert.equal(matches.length,1,'Expected a unique '+name+' locator');
    return matches[0];
  };
  function readAccessor(index,type){
    const a=doc.accessors[index],v=doc.bufferViews[a.bufferView];
    assert.equal(a.type,type);
    assert.equal(v.buffer??0,0,'GLB accessor must be in the embedded buffer');
    assert.equal(a.sparse,undefined,'Fitted car meshes use dense accessors');
    const start=(a.byteOffset||0)+(v.byteOffset||0);
    if(type==='VEC3'||type==='VEC2'){
      const channels=type==='VEC3'?3:2;
      const layout={5121:[1,'getUint8',255],5123:[2,'getUint16',65535],5126:[4,'getFloat32',1]}[a.componentType];
      assert.ok(layout&&(type==='VEC2'||a.componentType===5126),'Supported positions and local UV accessors');
      const [size,method,range]=layout;
      const stride=v.byteStride||size*channels;
      return {count:a.count,get:(i,point)=>{
        const values=Array.from({length:channels},(_,j)=>data[method](start+i*stride+j*size,true)/
          (a.normalized?range:1));
        return point?point.fromArray(values):values;
      }};
    }
    const layout={5121:[1,'getUint8'],5123:[2,'getUint16'],5125:[4,'getUint32']}[a.componentType];
    assert.ok(layout,'GLB index accessor uses an unsigned component');
    const [size,method]=layout;
    return {count:a.count,get:i=>data[method](start+i*size,true)};
  }
  function measure(node){
    const bounds=new Box3(),surfaceBounds=new Box3();
    const a=new Vector3(),b=new Vector3(),c=new Vector3(),hasArea=triangleAreaCheck();
    let triangles=0,surfaceTriangles=0;
    for(const primitive of doc.meshes[node.node.mesh].primitives){
      assert.equal(primitive.mode??4,4,'Transferred car uses triangle primitives');
      const vertex=readAccessor(primitive.attributes.POSITION,'VEC3');
      const indices=primitive.indices===undefined?null:readAccessor(primitive.indices,'SCALAR');
      const count=indices?.count??vertex.count;
      const read=(i,point)=>{
        const j=indices?indices.get(i):i;
        assert.ok(j<vertex.count,'GLB index in position accessor range');
        vertex.get(j,point);
      };
      for(let i=0;i<count;i+=3){
        read(i,a);read(i+1,b);read(i+2,c);
        const surface=hasArea(a,b,c);
        a.applyMatrix4(node.world);b.applyMatrix4(node.world);c.applyMatrix4(node.world);
        bounds.expandByPoint(a).expandByPoint(b).expandByPoint(c);
        if(surface){
          surfaceTriangles++;
          surfaceBounds.expandByPoint(a).expandByPoint(b).expandByPoint(c);
        }
      }
      triangles+=count/3;
    }
    return {bounds,triangles,surfaceTriangles,surfaceBounds};
  }
  function atlas930(node,label){
    for(const primitive of doc.meshes[node.node.mesh].primitives){
      assert.ok(Number.isInteger(primitive.attributes.TEXCOORD_0),label+' Pirelli tyre atlas requires TEXCOORD_0');
      const uv=readAccessor(primitive.attributes.TEXCOORD_0,'VEC2');
      assert.equal(uv.count,doc.accessors[primitive.attributes.POSITION].count,label+' UV vertex quantity');
      const indices=readAccessor(primitive.indices,'SCALAR');
      let crown=false,flank=false;
      for(let i=0; i<indices.count; i+=3){
        const values=[0,1,2].map(j=>uv.get(indices.get(i+j)));
        for(const [u,v] of values){
          assert.ok(u>=0&&u<=1&&v>=0&&v<=1,label+' Pirelli atlas coordinates');
          const radius=Math.hypot(u-.5,v-.5);
          crown||=radius<.08;
          flank||=radius>.47;
        }
        const v=values.map(([,v])=>v);
        assert.ok(Math.max(...v)-Math.min(...v)<.10,label+' Pirelli atlas seam');
      }
      assert.ok(crown&&flank,label+' Pirelli crown strip and flank annulus');
    }
  }
  return {roots,nodes,unique,measure,atlas930};
}

const xyz=item=>new Vector3().setFromMatrixPosition(item.world).toArray();
const meshes=item=>item.children.flatMap(child=>
  child.node.mesh===undefined?meshes(child):[child,...meshes(child)]);

function verifyBranch(engine,host,expected,label){
  const contents=meshes(host);
  assert.ok(contents.every(item=>expected.some(part=>item.node.name===part.name)),label+' mounted part identity');
  let triangles=0,surfaceTriangles=0,removedDegenerateTriangles=0;
  for(const part of expected){
    const found=contents.filter(item=>item.node.name===part.name);
    if(part.surfaceTriangles===0&&!found.length){
      removedDegenerateTriangles+=part.triangles;
      continue;
    }
    assert.equal(found.length,1,label+' '+part.name);
    const [item]=found;
    near(item.world.elements,part.matrixWorld,.0006,label+' '+part.name+' world transform');
    const measured=engine.measure(item);
    if(part.surfaceTriangles===undefined){
      near(measured.bounds.min.toArray(),part.bounds.min,.0006,label+' '+part.name+' bounds min');
      near(measured.bounds.max.toArray(),part.bounds.max,.0006,label+' '+part.name+' bounds max');
      assert.equal(measured.triangles,part.triangles,label+' '+part.name+' triangles');
    }else{
      assert.equal(measured.surfaceTriangles,part.surfaceTriangles,label+' '+part.name+' nondegenerate triangles');
      assert.ok(measured.triangles>=part.surfaceTriangles&&measured.triangles<=part.triangles,
        label+' '+part.name+' only collapsed faces may be dropped');
      if(part.surfaceTriangles){
        near(measured.surfaceBounds.min.toArray(),part.surfaceBounds.min,.0006,label+' '+part.name+' surface bounds min');
        near(measured.surfaceBounds.max.toArray(),part.surfaceBounds.max,.0006,label+' '+part.name+' surface bounds max');
      }
    }
    if(part.kind==='tyre'&&part.material.includes('930')){
      assert.ok(part.uv0,label+' live Pirelli atlas UV reference');
      engine.atlas930(item,label+' '+part.name);
    }
    triangles+=measured.triangles;
    surfaceTriangles+=measured.surfaceTriangles;
    removedDegenerateTriangles+=part.triangles-measured.triangles;
  }
  return {triangles,surfaceTriangles,removedDegenerateTriangles};
}

async function verify(name){
  const sidecar=[name+'.json',name+'.meta.json',name+'.sidecar.json'].find(file=>files.includes(file));
  assert.ok(sidecar,name+' sidecar');
  const meta=await json(join(folder,sidecar));
  const [ ,id,kit='stock',lod]=name.split('-');
  const level=lod==='low'?'low':'high';
  const reference=cars[id];
  const expected=kit==='stock'?reference.stock:reference.workshop[level][kit];
  assert.equal(meta.id,id,sidecar+' asset identity');
  assert.equal(meta.kit,kit,sidecar+' build');
  assert.equal(meta.lod,level==='low'?'compact':'full',sidecar+' LOD');
  assert.deepEqual(meta.space,space,sidecar+' coordinate convention');
  assert.deepEqual(meta.footprint,reference.footprint,sidecar+' vehicle footprint');
  assert.equal(meta.mounts.length,4,sidecar+' wheel locators');
  const buffer=await readFile(join(folder,name+'.glb'));
  if(meta.bytes!==undefined)assert.equal(buffer.length,meta.bytes,name+' sidecar file length');
  if(meta.sha256!==undefined)assert.equal(createHash('sha256').update(buffer).digest('hex'),meta.sha256,
    name+' sidecar file digest');
  const engine=glb(buffer);
  assert.equal(engine.roots.length,1,name+' neutral vehicle root');
  const root=engine.roots[0];
  near(root.world.elements,new Matrix4().elements,.00001,name+' neutral root transform');
  assert.deepEqual(root.node.extras.space,space,name+' embedded units and axes');
  assert.equal(root.node.extras.asset,id,name+' embedded asset identity');
  assert.equal(root.node.extras.variant,kit,name+' embedded build');
  assert.equal(root.node.extras.lod,meta.lod,name+' embedded LOD');
  const wheelTriangles=[],wheelSurfaceTriangles=[];
  let removedDegenerateTriangles=0;
  for(const wheel of expected.wheels){
    const key=(wheel.hub[2]>0?'F':'R')+(wheel.hub[0]>0?'L':'R');
    const steer=engine.unique('pivot_'+key+'_steer');
    const spin=engine.unique('pivot_'+key+'_spin');
    const brake=engine.unique('mount_'+key+'_brake');
    assert.equal(spin.parent,brake.parent,name+' shared '+key+' handed carrier');
    assert.equal(spin.parent.parent,steer,name+' '+key+' steering + spin hierarchy');
    const mount=meta.mounts.find(mount=>mount.id===key);
    assert.equal(mount?.spinAxis,'local X',name+' '+key+' spin axis metadata');
    assert.equal(mount?.steeringAxis,'local Y',name+' '+key+' steer axis metadata');
    near(xyz(steer),wheel.hub,.00006,name+' '+key+' wheel hub');
    near(xyz(steer),mount.xyz,.00001,name+' '+key+' exported wheel hub');
    near(xyz(spin),xyz(steer),.00001,name+' '+key+' spin origin');
    near(xyz(brake),xyz(steer),.00001,name+' '+key+' stationary brake origin');
    const axle=new Vector3().setFromMatrixColumn(spin.world,0).normalize().toArray();
    const y=new Vector3().setFromMatrixColumn(steer.world,1).normalize().toArray();
    near(axle,wheel.axle,.00001,name+' '+key+' physical spin axis');
    near(y,[0,1,0],.00001,name+' '+key+' physical steering axis');
    const turning=verifyBranch(engine,spin,wheel.turning,name+' '+key+' spinning assembly');
    const fixed=verifyBranch(engine,brake,wheel.fixed,name+' '+key+' stationary assembly');
    wheelTriangles.push(turning.triangles+fixed.triangles);
    wheelSurfaceTriangles.push(turning.surfaceTriangles+fixed.surfaceTriangles);
    removedDegenerateTriangles+=turning.removedDegenerateTriangles+fixed.removedDegenerateTriangles;
  }

  if(kit!=='stock'){
    const aero=engine.unique('Workshop / aero and exhaust');
    const parts=verifyBranch(engine,aero,expected.aero.parts,name+' aero and tailpipe');
    removedDegenerateTriangles+=parts.removedDegenerateTriangles;
  }
  const outlets=kit==='stock'?expected.outlets:expected.aero.outlets;
  assert.equal(meta.ports.length,outlets.length,name+' exhaust port quantity');
  assert.equal([...engine.nodes.values()].filter(({node})=>node.name?.startsWith('mount_pipe_')).length,
    outlets.length,name+' exhaust locator quantity');
  for(const [i,outlet] of outlets.entries()){
    const fixture=engine.unique('mount_pipe_'+i);
    near(xyz(fixture),outlet.slice(0,3),.00006,name+' pipe '+i+' centre');
    near(xyz(fixture),meta.ports[i].xyz,.00001,name+' pipe '+i+' sidecar centre');
    near(fixture.node.extras.radii,outlet.slice(3,5),.00006,name+' pipe '+i+' aperture');
    near(fixture.node.extras.radii,meta.ports[i].radii,.00001,name+' pipe '+i+' sidecar aperture');
    assert.ok(xyz(fixture)[2]<0&&xyz(fixture)[1]>0,name+' pipe is above ground and aft of the axle midpoint');
  }
  const collision=engine.unique('collision_road_footprint');
  assert.equal(collision.node.mesh,undefined,name+' collision is a locator for game dynamics');
  near(collision.world.elements,new Matrix4().elements,.00001,name+' collision origin/axes');
  assert.deepEqual(meta.collision,{type:'orientedRectangleXZ',halfWidth:VEHICLE_DYNAMICS[id].half,
    halfLength:VEHICLE_DYNAMICS[id].span},name+' horizontal collision shape');
  assert.deepEqual(collision.node.extras,meta.collision,name+' collision sidecar correspondence');
  return {name,id,kit,level,triangles:meta.mesh.triangles,wheelTriangles,wheelSurfaceTriangles,
    removedDegenerateTriangles,hubs:meta.mounts,ports:meta.ports,
    collision:meta.collision};
}

const results=[];
for(const name of available)results.push(await verify(name));
for(const {id,...factory} of results.filter(car=>car.kit==='stock')){
  const after=results.find(car=>car.id===id&&car.kit==='track'&&car.level==='high');
  if(!after)continue;
  assert.deepEqual(factory.hubs,after.hubs,id+' factory/track shared mount points');
  assert.deepEqual(factory.collision,after.collision,id+' factory/track collision footprint');
}
const full=results.find(car=>car.name==='car-f40-track'),compact=results.find(car=>car.name==='car-f40-track-low');
if(full&&compact){
  assert.deepEqual(full.hubs,compact.hubs,'F40 full/compact mount points');
  assert.deepEqual(full.ports,compact.ports,'F40 full/compact outlet centre and radii');
  assert.deepEqual(full.collision,compact.collision,'F40 full/compact collision footprint');
  assert.ok(compact.triangles<full.triangles,'F40 compact reduces the exported triangle count');
  assert.ok(compact.wheelSurfaceTriangles.every((n,i)=>n<full.wheelSurfaceTriangles[i]),
    'F40 compact LOD reduces every wheel assembly');
}
console.log(JSON.stringify({folder:basename(folder),verified:results},null,2));
