// Original model by SDC PERFORMANCE, CC BY 4.0; retopology/rig here. See CREDITS.md.
import meta from './meta.mjs';
import {coachwork,prePregCarbon} from '../surface-finish.mjs';
import {cabinSurface,laminatedGlazing,layeredEnamel} from '../optical-materials.mjs';
import {mountTwoSeatCabin} from '../two-seat-interiors.mjs';
import {unpackStream} from '../geometry-stream.mjs';
const geometryCache=new WeakMap();
const rearInsertSlot=30;

function separateRearInsert(T,body){
 const [glass]=body.find(([,id])=>id===6);
 const {position}=glass.attributes,source=glass.index.array;
 const pane=[],insert=[];
 for(let k=0;k<source.length;k+=3){
  const a=source[k],b=source[k+1],c=source[k+2];
  const group=Math.max(position.getZ(a),position.getZ(b),position.getZ(c))<-2.05?insert:pane;
  group.push(a,b,c);
 }
 const rear=new T.BufferGeometry();
 for(const [name,attribute] of Object.entries(glass.attributes))rear.setAttribute(name,attribute);
 rear.setIndex(insert);rear.boundingBox=glass.boundingBox;rear.boundingSphere=glass.boundingSphere;
 glass.setIndex(pane);
 body.push([rear,rearInsertSlot]);
}
async function geometry(T){
 if(geometryCache.has(T))return geometryCache.get(T);
 const task=(async()=>{
 const rows=meta.entries.flatMap(([,,v,n,i,l])=>[[v,n,6,2],[i,l,1,2]]),stream=await unpackStream(new URL('./model.bin.gz',import.meta.url),rows,meta.rawBytes),groups={};
 for(const [key,m,v,n,i,l] of meta.entries){const src=new Int16Array(stream,v,n*6),pos=new Float32Array(n*3),norm=new Int16Array(n*3);
 for(let k=0,j=0,t=0;k<n;k++,j+=6,t+=3){pos[t]=src[j]*.0001;pos[t+1]=src[j+1]*.0001;pos[t+2]=src[j+2]*.0001;norm[t]=src[j+3];norm[t+1]=src[j+4];norm[t+2]=src[j+5];}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(norm,3,true));g.setIndex(new T.BufferAttribute(new Uint16Array(stream,i,l),1));g.computeBoundingBox();g.computeBoundingSphere();(groups[key]??=[]).push([g,m]);}
 separateRearInsert(T,groups.body);
 return groups;})();geometryCache.set(T,task);try{return await task}catch(e){geometryCache.delete(T);throw e}
}
function finish(T){
 const m={};const make=(i,label,hex,r,me,opt={})=>m[i]=new T.MeshStandardMaterial({name:'SVJ / '+label,color:hex,roughness:r,metalness:me,...opt});
 const coat=(i,label,hex,r,me,cc,cr,opt={})=>m[i]=new T.MeshPhysicalMaterial({name:'SVJ / '+label,color:hex,roughness:r,metalness:me,clearcoat:cc,clearcoatRoughness:cr,...opt});
 make(0,'ground carbon ceramic disc',0x696966,.64,.42);
 coat(1,'three-coat arancio atlas',0xdc731e,.285,.39,.93,.105,{envMapIntensity:.98});
 coachwork(m[1],'svj');
 layeredEnamel(m[1],'svj-arancio-atlas',{
  metal:.205,rough:.327,gloss:.113,coat:.95,flop:[1.063,.984,.882],
  peel:.000062,skyKnee:.48,skySpread:1.19
 });
 make(2,'satin pre-preg carbon aero',0x282b2c,.47,.16,{envMapIntensity:.72});
 prePregCarbon(m[2],'svj-diffuser',{pitch:.0062,satin:.35});
 make(3,'satin anthracite inserts',0x2e3233,.48,.22);make(4,'vacuum-deposited optical reflector',0x8c969c,.19,.71);
 make(5,'titanium lower trim',0x626870,.35,.72);
 coat(6,'bonded graphite glazing',0x273a3d,.074,0,0,0);
 laminatedGlazing(m[6],'svj-dark-laminate',{color:0x273a3d,opacity:.194,rough:.074,weathering:.000071});
 coat(rearInsertSlot,'rear central optical insert',0x354247,.125,.30,.92,.075);
 make(7,'ceramic steel exhaust casing',0x6e6660,.32,.74);
 coat(8,'clear headlamp covers',0x889b9c,.12,.025,.68,.09,{transparent:true,opacity:.102,depthWrite:false,side:T.FrontSide,forceSinglePass:true});
 make(9,'liner and underbody',0x232628,.82,.08);make(10,'injection moulded trim',0x363735,.66,.09);
 make(12,'interior alcantara',0x3a3936,.89,.01);make(13,'switchgear',0x414446,.51,.11);
 cabinSurface(m[12],'svj-microfibre',{nap:.24,scale:161});
 make(14,'diamond cut aluminium',0x737777,.31,.73);
 make(18,'projector fresnel',0xb8c5cd,.19,.43);
 make(19,'Y shaped DRL light guide',0xdfedf4,.22,.14,{emissive:0xceecff,emissiveIntensity:.34});
 make(20,'forged graphite Y spokes',0x53595c,.29,.80);
 make(21,'vulcanized tyre',0x252829,.83,.025);
 make(22,'five lug centre',0x686b69,.34,.77);
 make(23,'floating hardface rotor',0x818179,.38,.77);
 coat(24,'fixed oxide caliper',0xb34a22,.31,.39,.42,.19);
 coat(27,'triple Y taillight guide',0x8d1c24,.22,.27,.65,.104,{emissive:0xf12e24,emissiveIntensity:.38});
 make(28,'amber turn cells',0x794529,.32,.26);
 make(29,'white reversing lens',0x747b80,.22,.29,{emissive:0xc9e9ff,emissiveIntensity:0});
 return m;
}
export async function loadCar(T,{progressive=false}={}){
 const g=await geometry(T),m=finish(T),corners=meta.corners,axles=[{z:1.35,r:.34,halfTrack:.84},{z:-1.35,r:.355,halfTrack:.84}];
 function mountGroup(k,p,sign=1){if(!g[k])throw Error('SVJ part missing '+k);for(const [geo,id] of g[k]){const mat=m[id];if(!mat)throw Error('No coating '+id);const o=new T.Mesh(geo,mat);o.name=mat.name;o.scale.x=sign;o.receiveShadow=!mat.transparent;o.castShadow=(id===1||id===2&&k==='body'||id===21);p.add(o);}}
 return {footprint:{model:'svj',length:4.97,width:2.06,axles},corners,brakes:[m[27]],reverse:[m[29]],halfTrack:.84,wheelBase:2.70,exhaust:[.30,.73,-2.20,.60],mount(id,p){if(id==='body'){mountGroup(id,p);mountTwoSeatCabin(T,'svj',p);return;}const c=corners.find(x=>x.id===id);mountGroup(c.axle,p,c.sign)},mountCaliper(c,p){mountGroup(c.axle+'Brake',p,c.sign)}};
}
