// Post-first-paint only. Actual CC0 tevy harbour and woodland models; one same-origin request per selected LOD.
// No GLTF/KTX decoder or texture requests in the race start path. Quantized positions unpack only once.
import {canLoadCoastal} from './coastal-scans.mjs';
import {buildHarborYards,quayDeckMaterial} from './port-buildings.mjs';
import {portConcreteTextures} from './region-light.mjs';
import {createPortGantry,QUAY_RAIL_HALF_GAUGE} from './port-gantry.mjs';
import {createPortSkyline} from './port-skyline.mjs';
import {MERIDIAN_BERTH,finishMeridianFeeder} from './port-quay.mjs';
import {quayContainerVariants} from './port-industrial/quay-containers.mjs';
import {buildQuayMachineDeck,buildQuayPowerStation} from './port-industrial/quay-machine-deck.mjs';
import {registerEntryMaterials,registerEntryTextures} from '../lighting/launch-frame.mjs';
const mods=new Map(),pause=()=>new Promise(r=>setTimeout(r,0));
async function bitmapTexture(T,buf,x,start){
 const [off,len]=x.span,blob=new Blob([new Uint8Array(buf,start+off,len)],{type:'image/webp'});
 let img;try{img=await createImageBitmap(blob,{imageOrientation:'none',colorSpaceConversion:'none',premultiplyAlpha:'none'});}catch{
  const url=URL.createObjectURL(blob);try{img=new Image;img.src=url;await img.decode();}finally{URL.revokeObjectURL(url);}
 }
 const t=new T.Texture(img);t.name='CC0 / '+x.usage;t.flipY=false;t.colorSpace=x.usage==='base'?T.SRGBColorSpace:T.NoColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=x.usage==='base'?4:2;t.needsUpdate=true;return t;
}
const decodeHalf=u=>{const sign=u>>15?-1:1,exp=(u>>10)&31,sig=u&1023;return exp===0?sign*sig/16777216:exp===31?0:sign*(1+sig/1024)*2**(exp-15);};
export async function decodeArchitecture(T,buf){
 const first=new Uint8Array(buf,0,2);if(first[0]===31&&first[1]===139){buf=await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();}
 const top=new DataView(buf);if(top.getUint32(0,false)!==0x47544152||top.getUint16(4,false)!==0x3935)throw Error('architecture package format');
 const len=top.getUint32(8,true),start=12+((len+3)&~3),h=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,12,len)));const attr=(type,range)=>new type(buf,start+range[0],range[1]/type.BYTES_PER_ELEMENT);
 const tex=await Promise.all(h.images.map(x=>bitmapTexture(T,buf,x,start)));
 const mats=h.materials.map(x=>{const mat=new T.MeshStandardMaterial({name:x.name,color:0xffffff,emissive:new T.Color(...x.em),roughness:x.r,metalness:x.m,side:x.double?T.DoubleSide:T.FrontSide,map:tex[x.base]||null,normalMap:tex[x.norm]||null,roughnessMap:tex[x.orm]||null,metalnessMap:tex[x.orm]||null});if(mat.normalMap)mat.normalScale.set(x.ns,-x.ns);if(x.alpha<1){mat.transparent=true;mat.opacity=x.alpha;mat.depthWrite=false;}return mat;});
 const parts=[];for(const me of h.meshes){
  const g=new T.BufferGeometry(),p=attr(Uint16Array,me.p),v=new Float32Array(p.length);for(let i=0;i<v.length;i++){const k=i%3;v[i]=me.lo[k]+p[i]*(me.extent[k]/65535);}
  g.setAttribute('position',new T.BufferAttribute(v,3));g.setAttribute('normal',new T.BufferAttribute(attr(Int8Array,me.nr),3,true));
  if(me.uv){const half=attr(Uint16Array,me.uv),uv=new Float32Array(half.length);for(let i=0;i<half.length;i++)uv[i]=decodeHalf(half[i]);g.setAttribute('uv',new T.BufferAttribute(uv,2));}
  if(me.c){g.setAttribute('color',new T.BufferAttribute(attr(Uint8Array,me.c),3,true));mats[me.mat].vertexColors=true;}
  g.setIndex(new T.BufferAttribute(attr(me.wide?Uint32Array:Uint16Array,me.ix),1));g.computeBoundingSphere();g.computeBoundingBox();parts.push({g,mat:mats[me.mat],part:me.part,tri:me.tri});
 }
 // Material variants used by two groups (wheel + body) must have the colour attribute consistently.
 for(const p of parts){if(p.mat.vertexColors&&!p.g.getAttribute('color')){const a=new Uint8Array(p.g.getAttribute('position').count*3);a.fill(255);p.g.setAttribute('color',new T.BufferAttribute(a,3,true));}}
 return {parts,bounds:h.bounds,tri:h.tri,pivots:h.pivots,images:h.images.length,source:h.source};
}
async function fetchModel(T,id,signal){if(mods.has(id))return mods.get(id);const url=new URL('./architecture95/'+id+'.ar.gz',import.meta.url);const r=await fetch(url,{priority:'low',signal});if(!r.ok)throw Error('architecture '+id+' '+r.status);const a=await decodeArchitecture(T,await r.arrayBuffer());if(!signal.aborted)mods.set(id,a);return a;}
// The CC0 2x2 master is four disconnected, watertight 40-foot ISO boxes with independent source paint.
// Reindex its actual scanned/modelled corrugation, fittings, normals and UVs rather than rescaling a two-storey shell.
const singleSources=new WeakMap;
function pickIndividualContainers(T,src){
 if(singleSources.has(src))return singleSources.get(src);
 const result=[];for(let slot=0;slot<4;slot++){
  const set={parts:[],pivots:{},images:src.images,source:src.source+' / unit '+slot,tri:0},bounds=new T.Box3;
  for(const part of src.parts){const srcG=part.g,p=srcG.attributes.position,ix=srcG.index.array,remap=new Map,ids=[],dest=[];
   for(let q=0;q<ix.length;q+=3){const A=ix[q],B=ix[q+1],C=ix[q+2],sector=(p.getX(A)+p.getX(B)+p.getX(C)>0?1:0)+(p.getY(A)+p.getY(B)+p.getY(C)>7.8?2:0);if(sector!==slot)continue;
    for(let k=q;k<q+3;k++){const old=ix[k];if(!remap.has(old)){remap.set(old,ids.length);ids.push(old);}dest.push(remap.get(old));}}
   if(!ids.length)continue;const g=new T.BufferGeometry;
   for(const [kind,at] of Object.entries(srcG.attributes)){const size=at.itemSize,out=new at.array.constructor(ids.length*size);for(let k=0;k<ids.length;k++){const off=ids[k]*size;for(let u=0;u<size;u++)out[k*size+u]=at.array[off+u];}g.setAttribute(kind,new T.BufferAttribute(out,size,at.normalized));}
   g.setIndex(dest);g.computeBoundingBox();bounds.union(g.boundingBox);set.parts.push({g,mat:part.mat,part:'body',tri:dest.length/3});set.tri+=dest.length/3;
  }
  const mid=bounds.getCenter(new T.Vector3),off=new T.Vector3(-mid.x,-bounds.min.y,-mid.z);bounds.translate(off);
  for(const v of set.parts){v.g.translate(off.x,off.y,off.z);v.g.computeBoundingBox();v.g.computeBoundingSphere();}
  set.bounds=[bounds.min.toArray(),bounds.max.toArray()];result.push(set);
 }
 singleSources.set(src,result);return result;
}
// Sized in metres, not generated by a prop scatter loop. Thin steel, wood, and tarred rope share one vertex-coloured PBR paint
// per geometry family; a complete sorting bench takes at most three submissions. Floor heights come from actual triangle surface.
function fixtureKit(T,name){
 const group=new T.Group;group.name='V96 / '+name;const matte=new T.MeshStandardMaterial({name:'Grounded fixtures / mixed painted finish',roughness:.88,metalness:.07});
 const steel=new T.MeshStandardMaterial({name:'Grounded fixtures / galvanized hardware',roughness:.60,metalness:.45});
 const mesh={cube:new T.BoxGeometry(1,1,1),pole:new T.CylinderGeometry(.5,.5,1,10),tube:new T.TorusGeometry(1,.08,5,24)},codes=new Map,o=new T.Object3D,v=new T.Vector3,w=new T.Vector3,Y=new T.Vector3(0,1,0);
 function item(key,p,d,col,rot=null,metal=false){o.position.fromArray(p);o.scale.fromArray(d);if(rot?.isQuaternion)o.quaternion.copy(rot);else o.rotation.set(...(rot||[0,0,0]),'YXZ');o.updateMatrix();const k=key+(metal?'m':'a');if(!codes.has(k))codes.set(k,{key,metal,rows:[]});codes.get(k).rows.push([o.matrix.clone(),col]);}
 function bar(A,B,width,col,{square=false,depth=width,metal=false}={}){v.fromArray(A);w.fromArray(B).sub(v);const L=w.length();if(L<.01)return;const rot=new T.Quaternion().setFromUnitVectors(Y,w.divideScalar(L));item(square?'cube':'pole',A.map((x,i)=>(x+B[i])*.5),[width,L,depth],col,rot,metal);}
 function rope(A,B,sag,d,col){const pts=4;let prev;for(let i=0;i<=pts;i++){const t=i/pts,c=A.map((a,k)=>a+(B[k]-a)*t-(k===1?4*sag*t*(1-t):0));if(prev)bar(prev,c,d,col);prev=c;}}
 function end(){const color=new T.Color;for(const {key,metal,rows} of codes.values()){const ins=new T.InstancedMesh(mesh[key],metal?steel:matte,rows.length);ins.name=name+' / '+key;rows.forEach(([m,c],idx)=>{ins.setMatrixAt(idx,m);ins.setColorAt(idx,color.setHex(c));});ins.receiveShadow=true;ins.computeBoundingSphere();group.add(ins);}return group;}
 return {item,bar,rope,finish:end};
}

