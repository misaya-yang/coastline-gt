// A capture of a fractured rock wall. Fit a through-section of the scan
// to each measured break, embedding the outer edge in the actual DEM.
// The unmodified photograph and scan are shared with the high pass.
import {harunaFaceMaterial,harunaStonePhoto} from './andesite.mjs';
import {loadOutcrops} from '../mesa-outcrops/loader.mjs';
import {outcropCatalog} from '../alpine-outcrops/catalog.mjs';
import {gorgeRockFaces} from './gorge-plan.mjs';
import {westLedges} from './forest-ravine-plan.mjs';
import {eastFaces} from './east-basin-plan.mjs';
import {installHarunaEastRibs,mountHarunaLavaFaces} from './east-ribs.mjs';
import {pineValleyRibs} from './pine-valley-plan.mjs';
import {installHarunaHairpinRibs} from './upper-hairpin-ribs.mjs';

// Chainage, signed offset, along-strike and uphill lengths, dip, exposure.
const breaks=[
 [1907,26,14,10,.28,.142],[1920,23.5,17,14,-.18,.103],
 [1934,25.6,12,11,-.37,.103],[1954,31.1,19,10,.27,.104],
 [1968,29,17,14,-.39,.080],[1976,25,19,14,.57,.071],[1983,22.4,14,10,-.64,.116],
 [1991,29.3,19,14,.2,.094],[2010,35,11,9,-.25,.107],
 [2033,26.6,14,14,-.16,.075],[2040,29.1,16,10,.82,.082],
 [2072,23,12,11,-.46,.092],[2081,29.4,18,16,.27,.091],
 [1931,-28,14,12,.19,.096],[1966,-27,21,11,-.31,.108],
 [1985,-31,16,9,-.27,.108],[2048,-27,14,9,.62,.098]
];
// Alternating sections of the shortened Haruna lava flows. Joint faces sit
// between wooded pockets and drainage hollows, following the rendered slope.
const frontCuts=[
 [236,-26,14,12,-.23,.121],[247,-22,12,10,.31,.109],[270,-26,19,13,.31,.124],[303,-29,21,15,.16,.106],
 [357,-31.5,16,13,-.47,.131],[388,-29,18,14,.34,.138],[427,-30,22,12,-.29,.117],
 [443,-23,15,12,.28,.100],[459,-22.9,17,13,-.21,.087],
 [473,-28,19,14,.36,.096],[494,-27,16,13,-.45,.112],
 [545,30,18,13,.24,.128],[592,31,19,15,-.47,.118],[614,29,18,11,.22,.095],
 [652,27,18,11,.44,.132],[694,32,21,14,-.25,.118],[714,22.2,13,11,.28,.105],[736,29,15,12,.38,.109],
 [750,23,17,14,.35,.086],[764,25,21,15,-.32,.097],
 [782,25.6,17,15,.31,.094],[798,23.8,15,12,-.28,.105],
 [885,-30,15,13,.16,.124],[917,-32,21,16,-.30,.112],[948,-22.6,12,11,.28,.107],
 [968,-27,19,15,-.31,.115],[985,-22.4,12,10,-.19,.102],
 [1001,-32,21,14,.42,.116],[1043,-29,16,11,-.16,.104],[1076,-32,19,14,.40,.125],
 [1116,-32,18,13,-.51,.114],[1153,-31,17,14,.33,.113],
 [1227,26,18,13,-.36,.073],[1250,22.2,13,11,.22,.056],[1275,27,16,13,.48,.072],
 [1291,24.1,16,13,-.30,.052],[1308,29,20,14,-.20,.059],
 [1358,30,16,11,.47,.105],[1398,32,20,16,-.22,.117],[1454,33,20,14,.39,.120],
 [1482,31,17,15,-.42,.114],[1511,30,16,12,.22,.133],
];
const smooth=(v)=>{const u=Math.max(0,Math.min(1,v));return u*u*(3-2*u);};

function ledgeSites(T,track,ground,datum,reach,front){
 const sites=[];
 for(const [s,d,width,height,angle,depth] of reach){
  const p=track.sample(s),x=p.x+d*Math.cos(p.yaw),z=p.z-d*Math.sin(p.yaw);
  const dx=ground(x+1,z)-ground(x-1,z),dz=ground(x,z+1)-ground(x,z-1);
  if(Math.hypot(dx,dz)<.75||datum.near(x,z).d<track.width+5.4+.6*width)continue;
  const normal=new T.Vector3(-dx,2,-dz).normalize();
  const along=new T.Vector3(normal.z,0,-normal.x).normalize().applyAxisAngle(normal,angle);
  const up=new T.Vector3().crossVectors(normal,along);
  sites.push({x,z,width,height,depth,normal,along,up,s,front});
 }
 return sites;
}

export const saddleSites=(T,track,ground,datum)=>ledgeSites(T,track,ground,datum,breaks,false);
export const frontLedgeSites=(T,track,ground,datum)=>ledgeSites(T,track,ground,datum,frontCuts,true);

