import {assembly} from './geometry.mjs';
import {gantryLegStations,gantryWheelOffsets,hangingCable} from './gantry-travel.mjs';
import {ISO40} from './quay-containers.mjs';

const railColor=0x62675f,polish=0x888b80,rust=0x776449;
const chalk=0x939077,tar=0x61584c,pipe=0x71786e,black=0x454c44;

function liveMetal(T){
 const mat=(name,r,m)=>new T.MeshStandardMaterial({name,vertexColors:true,roughness:r,metalness:m,envMapIntensity:.54});
 return {metal:mat('Meridian / polished rail and treated zinc',.69,.37),
  concrete:mat('Meridian / crane rail channel grout',.89,.015),
  paint:mat('Meridian / zinc-rich pier cabinet enamel',.79,.12)};
}

function createRailbed(T,cranes,deck,gauge,low){
 const materials=liveMetal(T),k=assembly(T,materials,{segments:low?6:8});
 const x0=cranes[0].x;
 for(const x of [x0-gauge,x0+gauge]){
  // The foot and web sit in the slot. The crown keeps the wheel elevation
  // agreement with the two gantry detail tiers.
  for(let i=0;i<22;i++){
   const start=-174+i*(391/22),span=391/22,z=start+span*.5;
   const edgeTint=[0x7b7464,0x746f63,0x817a6b,0x776f62][i%4];
   for(const a of [-1,1]){
    k.slab('concrete',edgeTint,[x+a*.29,.001,z],[.211,.007,span-.026]);
    k.slab('concrete',tar,[x+a*.168,.0005,z],[.083,.009,span-.017]);
   }
   k.slab('metal',railColor,[x,.004,z],[.187,.026,span-.009]);
   if(!low&&i%2===0)k.slab('metal',0x675d51,[x,.005,start+.031],[.245,.020,.067]);
  }
  for(const {z} of cranes){
   for(let j=-6;j<=6;j++){
    const q=z+j*(low?2.13:1.58)+.71;
    for(const a of [-1,1]){
     k.slab('metal',0x5e5e52,[x+a*.121,.019,q],[.111,.033,.147]);
     if(!low)k.round('metal',0x7c7464,[x+a*.137,.034,q],[x+a*.137,.054,q],.031);
    }
   }
  }
 }
 const group=k.finish('Meridian / inset rail head, welds and clip anchors');
 group.position.y=deck;
 return group;
}

function contacts(T,cranes,cargo,deck){
 const position=[],rgba=[],index=[],col=new T.Color();
 const stain=(x,z,dx,dz,yaw,tint,opacity)=>{
  const first=position.length/3;
  const c=Math.cos(yaw),s=Math.sin(yaw),n=16;
  col.setHex(tint);
  const add=(t,k,a)=>{
   const u=dx*t*Math.cos(k),v=dz*t*Math.sin(k);
   position.push(x+u*c+v*s,deck+.007,z-u*s+v*c);
   rgba.push(col.r,col.g,col.b,a);
  };
  add(0,0,opacity);
  for(const [tier,t] of [.52,1.0].entries())for(let i=0;i<n;i++){
   const k=Math.PI*2*i/n;
   add(t*(1+.064*Math.cos(k*3+x)),k,tier===0?opacity*.69:0);
  }
  for(let i=0;i<n;i++){
   const a=first+1+i,b=first+1+(i+1)%n;
   index.push(first,b,a,a,b,b+n,a,b+n,a+n);
  }
 };
 const places=new Set();
 for(const p of cargo){
  const key=Math.round(p.x*5)+':'+Math.round(p.z*5);
  if(places.has(key))continue;
  places.add(key);
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
  stain(p.x,p.z,1.28,6.20,p.yaw,0x3f3a31,.34);
  for(const x of [-1.095,1.095])for(const z of [-ISO40.length*.48,ISO40.length*.48]){
   stain(p.x+c*x+s*z,p.z-s*x+c*z,.318,.39,p.yaw,0x40372c,.49);
  }
 }
 for(const {x,z,gauge} of cranes){
  for(const a of [-gauge,gauge])for(const b of gantryLegStations){
   for(const dz of gantryWheelOffsets)stain(x+a,z+b+dz,.371,.53,0,0x353731,.41);
   const h=a>0?-.52:.49;
   stain(x+a+h,z+b+.64,1.17,1.86,a>0?.16:-.31,0x50422e,.28);
   stain(x+a+h*.38,z+b+.29,.49,1.30,.04,0x413b2d,.48);
  }
 }
 for(const [x,z,w,d] of [[-276.2,-126,1.82,2.40],[-269.2,-141.6,1.23,2.08],[-283.2,38.5,1.17,2.11]]){
  stain(x,z,w,d,.06,0x3c3a30,.46);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(position,3));
 g.setAttribute('color',new T.Float32BufferAttribute(rgba,4));g.setIndex(index);
 g.computeBoundingSphere();
 const mat=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,
  polygonOffset:true,polygonOffsetFactor:-1,forceSinglePass:true});
 const mesh=new T.Mesh(g,mat);mesh.name='Meridian / ground contact and settled hydraulic fluid';
 mesh.userData.footprints=places.size;
 return mesh;
}

