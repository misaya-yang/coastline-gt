// The plates are the rear-facing faces of each production model's mirror glass.
// Slots, bounds and the resting driver eye are measured in sprung-body metres.
const optics={
 '930':{eye:[.338,1.036,-.204],mesh:'930 / Buffed chrome and stainless',panes:[
  {name:'door',x:[.79,.951],y:[.815,.921],z:[.333,.378],aim:[.10,-.09,-1],width:128,fov:28,aspect:1.6},
  {name:'cabin',x:[-.11,.113],y:[1.083,1.153],z:[.173,.209],aim:[0,-.115,-1],width:248,fov:18,aspect:3.6}
 ]},
 gt3:{eye:[.337,1.087,-.181],mesh:'GT3 / Tinted cabin glazing',panes:[
  {name:'door',x:[.834,.979],y:[.867,.989],z:[.25,.342],aim:[.12,-.09,-1],width:128,fov:28,aspect:1.45},
  {name:'cabin',x:[-.122,.122],y:[1.112,1.176],z:[.247,.256],aim:[0,-.115,-1],width:256,fov:17,aspect:4.1}
 ]},
 amggt:{eye:[.346,1.001,-.425],mesh:'amggt / body / mirror',panes:[
  {name:'door',x:[.868,1.032],y:[.897,1.018],z:[-.167,-.089],aim:[.13,-.10,-1],width:132,fov:27,aspect:1.55},
  {name:'cabin',aim:[0,-.11,-1],width:256,fov:17,aspect:3.8}
 ]},
 r8:{eye:[.322,.983,.132],mesh:'r8 / body / mirror',panes:[
  {name:'door',x:[.85,1.016],y:[.823,.946],z:[.63,.693],aim:[.12,-.09,-1],width:144,fov:27,aspect:1.65},
  {name:'cabin',aim:[0,-.12,-1],width:248,fov:18,aspect:3.5}
 ]},
 gtr:{eye:[.372,1.124,-.229],mesh:'R35 | mirror lens',panes:[
  {name:'door',x:[.837,1.025],y:[.911,1.058],z:[.235,.313],aim:[.14,-.09,-1],width:144,fov:27,aspect:1.55},
  {name:'cabin',x:[-.103,.105],y:[1.181,1.242],z:[.188,.246],aim:[0,-.115,-1],width:248,fov:17,aspect:3.85}
 ]},
 svj:{eye:[.315,.951,.334],mesh:'SVJ / vacuum-deposited optical reflector',panes:[
  {name:'door',x:[.899,1.111],y:[.778,.897],z:[.689,.809],aim:[.11,-.085,-1],width:152,fov:27,aspect:2},
  {name:'cabin',aim:[0,-.12,-1],width:232,fov:17,aspect:3.5}
 ]},
 f40:{eye:[.332,.946,.064],mesh:'F40 / F40_Chrome.001',panes:[
  {name:'door',x:[.87,1.08],y:[.77,.87],z:[.55,.67],aim:[.09,-.075,-1],width:144,fov:26,aspect:1.9}
 ]},
 chiron:{eye:[.390,.982,.113],mesh:'Chiron / Machined wheels and signature C rails',panes:[
  {name:'door',x:[.93,1.13],y:[.865,.98],z:[.61,.74],aim:[.13,-.12,-1],width:144,fov:29,aspect:1.9},
  {name:'cabin',x:[-.09,.09],y:[1.025,1.075],z:[.49,.57],aim:[0,-.12,-1],width:256,fov:18,aspect:3.5}
 ]}
};
const interval=.105, probeLayer=27,panesHeight=72;
const between=(value,[min,max])=>value>=min&&value<=max;

