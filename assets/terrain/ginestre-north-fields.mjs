import {coastalTexture} from './coastal-scans.mjs';
import {loadAlderPines} from './woodland-v98/alder-pines.mjs';
import {lightFoliage} from '../../src/render/foliage-light.mjs';
import {noteCanopy} from '../../src/render/ground-cover.mjs';

// The field boundary on the climb gives way to taller mixed woods on the
// north face, then opens at the saddle. Dimensions are in local survey metres.
const groves=[
 {cx:71,cz:697,along:64,across:35,angle:-.32,pines:.52,height:[4.5,9.6],seed:725},
 {cx:172,cz:818,along:73,across:29,angle:.37,pines:.23,height:[3.4,7.8],seed:852},
 {cx:240,cz:781,along:59,across:30,angle:.29,pines:.72,height:[5.5,10.1],seed:533},
 {cx:353,cz:901,along:76,across:31,angle:-.17,pines:.84,height:[4.8,10.4],seed:127},
 {cx:437,cz:813,along:51,across:36,angle:-.61,pines:.56,height:[4.5,9.3],seed:341},
 {cx:381,cz:683,along:49,across:35,angle:-.32,pines:.35,height:[3.6,8.1],seed:314},
 {cx:271,cz:720,along:42,across:28,angle:-.68,pines:.16,height:[3.0,6.6],seed:523},
 {cx:333,cz:777,along:54,across:31,angle:.48,pines:.44,height:[4.1,8.3],seed:857},
 {cx:255,cz:554,along:42,across:19,angle:-1.14,pines:.45,height:[3.7,7.6],seed:348},
].map(grove=>({...grove,c:Math.cos(grove.angle),s:Math.sin(grove.angle)}));

function groveCover(grove,x,z) {
 const dx=x-grove.cx,dz=z-grove.cz;
 const u=(dx*grove.c+dz*grove.s)/grove.along,v=(dz*grove.c-dx*grove.s)/grove.across;
 const radius=Math.hypot(u,v);
 const clearing=.28*Math.max(0,Math.sin(u*7.13+v*3.42+grove.seed))**3;
 return Math.max(0,Math.min(1,(1-radius)*2.3)-clearing);
}

export function paintGinestreNorthFields(T) {
 const needleFloor=new T.Color(0x74755b),oliveFloor=new T.Color(0x808061),shade=new T.Color();
 return (color,x,z,d,slope)=>{
  if(x< -12||x>510||z<504||z>951||d<13||slope>1.02)return;
  for(const grove of groves){
   if(Math.abs(x-grove.cx)>grove.along||Math.abs(z-grove.cz)>grove.along)continue;
   const density=groveCover(grove,x,z);
   if(density>0)color.lerp(shade.copy(oliveFloor).lerp(needleFloor,grove.pines),
    .53*density*Math.min(1,(d-13)/15));
  }
 };
}

export function shapeGinestreNorthFields(x,z,y,distance){
 // Below the saddle, two shallow draws break the old unbroken meadow. The
 // sloping toes taper beneath intact soil before they approach the verge.
 const along=(565-z)*.88+(x-251)*.47;
 const across=(x-251)*.88-(565-z)*.47;
 if(Math.abs(along)>75||Math.abs(across)>33||distance<20)return y;
 const taper=Math.max(0,1-(along/75)**2-(across/33)**2)**2;
 const leaveRoad=Math.min(1,(distance-20)/14);
 const hollow=across-6.1*Math.sin(along*.066)-3.2*Math.sin(along*.142);
 return y+taper*leaveRoad*(-1.84*Math.exp(-((hollow/6.3)**2))
  +.71*Math.exp(-(((hollow-10)/9)**2))+.51*Math.exp(-(((hollow+10)/11)**2)));
}

