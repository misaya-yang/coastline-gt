import {cabinIslands,cabinSubset} from '../cabin-mesh-kit.mjs';

export const specs={
 chiron:{eye:[.386,.982,.158],fov:57,pitch:-.057,ratio:12.4,glass:'Chiron / Blue-tinted glass'}
};

const smooth=(a,b,v)=>{
 const t=Math.min(1,Math.max(0,(v-a)/(b-a)));
 return t*t*(3-2*t);
};
const shellName='Chiron / Cockpit leather';
const sealName='Chiron / Intake fillet and grille';
const gaugeName='Chiron / Recessed instrument faces';

// Adjust just the inner-facing wrap of the pillar and header. Coordinates
// are measured on the Chiron shell and the two glass skins, in metres.
const sideStations=[[.88,.722],[.93,.694],[.98,.663],[1.028,.631],[1.078,.608],[1.122,.579]];
function linerEdge(y){
 for(let i=1;i<sideStations.length;i++){
  const [end,x1]=sideStations[i], [start,x0]=sideStations[i-1];
  if(y<=end)return x0+(x1-x0)*Math.max(0,(y-start)/(end-start));
 }
 return sideStations.at(-1)[1];
}
function headliner(source){
 const result=source.clone(),pos=result.attributes.position;
 for(const part of cabinIslands(source).islands){
  const {min,max,triangles}=part;
  const roof=min[0]<-.91&&max[0]>.93&&max[1]>1.16;
  const cover=min[0]>-.085&&max[0]<.083&&min[1]>1.02&&max[1]<1.12&&min[2]>.48&&max[2]<.574;
  if(!roof&&!cover)continue;
  for(const i of new Set(triangles)){
   const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
   if(cover){
    const tuck=smooth(1.059,1.086,y);
    pos.setXYZ(i,x*(1-.24*tuck),y+.010*tuck,z+.020*tuck);
    continue;
   }
   const ax=Math.abs(x),edge=linerEdge(y);
   const outer=(1-smooth(.014,.074,Math.abs(ax-edge)));
   const upper=smooth(.878,.916,y)*(1-smooth(1.104,1.146,y));
   const inside=smooth(.325,.440,z)*(1-smooth(.81,.908,z));
   const pillar=outer*upper*inside;
   const header=(1-smooth(.49,.63,ax))*smooth(1.066,1.103,y)*
    (1-smooth(1.136,1.161,y))*smooth(.36,.478,z)*(1-smooth(.576,.673,z));
   pos.setXYZ(i,x+Math.sign(x)*.041*pillar,y+.016*header+.005*pillar,z+.011*header+.007*pillar);
  }
 }
 result.computeBoundingBox();
 result.computeBoundingSphere();
 return result;
}

function weatherstrip(T,source){
 const result=source.clone(),pos=result.attributes.position;
 const dry=[],wet=[];
 for(const {min,max,triangles} of cabinIslands(source).islands){
  const gasket=min[0]<-.75&&max[0]>.75&&min[1]>.83&&min[1]<.86&&
   max[1]>1.12&&max[1]<1.15&&min[2]>.42&&min[2]<.452&&max[2]<.975;
  if(gasket)continue;
  const parked=min[0]>-.68&&max[0]<.68&&min[1]>.849&&max[1]<.89&&min[2]>1&&max[2]<1.31;
  for(const i of triangles){
   dry.push(i);
   if(!parked)wet.push(i);
  }
  const side=Math.sign(min[0]+max[0]);
  // Front edge of each side-light, separate from the large upper body shell.
  const upright=min[1]>.858&&max[1]>.991&&max[1]<1.024&&min[2]>.535&&max[2]<.595&&
   Math.min(Math.abs(min[0]),Math.abs(max[0]))>.665&&Math.max(Math.abs(min[0]),Math.abs(max[0]))<.831;
  const switchMount=min[0]>-.046&&max[0]<.050&&min[2]>.39&&max[2]<1.01&&min[1]>.53&&max[1]<.866;
  if(!upright&&!switchMount)continue;
  for(const i of new Set(triangles)){
   const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
   if(upright){
    const t=smooth(.866,1.006,y);
    const axisX=side*(.797-.111*t),axisZ=.574-.015*t;
    const fit=.37*smooth(.866,.897,y)*(1-smooth(.984,1.009,y));
    pos.setXYZ(i,x+(axisX-x)*fit,y,z+(axisZ-z)*fit);
   }else{
    const inset=smooth(.555,.630,z)*(1-smooth(.886,.961,z));
    pos.setY(i,y-.027*inset);
   }
  }
 }
 const pieces=[cabinSubset(T,result,dry),cabinSubset(T,result,wet)];
 result.dispose();
 return pieces;
}

