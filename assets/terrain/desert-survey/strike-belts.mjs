// Exposed members of the Claron sequence, in the same metre frame as the
// 3DEP section. The broken cap crosses the slope on a geologic strike rather
// than turning with the road. The substrate controls the buried skirt only.
import {vehicleStream} from '../../cars/geometry-stream.mjs';
import {decodeTerraceArchive} from './canyon-reaches.mjs';

const tiers=[new URL('./strike-high.bin.gz',import.meta.url),new URL('./strike-low.bin.gz',import.meta.url)];
// The lower road uses the same Blender survey and near/far index buffers.
// Hand the fitter to the verge before its root pass and release the package.
const shelfFitters=new WeakMap();
export function takeShelfFitter(group){
 const fit=shelfFitters.get(group);
 shelfFitters.delete(group);
 return fit;
}
// Section, road station, side, lateral distance to outcrop, strike relative to
// tangent, metres above road datum, scale along/across/vertical, apparent dip.
const tower=[
 [3,109, 1,32, .08, .5,.86,.78,.78, .009],
 [2,186, 1,59,-.28, 2,.96,.92,.89,-.04],
 [0,258, 1,84, .33, 9,1.04,1.04,.96, .051],
 [3,279, 1,42,-.11, 2,.78,.88,.91, .02],
 [2,132,-1,56, .10, 4,.96,.61,1.13, .069],
 [1,225,-1,68,-.12,20,1.11,.97,1.23,.056],
 [0,329,-1,55,.03,14,.91,.89,.92,-.013],
];
const classic=[
 [2,421, 1,51,-.35,4,1.15,1,.91,.034],
 [3,423,-1,30,.15,2,.79,.93,.96,-.025],
 [0,491,-1,67,-.34,10,1.26,1.17,1.05,.041],
 [2,626,-1,44,.26,5,.94,.85,1.05,-.04],
 [1,756,-1,62,.04,14,1.02,1.2,1.29,.037],
 [2,811,-1,51,.09,7,1.14,.81,1.25,-.021],
 [2,958, 1,62,.37,7,1.02,1,1.22,-.047],
 [0,1280,-1,56,.38,10,.94,.89,.97,.031],
 [3,1370,-1,39,.41,2,.86,.64,.93,-.05],
 [1,1530,-1,75,.21,13,1.39,1.15,1.08,-.008],
 [2,1640,-1,43,-.22,4,.91,1.04,.87,-.051],
 [0,1768,-1,68,.38,5,.89,1,1.04,.026],
 [3,1952, 1,35,.30,3,1.3,.9,.74,-.025],
 [1,2143, 1,80,.13,6,1.03,1.13,.73,-.021],
 [2,2266,-1,84,-.07,5,1.4,1.13,.74,.036],
];
const paintedRim=[
 [1,436, 1,84,-.38,14,1.03,1.31,1.09,-.046],
 [3,433, 1,35,-.21,3,.9,.87,.94,-.027],
 [0,541, 1,76,.14,15,.89,.87,1.08,.02],
 [2,690, 1,61,-.25,8,1.03,1.05,.94,.11],
 [3,857,-1,31,.24,3,1.07,1.14,1.06,-.04],
 [1,1160,-1,83,.37,9,1.42,1.35,1.17,-.09],
 [2,1525,1,75,-.19,8,1.11,.92,1,.043],
 [0,1897,-1,64,-.11,11,1.07,1,1.11,.077],
 [2,2203,1,53,.24,7,.87,1.05,.88,-.025],
 [1,2497,-1,96,-.18,9,1.11,.96,.98,-.033],
 [3,2672,-1,33,.19,3,.93,.89,1.27,.058],
 [0,3068,1,78,-.44,16,1.22,1.12,1.22,-.044],
 [2,3231,-1,65,-.26,6,.84,.76,.81,.039],
 [1,3341,1,70,.04,11,.96,.83,.87,.055],
 [3,3377,-1,31,.10,3,1.10,.92,.92,.017],
 [0,3485,-1,83,-.18,9,1.19,.99,.98,.042],
 [2,3507,-1,56,.19,4,.95,.92,.84,.046],
 [1,3547,-1,145,-.43,16,1.45,1.35,1.03,-.061],
 [0,3664,-1,136,-.12,14,1.21,1.26,.89,-.009],
 [1,4223,-1,81,.51,10,1.22,1.1,.96,.049],
 [3,4489,1,38,.09,4,1.34,1.08,.96,-.076],
 [2,4713,-1,51,.10,7,1,1,1.32,-.021],
 [0,5024,-1,84,-.23,8,1.15,.93,.96,.069],
 [1,5590,-1,112,.39,16,1.27,1.17,1.01,.05],
 [3,5863,-1,47,-.31,3,1.14,1,.87,-.03],
 [2,6054,1,59,.33,5,1.03,.89,1.33,-.049],
 [0,6375,1,91,.44,10,1.19,1.02,1.09,-.036],
 [1,6590,-1,113,-.31,15,1.38,1.23,1.08,.018],
 [2,6936,1,63,.24,9,.93,.91,1.1,.049],
 [3,7096,-1,41,.19,4,.88,.82,1.06,-.031],
 [0,7174,1,104,-.48,9,1.39,.94,.72,-.031],
 [1,7352,-1,105,.19,16,1.16,1.32,.97,.034],
 [3,7744,-1,34,.17,4,.97,.96,.76,-.049],
 [2,7920,1,57,.29,6,1.02,.7,1,-.045],
];