function mirrorCanopy(T,scene){
 const trees=[],batches=new Map(),sample=new T.Vector3();
 const tile=34,capacity=20,key=(x,z)=>x+4096*z;
 scene.traverse(o=>{
  const match=/^Alder (canopy|timber) \/ (.+) ([01])$/.exec(o.name);
  if(!match||!o.isInstancedMesh)return;
  trees.push(o);
  if(match[3]!=='1'||!o.userData.skyOccluders?.length)return;
  const species=batches.get(match[2])??{};
  species[match[1]]=o;
  batches.set(match[2],species);
 });
 const groups=[];
 for(const {canopy,timber} of batches.values()){
  if(!canopy||!timber)continue;
  const tiles=new Map();
  const clones=[canopy,timber].map(o=>{
   const clone=new T.InstancedMesh(o.geometry,o.material,capacity);
   clone.name='Driver mirror trees / '+o.name;
   clone.layers.set(probeLayer);
   clone.visible=false;
   clone.frustumCulled=false;
   clone.instanceMatrix.setUsage(T.DynamicDrawUsage);
   // Match the existing coarse-tree shader program when the driver enters.
   if(o.instanceColor)clone.instanceColor=new T.InstancedBufferAttribute(new Float32Array(capacity*3).fill(.92),3);
   o.parent.add(clone);
   return clone;
  });
  canopy.parent.updateWorldMatrix(true,false);
  for(const matrix of canopy.userData.skyOccluders){
   const e=matrix.elements,height=Math.hypot(e[4],e[5],e[6]);
   const trunk=sample.setFromMatrixPosition(matrix).applyMatrix4(canopy.parent.matrixWorld);
   const id=key(Math.floor(trunk.x/tile),Math.floor(trunk.z/tile));
   if(!tiles.has(id))tiles.set(id,[]);
   tiles.get(id).push({matrix,radius:Math.max(3,height*.59),centre:trunk.clone().setY(trunk.y+height*.44)});
  }
  groups.push({tiles,clones});
 }
 const projection=new T.Matrix4(),frustum=new T.Frustum(),bound=new T.Sphere(),sites=[],hidden=[];
 function begin(camera){
  if(!groups.length)return;
  // The main camera has its own tree budgets. Use a small selection from
  // the existing distant meshes on the opposite side of the same world.
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  const p=camera.position,range=camera.far;
  for(const o of trees)if(o.visible){o.visible=false;hidden.push(o);}
  for(const {tiles,clones} of groups){
   sites.length=0;
   for(let z=Math.floor((p.z-range)/tile);z<=Math.floor((p.z+range)/tile);z++){
    for(let x=Math.floor((p.x-range)/tile);x<=Math.floor((p.x+range)/tile);x++){
     const rows=tiles.get(key(x,z));
     if(!rows)continue;
     for(const row of rows){
      const d2=p.distanceToSquared(row.centre);
      if(d2<=(range+row.radius)**2&&frustum.intersectsSphere(bound.set(row.centre,row.radius))){
       row.distance=d2;
       sites.push(row);
      }
     }
    }
   }
   if(sites.length>capacity)sites.sort((a,b)=>a.distance-b.distance);
   const count=Math.min(sites.length,capacity);
   for(const clone of clones){
    clone.visible=count>0;
    clone.count=count;
    for(let i=0;i<count;i++)clone.setMatrixAt(i,sites[i].matrix);
    if(count)clone.instanceMatrix.needsUpdate=true;
   }
  }
 }
 function end(){
   for(const tree of hidden)tree.visible=true;
   hidden.length=0;
   for(const {clones} of groups)for(const clone of clones)clone.visible=false;
 }
 return {begin,end,dispose(){
  end();
  for(const {clones} of groups)for(const clone of clones){clone.removeFromParent();clone.dispose();}
 }};
}