function rounded(path,points,r=.17){
 const at=(a,b)=>[a[0]+(b[0]-a[0])*r,a[1]+(b[1]-a[1])*r];
 for(const [i,point] of points.entries()){
  const incoming=at(point,points[(i+points.length-1)%points.length]);
  const outgoing=at(point,points[(i+1)%points.length]);
  if(i===0)path.moveTo(...incoming);
  else path.lineTo(...incoming);
  path.quadraticCurveTo(...point,...outgoing);
 }
 path.closePath();
 return path;
}

function panel(T,parent,material,name,outline,cutout,depth,bevel){
 const shape=rounded(new T.Shape(),outline);
 if(cutout)shape.holes.push(rounded(new T.Path(),cutout));
 const geometry=new T.ExtrudeGeometry(shape,{depth,bevelThickness:bevel,bevelSize:bevel,
  bevelSegments:3,curveSegments:5,steps:1});
 const mesh=new T.Mesh(geometry,material);
 mesh.name=name;
 mesh.receiveShadow=true;
 parent.add(mesh);
 return mesh;
}

function steering(T,group,aluminium,dark){
 const sideSpoke=[[.041,.014],[.074,.026],[.115,.026],[.137,.014],[.145,-.012],
  [.129,-.024],[.104,-.025],[.083,-.013],[.043,-.012]];
 const slot=[[.086,.004],[.110,.011],[.126,.006],[.126,-.006],[.109,-.009],[.091,-.006]];
 for(const sign of [-1,1]){
  const spoke=panel(T,group,aluminium,'Chiron driving / lateral alloy spoke',sideSpoke,slot,.007,.0016);
  spoke.scale.x=sign;
  spoke.position.z=.012;
  const switchFace=panel(T,group,dark,'Chiron driving / wheel switch recess',
   [[.063,.014],[.075,.018],[.085,.015],[.085,.005],[.066,.004]],null,.002,.001);
  switchFace.scale.x=sign;
  switchFace.position.z=.008;
  const paddle=panel(T,group,aluminium,'Chiron driving / shift paddle',
   [[.108,.027],[.119,.067],[.128,.080],[.137,.073],[.130,.038],[.119,.029]],null,.004,.0013);
  paddle.scale.x=sign;
  paddle.position.z=.049;
  const knob=new T.Mesh(new T.CylinderGeometry(.009,.010,.005,24),dark);
  knob.rotation.x=Math.PI*.5;
  knob.position.set(sign*.088,-.036,.024);
  knob.name='Chiron driving / rotary wheel control';
  group.add(knob);
 }
 const lower=panel(T,group,aluminium,'Chiron driving / lower alloy spoke',
  [[-.023,-.051],[.023,-.051],[.019,-.082],[.011,-.132],[-.011,-.132],[-.019,-.082]],
  [[-.010,-.083],[.010,-.083],[.007,-.119],[-.007,-.119]],.007,.0015);
 lower.position.z=.012;
}

function cluster(T,root,display,alloy){
 const bezel=[[-.027,-.021],[.024,-.021],[.028,-.014],[.028,.015],[.022,.021],
  [-.021,.021],[-.028,.015],[-.028,-.013]];
 for(const sign of [-1,1]){
  const group=new T.Group();
  group.position.set(.395+sign*.075,.792,.767);
  group.rotation.y=-sign*.18;
  root.add(group);
  const opening=bezel.map(([x,y])=>[x*.90,y*.87]);
  panel(T,group,alloy,'Chiron driving / display surround',bezel,opening,.002,.00065);
  const screen=panel(T,group,display,'Chiron driving / inset TFT',opening,null,.001,.00055);
  screen.position.z=.002;
 }
}

function atHeader(T,geometry){
 const position=geometry.attributes.position,keep=[];
 // The analytical wiper glass extends above the curved inner roof edge.
 // Terminate this transparent surface at the frit above the sweep. The
 // retained positions and UVs still use the measured pane and wiper path.
 for(let i=0;i<geometry.index.count;i+=3){
  const a=geometry.index.getX(i),b=geometry.index.getX(i+1),c=geometry.index.getX(i+2);
  const limit=1.101;
  if(position.getY(a)<limit&&position.getY(b)<limit&&position.getY(c)<limit)keep.push(a,b,c);
 }
 return cabinSubset(T,geometry,keep);
}