export function shapeLedge(T,source,ground,site){
 const {x,z,width,height,depth,normal,along,up,s,front}=site;
 const mesh=new T.BufferGeometry(),p=source.attributes.position;
 const pos=new Float32Array(3*p.count),seam=new Float32Array(p.count);
 const a=new T.Vector3(),b=new T.Vector3(),n=new T.Vector3();
 const shade=new Int16Array(p.count*3);
 for(let i=0;i<p.count;i++){
  const u=p.getX(i),v=p.getY(i)-.498,w=p.getZ(i);
  const cut=front?.018*Math.sin(u*14+s*.14)+.023*Math.sin(v*22+s*.085):0;
  const edge=smooth((.493-Math.max(Math.abs(u)+cut,Math.abs(v)*.98))/.186);
  const rise=(w+.16*v-depth-cut)*Math.min(width,height)*.83;
  // An uneven crest split across the plane of the original scan gives
  // the lower seam a narrower lip. The shared border is below grade.
  const h=rise-(1-edge)*(front?3.8:2.8);
  a.set(x,0,z).addScaledVector(along,u*width).addScaledVector(up,height*v);
  a.y=ground(a.x,a.z);
  if(front){
   // Project the new scans onto the bank without moving a high facet
   // sideways over the adjacent face. The buried rim follows the same
   // triangles as the verge, and the exposed rock keeps its own volume.
   const projection=Math.min(2.3,h)*.81;
   a.addScaledVector(normal,projection);
   if(h<0)a.y=Math.min(a.y,ground(a.x,a.z)+h);
   else a.y=Math.min(a.y,ground(a.x,a.z)+2.4);
  }else{
   a.addScaledVector(normal,h);
  }
  if(edge<.08)a.y=Math.min(a.y,ground(a.x,a.z)-.09);
  a.toArray(pos,3*i);
  b.fromBufferAttribute(source.attributes.normal,i);
  n.copy(along).multiplyScalar(b.x/width).addScaledVector(up,b.y/height)
   .addScaledVector(normal,b.z/(Math.min(width,height)*.83)).normalize();
  shade[3*i]=Math.round(n.x*32767);shade[3*i+1]=Math.round(n.y*32767);shade[3*i+2]=Math.round(n.z*32767);
  seam[i]=a.y-ground(a.x,a.z);
 }
 mesh.setAttribute('position',new T.BufferAttribute(pos,3));
 mesh.setAttribute('normal',new T.BufferAttribute(shade,3,true));
 mesh.setAttribute('seam',new T.BufferAttribute(seam,1));
 mesh.setAttribute('uv',source.attributes.uv);
 mesh.setIndex(source.index);
 if(front){
  mesh.deleteAttribute('normal');
  mesh.computeVertexNormals();
 }
 mesh.computeBoundingBox();mesh.computeBoundingSphere();
 return mesh;
}

export async function installHarunaLedges(T,group,track,ground,datum,low,weather){
 const [[scan],photo]=await Promise.all([
  loadOutcrops(T,{low,root:new URL('../alpine-outcrops/',import.meta.url),catalog:outcropCatalog}),
  harunaStonePhoto(T,group),
 ]);
 const rows=[];
 const material=harunaFaceMaterial(scan.material,photo,weather==='rain');
 const updateEast=installHarunaEastRibs(T,group,ground,material,low);
 const updateHairpin=installHarunaHairpinRibs(T,group,ground,material,low);
 const updatePines=mountHarunaLavaFaces(T,group,ground,material,low,{
  anchors:pineValleyRibs,stem:'pine-valley-ribs',label:'Haruna pine valley / exposed andesite ledges',
 });
 const sites=[...saddleSites(T,track,ground,datum),...frontLedgeSites(T,track,ground,datum),
  ...ledgeSites(T,track,ground,datum,gorgeRockFaces,true),
  ...ledgeSites(T,track,ground,datum,westLedges,true),
  ...ledgeSites(T,track,ground,datum,eastFaces,true)];
 for(const site of sites){
  const add=source=>{
   const obj=new T.Mesh(shapeLedge(T,source,ground,site),material);
   obj.name='Haruna saddle / welded ledge '+site.s;
   obj.receiveShadow=true;obj.castShadow=!low&&source===scan.geometry;obj.visible=false;
   group.add(obj);
   return obj;
  };
  const far=add(scan.farGeometry);
  rows.push({near:low?null:add(scan.geometry),far});
 }
 return camera=>{
  updateEast(camera);
  updateHairpin(camera);
  updatePines(camera);
  for(const {near,far} of rows){
   const {center,radius}=far.geometry.boundingSphere;
   const d=center.distanceTo(camera.position)-radius;
   if(near)near.visible=d<34;
   far.visible=d<(low?139:208)&&!near?.visible;
  }
 };
}
