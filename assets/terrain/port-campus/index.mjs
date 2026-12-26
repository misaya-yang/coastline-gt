// Landward manufacturing wards. Positions are surveyed in world metres.
// The compact PWR1 format and all photographic materials are shared with
// the port's original structures. A failed download leaves the quay usable.
import {vehicleStream} from '../../cars/geometry-stream.mjs';
import {decodeMeridianWorks,meridianRoadsideArt} from '../port-industrial/works.mjs';
import {surveyPortBounds,retireEstuaryLot} from '../port-industrial/renewal.mjs';

const catalog={
 wool:[new URL('./works-wool-far.bin.gz',import.meta.url),new URL('./works-wool-near.bin.gz',import.meta.url)],
 shop:[new URL('./works-shop-far.bin.gz',import.meta.url),new URL('./works-shop-near.bin.gz',import.meta.url)],
 mill:[new URL('./works-mill-far.bin.gz',import.meta.url),new URL('./works-mill-near.bin.gz',import.meta.url)],
 tower:[new URL('./works-tower-far.bin.gz',import.meta.url)],
 energy:[new URL('./works-energy-far.bin.gz',import.meta.url)]
};

// Type, X, Z, front elevation azimuth in degrees, transverse and vertical
// variation. Retain full-size doors and storey heights at the road edge.
const north=[
 ['shop',192,592,-7],['wool',140,584,-7],['mill',106,544,168,.94,1.12],
 ['wool',164,743,87],['mill',150,818,70,.85],['tower',-82,746,83,.98,.76],
 ['mill',416,582,178,.8],['shop',408,696,-178,.88],['wool',472,716,175],
 ['wool',776,932,173,.90],['mill',826,948,171,.96],['shop',924,1020,185],
 ['mill',168,1168,176],['tower',216,1182,174,.91,.79],['shop',318,1176,176],
 ['wool',456,1118,180],['mill',534,1132,174],['tower',616,1186,174,1.08,1.03],
 ['shop',718,1228,175],['mill',390,1238,183,.96,1.12],
 ['energy',287,1227,174,1.04,1.21],['tower',159,1251,187,.94,1.10],
 ['mill',79,1286,172,1.08,1.03],['shop',529,1210,173],['tower',863,1130,170,.97,.89],
 ['wool',532,468,8,.9],['mill',646,402,12,.92],['tower',608,344,13,1.07,.94],
 ['shop',786,252,2,.95],['wool',854,270,11,.87],['mill',986,492,3,.93],
 ['wool',966,398,-4,.90],['shop',834,30,1,.92],['mill',714,68,4,.82],
 ['tower',714,-58,5,.96,.72],['shop',620,-42,8],['wool',650,50,-7,.96],
 ['mill',600,136,11],['shop',600,304,2],['wool',722,260,-7,.89],
 ['wool',356,500,178,.92],['shop',50,526,177],['wool',16,564,172,.93]
];
// Reuse the old freight lots only after the replacement is supported on
// surveyed ground. Keep the baseline LOD on malformed or missing assets.
const shed='Outer industrial lots / split-bay transit shed';
const street=[
 ['wool',366,553,0,.91,1,'East rail / freight office'],
 ['shop',157,479,95,.91,1,'Gatehouse / wagon repair'],
 ['shop',6,-964,29,1.03,.98,shed],
 ['wool',18,-532,-10,1,.93,shed],
 ['shop',880,705,-7,.93,1,shed],
 ['mill',919,564,-14,1.02,.91,shed]
];
const southern=[
 ['shop',638,-152,-7,.97],['mill',588,-338,88,.84],['tower',540,-346,86,.93,.77],
 ['wool',774,-478,1,.87],['mill',936,-492,178,.89],
 ['mill',418,-576,-7],['wool',452,-680,-9],['shop',470,-746,-14,.96,1.03],
 ['mill',386,-762,4,.97],['shop',838,-962,166],['shop',686,-1056,-9,.92],
 ['wool',738,-1068,-9,.98],['wool',146,-708,0,.89],
 ['mill',228,-612,181],['tower',272,-674,2,.88,.82],['shop',338,-684,-8],
 ['mill',-34,-726,-9,.91],['shop',-244,-956,4,.89],['wool',16,-724,-2,.91],
 ['mill',86,-768,7,.91,1.24],['shop',284,-600,-4],['wool',376,-612,3],
 ['mill',402,-538,-1,.89]
];
const classic=[
 ['shop',232,-492,3],['wool',166,-540,-2],['mill',82,-504,1],['tower',-38,-566,0,.96,.75],
 ['shop',-48,-502,0],['wool',24,-536,-2],['mill',-174,-512,87],['tower',-222,-512,79],
 ['shop',-94,-604,0],['wool',330,-580,3],['mill',470,-520,0],
 ['tower',612,-158,-81,.97,.9],['shop',650,-58,-89],['wool',712,94,-5],
 ['mill',670,162,-86],['tower',592,192,-85,1.17,1.09],
 ['shop',186,554,177],['wool',30,540,179],['mill',130,592,171],
 ['tower',-72,568,174,.87,.78],['shop',362,568,179],['wool',514,610,180]
];
// West pilot station on the south face of the old breakwater.
const island=[
 ['mill',-491,-135,89,.84],['wool',-489,-180,90,.91],
 ['shop',-491,-230,90,.99],['mill',-489,-288,90,.95],
 ['tower',-536,-161,90,.91,.73],['wool',-540,-219,90],
 ['shop',-539,-280,90,.94]
];
const upgrade=[
 ['mill',229,-1004,0,1.02,.88,shed,211],
 ['energy',426,-1101,0,1.03,.94],['shop',506,-1101,0,1.04],['mill',348,-1101,0],
 ['wool',-382,-979,90,.98],['shop',-382,-926,89],['tower',-382,-867,90,.96,.79],
 ['mill',-382,-806,88,1.05,1.16],['wool',-382,-756,90]
];
const tints=[0xdcc2af,0xffeed2,0xfbe8d8,0xc0cdd3,0xe7eee4,0xe5d1bd];

