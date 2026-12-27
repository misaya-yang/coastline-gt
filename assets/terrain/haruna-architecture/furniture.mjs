import {canLoadCoastal,coastalTexture} from '../coastal-scans.mjs';
import {finishSignPanels} from '../../track/road-sign-art.mjs';
import {hinge} from '../../../src/world/roadside-posts.mjs';

export function harunaPanelSites(track, ground) {
  const sites=[];
  for (const [i,corner] of track.gutterRanges.entries()) {
    for (const shift of [i===2?-19:-12, i===4?15:8]) {
      const s=corner.apex+shift,p=track.sample(s),driver=track.sample(s-25),side=-corner.side;
      const width=track.width+2.64;
      const x=p.x+side*Math.cos(p.yaw)*width,z=p.z-side*Math.sin(p.yaw)*width;
      const y=ground(x,z),height=Math.max(1.35,Math.min(2.90,p.y+1.36-y));
      const yaw=Math.atan2(driver.x-x,driver.z-z);
      const p0=track.sample(corner.apex-13),p1=track.sample(corner.apex+13);
      // A forward-facing track camera looking towards world +Z shows -X at screen right.
      const hand=-Math.sign(Math.sin(p1.yaw-p0.yaw));
      sites.push({x,y,z,yaw,height,hand,kind:'chevron'});
    }
  }
  for(const [s,side] of [[381,-1],[1411,1],[1788,-1]]) {
    const p=track.sample(s),driver=track.sample(s-27);
    const d=side*(track.width+2.64),x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
    const y=ground(x,z),yaw=Math.atan2(driver.x-x,driver.z-z);
    sites.push({x,y,z,yaw,height:Math.max(1.9,Math.min(3.55,p.y+2.15-y)),kind:'winding'});
  }
  return sites.filter(p=>Math.abs(track.project(p.x,p.z).lateral)>track.width+1.7);
}

export async function installHarunaSigns(T,parent,track,ground) {
  if (!canLoadCoastal()) return;
  const root=new T.Group();root.name='Haruna / pressed roadside signs';
  const zinc=new T.MeshStandardMaterial({color:0x96968d,metalness:.46,roughness:.68});
  const base=new T.MeshStandardMaterial({color:0x817d71,roughness:.89});
  const backing=new T.MeshStandardMaterial({color:0x666d69,metalness:.42,roughness:.64});
  const sheet=()=>finish(new T.MeshStandardMaterial({color:0xece3cd,roughness:.51,alphaTest:.46,metalness:.008}));
  function finish(m){finishSignPanels(m,'akina');return m;}
  const [warning,chevron] = await Promise.all([
    coastalTexture(T,'haruna-architecture/winding.svg'),
    coastalTexture(T,'haruna-architecture/chevron.svg'),
  ]);
  const flipped=chevron.clone();flipped.repeat.x=-1;flipped.offset.x=1;flipped.needsUpdate=true;
  const left=sheet(),right=sheet(),winding=sheet();
  left.map=flipped;right.map=chevron;winding.map=warning;

  const face=new T.PlaneGeometry(1,1),cube=new T.BoxGeometry(1,1,1);
  const pole=new T.CylinderGeometry(.032,.037,1,10);
  const foot=new T.CylinderGeometry(.104,.145,.34,10);
  const bolt=new T.CylinderGeometry(.011,.011,.023,6).rotateX(Math.PI/2);
  const part=new T.Object3D(),anchor=new T.Object3D(),combined=new T.Matrix4();
  const bins=new Map();
  let joint=null,index=0;
  function add(name,geometry,material,x,y,z,sx,sy,sz,roll=0) {
    part.position.set(x,y,z);part.scale.set(sx,sy,sz);part.rotation.z=roll;part.updateMatrix();
    combined.multiplyMatrices(anchor.matrix,part.matrix);
    if (!bins.has(material)) bins.set(material,new Map());
    const group=bins.get(material);
    if (!group.has(geometry)) group.set(geometry,{name,instances:[]});
    group.get(geometry).instances.push([combined.clone(),joint]);
  }

  for (const {x,y,z,yaw,height:h,kind,hand} of harunaPanelSites(track,ground)) {
    anchor.position.set(x,y,z);anchor.rotation.y=yaw;anchor.updateMatrix();
    joint=null;
    add('Cast footing',foot,base,0,-.11,0,1,1,1);
    joint=hinge(T,track,'haruna:panel:'+index++,[x,y,z],h+.191,[[x,z,.037]],'sign');
    add('Galvanised capped post',pole,zinc,0,h*.5-.019,0,1,h+.42,1);
    const diamond=kind==='winding',w=diamond?.92:1.05,length=diamond?.92:.50;
    const shell=diamond?.650:w;
    add('Pressed alloy back',cube,backing,0,h,.043,shell,diamond?shell:length,.023,diamond?Math.PI*.25:0);
    for (const v of [-.132,.129]) {
      add('Panel clamp channel',cube,zinc,0,h+v,.026,w*.47,.044,.053);
      add('Dome head fastener',bolt,zinc,0,h+v,.061,1,1,1);
    }
    const material=diamond?winding:hand<0?left:right;
    // Share the directional retroreflection applied by night-lighting.mjs.
    add('Direction plaques and curve chevrons',face,material,0,h,.056,w,length,1);
  }
  for(const [material,geometries] of bins)for(const [geometry,bin] of geometries) {
    const mesh=new T.InstancedMesh(geometry,material,bin.instances.length);mesh.name=bin.name;
    for (const [i,[m,owner]] of bin.instances.entries()){
      mesh.setMatrixAt(i,m);owner?.mount(mesh,i);
    }
    mesh.computeBoundingSphere();mesh.receiveShadow=true;
    root.add(mesh);
  }
  parent.add(root);
}