export function mount(T,skin,model){
 const wheel=model==='chiron'&&skin.getObjectByName('driver-steering-wheel');
 const trim=wheel&&wheel.children.find(part=>part.name==='Steering wheel / Satin steering trim');
 const tabs=wheel&&wheel.children.find(part=>part.name==='Steering wheel / Cockpit leather');
 const leather=skin.getObjectByName(shellName);
 const seal=skin.getObjectByName(sealName);
 const gauges=skin.getObjectByName(gaugeName);
 if(!wheel||!trim||!leather||!seal||!gauges)return {show(){},hide(){},dispose(){}};
 const keep=[];
 for(const {min,max,triangles} of cabinIslands(gauges.geometry).islands){
  const wing=max[0]-min[0]>.048&&min[0]>.27&&max[0]<.51&&min[1]>.764&&max[1]<.817&&
   min[2]>.746&&max[2]<.793;
  if(!wing)keep.push(...triangles);
 }
 const badges=[];
 for(const {min,max,triangles} of cabinIslands(trim.geometry).islands){
  const center=min[0]>-.043&&max[0]<.044&&min[1]>-.055&&max[1]<.036&&max[2]<.001;
  const mark=min[0]>-.008&&max[0]<.008&&min[1]>.128;
  if(center||mark)badges.push(...triangles);
 }
 const replacements=[
  [leather,leather.geometry,headliner(leather.geometry)],
  [gauges,gauges.geometry,cabinSubset(T,gauges.geometry,keep)],
  [trim,trim.geometry,cabinSubset(T,trim.geometry,badges)]
 ];
 const metal=new T.MeshStandardMaterial({color:0xadb2b5,metalness:.76,roughness:.35,envMapIntensity:.57});
 const matte=new T.MeshStandardMaterial({color:0x26282e,metalness:.22,roughness:.63,envMapIntensity:.34});
 const screen=new T.MeshStandardMaterial({color:0x121f27,emissive:0x142b39,emissiveIntensity:.16,roughness:.61,metalness:.07});
 const spokeSet=new T.Group(),instrumentSet=new T.Group();
 const trimPieces=weatherstrip(T,seal.geometry);
 const cabinSeal=new T.Mesh(trimPieces[0],seal.material);
 cabinSeal.receiveShadow=seal.receiveShadow;
 cabinSeal.name='Chiron driving / front-quarter trim';
 spokeSet.name='Chiron driving / wheel treatment';
 instrumentSet.name='Chiron driving / instruments';
 steering(T,spokeSet,metal,matte);
 cluster(T,instrumentSet,screen,matte);
 instrumentSet.add(cabinSeal);
 wheel.add(spokeSet);
 skin.add(instrumentSet);
 spokeSet.visible=instrumentSet.visible=false;
 let active=false,disposed=false,sealWasVisible=true,tabsWereVisible=true,weather,film;
 function show(){
  if(active||disposed)return;
  active=true;
  sealWasVisible=seal.visible;
  seal.visible=false;
  tabsWereVisible=tabs?.visible;
  if(tabs)tabs.visible=false;
  spokeSet.visible=instrumentSet.visible=true;
  for(const [mesh,,geometry] of replacements)mesh.geometry=geometry;
  weather??=skin.getObjectByName('Front glass | weather');
  cabinSeal.geometry=trimPieces[Number(!!weather)];
  if(weather&&!film){
   const mesh=weather.getObjectByName('Rain | windscreen film');
   if(mesh)film={mesh,original:mesh.geometry,inside:atHeader(T,mesh.geometry)};
  }
  if(film)film.mesh.geometry=film.inside;
 }
 function update(){
  const geometry=trimPieces[Number(!!weather?.visible)];
  if(cabinSeal.geometry!==geometry)cabinSeal.geometry=geometry;
 }
 function hide(){
  if(!active)return;
  active=false;
  seal.visible=sealWasVisible;
  if(tabs)tabs.visible=tabsWereVisible;
  spokeSet.visible=instrumentSet.visible=false;
  for(const [mesh,original] of replacements)mesh.geometry=original;
  if(film)film.mesh.geometry=film.original;
 }
 function dispose(){
  if(disposed)return;
  hide();
  disposed=true;
  for(const group of [spokeSet,instrumentSet]){
   group.traverse(mesh=>{if(mesh!==cabinSeal)mesh.geometry?.dispose();});
   group.removeFromParent();
  }
  for(const geometry of trimPieces)geometry.dispose();
  for(const [,,geometry] of replacements)geometry.dispose();
  film?.inside.dispose();
  for(const material of [metal,matte,screen])material.dispose();
 }
 return {show,hide,dispose,update};
}
