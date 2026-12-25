import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {decodeSurvey} from '../../../assets/terrain/mesa-survey/survey.mjs';
import {decodeApron} from '../../../assets/terrain/mesa-survey/apron.mjs';
import {buildField} from '../../../src/world/mesa/field.mjs';
import {mesaPlantSites} from '../../../assets/terrain/mesa-flora/index.mjs';
import {riverPlantSites} from '../../../assets/terrain/mesa-flora/river-sites.mjs';
import {screeCommunitySites,riparianUnderstory} from '../../../assets/terrain/mesa-flora/communities.mjs';
import {utahJuniper} from '../../../assets/terrain/mesa-flora/juniper.mjs';
import {greenEphedra} from '../../../assets/terrain/mesa-flora/ephedra.mjs';
import {washGuilds} from '../../../assets/terrain/mesa-flora/wash-guilds.mjs';
import {decodeOutcrop} from '../../../assets/terrain/mesa-outcrops/loader.mjs';
import {cutStations} from '../../../src/world/mesa/outcrops.mjs';

const asset=name=>new URL('../../../assets/terrain/'+name,import.meta.url);
const track=createTrack(T,new T.Scene(),{circuitId:'desert',quickArt:true});
const bytes=gunzipSync(readFileSync(asset('mesa-survey/fruita-dem.bin.gz')));
const survey=decodeSurvey(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
survey.apron=decodeApron(new Uint8Array(gunzipSync(readFileSync(asset('mesa-survey/fruita-apron.bin.gz')))).buffer);
const incidence=new T.Vector3(.707,.48,.707).normalize();
for(const low of [false,true]){
 const cliffs=['cliff-01','cliff-02'].map(id=>{
  const bytes=gunzipSync(readFileSync(asset('mesa-outcrops/'+id+(low?'-far.geo.gz':'-near.geo.gz'))));
  const geometry=decodeOutcrop(T,new Uint8Array(bytes).buffer);
  return {kind:'cliff',id,geometry};
 });
 const field=buildField(T,track,survey,incidence,cutStations(track,cliffs),{low});
 const site={track,...field,low};
 const hardwoods=riverPlantSites({...site,low:false});
 const understory=riparianUnderstory(site,hardwoods);
 const base=[...mesaPlantSites({...site,low:false}),...understory];
 const {rows,trees}=screeCommunitySites(site,base);
 const wash=washGuilds(site,[...base,...rows,...trees,...hardwoods]);
 assert(understory.length>100&&understory.some(r=>r.s>2170),'return valley has separate understory');
 for(const [lo,hi] of [[400,680],[1330,1690],[2030,2424]]){
  assert(rows.some(r=>r.s>lo&&r.s<hi&&r.d>27),'scree pockets reach beyond the roadside ribbon');
  assert(trees.some(r=>r.s>lo&&r.s<hi),'juniper colonizes several separate dry benches');
 }
 assert(understory.every(s=>hardwoods.some(t=>
  !t.minor&&t.height>=4.1&&(s.x-t.x)**2+(s.z-t.z)**2<16**2)),
  'understory tracks the overstory terrace instead of climbing exposed cuts');
 for(const row of [...rows,...trees,...understory]){
  const depth=field.ground(row.x,row.z)-row.y;
  assert(depth>0&&depth<.17,'plant roots seat in the rendered triangle surface');
  assert(row.d>=10.7&&row.grade<.95,'vegetation preserves the playable shoulder and sheer rock');
 }
 assert(trees.every(r=>r.d>=13&&r.grade<.75));
 const crowns=trees.filter(r=>r.height>2.3);
 assert(crowns.some(r=>r.d>47)&&crowns.some(r=>r.d<28),
  'juniper occupies both nearby and distant sites');
 assert(low?rows.length<1050:rows.length>850,'low tier trims dry groundcover density');
 const south=rows.filter(r=>{
  if(r.s<2066||r.s>2160||r.d<19) return false;
  const p=track.sample(r.s);
  return (r.x-p.x)*Math.cos(p.yaw)-(r.z-p.z)*Math.sin(p.yaw)<0;
 });
 assert(south.some(r=>r.d>60)&&south.some(r=>r.d<40),
  'the new south gully carries groundcover on distant pockets and the foot');
 if(!low)assert(south.filter(r=>r.species==='grass').length>20,
  'the south gully has seed tufts as well as shrubs on the cut');
 for(const [a,b] of [[720,850],[870,1042],[1080,1240],[1410,1560],[1720,1910],[1930,2120]]){
  const established=wash.rows.filter(row=>row.s>a&&row.s<b);
  assert(established.some(row=>row.species==='tea')&&established.some(row=>row.species==='grass'),
   'both half-shrubs and bunchgrass establish across separated parts of the gorge');
  assert(established.some(row=>row.d>17.5&&row.relative>1.05),
   'higher sediment pockets carry visible cover above the traffic ditch');
 }
 for(const row of wash.rows){
  assert(row.d>=11.45&&row.grade<=.85,'the apron survey preserves road and bare vertical cuts');
  assert(field.ground(row.x,row.z)-row.y>0.02,'new dry wash plants meet the exact triangle ground');
 }
 assert(wash.clusters.some(c=>c.runoffEdge)&&wash.clusters.some(c=>c.toe&&!c.runoffEdge),
  'soil accumulates in distinct bank and fan habitats');
}

function assertOutside(geometry,count){
 const {position,normal}=geometry.attributes;
 const center=new T.Vector3(),point=new T.Vector3(),axis=new T.Vector3();
 for(let i=0;i<count;i++)center.add(point.fromBufferAttribute(position,i));
 center.multiplyScalar(1/count);
 for(let i=0;i<count;i++){
  point.fromBufferAttribute(position,i).sub(center);
  axis.fromBufferAttribute(normal,i);
  assert(axis.dot(point)>0,'the photographed or procedural woody surface faces the world');
 }
}
for(let i=0;i<3;i++){
 const full=utahJuniper(T,i),far=utahJuniper(T,i,true);
 assert(full.wood.boundingBox.min.y<-.05&&full.wood.boundingBox.max.y>.82,'roots and limbs share the tree datum');
 const size=full.leaves.boundingBox.getSize(new T.Vector3());
 assert(size.x>.55&&size.z>.55,'leaf sprays occupy a three-dimensional crooked crown');
 assert(far.leaves.index.count<full.leaves.index.count*.54,'far tiers reduce foliage triangles');
 assertOutside(full.wood,8);
 assertOutside(greenEphedra(T,i),5);
}
const juniperBytes=['mesa-flora/utah-juniper.webp','mesa-flora/utah-juniper-normal.webp']
 .reduce((n,file)=>n+statSync(asset(file)).size,0);
assert(juniperBytes<110*1024);
console.log('Fruita plant communities, embedded roots and juniper levels verified');