function panelGeometry(T,source,config,transform){
 const {index,attributes:{position}}=source,normal=new T.Vector3(),centre=new T.Vector3();
 const bounds=new T.Box3(),parts=[];
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),face=new T.Vector3(),edge=new T.Vector3();
 for(let i=0;i<(index?.count??position.count);i+=3){
  a.fromBufferAttribute(position,index?.getX(i)??i).applyMatrix4(transform);
  b.fromBufferAttribute(position,index?.getX(i+1)??i+1).applyMatrix4(transform);
  c.fromBufferAttribute(position,index?.getX(i+2)??i+2).applyMatrix4(transform);
  if(config){
   centre.copy(a).add(b).add(c).multiplyScalar(1/3);
   if(!between(centre.x,config.x)||!between(centre.y,config.y)||!between(centre.z,config.z))continue;
  }
  face.subVectors(b,a).cross(edge.subVectors(c,a));
  if(face.z>=-.76*face.length())continue;
  normal.add(face);
  bounds.expandByPoint(a).expandByPoint(b).expandByPoint(c);
  parts.push(a.clone(),b.clone(),c.clone());
 }
 if(!parts.length)return null;
 normal.normalize();
 bounds.getCenter(centre);
 const across=new T.Vector3(0,1,0).cross(normal).normalize();
 const up=normal.clone().cross(across);
 const offsets=parts.map(v=>[v.dot(across),v.dot(up)]);
 const minU=Math.min(...offsets.map(p=>p[0])),maxU=Math.max(...offsets.map(p=>p[0]));
 const minV=Math.min(...offsets.map(p=>p[1])),maxV=Math.max(...offsets.map(p=>p[1]));
 if(maxU-minU<.025||maxV-minV<.015)return null;
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(parts.flatMap(v=>v.addScaledVector(normal,.0007).toArray()),3));
 geometry.setAttribute('uv',new T.Float32BufferAttribute(offsets.flatMap(([u,v])=>[
  (maxU-u)/(maxU-minU),(v-minV)/(maxV-minV)
 ]),2));
 return {geometry,centre};
}