function scaledBounds(T,asset,sx,sy){
 const b=new T.Box3();
 for(const {g} of asset)b.union(g.boundingBox);
 const scale=new T.Vector3(sx,sy,1);
 b.min.multiply(scale);b.max.multiply(scale);
 return b;
}
function castConcrete(T,parent,mat,outer){
 const slabs=[
  [-513,-2.02,-215,106,7.60,211],[-513,1.71,-215,108,1,213],
  [-459,1.31,-215,.61,1.91,213]
 ];
 for(let i=0;i<18;i++)slabs.push([-458.3,-.08,-313+i*11.76,1.23,4.38,1.61]);
 if(outer){
  for(const [x,z,w,d] of [[426,-1101,227,53],[-382,-865,61,288],[229,-1004,52,34]]){
   slabs.push([x,-2.12,z,w,8.04,d],[x,1.87,z,w+.48,.68,d+.48]);
   for(let i=0;i<w;i+=12)slabs.push([x-w/2+i,-.08,z+d/2+.26,1.44,4.42,.78]);
   for(let i=0;i<d;i+=12)slabs.push([x+w/2+.26,-.08,z-d/2+i,.78,4.42,1.44]);
  }
 }
 const g=new T.BoxGeometry();
 g.setAttribute('color',new T.Float32BufferAttribute(Array(g.attributes.position.count*3).fill(1),3));
 const batch=new T.InstancedMesh(g,mat,slabs.length);
 const tx=new T.Matrix4();
 for(const [i,[x,y,z,w,h,d]] of slabs.entries()){
  batch.setMatrixAt(i,tx.makeScale(w,h,d).setPosition(x,y,z));
  batch.setColorAt(i,new T.Color(i<3||w>20?0x787a73:0x333c40));
 }
 batch.name='Pilot roads / breakwater customs basin';
 batch.receiveShadow=true;batch.computeBoundingSphere();parent.add(batch);
}

