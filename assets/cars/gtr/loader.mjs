// Black Snow, Nissan Skyline GTR r35. The mesh and adaptation are CC BY 4.0.
// All geometry local, selected on demand. See CREDITS.md and pack.py.
import meta from './meta.mjs';
import {coachwork,prePregCarbon} from '../surface-finish.mjs';
import {optics} from './optics.mjs';
import {finishR35} from './finish.mjs';
import {inserts} from './inserts.mjs';
import {unpackStream} from '../geometry-stream.mjs';
const geometryCache=new WeakMap();
async function geometry(T){
 if(geometryCache.has(T))return geometryCache.get(T);
 const task=(async()=>{
 const rows=meta.entries.flatMap(([,,v,n,i,l])=>[[v,n,6,2],[i,l,1,2]]),stream=await unpackStream(new URL('./model.bin.gz',import.meta.url),rows,meta.rawBytes),groups={};
 for(const [key,m,v,n,i,l] of meta.entries){const src=new Int16Array(stream,v,n*6),pos=new Float32Array(n*3),norm=new Int16Array(n*3);
 for(let k=0,j=0,t=0;k<n;k++,j+=6,t+=3){pos[t]=src[j]*.0001;pos[t+1]=src[j+1]*.0001;pos[t+2]=src[j+2]*.0001;norm[t]=src[j+3];norm[t+1]=src[j+4];norm[t+2]=src[j+5];}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(norm,3,true));g.setIndex(new T.BufferAttribute(new Uint16Array(stream,i,l),1));g.computeBoundingBox();g.computeBoundingSphere();(groups[key]??=[]).push([g,m]);}return groups;})();geometryCache.set(T,task);try{return await task}catch(e){geometryCache.delete(T);throw e}
}
function finish(T){const m={};const std=(id,name,c,r=.45,met=.15,opt={})=>m[id]=new T.MeshStandardMaterial({name:'R35 | '+name,color:c,roughness:r,metalness:met,side:T.FrontSide,...opt});
 const coat=(id,name,c,r,met,cc,cr,opt={})=>m[id]=new T.MeshPhysicalMaterial({name:'R35 | '+name,color:c,roughness:r,metalness:met,clearcoat:cc,clearcoatRoughness:cr,side:T.FrontSide,...opt});
 coat(0,'bayside cobalt metallic, lacquer base',0x245998,.29,.37,.96,.115);
 coachwork(m[0],'gtr');
 std(1,'carbonized exhaust throats',0x111417,.81,.24);std(2,'heat tempered stainless',0x5e6465,.37,.79);std(3,'brushed alloy and titanium outlets',0x818488,.31,.85);
 std(6,'lower diffuser and molded bumper insert',0x20262b,.50,.16);
 std(7,'satin carbon aero',0x222b31,.38,.31);
 std(9,'grille lower shadow core',0x151b23,.66,.18);std(10,'underbody graphite',0x22252a,.68,.16);std(11,'floor shield',0x24282b,.75,.22);
 std(12,'charcoal cabin',0x2c3338,.72,.035);std(13,'grain-molded graphite',0x2e3336,.75,.025);std(15,'leather / anthracite',0x212629,.78,.035);std(16,'perforated centre panel',0x373e40,.8,.02);std(18,'steering rim',0x272a2c,.74,.01);std(19,'gauge face',0x141c21,.43,.1);
 std(20,'mirror lens',0xb5c9cd,.09,.94);std(21,'dark forged rims',0x555963,.32,.82);coat(22,'four ruby reflector chambers',0x500c17,.22,.29,.58,.12);std(23,'rear centre red light optic',0x581a1c,.23,.23);
 std(24,'woven screen',0x242a2e,.51,.36);std(25,'dashboard screen',0x10171b,.27,.13);std(26,'vacuum-metalized headlight reflector',0x5a626a,.21,.77);std(27,'front multi-projector face',0xc5d7e2,.19,.37,{emissive:0xcae4ee,emissiveIntensity:.29});
 std(28,'exterior satin-black trim',0x272d32,.42,.29);std(29,'seat cloth',0x343b3e,.9,.012);
 coat(30,'green-grey bonded glazing',0x47545a,.153,.012,.60,.103,{transparent:true,opacity:.41,depthWrite:false,side:T.DoubleSide,forceSinglePass:true});
 coat(31,'cherry outer lamp lens',0x901625,.12,.04,.85,.1,{transparent:true,opacity:.185,depthWrite:false,side:T.DoubleSide,forceSinglePass:true});
 std(34,'upper dashboard',0x40474b,.64,.045);std(43,'dark carpet',0x25282a,.97,0);std(44,'engine castings',0x505655,.6,.48);std(47,'dark centre console trim',0x30363c,.55,.1);
 std(48,'vulcanized tyre and tread',0x27292a,.84,.012);std(49,'ground steel brake discs',0x7d7d77,.39,.76);std(50,'disc hardware',0x626970,.37,.72);std(51,'disc hat',0x4a4c49,.43,.71);coat(52,'fixed burnt-gold calipers',0xb6782c,.32,.38,.4,.24);
 coat(53,'clear projector covers',0xc4d4d7,.11,.02,.69,.09,{transparent:true,opacity:.115,depthWrite:false,forceSinglePass:true});
 std(54,'carbon roof panel',0x32383c,.37,.28);
 prePregCarbon(m[7],'r35-aero',{pitch:.0056});
 prePregCarbon(m[54],'r35-roof',{pitch:.0044,satin:.23});
 std(55,'clear inner reverse light',0x667477,.22,.33,{emissive:0xd8f4ff,emissiveIntensity:0});
 coat(56,'phosphor circuit behind red acrylic',0xc72129,.24,.08,.59,.12,{emissive:0xff231e,emissiveIntensity:.55,side:T.DoubleSide});
 // The guide concentrates its running intensity into a narrow, directional
 // band. Return to the live brake output when all of the optic is saturated.
 m[56].onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
    #include <emissivemap_fragment>
    float signal=totalEmissiveRadiance.r;
    totalEmissiveRadiance *= 1.+.34*smoothstep(.28,.76,signal)*(1.-smoothstep(1.18,2.9,signal));`);
 };
 finishR35(m);
 return m;
}
export async function loadCar(T,{progressive=false}={}){
 const dat=await geometry(T),m=finish(T),corners=meta.corners,axles=['front','rear'].map(k=>{const pair=corners.filter(c=>c.axle===k);return {z:(pair[0].xyz[2]+pair[1].xyz[2])*.5,r:pair[0].r,halfTrack:pair.reduce((v,c)=>v+Math.abs(c.xyz[0]),0)*.5}});
 function mountGroup(key,parent,sign=1){for(const [g,i] of dat[key]){const mesh=new T.Mesh(g,m[i]);mesh.name=m[i].name;mesh.scale.x=sign;mesh.castShadow=(i===0||i===48||i===54||i===7);mesh.receiveShadow=!m[i].transparent;parent.add(mesh)}}
 return {corners,brakes:[m[56]],reverse:[m[55]],wheelBase:axles[0].z-axles[1].z,halfTrack:(axles[0].halfTrack+axles[1].halfTrack)*.5,footprint:{model:'gtr',length:4.833,width:2.076,axles},mount(k,p){if(k==='body'){mountGroup(k,p);p.add(...optics(T,m),inserts(T));}else{const c=corners.find(a=>a.id===k);if(!c)throw Error('Bad wheel '+k);mountGroup('wheel',p,c.sign)}},mountCaliper(c,p){mountGroup('brake',p,c.sign)},exhaust:[.709,.30,-2.333]};
}
