import {assembly} from './geometry.mjs';
import {canLoadCoastal,coastalTexture,decodeCoastalGeometry} from '../coastal-scans.mjs';

const arms=Object.freeze([
 {name:'Outer east rubble mole',line:[[-802,-0.8],[-664,-21.8],[-594,-38.4],[-518,-70.2],[-441,-111.6]],lamp:0x89614f},
 {name:'South harbor spur',line:[[-829,284.5],[-674,271.5],[-588,253.5],[-542,228.0]],lamp:0x526d5b},
]);
const water=-.55;
const rockTints=[0x9a9a92,0xa9a598,0x83857e,0x777c78,0xaaa095,0x888b82];
const noise=(x)=>(Math.sin(x*54.301+31.17)*43758.5423)%1*.5+.5;

function joinArm(T,arm,materials){
 const {name,line,lamp}=arm;
 const base=new T.Group();base.name='Port Meridian / '+name;
 const kit=assembly(T,materials,{segments:10}), stones=[];
 const cap=1.42;
 for(let i=1;i<line.length;i++){
  const [x,z]=line[i-1],[a,b]=line[i],dx=a-x,dz=b-z,L=Math.hypot(dx,dz);
  const u=dz/L,v=-dx/L;
  const P=(f,d,h)=>[x+dx*f+u*d,h,z+dz*f+v*d];
  const n=Math.ceil(L/4.1);
  for(let k=0;k<n;k++){
   const f=k/n,end=(k+1)/n;
   for(const [d1,d2,h1,h2] of [[-6.4,-2.0,-1.52,cap-.15],[-2.0,2,cap-.15,cap-.19],[2,6.1,cap-.19,-1.48]]){
    const corners=[P(f,d1,h1),P(f,d2,h2),P(end,d2,h2),P(end,d1,h1)];
    kit.face('foundation',0x625e56,corners);
   }
   if(k%2===0){
    const center=P((f+end)*.5,.12,cap+.067);
    kit.slab('cap',0x817b6e,center,[1.68,.12,Math.min(9.3,2*L/n+.048)],[0,Math.atan2(dx,dz),0]);
   }
   for(const [j,d] of [-4.28,-2.30,2.32,4.06].entries()){
    const h=j===0||j===3?.16:.99;
    for(let j2=0;j2<(j===0||j===3?2:1);j2++){
     const hash=i*93+k*27+j*12+j2*66;
     const w=.94+.92*noise(hash+4),f0=(k+.29+.58*j2+.49*noise(hash+2))/n;
     stones.push({p:P(Math.min(1,f0),d+(noise(hash+43)-.5)*1.20,h+.26*noise(hash)),
      color:rockTints[hash%rockTints.length],yaw:noise(hash+1)*6.28,w,h:.76+.55*noise(hash+1.7),d:1.25+.57*noise(hash+5)});
    }
   }
  }
 }
 const [x,z]=line.at(-1),Y=cap+.19;
 kit.round('cap',0x8b8373,[x,water-.50,z],[x,Y,z],3.16);
 kit.round('cap',0x8e887b,[x,Y,z],[x,Y+.19,z],2.25);
 kit.round('beacon',lamp,[x,Y+.07,z],[x,Y+1.15,z],.748);
 kit.round('metal',0x555e54,[x,Y+1.12,z],[x,Y+1.31,z],.888);
 kit.round('beacon',lamp,[x,Y+1.31,z],[x,Y+5.84,z],.646);
 kit.round('metal',0x61655b,[x,Y+5.78,z],[x,Y+6.03,z],.884);
 kit.round('glass',lamp,[x,Y+6.02,z],[x,Y+6.54,z],.456);
 kit.round('metal',0x626a61,[x,Y+6.53,z],[x,Y+6.71,z],.61);
 for(let i=0;i<8;i++){
  const a=i*Math.PI/4,b=(i+1)*Math.PI/4;
  const p=[x+.89*Math.cos(a),Y+6.52,z+.89*Math.sin(a)];
  const q=[x+.89*Math.cos(b),Y+6.52,z+.89*Math.sin(b)];
  kit.round('metal',0x6f7368,p,q,.034);
  kit.round('metal',0x6b7169,[p[0],Y+6.02,p[2]],p,.027);
 }
 base.add(kit.finish(name+' / rubble core and sector beacon'));
 return {base,stones};
}

export function buildMeridianMoles(T,parent,{loadTextures=false,low=false}={}){
 const materials={
  foundation:new T.MeshStandardMaterial({vertexColors:true,roughness:.95,side:T.DoubleSide,envMapIntensity:.54}),
  cap:new T.MeshStandardMaterial({vertexColors:true,roughness:.89,envMapIntensity:.57}),
  metal:new T.MeshStandardMaterial({vertexColors:true,roughness:.71,metalness:.24}),
  beacon:new T.MeshStandardMaterial({vertexColors:true,roughness:.89,envMapIntensity:.54}),
  glass:new T.MeshStandardMaterial({vertexColors:true,roughness:.27,metalness:.19,emissive:0x6d5e39,emissiveIntensity:.15})
 };
 const group=new T.Group();group.name='Meridian / navigable harbor approaches';
 const coasts=arms.map(arm=>joinArm(T,arm,materials));
 group.add(...coasts.map(a=>a.base));parent.add(group);
 const ready=loadTextures&&canLoadCoastal()?Promise.all([
  fetch(new URL('../coastal-shelf-lo.geo',import.meta.url),{signal:AbortSignal.timeout(15000)}).then(r=>{
   if(!r.ok)throw Error('Port riprap asset HTTP '+r.status);
   return r.arrayBuffer();
  }),
  coastalTexture(T,'coastal-shelf-color.webp'),low?null:coastalTexture(T,'coastal-shelf-normal.webp',false)
 ]).then(([data,map,normalMap])=>{
  const geo=decodeCoastalGeometry(T,data);
  geo.computeBoundingBox();
  const size=geo.boundingBox.getSize(new T.Vector3()),center=geo.boundingBox.getCenter(new T.Vector3());
  geo.translate(-center.x,-center.y,-center.z);
  geo.scale(1/size.x,1/size.y,1/size.z);
  const mat=new T.MeshStandardMaterial({map,normalMap,normalScale:new T.Vector2(.58,-.58),
   name:'Photogrammetric quarry blocks in coastal fill',roughness:.94,envMapIntensity:.63});
  const temp=new T.Object3D(),color=new T.Color();
  for(const {base,stones} of coasts){
   const rock=new T.InstancedMesh(geo,mat,stones.length);
   rock.name=base.name+' / weathered riprap';
   for(const [i,s] of stones.entries()){
    temp.position.fromArray(s.p);temp.rotation.set(.17*Math.sin(i*2.4),s.yaw,.14*Math.cos(i*3.2));
    temp.scale.set(1.68*s.w,1.31*s.h,1.77*s.d);temp.updateMatrix();
    rock.setMatrixAt(i,temp.matrix);rock.setColorAt(i,color.setHex(s.color));
   }
   rock.computeBoundingSphere();base.add(rock);
  }
 }).catch(error=>console.warn('Optional Meridian riprap photos unavailable',error)):Promise.resolve();
 return {group,ready};
}
