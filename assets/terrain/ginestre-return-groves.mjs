import {appendGinestreWoodland,ginestreWoodlandMaterial} from './ginestre-uplands.mjs';

// Holm-oak enclaves follow the humid side of the inland cut. Lower olive
// yards on the western return retain cultivated clearings between their bays.
const groves = [
 [198,369,62,37,-.27,'oak',.81], [213,289,54,34,.42,'oak',.77],
 [300,181,43,38,.07,'oak',.89], [327,126,46,32,.29,'oak',.85],
 [238,118,32,44,-.21,'oak',.82], [224,62,36,42,.21,'oak',.86],
 [204,19,36,49,-.43,'oak',.85], [202,-53,32,52,-.28,'oak',.76],
 [187,-111,47,38,.09,'oak',.79], [172,-183,51,38,.46,'oak',.76],
 [165,-246,53,42,.37,'oak',.74], [120,-285,51,35,.24,'oak',.70],
 [213,-351,55,35,.27,'oak',.78], [110,-395,45,26,-.48,'oak',.66],
 [32,-413,46,25,.31,'olive',.75], [-51,-427,45,24,-.34,'olive',.74],
 [-87,-363,41,25,.27,'olive',.80], [-137,-413,39,28,-.33,'olive',.71],
];
// The inland shoulder opposite Ponente lies well beyond the village on
// Classic. This stand is reserved for far ridges. The Grand road instead
// passes between the existing separately modelled farms on the same ground.
const maritimeRidges=[
 [18,582,82,57,.64,'oak',1.19],[62,544,67,43,-.51,'oak',1.11],
 [104,603,96,56,.92,'oak',1.29],[131,541,43,36,.39,'oak',.86],
 [177,691,145,62,.53,'oak',1.23],[126,719,92,59,.43,'oak',1.21],
 [84,750,96,78,-.58,'oak',1.18],[202,597,91,39,-.23,'oak',1.06],
 [257,739,134,63,-.46,'oak',1.16],[223,567,105,61,-.69,'oak',1.02],
 [-34,677,67,82,.41,'oak',1.22],[-12,747,79,83,.29,'oak',1.19],
].map(([cx,cz,w,l,a,kind,cover])=>({cx,cz,w,l,radius:Math.max(w,l)*1.07,
 c:Math.cos(a),s:Math.sin(a),kind,cover,distant:true}));
const grandGroves=[
 [-91,653,68,48,-.31,'oak',.86], [-74,818,56,36,.41,'oak',.74],
 [77,789,67,41,.26,'olive',.72], [267,770,77,48,.18,'oak',.88],
 [353,716,63,35,.26,'oak',.82], [471,357,76,46,.81,'oak',.80],
 [577,469,61,48,.21,'copse',.79], [615,345,64,43,.15,'oak',.79],
 [790,217,66,48,-.28,'copse',.83], [793,104,65,43,.36,'oak',.82],
 [706,-23,83,43,.15,'oak',.85], [540,-162,66,40,-.41,'oak',.78],
 [563,-399,65,43,.14,'copse',.73], [416,-517,77,39,-.20,'oak',.83],
 [454,-663,70,41,.43,'copse',.72], [270,-628,67,38,.33,'olive',.67],
];
const smooth = (a,b,x) => {
 const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
 return t*t*(3-2*t);
};
function hash(i,j,k) {
 let v=Math.imul(i+1949,38777393)^Math.imul(j-783,73463771)^Math.imul(k+1471,17597147);
 v=Math.imul(v^(v>>>15),217337401);
 return ((v^(v>>>13))>>>0)/4294967296;
}
const asPocket=([cx,cz,w,l,a,kind,cover])=>({cx,cz,w,l,radius:Math.max(w,l)*1.07,c:Math.cos(a),s:Math.sin(a),kind,cover});
const shared=groves.map(asPocket);
const pockets=shared.concat(maritimeRidges),grandPockets=shared.concat(grandGroves.map(asPocket));
function habitat(pocket,x,z) {
 const dx=x-pocket.cx,dz=z-pocket.cz;
 const a=(dx*pocket.c+dz*pocket.s)/pocket.w,b=(dz*pocket.c-dx*pocket.s)/pocket.l;
 return (1-smooth(.31,1.07,Math.hypot(a,b)))*pocket.cover;
}
function colonisation(x,z,index) {
 const f=x*.16+z*.037,indexScale=z*.12-x*.027;
 return .62+.21*Math.sin(f+index*.9)*Math.sin(indexScale)+.17*Math.cos(f*.53-indexScale*.71);
}