// Water carried the finer material into sheltered inside corners. These
// deposits sit closer than the strata, wrapping the road in station space.
// Station, side, local wash, gain in relief, stretch, and down-dip setback.
const commonFans=[
 [79,1,0,.89,1.12,1.7],[191,1,2,1.14,1.23,.31],[218,-1,0,.88,1.06,.6],
 [275,1,1,.74,.83,.5],[336,-1,2,1.04,1.28,1.27],
];
const routeFans={
 classic:[
  [433,1,2,1.13,1.08,.4],[492,-1,1,1.16,.98,2],[623,-1,2,.86,.94,1.22],
  [725,1,1,.76,1.34,.24],[789,-1,0,1.19,1.24,.47],[902,1,0,.71,.84,2.14],
  [1046,-1,2,.79,.87,1.6],[1221,1,1,1.21,1.31,2.8],[1343,-1,0,.94,1.16,.9],
  [1492,-1,2,1.18,1.23,.22],[1532,1,1,.79,1.21,1.88],[1644,-1,1,1.15,1.05,2.12],
  [1762,-1,0,.91,.91,.34],[1843,1,2,1.15,1.05,1.54],[1975,1,1,.86,1.26,1.08],
  [2075,-1,2,.79,.86,2.39],[2196,1,0,.99,1.06,.48],[2262,-1,1,1.16,1.32,1.12],
 ],
 grand:[
  [419,1,0,1.04,1.07,.65],[488,-1,1,.97,.92,2.17],[508,1,2,.86,.89,1.31],
  [649,1,1,1.17,1.25,.37],[745,-1,2,1.12,1.02,1.81],[897,1,0,1.19,1.04,1.55],
  [1093,1,1,.87,1.23,2.2],[1267,-1,0,1.09,1.21,.5],[1392,1,2,.72,.91,.17],
  [1539,-1,1,1.17,1.1,.6],[1668,1,0,.75,.91,2.23],[1777,-1,2,1.03,1.13,.75],
  [1807,1,1,1.11,1.2,.6],[1976,1,0,.91,1.16,1.9],[2247,1,2,1.14,.95,.94],
  [2319,-1,0,.84,.88,1.78],[2476,-1,1,1.07,.99,.7],[2630,1,0,1.17,1.18,.41],
  [2816,-1,2,1.15,.82,.91],[3000,1,0,.88,1.12,1.16],[3092,-1,2,1.07,1.25,1.61],
  [3161,1,1,.93,1.04,1.47],[3257,-1,0,.99,1.15,.01],[3301,1,2,1.09,1.23,.91],
  [3352,-1,1,1.23,1.16,.33],[3419,1,0,.86,1.08,1.21],[3466,-1,0,1.15,1.42,.72],
  [3522,1,2,.96,1.14,.17],[3571,-1,2,1.21,1.15,.83],[3687,1,1,.74,1.19,1.78],
  [4029,-1,2,1.18,1.03,.9],[4191,1,0,1.07,1.19,.8],[4427,-1,1,1.11,1.23,1.13],
  [4597,1,2,.73,.96,1.47],[4760,-1,0,.92,1.15,.74],[4990,1,1,.82,1.36,1.82],
  [5163,-1,1,.86,.84,.27],[5720,-1,0,1.09,1.12,.12],
  // Keep the two upper fans on the interfluve. The old western toe ran
  // across both lanes of the lower haul road at the return to Dry Creek.
  [5906,1,2,1.19,1.07,.8],[6020,1,0,.85,.82,.33],
  [6282,-1,1,1.14,1.17,.14],[6488,1,2,1.12,.94,.41],
  [6703,-1,0,1.2,1.3,.76],[6835,-1,1,1.14,1.05,1.13],[6967,1,2,.88,.9,2.11],
  [7051,-1,0,1.08,1.12,.41],[7088,1,1,1.13,1.03,.24],[7316,-1,2,.93,1.24,.75],
  [7482,1,0,1.12,1.08,.38],[7682,-1,1,.83,1.36,.72],[7901,1,2,.94,.84,1.55],
 ],
};