export function fitMirror(T,skin,model,restingEye){
 const rig=Object.hasOwn(optics,model)?optics[model]:null;
 if(!rig||!skin)return {update(){},hide(){},align(){},snapshot:()=>({drawn:0,visible:[]}),dispose(){}};
 const stockGlass=skin.getObjectByName(rig.mesh);
 const cabinGlass=skin.getObjectByName('driver-rear-mirror-glass')??skin.getObjectByName('driver-mirror-glass');
 const eye=new T.Vector3().fromArray(restingEye?.length===3&&restingEye.every(Number.isFinite)?restingEye:rig.eye);
 skin.updateWorldMatrix(true,true);
 const inverse=skin.matrixWorld.clone().invert();
 // Select the textured program before first use. The uninitialised
 // sampler is never drawn, because a panel stays hidden until it has a
 // completed projection. Actual render targets remain strictly on demand.
 const lookup=new T.Texture();
 const panels=[];
 for(const config of rig.panes){
  const dedicated=config.name==='cabin'&&cabinGlass?.geometry?cabinGlass:null;
  const source=dedicated??(config.x?stockGlass:null);
  if(!source?.geometry?.attributes.position)continue;
  const transform=inverse.clone().multiply(source.matrixWorld);
  const face=panelGeometry(T,source.geometry,dedicated?null:config,transform);
  if(!face)continue;
  const adjustedNormal=new T.Vector3();
  const material=new T.MeshBasicMaterial({color:0xc7d0d7,map:lookup});
  const mesh=new T.Mesh(face.geometry,material);
  mesh.name='Driver mirror / '+config.name;
  mesh.visible=false;
  skin.add(mesh);
  panels.push({...face,config,adjustedNormal,mesh,target:null});
 }
 const rearView=new T.PerspectiveCamera(24,2,.21,72);
 rearView.layers.set(probeLayer);
 const aim=new T.Vector3(),viewEye=new T.Vector3(),localEye=new T.Vector3();
 // Re-aim the actual glass only when the driver changes seats. Head motion
 // during a turn still changes the reflected ray relative to that resting eye.
 function align(rest){
  if(rest)eye.fromArray(rest);
  for(const panel of panels){
   aim.subVectors(panel.centre,eye).normalize();
   panel.adjustedNormal.fromArray(panel.config.aim).normalize().sub(aim).normalize();
  }
  hide();
 }
 const visible=new T.Frustum(),viewProjection=new T.Matrix4();
 let root=skin;
 while(root.parent&&!root.parent.isScene)root=root.parent;
 const rivalLayers=[];
 let drawn=0,index=0,elapsed=interval,drawing=false,geometryTagged,canopy,retired=false,unavailable=false;
 function hide(){
  for(const panel of panels)panel.mesh.visible=false;
  elapsed=interval;
 }
 align();
 function update(renderer,scene,dt,driverCamera){
  if(retired||unavailable||drawing||!panels.length||!root.visible)return;
  elapsed+=Math.min(.15,Math.max(0,Number.isFinite(dt)?dt:0));
  if(elapsed<interval)return;
  // Keep the physical glass whenever the regional probe has no filtered
  // scene or the device has stopped sustaining the cockpit view.
  if(geometryTagged===undefined){
   geometryTagged=false;
   scene.traverse(o=>{if(o.isMesh&&o.layers.test(rearView.layers))geometryTagged=true;});
   if(geometryTagged)canopy=mirrorCanopy(T,scene);
  }
  if(!geometryTagged)return;
  if(dt>.048){
   if(elapsed>.33){for(const panel of panels)panel.mesh.visible=false;}
   return;
  }
  skin.updateWorldMatrix(true,false);
  if(driverCamera){
   driverCamera.updateMatrixWorld();
   viewProjection.multiplyMatrices(driverCamera.projectionMatrix,driverCamera.matrixWorldInverse);
   visible.setFromProjectionMatrix(viewProjection,driverCamera.coordinateSystem);
   driverCamera.getWorldPosition(viewEye);
   skin.worldToLocal(localEye.copy(viewEye));
  }else localEye.copy(eye);
  let panel;
  for(let i=0;i<panels.length;i++){
   const candidate=panels[index++%panels.length];
   candidate.mesh.updateWorldMatrix(false,false);
   if(!driverCamera||visible.intersectsObject(candidate.mesh)){panel=candidate;break;}
  }
  if(!panel){elapsed=0;return;}
  if(!panel.target){
   panel.target=new T.WebGLRenderTarget(panel.config.width,panesHeight,{
    type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,
    generateMipmaps:false
   });
   panel.target.texture.name='Driver mirror / '+panel.config.name;
   panel.mesh.material.map=panel.target.texture;
   panel.mesh.material.needsUpdate=true;
  }
  aim.subVectors(panel.centre,localEye).normalize().reflect(panel.adjustedNormal);
  aim.transformDirection(skin.matrixWorld);
  rearView.position.copy(panel.centre).applyMatrix4(skin.matrixWorld);
  rearView.up.set(0,1,0).transformDirection(skin.matrixWorld);
  rearView.lookAt(aim.add(rearView.position));
  rearView.fov=panel.config.fov;
  rearView.aspect=panel.config.aspect;
  rearView.updateProjectionMatrix();
  const previous=renderer.getRenderTarget(),cube=renderer.getActiveCubeFace(),mip=renderer.getActiveMipmapLevel();
  const shadow=renderer.shadowMap,auto=shadow.autoUpdate,due=shadow.needsUpdate;
  const ownVisible=root.visible,clear=renderer.autoClear;
  drawing=true;
  try{
   renderer.autoClear=true;
   shadow.autoUpdate=false;
   shadow.needsUpdate=false;
   root.visible=false;
   canopy.begin(rearView);
   const opponents=scene.getObjectByName('Opponents | exterior');
   if(opponents?.visible)opponents.traverseVisible(o=>{
    if(o.isMesh&&!o.layers.test(rearView.layers)){
     rivalLayers.push(o);
     o.layers.enable(probeLayer);
    }
   });
   renderer.setRenderTarget(panel.target);
   renderer.render(scene,rearView);
  }catch{
   // The existing mirror material remains a safe fallback if offscreen
   // rendering fails. Keep the main view alive and avoid retrying each frame.
   unavailable=true;
   hide();
   return;
  }finally{
   for(const o of rivalLayers)o.layers.disable(probeLayer);
   rivalLayers.length=0;
   canopy.end();
   root.visible=ownVisible;
   shadow.autoUpdate=auto;
   shadow.needsUpdate=due;
   renderer.autoClear=clear;
   renderer.setRenderTarget(previous,cube,mip);
   drawing=false;
  }
  elapsed=0;
  panel.mesh.visible=true;drawn++;
 }
 return {
  update,hide,align,
  snapshot:()=>({drawn,visible:panels.filter(p=>p.mesh.visible).map(p=>p.config.name)}),
  dispose(){
   if(retired)return;
   retired=true;
   hide();
   for(const panel of panels){panel.mesh.removeFromParent();panel.geometry.dispose();panel.mesh.material.dispose();panel.target?.dispose();}
   lookup.dispose();
   canopy?.dispose();
  }
 };
}