const slots={crane:/^Harbor cranes |^Piled quay \/|^Container spreader|^city \/ Quay crane revolving hoist /,boxes:/^Dock \/ profiled shipping containers/,mill:/^Mill wheel|^Service buildings \/ wood|^Roofs \/ standing seam|^Eaves \/ galvanized channel|^Recessed glazing|^Deep blue sash|^Gable boards/,logs:/^Mill yard \/ stacked peeled logs/};
const pierHeight=MERIDIAN_BERTH.deck;
const outboundChassis={x:-273.4,z:175.2,bed:.84};
function scoped(name,condition){return name.test(condition);}
export function installArchitecturalLandmarks(T,parent,{id,track,groundY,landmarks={},datum=null,low=false},options={}){
 const group=new T.Group;group.name='V96 | working architecture / '+id;parent.add(group);
 const stats={assets:{},placed:[],fetched:[],groups:0,failures:[],minClearance:Infinity,source:'tevy.dev / CC0'};group.userData.stats=stats;
 if(!['forest','city'].includes(id))return {ready:Promise.resolve(stats),stats,group,update(){},setEnabled(){}};
 const M=new T.Matrix4(),obj=new T.Object3D(),v=new T.Vector3(),records=[],hides=new Map(),wheelNodes=[],cranes=[],cargoRows=[],shadowRecords=[],frustumLimit=Math.max(195,id==='city'?600:270);
 const reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
 let enabled=true;const hgt=(x,z)=>(groundY.rendered||groundY)(x,z),width=track.width||7.5;
 const pos=(x,y,z,yaw=0,scale=1,tag='')=>({x,y,z,yaw,scale,tag});function station(s,d,yawAdd=0){const q=track.sample(s),x=q.x+Math.cos(q.yaw)*d,z=q.z-Math.sin(q.yaw)*d;return pos(x,hgt(x,z),z,q.yaw+yawAdd,1,'s'+s);}
 const distance=(x,z)=>{if(datum?.near)return datum.near(x,z).d;const q=track.project(x,z),r=track.sample(q.s);return Math.hypot(x-r.x,z-r.z);};
 function roughEdge(p,a){const [lo,hi]=a.bounds,c=Math.cos(p.yaw),s=Math.sin(p.yaw);let min=1e5;for(let i=0;i<=5;i++)for(let j=0;j<=5;j++){const u=(lo[0]+(hi[0]-lo[0])*i/5)*p.scale,w=(lo[2]+(hi[2]-lo[2])*j/5)*p.scale;min=Math.min(min,distance(p.x+c*u+s*w,p.z-s*u+c*w)-width);}return min;}
 function record(a,p,skip){const clear=roughEdge(p,a);if(!skip&&clear<1.5)return false;stats.placed.push({asset:a.source,s:p.tag,kind:p.kind||undefined,scale:p.scale,x:+p.x.toFixed(2),y:+p.y.toFixed(2),z:+p.z.toFixed(2),yaw:+p.yaw.toFixed(3),clear:+clear.toFixed(2)});stats.minClearance=Math.min(stats.minClearance,clear);return true;}
 function assignt(r,p){r.position.set(p.x,p.y,p.z);r.rotation.y=p.yaw;r.scale.setScalar(p.scale);}
 function section(label){const s=new T.Group;s.name=label;group.add(s);return s;}
 function placement(a,p,label,opts={}){
  if(!record(a,p,opts.skip))return null;const wrap=section('CC0 / '+label);assignt(wrap,p);const partGroups={body:wrap};
  for(const [key,pivot] of Object.entries(a.pivots)){const pivotNode=new T.Group;pivotNode.name=key;pivotNode.position.fromArray(pivot);partGroups[key]=pivotNode;wrap.add(pivotNode);if(key==='wheel')wheelNodes.push([wrap,pivotNode]);}
  for(const piece of a.parts){const ob=new T.Mesh(piece.g,piece.mat);ob.name=label+' / '+piece.mat.name;ob.castShadow=!!opts.shadow;ob.receiveShadow=true;partGroups[piece.part].add(ob);if(opts.shadow)shadowRecords.push([ob,p,opts.shadowRange||75]);}
  records.push({wrap,center:p,range:opts.range||frustumLimit});stats.groups++;return wrap;
 }
 function instanced(a,ps,label,range){
  ps=ps.filter(p=>record(a,p,false));if(!ps.length)return;const wrap=section('CC0 / '+label),cen=ps.reduce((n,p)=>[n[0]+p.x/ps.length,n[1]+p.z/ps.length],[0,0]);
  for(const piece of a.parts){const ins=new T.InstancedMesh(piece.g,piece.mat,ps.length);ins.name=label+' / '+piece.mat.name;ins.receiveShadow=true;ins.castShadow=false;
   for(const [i,p] of ps.entries()){assignt(obj,p);obj.updateMatrix();ins.setMatrixAt(i,obj.matrix);if(p.tint)ins.setColorAt(i,new T.Color(p.tint));}ins.computeBoundingSphere();wrap.add(ins);}
  const row={wrap,center:{x:cen[0],z:cen[1]},range};records.push(row);stats.groups++;return row;
 }
 // A/B is reversible; never remove source fallback until its exact replacement is in the scene.
 function hide(key,{centres=null,radius=18}={}){if(hides.has(key))return;
  const target=[];parent.traverse(ob=>{if(!ob.isMesh||!scoped(slots[key],ob.name))return;
   if(!centres||!ob.isInstancedMesh){target.push({ob,mask:ob.layers.mask});return;}
   let xs=[];for(let i=0;i<ob.count;i++){ob.getMatrixAt(i,M);v.setFromMatrixPosition(M);if(centres.some(p=>Math.hypot(v.x-p.x,v.z-p.z)<radius))xs.push([i,M.clone()]);}
   if(xs.length===ob.count)target.push({ob,mask:ob.layers.mask});else if(xs.length)target.push({ob,xs});
  });hides.set(key,target);toggle(target,enabled);
 }
 function toggle(items,flag){for(const i of items){if(i.xs){for(const [idx,m] of i.xs){if(flag){M.copy(m);let e=M.elements;for(const k of [0,1,2,4,5,6,8,9,10])e[k]=0;i.ob.setMatrixAt(idx,M);}else i.ob.setMatrixAt(idx,m);}i.ob.instanceMatrix.needsUpdate=true;}else i.ob.layers.mask=flag?(i.mask&~1):i.mask;}}
 function groundLocal(origin,x,z){const c=Math.cos(origin.yaw),s=Math.sin(origin.yaw);return hgt(origin.x+c*x+s*z,origin.z-s*x+c*z)-origin.y;}
 function props(origin,range,label,fn){const kit=fixtureKit(T,label);fn(kit,(x,z)=>groundLocal(origin,x,z));const ob=kit.finish();assignt(ob,origin);group.add(ob);records.push({wrap:ob,center:origin,range});stats.groups++;}
 function setEnabled(flag){enabled=flag;group.visible=flag;for(const items of hides.values())toggle(items,flag);}
 const abort=new AbortController();let sealed=false,timer=null;
 // Network prerequisites for the hero group may overlap, but scene commits keep stable priority order.
 const queued=new Map,loader=options.loader||fetchModel;
 function queue(name){if(!queued.has(name))queued.set(name,Promise.resolve().then(()=>loader(T,name,abort.signal)).then(value=>({value}),error=>({error})));return queued.get(name);}
 for(const first of (id==='city'?['container-ship-lod2','container-stack-40-ft-two-high-lod2']:['watermill-lod1','log-pile-lod1']))queue(first);
 
 async function grab(name){if(sealed)throw Error('landmarks sealed');const got=await queue(name);if(got.error)throw got.error;const a=got.value;if(sealed)throw Error('late landmark omitted');if(id==='city')for(const q of a.parts){const m=q.mat;if(m.userData.portCoat97||!m.map||!/body|container_|quay_/i.test(m.name))continue;m.userData.portCoat97=true;
   // Matte daylight on painted steel. Keep the shipped material's own red/teal hue, rust, plate
   // labels and texture relief. Neutral high-albedo steel gets a separate zinc response.
   const isCrane=m.name.startsWith('harbour-crane_'),isBox=/container[-_]/i.test(m.name);m.envMapIntensity=isCrane?.7:.82;
   const old=m.onBeforeCompile,oldKey=m.customProgramCacheKey();m.customProgramCacheKey=()=>oldKey+'|dockpaint97'+(isCrane?'c':isBox?'b':'g');
   m.onBeforeCompile=function(s,r){old.call(this,s,r);s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   vec3 pc=diffuseColor.rgb;float pl=dot(pc,vec3(.2126,.7152,.0722));float spread=max(pc.r,max(pc.g,pc.b))-min(pc.r,min(pc.g,pc.b));
   float pigment=smoothstep(.08,.59,spread/max(.012,max(pc.r,max(pc.g,pc.b))));
   diffuseColor.rgb=mix(pc,vec3(pl*1.012,pl,pl*.981),pigment*${isCrane?'.12':isBox?'.22':'.14'});
   ${isCrane?'diffuseColor.rgb*=mix(vec3(.96),vec3(.56,.66,.695),(1.-pigment)*smoothstep(.17,.60,pl));':''}`);};}
  stats.assets[name]={tri:a.tri,materialDraws:a.parts.length,pbrImages:a.images,bounds:a.bounds};stats.fetched.push(name);return a;}
 async function phase(fn){if(sealed)return;try{await fn();}catch(e){if(!sealed){stats.failures.push(String(e.message||e));if(options.debug)console.warn(e);}}await pause();}
 const build=(async()=>{
  if(id==='forest'){
   const origin=station(109,-38),mill=station(108,-34.8);mill.scale=1.14;mill.y-=.04;
   await phase(async()=>{const a=await grab('watermill-lod1');if(placement(a,mill,'Alder / wheelwright mill',{range:420,shadow:true,shadowRange:62}))hide('mill',{centres:[origin],radius:15.1});});
   await phase(async()=>{const a=await grab('log-pile-lod1');const st=(s,d,yaw,scale,label)=>{const x=station(s,d,yaw);x.scale=scale;x.kind=label;x.tag=label+' / '+s;return x;};
    // Intake: long logs left oblique to the sorting bench. Upper landing: truck-sized gap through the centre.
    // Many hillside bends have no industry whatsoever; no clone pair on every fourth bend.
    const green=[st(114,-18.6,.09,.94,'incoming logs'),st(118.1,-18.9,.13,1.07,'incoming logs'),st(123.8,-22.1,.30,.97,'debarked run'),st(132.5,-28.0,-.36,.86,'odd lengths')];
    const winter=[st(1217,-22.5,1.09,1.03,'winter skid deck'),st(1232,-24.5,-.17,1.05,'winter skid deck'),st(1234.7,-24.3,-.15,.95,'winter skid deck')];
    const accepted=instanced(a,green,'Mill / fresh mixed lengths',160);instanced(a,winter,'Upland / timber awaiting haulage',148);if(accepted)hide('logs');
    // An open-sided drying shack is a landmark of a different kind from the solid keeper’s cottage. Its light and
    // dark slots read from the cockpit. The planks actually rest on stickers; roof underside, posts and bench
    // are three-dimensional and sit on the true slope of the mill yard.
    const shed=station(124,-32.5,-.09);props(shed,190,'Alder / stickered seasoning shed',(k,h)=>{const pale=0xb49268,dark=0x615343,wood=0x897458;
     const pts=[[-3.5,-4.4],[-3.5,0],[-3.5,4.4],[3.5,-4.4],[3.5,0],[3.5,4.4]],feet=pts.map(([x,z])=>h(x,z)),floor=Math.max(...feet)+.12,roof=(x)=>floor+3.25+x*.15;
     pts.forEach(([x,z],i)=>{const y=feet[i];k.item('pole',[x,y+.14,z],[.52,.35,.52],0x797567);k.bar([x,y+.2,z],[x,roof(x),z],.24,dark,{square:true});});
     for(const z of [-4.4,0,4.4]){k.bar([-3.85,roof(-3.85),z],[3.85,roof(3.85),z],.19,wood,{square:true,depth:.21});for(const sign of [-1,1])k.bar([sign*3.5,roof(sign*3.5)-.77,z],[sign*2.48,roof(sign*2.48)-.03,z],.14,dark,{square:true});}
     for(const x of [-3.51,0,3.51])k.bar([x,roof(x),-4.55],[x,roof(x),4.55],.19,dark,{square:true});
     for(const [i,z] of [-3.3,-1.1,1.1,3.3].entries())k.item('cube',[0,roof(0)+.09,z],[8.12,.11,2.24],i===2?0x6e7777:0x798383,[0,0,.149],true);
     for(const [bay,n] of [[-2.35,8],[1.45,5]]){for(const x of [-1.86,0,1.86]){k.item('cube',[x,floor-.04,bay],[.35,.36,2.33],0x6d6455);}
      for(let y=0;y<n;y++){const yy=floor+.16+y*.195;for(const z of [-.56,0,.56]){const cut=((y+z)>2?0.24:0);k.item('cube',[cut*.5,yy,bay+z],[5.38-cut,.129,.52],(y%3===0)?0xb69a79:pale);}
       for(const x of [-1.82,1.77])k.item('cube',[x,yy+.097,bay],[.13,.065,1.65],dark);}}});
    const bench=station(107.7,-18.9,-.14);props(bench,110,'Alder / sawyer’s blue crosscut bench',(k,h)=>{const x=2.3,z=.75,floor=Math.max(h(-x,-z),h(x,z),h(-x,z),h(x,-z))+.07;for(const sign of [-1,1])for(const end of [-1,1]){let a=x*sign,b=z*end;k.bar([a,h(a,b)-.03,b],[a*.9,floor+1.02,b*.54],.135,0x555f5e,{square:true,metal:true});}
      for(const side of [-1,1])k.bar([-2.55,floor+.99,z*side*.59],[2.75,floor+.99,z*side*.59],.14,0x606e6e,{square:true,metal:true});
      for(let i=0;i<9;i++){let u=-2.42+i*.62;k.bar([u,floor+1.09,-.58],[u,floor+1.09,.58],.17,0x858989,{metal:true});}
      k.item('cube',[-1.63,floor+.80,.56],[.65,.58,.16],0x738d87,null,true);});
   });
   const lodge=station(510,42),keeper=station(142,-45,.48);keeper.scale=.91;
   await phase(async()=>{const a=await grab('red-cottage-lod1');const home=placement(a,keeper,'Alder / mill keeper’s house',{range:265});const visible=placement(a,lodge,'Alder / lone ranger station',{range:245});if(visible){const old=hides.get('mill');if(old)toggle(old,false);hides.delete('mill');hide('mill',{centres:[origin,lodge],radius:15.1});}
    if(home){props(keeper,112,'Alder cottage / crooked split-rail fence and gate opening',(k,h)=>{const xs=[-6.1,-3.7,-1.1,3.1,5.5],zs=[2.1,1.3,.9,.7,1.45].map(z=>z+5.08);
     xs.forEach((x,i)=>{const z=zs[i],y=h(x,z);k.bar([x,y-.16,z],[x+(i%2?.07:-.04),y+1.26,z],.15,0x69665c,{square:true});if(i===2||i===4)return;for(const ht of [.45,.94])k.bar([x,y+ht,z],[xs[i+1],h(xs[i+1],zs[i+1])+ht,zs[i+1]],.12,ht>.9?0x8e8673:0x786d58,{square:true,depth:.104});});});}});
  }else{
   await phase(async()=>{
    const skyline=createPortSkyline(T,{groundY:hgt,clearance:distance,width,low:low||options.low,forge:options.forge});
    stats.skyline=skyline.map(model=>{
      const p=pos(model.position.x,model.position.y,model.position.z);
      group.add(model);
      records.push({wrap:model,center:p,range:480});stats.groups++;
      return {kind:model.userData.portSkyline.kind,x:p.x,z:p.z,clear:model.userData.portSkyline.margin};
    });
   });
   // Ships do not unload under a 'one crane per block' avenue. Two cranes work separate hatches;
   // the third is parked away from them on the same fixed waterside rail.
   const cs=[-128,29,89],cp=cs.map((z,i)=>pos(-299,pierHeight+.024,z,0,1,['standby rail siding','fore hold berth 03','aft hold berth 03'][i]));

   function localCell(a,p,x,dz,yy,slot,tint){let c=Math.cos(p.yaw),s=Math.sin(p.yaw),xo=p.x+c*x+s*dz,zo=p.z-s*x+c*dz,c0=pos(xo,p.y+yy,zo,p.yaw+(slot%3===0?Math.PI:0),1,p.tag);c0.tint=tint;c0.kind='ISO-40 indiv./tier '+(1+Math.round(yy/2.60));return c0;}
   // A transit queue, two reefers awaiting power, a dense export yard under the feeder and one outgoing stack.
   // Columns carry real 40-foot dry boxes, do not squeeze their dimensions to change stack height.
   // Empty pavement between the four footprints is the truck turn, not accidental random noise.
   const cargoCells=[['transit',[-274.4,-287.8],[-172,-157,-142],[[1,2,0],[0,1,0]]],
    ['reefers',[-274.8,-283.6],[-117,-101],[[1,0],[0,1]]],
    // The last export unit waits between the rails, leaving the landward
    // bogie inspection throat and its cable approach open.
    ['export',[-274.0,-284.0,-292.6],[-50,-36,-22,-8,6],[[2,3,2,0,0],[1,2,2,0,0],[0,0,0,0,1]]],
    ['outbound',[-276.7,-287.1],[112,128,144],[[1,1,0],[0,2,1]]]];
   const tint=[0xffffff,0xe2e2d6,0xe6dbca,0xf0e6d9];const rows=cargoCells.map(([name,x,z,heights],row)=>{const ps=[];heights.forEach((cc,h)=>cc.forEach((tier,j)=>{if(!tier)return;const pk=pos(x[h],pierHeight,z[j],(row+j+h)%2*Math.PI,1,'yard / '+name);for(let k=0;k<tier;k++){const seed=(row*17+j*3+h*11+k*7);ps.push([seed%4,localCell(null,pk,0,0,k*2.602,seed,tint[seed%4])]);}}));return ps;});
   // Four independent source colours, one material/geometry bucket per quadrant per neighborhood. Draws do
   // not multiply by the number of boxes. Only one cargo neighborhood can ever use the high detail mesh.
   function yard(ps,i,detail){const single=quayContainerVariants(T,detail,i===1),block=section('Meridian / '+(detail?'door hardware':'transfer yard')+' '+cargoCells[i][0]),temp=[];for(let j=0;j<4;j++){const sub=ps.filter(x=>x[0]===j).map(x=>x[1]);if(!sub.length)continue;const r=instanced(single[j],sub,cargoCells[i][0]+' / ISO '+j,detail?63:260);if(r){group.remove(r.wrap);block.add(r.wrap);records.splice(records.indexOf(r),1);r.wrap.visible=true;temp.push(...sub);
     if(detail)for(const mesh of r.wrap.children)mesh.castShadow=true;
    }}
    if(!temp.length){group.remove(block);return null;}const center={x:temp.reduce((n,p)=>n+p.x,0)/temp.length,z:temp.reduce((n,p)=>n+p.z,0)/temp.length},r={wrap:block,center,range:detail?63:260};records.push(r);return r;}
   let containerSource=null,deckInstalled=false;
   await phase(async()=>{
    buildHarborYards(T,group,track,groundY);
    // Raised loading stage beside the older northern transfer frontage.
    // Steps and a concrete ramp reach the same slab as the loading doors.
    const center=pos(-122.1,hgt(-122.1,123.3),123.3,0,1,'North transfer loading stage');
    props(center,173,'North transfer / loading stage and access ramp',(k,localY)=>{
     const corners=[[-1.42,-6.6],[1.42,-6.6],[-1.42,6.6],[1.42,6.6]];
     const heights=corners.map(([x,z])=>localY(x,z)),low=Math.min(...heights)-.18;
     const floor=Math.max(...heights)+.71;
     k.item('cube',[0,(floor+low)*.5,0],[2.84,floor-low,13.20],0x8b8374);
     k.item('cube',[-1.43,floor-.13,0],[.142,.26,13.29],0x62695f);
     const end=localY(0,12.28)+.065;
     const run=12.28-6.6,drop=floor-end;
     k.item('cube',[0,(floor+end)*.5-.12,9.44],[2.82,.24,Math.hypot(run,drop)],0x8b8979,[Math.atan2(drop,run),0,0]);
     for(const z of [-5.6,-1.3,2.5,5.48]){
      k.item('cube',[-1.51,floor-.10,z],[.17,.43,.26],0x4e584f);
     }
    });
   });
   await phase(async()=>{containerSource=await grab('container-stack-40-ft-two-high-lod2');});
   await phase(async()=>{
    if(!containerSource)return;
    const one=pickIndividualContainers(T,containerSource),stackProps=[];
    // Two footprint rows and one upper unit. Keep the turning throat
    // between the buildings open and use the verified 40-foot geometry.
    for(const [idx,x,z,tier] of [[0,-133.1,134.1,0],[1,-117.9,133.0,0],[3,-117.9,133.0,1]]){
     const unit=one[idx],ground=Math.max(hgt(x-5.89,z-1.18),hgt(x-5.89,z+1.18),hgt(x+5.89,z-1.18),hgt(x+5.89,z+1.18));
     const p=pos(x,ground+tier*2.602,z,Math.PI*.5,1,'north transfer / independent ISO');
     p.kind='ISO-40 marshalling tier '+(tier+1);
     p.tint=[0xd4cac1,0xd7c6aa,0xebdfbf,0xc9d1ca][idx];
     if(instanced(unit,[p],'North transfer / marshalling ISO '+idx,186))stackProps.push([x,z,ground]);
    }
    // Bearing pads take deck loads at the corner castings, above the slight
    // fall of the adjacent asphalt. Only one pad group for the whole berth.
    if(stackProps.length){
     const groundPads=fixtureKit(T,'North transfer / container corner pads'),placed=new Set();
     for(const [x,z,y] of stackProps){
      const key=x+'|'+z;if(placed.has(key))continue;placed.add(key);
      for(const dx of [-5.89,5.89])for(const dz of [-1.18,1.18]){
       const bottom=hgt(x+dx,z+dz)-.10,top=y+.02;
       groundPads.item('cube',[x+dx,(top+bottom)*.5,z+dz],[.52,Math.max(.095,top-bottom),.52],0x8b8d7c);
      }
     }
     group.add(groundPads.finish());
    }
   });
   await phase(async()=>{
    for(let i=0;i<cp.length;i++){
      const distant=createPortGantry(T,i);assignt(distant,cp[i]);group.add(distant);
      cranes.push({pos:cp[i],low:distant,hi:null});
    }
    stats.gantry={source:'original Meridian fabrication',railGauge:2*QUAY_RAIL_HALF_GAUGE,models:cranes.length};
    if(cranes.length===3){
    // Rail deck is a genuine support under the steel wheel assemblies in a tidal basin. Its underside/piles are visible from water.
    const deckMat=quayDeckMaterial(T),pier=new T.Mesh(new T.BoxGeometry(50,1.55,404),deckMat);
    pier.name='Pile supported working pier';pier.position.set(-291.5,.66,21);pier.receiveShadow=true;group.add(pier);
    const pl=new T.InstancedMesh(new T.CylinderGeometry(.77,.87,4.6,9),new T.MeshStandardMaterial({color:0x66685e,roughness:.96}),28);
    for(let i=0;i<28;i++){M.makeTranslation(-315.4+(i%2)*47.1,-2.20,-171+Math.floor(i/2)*29.6);pl.setMatrixAt(i,M);}
    pl.name='Working pier / weathered concrete pilings';pl.computeBoundingSphere();group.add(pl);
    hide('crane');deckInstalled=true;
    for(const [i,ps] of rows.entries()){
     const row=yard(ps,i,false);if(row)cargoRows.push({i,ps,row,hi:null});
    }
    if(cargoRows.length)hide('boxes');
    if(canLoadCoastal())portConcreteTextures(T).then(([albedo,relief])=>deckMat.userData.setConcreteMaps(albedo,relief)).catch(()=>{});
    // Both authored LODs use the same unscaled rail centres and contact height.
    const trackSteel=fixtureKit(T,'Pier / service curb');
    for(const [z,len] of [[-111,95],[11,108],[128,98],[198,34]]){
     trackSteel.item('cube',[-267.48,pierHeight+.064,z],[.42,.128,len],0x857e6d);
     trackSteel.item('cube',[-267.48,pierHeight+.131,z],[.33,.009,len-.04],0xa79a75);
    }
    group.add(trackSteel.finish());
    group.add(buildQuayMachineDeck(T,cp,rows.flatMap(row=>row.map(([,p])=>p)),
      {deck:pierHeight,gauge:QUAY_RAIL_HALF_GAUGE,low:low||options.low}));
    const power=buildQuayPowerStation(T,{low:low||options.low}),powerSite=pos(-276.2,pierHeight,-126);
    assignt(power,powerSite);group.add(power);records.push({wrap:power,center:powerSite,range:145});
    if(containerSource){
     const boxes=pickIndividualContainers(T,containerSource);
     for(const [i,x,z] of [[3,-301.9,184.8],[1,-301.9,198.8]]){
      const box=pos(x,pierHeight,z,0,1,'seaward apron / inspected export');
      box.tint=i===3?0xcbd0c1:0xd4c7ad;
      instanced(boxes[i],[box],'Pier / seaward inspected storage '+i,181);
     }
    }
    // One outbound inspection station serves the chassis row. The open
    // canopy, glass cabin and concrete channel make this a distinct berth
    // rather than more dry boxes on the apron.
    const inspection=pos(-281.8,pierHeight,196.9,0,1,'outbound inspection');
    props(inspection,195,'Pier / inspection canopy and operator cabin',k=>{
     const roof=x=>4.42+x*.115;
     const frame=0x526760,paint=0x6d7c75,concrete=0x8e8675;
     k.item('cube',[0,.068,0],[8.24,.14,14.30],concrete);
     for(const z of [-6.75,-1.42,6.59])for(const x of [-3.59,3.59]){
      k.item('cube',[x,.18,z],[.48,.36,.51],concrete);
      k.bar([x,.28,z],[x,roof(x),z],.20,frame,{square:true,metal:true});
     }
     for(const z of [-6.75,-1.42,6.59]){
      k.bar([-3.75,roof(-3.75),z],[3.75,roof(3.75),z],.18,frame,{square:true,depth:.24,metal:true});
      for(const x of [-3.59,3.59])k.bar([x,roof(x)-.82,z],[x*.72,roof(x*.72)-.11,z],.105,frame,{square:true,metal:true});
     }
     const modules=[[-5.65,2.71,0x7f8c82],[-1.95,4.79,0x6d7f78],[3.95,7.03,0x718078]];
     for(const [z,len,c] of modules)k.item('cube',[0,roof(0)+.07,z],[8.14,.132,len],c,[0,0,.114],true);
     for(const x of [-3.90,3.90])k.item('cube',[x,roof(x)-.01,0],[.16,.22,14.54],frame,null,true);
     k.item('cube',[-2.49,1.26,3.36],[2.01,2.39,3.66],0x938f81);
     k.item('cube',[-2.49,2.68,3.36],[2.40,.22,4.01],paint,null,true);
     for(const z of [1.5,5.21]){
      k.item('cube',[-2.48,1.84,z],[1.74,.72,.083],0x556765,null,true);
      k.item('cube',[-2.48,1.84,z+.015],[.058,.75,.12],frame,null,true);
     }
     k.item('cube',[-1.455,1.84,3.48],[.064,.72,3.36],0x667675,null,true);
     for(const z of [2.28,4.71])k.item('cube',[-1.40,1.84,z],[.12,.76,.054],frame,null,true);
     // Short impact posts and the slotted drain sit on the working deck.
     for(const x of [-3.0,-1.11])for(const z of [1.46,5.46])
      k.item('pole',[x,.68,z],[.19,1.08,.19],0xa68b50,null,true);
     k.item('cube',[.58,.141,-3.39],[3.15,.028,.31],0x464944,null,true);
     for(let i=0;i<10;i++)k.item('cube',[-.80+i*.308,.160,-3.39],[.049,.021,.306],0x777971,null,true);
    });
   }});
   await phase(async()=>{
    if(!deckInstalled||!containerSource)return;
    const {x,z,bed}=outboundChassis;
    const container=pickIndividualContainers(T,containerSource)[2];
    const p=pos(x,pierHeight+bed,z,0,1,'outbound / loaded road chassis');
    p.tint=0xd7cdb1;p.kind='ISO-40 on chassis';
    if(!instanced(container,[p],'Outbound / loaded chassis container',208))return;
    // A waiting intermodal load sits on its tyres and deployed landing legs.
    // Use actual ISO model dimensions for the two end bolsters.
    const yaw=0,pad=pos(x,pierHeight,z,yaw,1,'road chassis axles');
    props(pad,185,'Pier / outbound container chassis and wheel stops',k=>{
     const length=container.bounds[1][2]-container.bounds[0][2];
     const width=container.bounds[1][0]-container.bounds[0][0];
     for(const side of [-1,1]){
      k.item('cube',[side*.55,bed-.133,0],[.19,.265,length-.58],0x524d3d,null,true);
      k.item('cube',[side*.64,.34,3.90],[.16,.68,.17],0x57554b,null,true);
      k.item('cube',[side*.64,.047,3.90],[.29,.09,.31],0x746e5d,null,true);
      for(const axle of [-3.38,-4.52]){
       k.item('pole',[side*1.10,.426,axle],[.85,.29,.85],0x2e3433,[0,0,Math.PI/2]);
       k.item('pole',[side*1.265,.426,axle],[.44,.041,.44],0x666a63,[0,0,Math.PI/2],true);
       k.item('cube',[side*1.10,.11,axle-.48],[.23,.215,.23],0x8d7751);
      }
     }
     for(const zEnd of [-1,1]){
      k.item('cube',[0,bed-.092,zEnd*(length*.5-.14)],[width,.183,.31],0x776146,null,true);
     }
     k.item('cube',[0,.48,-length*.5+.10],[2.24,.14,.15],0x7f7b6e,null,true);
     for(const u of [-.84,.84])k.item('cube',[u,.515,-length*.5-.035],[.24,.083,.032],0x99413b);
    });
   });
   await phase(async()=>{
    const a=await grab('container-ship-lod2');
    const {vesselX,vesselY,vesselZ}=MERIDIAN_BERTH;
    const feeder=placement(a,pos(vesselX,vesselY,vesselZ,0,1,'moored berth 03'),'Kestrel / cellular feeder',{range:720});
    if(feeder)finishMeridianFeeder(T,feeder);
   });
   if(!low&&!options.low)await phase(async()=>{
    for(const [i,c] of cranes.entries()){
      c.hi=createPortGantry(T,i,{close:true});assignt(c.hi,c.pos);c.hi.visible=false;group.add(c.hi);
    }
   });
   if(!low&&!options.low)await phase(async()=>{for(const c of cargoRows)c.hi=yard(c.ps,c.i,true);});
   await phase(async()=>{if(!deckInstalled)return;const a=await grab('forklift-lod2');const ps=[[-269.2,-141.6,-.32,'eye on loading lane'],[-283.2,38.5,2.64,'charge bay'],[-279.8,164.1,2.85,'outbound transfer']].map(([x,z,yaw,tag])=>pos(x,pierHeight,z,yaw,1,tag));const p=instanced(a,ps,'Quay / shuttle and charge station',160);if(!p)return;
    const forklift=a.parts.map(piece=>piece.mat);
    registerEntryMaterials(track,forklift);
    registerEntryTextures(track,forklift.flatMap(m=>[m.map,m.normalMap,m.roughnessMap,m.metalnessMap]));
   });
  }
  return stats;
 })();
 let lastX=Infinity,lastZ=Infinity;
 function update(time,cam){if(!enabled)return;const p=cam?.position||cam;if(!p||!Number.isFinite(p.x))return;
  if(Math.hypot(lastX-p.x,lastZ-p.z)>3){lastX=p.x;lastZ=p.z;const D=c=>(p.x-c.x)**2+(p.z-c.z)**2;
   for(const r of records)r.wrap.visible=D(r.center)<r.range**2;
   for(const [ob,c,range] of shadowRecords)ob.castShadow=D(c)<range*range;
   // At most one high-detail crane at a time; remote ones retain a physically equal seven-storey silhouette.
   let choice=null,best=148**2;for(const c of cranes){const d=D(c.pos);if(c.hi&&d<best){choice=c;best=d;}}
   for(const c of cranes){if(c.hi)c.hi.visible=c===choice;c.low.visible=c!==choice&&D(c.pos)<690**2;}
   let nearRow=null,ds=65*65;for(const c of cargoRows){const d=D(c.row.center);if(c.hi&&d<ds){ds=d;nearRow=c;}}for(const c of cargoRows){if(c.hi)c.hi.wrap.visible=c===nearRow;c.row.wrap.visible=c!==nearRow&&D(c.row.center)<c.row.range**2;}
  }
  if(!reduced)for(const [g,w] of wheelNodes)if(g.visible)w.rotation.x=((Number.isFinite(time)?time:0)*.13)%(Math.PI*2);
 }
 const ready=new Promise(resolve=>{
  const finish=reason=>{if(sealed)return;sealed=true;clearTimeout(timer);if(reason==='deadline')abort.abort();stats.ready=true;stats.finish=reason;stats.deadlineMs=deadline;update(0,track.sample(0));resolve(stats);};
  const deadline=options.deadlineMs??3500;timer=setTimeout(()=>finish('deadline'),deadline);
  build.then(()=>finish('complete'),e=>{if(!sealed)stats.failures.push(String(e));finish('failed');});
 });
 return {group,ready,stats,setEnabled,update};
}