export function planGinestreNorthFields(bed,accept,reserve) {
 const plants=[];
 for(const grove of groves){
  let state=grove.seed;
  const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const spacing=8.4;
  for(let i=-grove.along;i<grove.along;i+=spacing)for(let j=-grove.across;j<grove.across;j+=spacing){
   const u=i+(.13+.74*rand())*spacing,v=j+(.12+.76*rand())*spacing;
   const x=grove.cx+u*grove.c-v*grove.s,z=grove.cz+u*grove.s+v*grove.c;
   const chance=rand(),age=rand(),yaw=rand()*Math.PI*2,pine=rand()<grove.pines;
   if(groveCover(grove,x,z)<.08+.95*chance||!accept(x,z,4.8))continue;
   const slope=Math.hypot(bed(x+1.7,z)-bed(x-1.7,z),bed(x,z+1.7)-bed(x,z-1.7))/3.4;
   if(slope>(pine?.93:.72))continue;
   const [young,mature]=grove.height,h=young+(mature-young)*age;
   const type=pine?(age>.57?3:age>.35?2:1):(age<.43?5:4);
   const width=pine?h*(type===3?1.56:1.27):h*(.98+.28*age);
   if(!reserve(x,z,h))continue;
   plants.push({x,z,y:bed(x,z)-.12,h,width,yaw,type,age});
  }
 }
 return plants;
}

// The living shapes reuse the credited Blender meshes and the original
// needle and leaf photography. Broadleaf forms stand in for the mixed copse.
export async function mountGinestreNorthFields(T,parent,plants,{low=false}={}) {
 const [trees,needles,broadleaf,bark]=await Promise.all([
  loadAlderPines(T,low),
  coastalTexture(T,'woodland-v98/bough.webp'),
  coastalTexture(T,'regions/akina-broadleaf.webp'),
  coastalTexture(T,'pine-bark.webp',true,true)
 ]);
 if(!trees)return;
 const wood=new T.MeshStandardMaterial({name:'Costa dei Ronchi / bark',vertexColors:true,map:bark,
  color:0xd5caba,roughness:.97,envMapIntensity:.31});
 const leaf=(map,color)=>new T.MeshStandardMaterial({map,color,vertexColors:true,roughness:.95,side:T.DoubleSide,
  alphaTest:.24,alphaToCoverage:!low,forceSinglePass:true,envMapIntensity:.40});
 const pineLeaf=leaf(needles,0xdedfbf),oakLeaf=leaf(broadleaf,0xdadecb);
 lightFoliage(T,pineLeaf,{center:.64,spread:1.80,transmission:.17});
 lightFoliage(T,oakLeaf,{center:.60,spread:1.48,transmission:.21});
 const cells=new Map(),pose=new T.Object3D(),tone=new T.Color();
 for(const p of plants){
  const i=Math.floor(p.x/45),j=Math.floor(p.z/45),key=`${i}/${j}/${p.type}`;
  if(!cells.has(key))cells.set(key,{x:(i+.5)*45,z:(j+.5)*45,trees:[]});
  cells.get(key).trees.push(p);
  noteCanopy(parent,p.x,p.z,p.type<4?'pine':'olive',p.width*.9,p.h);
 }
 for(const cell of cells.values()){
  const {type}=cell.trees[0],group=new T.LOD();
  group.name='Ginestre / Costa dei Ronchi mixed woodland';
  group.position.set(cell.x,0,cell.z);
  function tier(index,shadows) {
   const parts=new T.Group();
   for(const [i,mesh] of trees[type][index].entries()){
    const model=new T.InstancedMesh(mesh,i===0?wood:type<4?pineLeaf:oakLeaf,cell.trees.length);
    for(const [j,p] of cell.trees.entries()){
     pose.position.set(p.x-cell.x,p.y,p.z-cell.z);
     pose.rotation.set(.055*Math.sin(p.yaw),p.yaw,.042*Math.cos(p.yaw),'YXZ');
     pose.scale.set(p.width,p.h,p.width*(.90+.17*p.age));
     pose.updateMatrix();
     model.setMatrixAt(j,pose.matrix);
     if(i===1)model.setColorAt(j,tone.setRGB(.76+.23*p.age,.83+.16*p.age,.76+.17*p.age));
    }
    model.name=i===0?'Ronchi grove / trunks and branch forks':'Ronchi grove / needle and leaf sprays';
    model.castShadow=shadows;
    model.receiveShadow=true;
    model.userData.groundOccluder=false;
    // Only the far tier participates in the whole-course sky bake.
    if(!low&&index<2)model.instanceMatrix.setUsage(T.DynamicDrawUsage);
    model.computeBoundingSphere();
    parts.add(model);
   }
   return parts;
  }
  if(!low){
   group.addLevel(tier(0,true),0);
   group.addLevel(tier(1,false),62,.15);
  }
  group.addLevel(tier(low?0:2,false),low?0:116,.15);
  group.addLevel(new T.Group(),325,.15);
  parent.add(group);
 }
}