export function paintGinestreReturnGroves(T,grand=false) {
 const oakFloor=new T.Color(0x535944),oliveFloor=new T.Color(0x716847);
 const habitats=grand?grandPockets:pockets;
 return (color,x,z,d,width,slope) => {
  if(x<-188||x>(grand?872:380)||z<(grand?-756:-463)||z>912||d<width+7)return;
  const margin=smooth(width+7,width+20,d), grade=1-smooth(.51,.94,slope);
  for(const [i,p] of habitats.entries()){
   if(p.distant&&d<114)continue;
   if(Math.abs(p.cx-x)>p.radius||Math.abs(p.cz-z)>p.radius)continue;
   const land=habitat(p,x,z)*colonisation(x,z,i)*margin*grade;
   if(land>.02)color.lerp(p.kind==='olive'?oliveFloor:oakFloor,land*.83);
  }
 };
}

export function buildGinestreReturnGroves(T,group,bed,distance,{low=false,grand=false,width=6.2,accept=()=>true}={}) {
 const {material,ready}=ginestreWoodlandMaterial(T,low);
 const deep=new T.Color(0xbec39b),sunny=new T.Color(0xece6c2),leaf=new T.Color();
 material.envMapIntensity=.48;
 const planted=[];
 for(const [i,p] of (grand?grandPockets:pockets).entries()){
  const buffers={points:[],colors:[],uv:[],indices:[]};
  const spacing=p.distant?(low?10.7:7.4):p.kind==='olive'?(low?9.4:7.8):(low?13.0:8.2);
  const countX=Math.ceil(p.w*2/spacing),countZ=Math.ceil(p.l*2/spacing);
  for(let u=0;u<countX;u++)for(let v=0;v<countZ;v++){
   const j=u+Math.floor(countX/2),k=v+Math.floor(countZ/2);
   const a=(u-countX*.5+.14+.72*hash(j,k,i*12))*spacing;
   const b=(v-countZ*.5+.14+.72*hash(j,k,i*12+1))*spacing;
   const x=p.cx+a*p.c-b*p.s,z=p.cz+a*p.s+b*p.c;
   const d=distance(x,z),edge=smooth(width+10,width+25,d);
   if(p.distant&&d<114)continue;
   const density=edge*habitat(p,x,z)*colonisation(x,z,i);
   if(density<.89*hash(j,k,i*12+2)||!accept(x,z,2.0))continue;
   const y=bed(x,z),steepness=Math.max(Math.abs(bed(x+2,z)-y),Math.abs(bed(x,z+2)-y))*.5;
   const isOak=p.kind==='oak',isCopse=p.kind==='copse';
   const age=hash(j,k,i*12+3);
   const h=p.distant?5.7+5.5*age:isCopse?4.54+3.89*age:isOak?2.55+4.55*age:2.38+2.32*age;
   const crown=h*(isOak?1.13+.44*hash(j,k,i*12+4):1.50+.31*age);
   // Footprint spacing and slope thresholds apply to the planted tree, not
   // the centre of its parcel. Young broadleaf stands stay out of rocky rills.
   if(steepness>.72||planted.some(q=>Math.hypot(q.x-x,q.z-z)<(crown+q.crown)*.40))continue;
   planted.push({x,z,crown});
   leaf.copy(deep).lerp(sunny,hash(j,k,i*12+5)*.72).multiplyScalar(.85+.19*age);
   appendGinestreWoodland(buffers,{x,base:y-.22,z,h,width:crown,az:hash(j,k,i*12+6)*Math.PI,
     kind:isOak&&age>.32?0:1,leaf,low});
  }
  if(!buffers.indices.length)continue;
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(buffers.points,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(buffers.colors,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(buffers.uv,2));
  geo.setIndex(buffers.indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const mesh=new T.Mesh(geo,material);
  mesh.name='Ginestre / '+(p.kind==='olive'?'return olive field':p.kind==='oak'?'sheltered oak grove':'upper ridge copse')+' '+i;
  mesh.userData.ginestreReturnGrove=p.kind;
  group.add(mesh);
 }
 return ready;
}