export function buildQuayMachineDeck(T,cranes,cargo,{deck,gauge,low=false}){
 const group=new T.Group();group.name='Meridian / quay machinery travel rails';
 const heads=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshStandardMaterial({
  color:polish,roughness:.581,metalness:.57,envMapIntensity:.62
 }),2);
 heads.name='Pier / embedded gantry rails and service curb / cube';
 const instance=new T.Matrix4();
 for(const [i,a] of [-1,1].entries()){
  instance.makeScale(.124,.024,391).setPosition(cranes[0].x+a*gauge,deck+.012,21);
  heads.setMatrixAt(i,instance);
 }
 heads.computeBoundingSphere();heads.receiveShadow=true;
 group.add(heads,createRailbed(T,cranes,deck,gauge,low),
  contacts(T,cranes.map(c=>({...c,gauge})),cargo,deck));
 return group;
}

export function buildQuayPowerStation(T,{low=false}={}){
 const k=assembly(T,liveMetal(T),{segments:low?10:14});
 const D=(kind,color,x,y,z,w,h,d)=>k.slab(kind,color,[x,y,z],[w,h,d]);
 const turn=(c,a,b,r)=>k.round('metal',c,a,b,r);
 const bar=(c,a,b,b0,d=b0)=>k.beam('metal',c,a,b,b0,d);
 D('concrete',0x918878,0,.082,0,2.81,.162,2.25);
 for(const u of [-.928,.928]){
  D('metal',black,u,.196,0,.63,.107,1.49);
  D('paint',0x888575,u,.304,0,.27,.128,1.28);
  bar(railColor,[u,.334,-.568],[u,1.15,-.035],.117,.146);
  bar(railColor,[u,.334,.568],[u,1.15,-.035],.117,.146);
  D('paint',0x72796c,u,1.11,-.038,.275,.355,.428);
 }
 const h=1.13,z=-.04;
 turn(black,[-.872,h,z],[.876,h,z],.625);
 for(const a of [-.852,.814]){
  turn(0x676d60,[a,h,z],[a+.058,h,z],.817);
  turn(0x838775,[a-.023,h,z],[a+.089,h,z],.197);
  turn(0x505950,[a-.056,h,z],[a+.117,h,z],.102);
  if(!low)for(let r=0;r<8;r++){
   const th=Math.PI*r*.25;
   const p=(k)=>[a+.031,h+k*Math.cos(th),z+k*Math.sin(th)];
   bar(0x777d70,p(.204),p(.774),.065,.045);
  }
 }
 for(let i=0;i<(low?8:14);i++){
  const u=-.806+i*(low?.219:.121);
  turn(i%3===0?0x50564c:0x383f37,[u,h,z],[u+(low?.142:.081),h,z],.656+.019*(i%4)/4);
 }
 const x=2.38,z1=.51;
 D('concrete',0x888275,x,.107,z1,1.39,.214,.89);
 D('metal',0x62665d,x,.289,z1,1.07,.164,.567);
 D('paint',0xa6a698,x,1.026,z1,1.10,1.42,.584);
 D('paint',0x8c9585,x,1.762,z1,1.29,.143,.724);
 D('paint',0x929a8a,x,1.161,z1-.317,.897,.742,.072);
 D('metal',0x545e53,x+.271,1.127,z1-.359,.068,.184,.056);
 D('paint',0xa58e56,x-.183,1.396,z1-.358,.215,.14,.018);
 for(const u of [-.29,.26]){
  turn(black,[x+u,.699,z1-.297],[x+u,.699,z1-.419],.102);
  turn(railColor,[x+u,.695,z1-.408],[x+u,.606,z1-.481],.072);
 }
 for(const s of [-1,1]){
  const u=x+s*.81;
  turn(0x9f884e,[u,.081,z1-.666],[u,1.00,z1-.666],.071);
  turn(0x544c39,[u,.791,z1-.666],[u,.871,z1-.666],.074);
 }
 const loose=[.84,.655,z-.635],run=[1.11,.095,z-.937];
 hangingCable(k,loose,run,.12,.035,black,6);
 hangingCable(k,run,[x-.309,.076,z1-.583],.013,.031,black,low?4:8);
 hangingCable(k,[x-.309,.076,z1-.583],[x-.27,.606,z1-.49],.026,.035,black,6);
 const group=k.finish('Meridian / reel, protected sockets and cable inlet');
 for(const m of group.children)m.castShadow=m.material.name!=='Meridian / crane rail channel grout';
 return group;
}