function drape(track,site){
 const [station,side,formation,relief,stretch,margin]=site;
 // Two-metre samples give the clasts and the bank the same transformation.
 const frames=Array.from({length:49},(_,i)=>{
  const q=track.sample(station+(i*2-48)*stretch);
  return [q.x,q.z,side*Math.cos(q.yaw),-side*Math.sin(q.yaw)];
 });
 const offset=track.width+5.37+margin;
 const transverse=.84+.21*Math.sin(station*.173);
 function place(p,i,points){
  const s=(p[i]+48)*.5,k=Math.floor(s),t=s-k;
  const a=frames[k],b=frames[k+1],d=offset+p[i+2]*transverse;
  points[i]=(a[0]+d*a[2])*(1-t)+(b[0]+d*b[2])*t;
  points[i+2]=(a[1]+d*a[3])*(1-t)+(b[1]+d*b[3])*t;
 }
 return {formation:formation+4,station,side,place,rise:(u,h)=>relief*h};
}

function strike(track,site,datum){
 const [formation,station,side,setback,turn,datumY,length,width,relief,dip]=site;
 const q=track.sample(station),cx=q.x+side*setback*Math.cos(q.yaw),cz=q.z-side*setback*Math.sin(q.yaw);
 const tx=Math.sin(q.yaw+turn),tz=Math.cos(q.yaw+turn),first=track.width+7;
 // The datum is expensive on a long alignment. Its distance field is
 // 1-Lipschitz, so each successive sample can skip safely over a clear area.
 // The inset for the haul road is queried only inside its cut. Across that
 // boundary the distance can drop abruptly, invalidating a cached radius.
 const shelf=track.branchById?.get('painted-shelf');
 const crossesCut=shelf&&station>=shelf.start-150&&station<=shelf.end+150;
 let sx=0,sz=0,free=0;
 function place(p,i,points){
  const u=p[i]*length,v=p[i+2]*width;
  points[i]=cx+u*tx+v*side*tz;
  points[i+2]=cz+u*tz-v*side*tx;
 }
 function rise(u,h,soil,x,z){
  let taper=1;
  if(free<=0||(sx-x)**2+(sz-z)**2>=free*free){
   const d=datum.near(x,z).d;
   free=crossesCut?0:Math.min(47,d-first-24);sx=x;sz=z;
   taper=taperAt(d,first,first+24);
  }
  // The fitted unit can die into the hill. Only its consolidated fraction
  // follows the regional bedding plane; the clastic foot follows the slope.
  const offset=q.y+datumY+u*length*dip-soil;
  const bed=Math.max(-h*.93,Math.min(.56*h,offset))*taperAt(h,.25,formation===3?5:9);
  return -2.5+(h*relief+bed+2.5)*taper*taperAt(h,-2.15,1.52);
 }
 return {formation,station,side,place,rise};
}