function instancedCoat(mat){
 const compile=mat.onBeforeCompile,key=mat.customProgramCacheKey();
 mat.customProgramCacheKey=()=>key+'/landward';
 mat.onBeforeCompile=function(shader,...args){
  compile.call(this,shader,...args);
  // The shared works shader reads parcel space for its room parallax and
  // metre-scale scans. Bind it to the instance, leaving standard chunks alone.
  shader.vertexShader=shader.vertexShader.replaceAll('modelMatrix','parcelFrame')
    .replace('#include <begin_vertex>','#include <begin_vertex>\nmat4 parcelFrame=modelMatrix*instanceMatrix;');
 };
}
function drawBatch(T,parent,materials,asset,lots,id){
 if(!lots.length)return;
 for(const {kind,g} of asset){
  const batch=new T.InstancedMesh(g,materials[kind],lots.length);
  batch.name='Meridian / '+id+' / '+kind;
  for(const [i,lot] of lots.entries()){
   batch.setMatrixAt(i,lot.matrix);
   batch.setColorAt(i,new T.Color(kind==='glass'?0xffffff:tints[(lot.seq*7+3)%tints.length]));
  }
  batch.computeBoundingBox();batch.computeBoundingSphere();batch.receiveShadow=true;
  parent.add(batch);
 }
}

export async function installWorkingDistrict(T,parent,{track,groundY,low=false,wet=false,scan=true}){
 const plan=track.layout==='grand'?[...north,...southern,...street]:classic;
 const art=meridianRoadsideArt(T,wet,{low,scan});
 const group=new T.Group();group.name='Meridian / shipbuilding and mill districts';
 const report=group.userData.workingDistrict={lots:[],omitted:[]};
 const load=async url=>{
  const bytes=await vehicleStream(url,900000);
  return decodeMeridianWorks(T,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
 };
 const bays=[...plan,...island,...(track.layout==='grand'?upgrade:[])];
 const blocks=await Promise.all(Object.entries(catalog).map(async([id,[file,detail]])=>{
  if(!bays.some(p=>p[0]===id))return null;
  const far=await load(file);
  const lots=[];
  for(const [seq,[type,x,z,angle,a=1,b=1,replaces,priorX=x]] of bays.entries()){
   if(id!==type)continue;
   const yaw=angle*Math.PI/180,scale=id==='tower'||id==='energy'?3:1;
   const bounds=scaledBounds(T,far,a*scale,b*scale);
   bounds.min.z*=scale;bounds.max.z*=scale;
   const water=seq>=plan.length;
   const {min,max,clearance}=surveyPortBounds(track,groundY,bounds,x,z,yaw);
   if(!Number.isFinite(min)||clearance<track.width+5.2||(!water&&(min<.48||max-min>2.26))){
    report.omitted.push({x,z,min,max,clearance});continue;
   }
   const y=(water?2.21:max)-.14;
   const matrix=new T.Matrix4().makeRotationY(yaw).scale(new T.Vector3(a*scale,b*scale,scale)).setPosition(x,y,z);
   const lot={seq,id,x,z,y,water,matrix,clearance,min,max,replaces,priorX};
   report.lots.push(lot);lots.push(lot);
  }
  const short=detail&&!low?lots.filter(l=>l.clearance<127):[];
  const near=short.length?await load(detail).catch(()=>null):null;
  return {id,far,lots,short,near};
 }));
 await art.ready;
 for(const mat of Object.values(art.materials))instancedCoat(mat);
 for(const {id,far,lots,short,near} of blocks.filter(Boolean)){
  // Only a few frontages get the close casements and tie rods. Keep the
  // full silhouette on both tiers and avoid dropping buildings at range.
  const distant=near?lots.filter(l=>!short.includes(l)):lots;
  for(const [region,select] of [['North',l=>l.z>389],['South',l=>l.z< -398],['Basin',l=>l.z<=389&&l.z>=-398]]){
   drawBatch(T,group,art.materials,far,distant.filter(select),region+' '+id);
  }
  if(near)drawBatch(T,group,art.materials,near,short,'Waterfront '+id);
 }
 castConcrete(T,group,art.materials.concrete,track.layout==='grand');
 parent.add(group);
 for(const {priorX,z,replaces} of report.lots){
  if(!replaces)continue;
  const prior=parent.children.find(o=>o.name===replaces&&o.position.x===priorX&&o.position.z===z);
  retireEstuaryLot(prior);
 }
 return group;
}