function taperAt(t,from,to){
 const u=Math.max(0,Math.min(1,(t-from)/(to-from)));
 return u*u*(3-2*u);
}

// A second index range samples the very same vertices and material. The
// reduced mesh keeps the outer corners and survey coordinates. Subpixel clasts drop out below the
// distant view and are still included in the stationary sky-depth chart.
function ranges(member,side,low,fan){
 const {p,idx}=member;
 let rows=1;
 while(rows*3<p.length&&p[3*rows]===p[0])rows++;
 let columns=1;
 while(columns*rows*3<p.length&&p[columns*rows*3]>p[(columns-1)*rows*3])columns++;
 const far=[];
 const du=fan&&!low?3:2,dv=low?2:fan?3:4;
 for(let col=0;col<columns-1;col+=du)for(let row=0;row<rows-1;row+=dv){
  const next=Math.min(columns-1,col+du),edge=Math.min(rows-1,row+dv);
  const a=col*rows+row,b=next*rows+row,c=next*rows+edge,d=col*rows+edge;
  far.push(a,b,c,a,c,d);
 }
 const order=new Uint16Array(idx.length+far.length);
 order.set(idx);order.set(far,idx.length);
 if(side<0)for(let i=0;i<order.length;i+=3){
  const next=order[i+1];order[i+1]=order[i+2];order[i+2]=next;
 }
 return {order,near:idx.length,far:far.length};
}

function chooseRange(mesh,index,low,fan){
 const g=mesh.geometry,centre=g.boundingSphere.center;
 const start=(fan?(low?190:255):(low?404:467))+g.boundingSphere.radius;
 const out=start*start,back=out*.83;
 let distant=false;
 mesh.onBeforeRender=(_renderer,_scene,camera)=>{
  const e=camera.matrixWorld.elements;
  const dx=e[12]-centre.x,dy=e[13]-centre.y,dz=e[14]-centre.z;
  const metric=dx*dx+dy*dy+dz*dz;
  distant=metric>(distant?back:out);
  if(distant)g.setDrawRange(index.near,index.far);
  else g.setDrawRange(0,index.near);
 };
 mesh.onAfterRender=()=>g.setDrawRange(0,index.near);
}

function expose(T,member,site,{ground,rockMaterial,low},stone,foundations,index){
 const {station,side,place,rise,formation}=site,fan=formation>=4;
 const {p,pigment,water}=member,n=p.length/3;
 const positions=new Float32Array(3*n),colours=new Uint8Array(3*n);
 const facies=stone&&new Uint8Array(4*n),occlusion=stone&&new Uint8Array(n);
 const drain=!stone&&new Uint8Array(2*n),curvature=!stone&&new Float32Array(n);
 const cover=new Float32Array(n);
 let peak=0;
 for(let j=0;j<n;j++){
  const i=j*3;
  place(p,i,positions);
  const x=positions[i],z=positions[i+2],soil=ground(x,z);
  let above=rise(p[i],p[i+1],soil,x,z);
  if(station<500)for(const [a,b] of foundations)above=-2.5+(above+2.5)*taperAt((x-a)**2+(z-b)**2,154,490);
  positions[i+1]=soil+above;peak=Math.max(peak,above);
  const loose=(water[i+2]&15)*17,ambient=(water[i+2]>>4)*17;
  const clast=fan&&water[i]===255;
  const k=cover[j]=clast?1:taperAt(above,.015,fan ? .62 : 1.65);
  // The open perimeter shares a neutral, sunlit alluvial tone with the
  // base. The photographed sediment and occlusion emerge inside the bank.
  colours[i]=Math.round(53*(1-k)+pigment[i]*k);
  colours[i+1]=Math.round(27*(1-k)+pigment[i+1]*k);
  colours[i+2]=Math.round(14*(1-k)+pigment[i+2]*k);
  if(stone){
   facies[4*j]=water[i];facies[4*j+1]=water[i+1];
   facies[4*j+2]=loose;facies[4*j+3]=Math.round(255*k);
   occlusion[j]=ambient;
  }else{
   drain[2*j]=Math.min(255,water[i+1]+.57*ambient);
   drain[2*j+1]=loose;
   curvature[j]=water[i+1]/446-water[i]/1250;
  }
 }
 if(peak<(fan ? .2 : 1))return;
 const geom=new T.BufferGeometry();
 geom.setAttribute('position',new T.BufferAttribute(positions,3));
 geom.setAttribute('color',new T.BufferAttribute(colours,3,true));
 if(stone){
  geom.setAttribute('chalkBeds',new T.BufferAttribute(facies,4,true));
  geom.setAttribute('localOcclusion',new T.BufferAttribute(occlusion,1,true));
 }else{
  geom.setAttribute('ridgeLight',new T.BufferAttribute(new Uint8Array(2*n).fill(255),2,true));
  geom.setAttribute('arroyos',new T.BufferAttribute(drain,2,true));
  geom.setAttribute('landformCurvature',new T.BufferAttribute(curvature,1));
 }
 geom.setIndex(new T.BufferAttribute(index.order.subarray(0,index.near),1));
 geom.computeVertexNormals();geom.computeBoundingBox();geom.computeBoundingSphere();
 geom.setIndex(index.attribute);
 geom.setDrawRange(0,index.near);
 const a=geom.attributes.normal,native=new T.Vector3(),normal=new T.Vector3();
 for(let j=0;j<n;j++){
  if(cover[j]>.999||cover[j]===0)continue;
  const x=positions[j*3],z=positions[j*3+2];
  native.set(ground(x-.8,z)-ground(x+.8,z),1.6,ground(x,z-.8)-ground(x,z+.8)).normalize();
  native.lerp(normal.fromBufferAttribute(a,j),cover[j]).normalize();
  a.setXYZ(j,native.x,native.y,native.z);
 }
 const result=new T.Mesh(geom,stone??rockMaterial);
 result.name='Red Canyon / '+(fan?'outwash ':'strike exposure ')+station;
 result.receiveShadow=true;
 result.userData={station,side,formation,peak};
 chooseRange(result,index,low,fan);
 return result;
}

export async function installStrikeBelts(T,group,survey,scarps){
 const {track,low,datum}=survey;
 const [raw,section]=await Promise.all([vehicleStream(tiers[+low],780000),scarps]);
 const forms=decodeTerraceArchive(raw,7);
 const walls=new T.Group();walls.name='Red Canyon / fracture belts';
 const fans=new T.Group();fans.name='Red Canyon / piedmont washes';
 const foundations=[[112,-32],[345,30]].map(([s,d])=>{
  const q=track.sample(s);
  return [q.x+d*Math.cos(q.yaw),q.z-d*Math.sin(q.yaw)];
 });
 const indices=new Map();
 const mount=(site,parent)=>{
  const {formation,side}=site,form=forms[formation],key=formation*2+Number(side>0);
  if(!indices.has(key)){
   const index=ranges(form,side,low,formation>=4);
   index.attribute=new T.BufferAttribute(index.order,1);
   indices.set(key,index);
  }
  const mesh=expose(T,form,site,survey,section?.children[0]?.material,foundations,indices.get(key));
  if(mesh)parent.add(mesh);
  return mesh;
 };
 const grand=track.layout==='grand';
 for(const site of [...tower,...(grand?paintedRim:classic)])mount(strike(track,site,datum),walls);
 for(const site of [...commonFans,...(grand?routeFans.grand:routeFans.classic)])mount(drape(track,site),fans);
 if(track.branchById?.has('painted-shelf'))shelfFitters.set(group,mount);
 group.add(walls,fans);
 return fans;
}
