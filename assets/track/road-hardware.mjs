// Road furniture lives in a single group. All s/lateral placements refer to published
// road coordinates; detail on the beam never widens its collision envelope.
import {warningShape} from './road-sign-art.mjs';
import {serviceCovers} from './road-services.mjs';
const HALF=Math.PI*.5,PI=Math.PI,TAU=2*PI,clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const assets=new URL('../road/furniture-v95/',import.meta.url),loadCache=new WeakMap();
const live=()=>typeof document!=='undefined'&&typeof Image!=='undefined';
const regions={
 yunling:{drains:[[.161,-1],[.46,1],[.823,-1]],blocks:[[.034,1],[.295,-1],[.81,1]],mark:[0xdcbc6c,0x444B42]},
 ginestre:{drains:[[.476,-1],[.81,1]],blocks:[[.039,-1],[.866,-1]],mark:[0xd6d3b8,0x983b33]},
 alpine:{drains:[[.085,-1],[.393,1],[.78,-1]],blocks:[[.043,-1],[.651,1]],mark:[0xf3f0df,0xb62c23]},
 city:{drains:[[.14,1],[.83,-1]],blocks:[[.018,-1],[.23,1],[.39,1],[.85,-1]],mark:[0xf1b750,0x3e3935]},
 forest:{drains:[[.052,-1],[.34,1],[.85,-1]],blocks:[[.072,1],[.343,1]],mark:[0xf3cc5c,0x443a34]},
 desert:{drains:[[.07,-1],[.62,1],[.92,-1]],blocks:[[.025,-1],[.246,1]],mark:[0xe7a23e,0x504640]},
 akina:{drains:[[.109,1],[.43,-1],[.757,1]],blocks:[[.049,-1],[.88,-1]],mark:[0xe8944b,0x463735]},
 bayin:{drains:[[.199,-1],[.33,1],[.645,1]],blocks:[[.033,-1],[.163,1],[.79,-1]],mark:[0xdbbf7b,0x514941]}
};
function packed(T,buf){
 const dv=new DataView(buf);if(dv.getUint32(0,true)!==0x35394652)throw Error('bad RF95 scan');const n=dv.getUint32(4,true),i=dv.getUint32(8,true),lo=[0,1,2].map(k=>dv.getFloat32(12+k*4,true)),span=[0,1,2].map(k=>dv.getFloat32(24+k*4,true));if(n>40000||i>240000||buf.byteLength!==((36+13*n+1)&~1)+2*i)throw Error('scan size');
 const q=new Uint16Array(buf,36,3*n),uv=new Uint16Array(buf,36+6*n,2*n),normal=new Int8Array(buf,36+10*n,3*n),idx=new Uint16Array(buf,((36+13*n+1)&~1),i),pos=new Float32Array(n*3);for(let j=0;j<pos.length;j++)pos[j]=lo[j%3]+q[j]*span[j%3]/65535;
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('uv',new T.BufferAttribute(uv,2,true));g.setAttribute('normal',new T.BufferAttribute(normal,3,true));g.setIndex(new T.BufferAttribute(idx,1));g.computeBoundingSphere();return g;
}
function media(T){let bank=loadCache.get(T);if(bank)return bank;bank={};const networkMs=4100,decodeMs=18000;
 const bounded=(label,f,dispose)=>new Promise((resolve,reject)=>{let active=true;const fail=e=>{if(!active)return;active=false;clearTimeout(t);reject(e);},t=setTimeout(()=>fail(Error(label+' decode deadline')),decodeMs);f().then(value=>{if(!active){dispose?.(value);return;}active=false;clearTimeout(t);resolve(value);},fail);});
 function unpack(buf){const v=new DataView(buf),n=v.getUint32(4,true);if(v.getUint32(0,true)!==0x35395346||n<5||n>6)throw Error('invalid furniture bundle');let at=8+4*n;const out=[];for(let j=0;j<n;j++){const end=at+v.getUint32(8+4*j,true);if(end>buf.byteLength)throw Error('scan range overflow');out.push(buf.slice(at,end));at=end;}if(at!==buf.byteLength)throw Error('scan trailing bytes');return out;}
 async function image(data,color){let img;const blob=new Blob([data],{type:'image/webp'});if(typeof createImageBitmap==='function'){try{img=await createImageBitmap(blob,{colorSpaceConversion:'none',premultiplyAlpha:'none',imageOrientation:'none'});}catch{/* use HTMLImageElement on older WebKit */}}
  if(!img){const u=URL.createObjectURL(blob);try{img=await new Promise((ok,no)=>{const q=new Image();q.onload=()=>ok(q);q.onerror=no;q.src=u;});}finally{URL.revokeObjectURL(u);}}
  const t=new T.Texture(img);t.flipY=false;t.colorSpace=color?T.SRGBColorSpace:T.NoColorSpace;t.anisotropy=4;t.needsUpdate=true;return t;}
 bank.scan=id=>bank[id]??=bounded(id,async()=>{const ctrl=new AbortController();let onNetworkTimeout;const to=setTimeout(()=>{ctrl.abort();onNetworkTimeout?.();},networkMs);try{
   const data=await Promise.race([(async()=>{const r=await fetch(new URL(id+'-pbr.bin',assets),{signal:ctrl.signal});if(!r.ok)throw Error(id+' HTTP '+r.status);return await r.arrayBuffer();})(),new Promise((_,reject)=>{onNetworkTimeout=()=>reject(Error(id+' network deadline'));})]);clearTimeout(to);
   const arr=unpack(data),hi=packed(T,arr[0]),lo=packed(T,arr[1]);const [map,normalMap,arm,grain]=await Promise.all(arr.slice(2).map((x,i)=>image(x,i===0||i===3)));
   if(grain)grain.wrapS=grain.wrapT=T.RepeatWrapping;const material=new T.MeshStandardMaterial({map,normalMap,normalScale:new T.Vector2(.71,.71),roughnessMap:arm,metalnessMap:arm,roughness:1,metalness:id==='barrier'?0:.85,envMapIntensity:.55});material.name='CC0 photogrammetric '+id+' PBR';return {hi,lo,material,grain};
  }finally{clearTimeout(to);}},v=>{v.hi.dispose();v.lo.dispose();for(const t of [v.material.map,v.material.normalMap,v.material.roughnessMap,v.grain]){t?.image?.close?.();t?.dispose();}v.material.dispose();});loadCache.set(T,bank);return bank;
}
function curveSection(T,outline,height){
 const p=[],norm=[],idx=[],uv=[];let arc=0;for(let i=0;i<outline.length;i++){const a=outline[i],b=outline[(i+1)%outline.length];const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);if(len<1e-8)continue;
   const nx=dz/len,nz=-dx/len,k=p.length/3;for(const [x,y,z,u,v] of [[... [a[0],0,a[1]],arc,0],[b[0],0,b[1],arc+len,0],[b[0],height,b[1],arc+len,height],[a[0],height,a[1],arc,height]]){p.push(x,y,z);norm.push(nx,0,nz);uv.push(u*3,v*2);}idx.push(k,k+2,k+1,k,k+3,k+2);arc+=len;}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(norm,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);return g;}
function panel(T,kind){const p=[],uv=[],idx=[];let loop=[];if(kind==='circle'){for(let i=0;i<28;i++)loop.push([.476*Math.cos(i*TAU/28),.476*Math.sin(i*TAU/28)]);}else if(kind==='diamond'){loop=[[0,.472],[-.472,0],[0,-.472],[.472,0]];}else if(kind==='triangle'){loop=[[0,.46],[-.47,-.418],[-.458,-.45],[.458,-.45],[.47,-.418]];}else{const a=.5,b=.5,c=.026;loop=[[-a+c,-b],[a-c,-b],[a,-b+c],[a,b-c],[a-c,b],[-a+c,b],[-a,b-c],[-a,-b+c]];}
 let ctr=0;p.push(0,0,-.020);uv.push(.5,.5);for(const [x,y] of loop){p.push(x,y,-.020);uv.push(.5+x,.5+y);}for(let j=0;j<loop.length;j++)idx.push(ctr,1+(j+1)%loop.length,1+j);
 for(let j=0;j<loop.length;j++){const a=loop[j],b=loop[(j+1)%loop.length],k=p.length/3;for(const [v,z] of [[a,-.020],[b,-.020],[b,-.001],[a,-.001]]){p.push(...v,z);uv.push(v[0]+.5,v[1]+.5);}idx.push(k,k+1,k+2,k,k+2,k+3);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;}
const capCoord=[[-.057,-.085],[.057,-.085],[.057,-.062],[-.038,-.062],[-.038,.062],[.057,.062],[.057,.085],[-.057,.085]];
// Mesh furniture uses 220m station windows, with high-detail nuts, straps and
// near hardware culled together. Repeated fasteners are GPU instances, not objects.
function makeRoadHardware(T,group,track,ctx){
 const {sample,length:L,width:W,circuitId:id}=track,region=regions[id]??regions.ginestre,{railBaseAt,deck,signs,steelMat}=ctx;
 const artTimes={sliceMaxMs:0,slices:0};track.furniturePerf=artTimes;
 const root=new T.Group();root.name='Surveyed road furniture / collision-neutral details';group.add(root);
 const mat=(name,color,metalness,roughness)=>{const m=new T.MeshStandardMaterial({color,metalness,roughness,envMapIntensity:.55,side:T.DoubleSide});m.name=name;return m;};
 const shadedPass=id==='forest'||id==='akina';
 const zinc=mat('Oxidised rolled zinc / scan grain',shadedPass?0x818681:0xb6b9af,.59,shadedPass?.79:.62),black=mat('Road-side cast hardware / graphite',0x525b5a,.52,.73),iron=mat('I-beam oxide / bridge maintenance red',0x795447,.48,.77),cement=mat('Weathered poured grey aggregate',0x9c998b,0,.96),dark=mat('Recesses and drain throats',0x22292c,.08,.89);
 const shape={},spec={},tileData=new Map(),v0=new T.Vector3(),v1=new T.Vector3(),c0=new T.Color(),q0=new T.Quaternion(),o=new T.Object3D(),unity=new T.Vector3(1,1,1);
 const reg=(n,g,m,near=0)=>{spec[n]={g,m,near};};const cb=new T.BoxGeometry(1,1,1);
 // In a local xy panel, +z points towards traffic. Holes in the C-post and sheet-edge are real clear space.
 reg('Rolled C-section guardrail post',curveSection(T,capCoord,1),zinc,0);reg('Formed spacer blocks',new T.BoxGeometry(1,1,1),black,180);reg('Panel clip straps',cb,zinc,130);
 reg('Rail seam shoulder bolts',new T.CylinderGeometry(.021,.023,.013,6,1),zinc,105);reg('Stud washers',new T.CylinderGeometry(.029,.028,.004,9,1),black,88);
 reg('Back folded sign plates',panel(T,'flat'),zinc,175);reg('Round sign sheet backs',panel(T,'circle'),zinc,175);reg('Warning sign sheet backs',panel(T,'triangle'),zinc,175);reg('Diamond sign sheet backs',panel(T,'diamond'),zinc,175);
 reg('Sign mounting U-bars',new T.CylinderGeometry(1,1,1,8,1),zinc,145);reg('Sign mount clips',cb,black,130);reg('Sign face hardware',new T.CylinderGeometry(.012,.015,.011,7,1),zinc,88);reg('Fold edges of traffic signs',cb,zinc,165);
 reg('Open beam ends',new T.TorusGeometry(.113,.015,6,16,PI),zinc,124);reg('Cast concrete footings',new T.CylinderGeometry(1,1.12,1,8,1),cement,140);
 reg('Headwall concrete',cb,cement,192);reg('Culvert dark throat',new T.CircleGeometry(1,24),dark,165);reg('Cast-in-place pipe walls',new T.TorusGeometry(1,.13,6,24),cement,180);
 reg('Galvanized rippled drainage pipe',new T.TorusGeometry(1,.045,5,20),zinc,110);reg('Drain headwall grate bars',new T.CylinderGeometry(1,1,1,8,1),black,110);
 reg('Headwall stenciled cap slab',cb,cement,150);
 reg('Maintenance stripe ivory',cb,mat('Aged safety paint',region.mark[0],.06,.76),180);reg('Maintenance stripe dark',cb,mat('Safety paint worn shadow',region.mark[1],.08,.71),180);
 const local=(p,d,h,z=0)=>[p.x+Math.cos(p.yaw)*d+Math.sin(p.yaw)*z,p.y+h,p.z-Math.sin(p.yaw)*d+Math.cos(p.yaw)*z];
 let flex=null;
 function add(key,s,pos,sc=unity,yaw=0,rx=0,rz=0,shade=1,quat){const ti=Math.floor(((s%L)+L)%L/218);let row=tileData.get(ti);if(!row)tileData.set(ti,row=new Map());if(!row.has(key))row.set(key,{matrices:[],shades:[],nearMin:[Infinity,Infinity,Infinity],nearMax:[-Infinity,-Infinity,-Infinity],pad:0});o.position.fromArray(pos);if(quat)o.quaternion.copy(quat);else o.rotation.set(rx,yaw,rz,'YXZ');Array.isArray(sc)?o.scale.fromArray(sc):o.scale.copy(sc);o.updateMatrix();const arr=row.get(key);
 if(flex)(arr.hinges??=[]).push([flex,arr.shades.length]);
 for(let j=0;j<16;j++)arr.matrices.push(o.matrix.elements[j]);arr.shades.push(shade);for(let j=0;j<3;j++){arr.nearMin[j]=Math.min(arr.nearMin[j],pos[j]);arr.nearMax[j]=Math.max(arr.nearMax[j],pos[j]);}if(!spec[key].g.boundingSphere)spec[key].g.computeBoundingSphere();arr.pad=Math.max(arr.pad,(spec[key].g.boundingSphere.radius+spec[key].g.boundingSphere.center.length())*Math.max(o.scale.x,o.scale.y,o.scale.z));}
 function member(key,s,a,b,w,dep=w,shade=1){v0.fromArray(a);v1.fromArray(b).sub(v0);const n=v1.length();if(n<.0001)return;v0.addScaledVector(v1,.5);q0.setFromUnitVectors(T.Object3D.DEFAULT_UP,v1.multiplyScalar(1/n));add(key,s,v0.toArray(),[w,n,dep],0,0,0,shade,q0);}
 const edge=(s,d)=>{const p=sample(s),pos=local(p,d,0),a=Math.abs(d),outer=8.15+2.28,other=local(p,Math.sign(d)*outer,0),ground=track.groundY;if(typeof ground!=='function')return p.y-.45;return a<=8.15?track.surfaceY(s,d):a>=outer?ground(pos[0],pos[2]):(1-(a-8.15)/(outer-8.15))*(track.surfaceY(s,d))+((a-8.15)/(outer-8.15))*(ground(other[0],other[2])-.045);};
 const verge=group.children.filter(m=>m.userData.vergeSector);
 const footingRay=new T.Raycaster(),down=new T.Vector3(0,-1,0);
 footingRay.far=24;
 function signBed(x,z,reference){
  footingRay.set(v0.set(x,reference+8,z),down);
  let ground=-Infinity;
  for(const m of verge){
   const {min,max}=m.geometry.boundingBox;
   if(x<min.x||x>max.x||z<min.z||z>max.z)continue;
   const hit=footingRay.intersectObject(m,false)[0];
   if(hit)ground=Math.max(ground,hit.point.y);
  }
  return Number.isFinite(ground)?ground:reference;
 }
 function* fixtures(){
 for(const side of [-1,1])for(const [a,b] of track.railRanges[side]){const s0=a*L,s1=b*L;
  for(let s=s0+2.1;s<s1-1.3;s+=4.2){yield;const p=sample(s),h=deck(W)-.16,base=railBaseAt(s0,s1,s),pos=local(p,side*(base+.10),h-.12),tone=.87+.1*(.5+.5*Math.sin(s*.1723));add('Rolled C-section guardrail post',s,pos,[1,.91,1],p.yaw+(side===1?PI:0),0,0,tone);add('Formed spacer blocks',s,local(p,side*(base+.008),.327),[.139,.19,.156],p.yaw,0,0,.82+.13*tone);}
  for(let s=s0+5.8;s<s1-3.5;s+=8.4){yield;const base=railBaseAt(s0,s1,s),p=sample(s);const fade=clamp(Math.min(s-s0,s1-s)/4.6,0,1),top=-.19-.36*(1-fade*fade*(3-2*fade));
   // Overlap plate/washers BUT the real steel profile silhouette is unchanged.
   for(const [dx,h] of [[.109,.470],[.123,.669]])for(const z of [-.061,.061]){const y=top+h,dir=side*HALF;add('Rail seam shoulder bolts',s,local(p,side*(base-dx-.012),y,z),unity,p.yaw,0,dir);add('Stud washers',s,local(p,side*(base-dx-.004),y,z),unity,p.yaw,0,dir);}
   add('Panel clip straps',s,local(p,side*(base+.002),top+.575),[.012,.36,.057],p.yaw);}
  for(const s of [s0+.16,s1-.16]){const p=sample(s),bb=railBaseAt(s0,s1,s);add('Open beam ends',s,local(p,side*(bb-.065),-.002),[.57,1.15,.65],p.yaw+HALF,0,HALF);}
 }
 for(const e of signs){yield;flex=e.hinge;const {s,d,kind,w,h,cy,ang}=e,p=sample(s),yaw=p.yaw+PI+ang,ctr=local(p,d,cy),face=(x,y,z)=>[ctr[0]+Math.cos(yaw)*x+Math.sin(yaw)*z,ctr[1]+y,ctr[2]-Math.sin(yaw)*x+Math.cos(yaw)*z],round=kind==='30'||kind==='60',tri=kind==='danger',dbl=w>.95&&kind!=='left'&&kind!=='right';
  add(round?'Round sign sheet backs':tri?(warningShape(id)==='diamond'?'Diamond sign sheet backs':'Warning sign sheet backs'):'Back folded sign plates',s,ctr,[w,h,1],yaw,0,0,.90+.09*Math.sin(s*.12));
  for(const yy of [-.263,.24]){const frac=tri&&yy>0?.36:round?.71:.89;add('Fold edges of traffic signs',s,face(0,h*yy,-.035),[w*frac,.033,.042],yaw);for(const xx of dbl?[-w*.325,w*.325]:[0]){add('Sign mount clips',s,face(xx,h*yy,-.085),[.108,.052,.106],yaw);}}
  let shaft=0;
  for(const xx of dbl?[-w*.325,w*.325]:[0]){
   const pt=face(xx,0,-.07),road=track.surfaceY(s,d),bed=signBed(pt[0],pt[2],road);
   // The cast footing is fixed. Its steel socket moves with the existing
   // hinged post, spanning the grade change below the road-aligned panel.
   const top=bed+.053,bottom=Math.min(bed-.18,road-.235);
   flex.footing(shaft++,bed);
   add('Cast concrete footings',s,[pt[0],(top+bottom)*.5,pt[2]],[.135,top-bottom,.135],yaw);
   const shaftEnd=p.y-.21+.035,socketStart=top-.028;
   if(shaftEnd>socketStart+.012)add('Sign mounting U-bars',s,[pt[0],(shaftEnd+socketStart)*.5,pt[2]],[.051,shaftEnd-socketStart,.051],yaw);
   for(const sign of [-1,1])add('Sign face hardware',s,face(xx,sign*h*.224,.004),unity,yaw,HALF,0,.8);
  }
 }
 flex=null;
 }
 function* flush(){for(const [ti,row] of tileData){yield;const st=(ti+.5)*218,center=sample(Math.min(st,L-.1));const tiers=new Map();
  for(const [k,arr] of row){yield;const {g,m,near}=spec[k],bucket=near?Math.ceil(near/65)*65:0;const num=arr.shades.length,obj=new T.InstancedMesh(g,m,num);obj.name=k;obj.receiveShadow=true;obj.castShadow=false;
   obj.instanceMatrix.array.set(arr.matrices);for(const [part,index] of arr.hinges??[])part.mount(obj,index,k==='Cast concrete footings');const colors=new Float32Array(num*3);for(let j=0;j<num;j++)colors[3*j]=colors[3*j+1]=colors[3*j+2]=arr.shades[j];obj.instanceColor=new T.InstancedBufferAttribute(colors,3);
   const ca=new T.Vector3().fromArray(arr.nearMin),cbn=new T.Vector3().fromArray(arr.nearMax);obj.boundingSphere=new T.Sphere(ca.clone().add(cbn).multiplyScalar(.5),ca.distanceTo(cbn)*.5+arr.pad);if(!bucket){root.add(obj);continue;}if(!tiers.has(bucket))tiers.set(bucket,new T.Group());tiers.get(bucket).add(obj);}
  for(const [view,detail] of tiers){const lod=new T.LOD();lod.name='Spatial roadside fasteners / '+ti;lod.position.set(center.x,center.y,center.z);detail.position.copy(lod.position).multiplyScalar(-1);lod.addLevel(detail,0);lod.addLevel(new T.Group(),view+115,.075);root.add(lod);}
 }tileData.clear();}
 track.furnitureLandmarks={drains:[],barriers:[],manholes:[],bridge:null};const assetsReady=[];
 function buildWater(){for(const [f,side] of region.drains){const s=f*L,p=sample(s),d=side*(W+3.23),at=(x,y,z)=>local(p,d+z,y,-x),base=edge(s,d)-p.y+.21;track.furnitureLandmarks.drains.push({s,d,y:p.y+base});
  // A U-shaped drain entrance; NO opaque rectangle is placed in front of the pipe.
  const yaw=p.yaw+PI,wallYaw=p.yaw+HALF;for(const k of [-1,1]){add('Headwall concrete',s,at(.25,base+.06,k*.68),[.34,.97,.34],wallYaw);add('Headwall concrete',s,at(.50,base+.04,k*.94),[.62,.63,.18],wallYaw+k*.39);}
  add('Headwall stenciled cap slab',s,at(.24,base+.49,0),[.49,.14,1.69],wallYaw);
  const cy=base+.007;add('Culvert dark throat',s,at(.390,cy,0),[.54,.47,1],yaw);for(let j=0;j<4;j++){add('Galvanized rippled drainage pipe',s,at(.407+j*.029,cy,0),[.51-j*.008,.448-j*.007,.88],yaw,0,0,.69+j*.06);}
  add('Cast-in-place pipe walls',s,at(.49,cy,0),[.53,.46,.62],yaw);
  for(let k=-2;k<=2;k++){const z=k*.14,h=.35*Math.sqrt(1-(z/.48)**2);member('Drain headwall grate bars',s,at(.505,cy-h,z),at(.505,cy+h,z),.012);}
 }}
 function scans(){if(!live())return;let contactRoad=null;const rays=new T.Raycaster(),down=new T.Vector3(0,-1,0);rays.far=1.0;const bank=media(T),loadScan=(kind,list)=>{
  if(!list.length)return Promise.resolve(null);return bank.scan(kind).then(({hi,lo,material,grain})=>{if(grain){zinc.map=grain;zinc.needsUpdate=true;steelMat.map=grain;steelMat.needsUpdate=true;}for(const item of list){const s=item[0],d=item[1],p=sample(s),at=local(p,d,0),ground=(kind==='barrier'?edge(s,d):track.surfaceY(s,d));const lod=new T.LOD();lod.name='CC0 / '+kind+' at '+s.toFixed(1);
   // Stock scan is long along local x. Barrel feet sit on the slope, drainage lid
   // follows grade and crown; the cast bed nests about 1.5mm proud (no sill).
   const delta=.30,p1=sample(s+delta),p0=sample(s-delta),slope=(y,z)=>kind==='barrier'?edge(y,z):track.surfaceY(y,z),pa=local(p1,d,0),pb=local(p0,d,0),long=(slope(s+delta,d)-slope(s-delta,d))/Math.max(.08,Math.hypot(pa[0]-pb[0],pa[2]-pb[2])),cross=(slope(s,d+delta)-slope(s,d-delta))/(2*delta);
   const U=new T.Vector3(-Math.cos(p.yaw)*cross-Math.sin(p.yaw)*long,1,Math.sin(p.yaw)*cross-Math.cos(p.yaw)*long).normalize(),X=new T.Vector3(Math.sin(p.yaw),0,Math.cos(p.yaw));X.addScaledVector(U,-X.dot(U)).normalize();if(item[2])X.applyAxisAngle(U,item[2]);const Z=X.clone().cross(U);lod.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(X,U,Z));
   lod.position.set(at[0],ground,at[2]);if(kind==='manhole'){
    // The carriageway is tessellated: on the inside of a tight curve its rendered
    // plane may differ from the analytic crown by millimetres. Three tyre-scale
    // downward rays against the actual surface keep the frame flush, never a decal.
    if(!contactRoad)contactRoad=group.children.find(o=>o.isMesh&&o.userData.drivingSurface==='asphalt');
    const radial=(ss,dd)=>{const pp=sample(ss),q=local(pp,dd,0);if(contactRoad){rays.set(new T.Vector3(q[0],track.surfaceY(ss,dd)+.55,q[2]),down);const hit=rays.intersectObject(contactRoad,false)[0];if(hit)return hit.point;}return new T.Vector3(q[0],track.surfaceY(ss,dd),q[2]);};
    const mid=radial(s,d),vlong=radial(s+.25,d).sub(mid),vcross=radial(s,d+.25).sub(mid),up=vlong.clone().cross(vcross).normalize();if(up.y<0)up.negate();
    const xx=vlong.normalize().applyAxisAngle(up,item[2]||0),zz=xx.clone().cross(up);lod.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(xx,up,zz));// The scanned lid's cast bed is 23.5mm above the asset origin, its
    // proud letters 38.9mm. Compress the inset only, retaining 5mm physical relief:
    // a flush top plane at 38mm would reveal only the lettering through asphalt.
    lod.scale.y=.34;lod.position.copy(mid).addScaledVector(up,-.0065);
   }const m=new T.Mesh(hi,material),ml=new T.Mesh(lo,material);m.receiveShadow=ml.receiveShadow=true;m.castShadow=ml.castShadow=kind==='barrier';lod.addLevel(m,0);lod.addLevel(ml,kind==='barrier'?36:16,.1);lod.addLevel(new T.Group(),kind==='barrier'?220:64,.06);root.add(lod);
   track.furnitureLandmarks[kind==='barrier'?'barriers':'manholes'].push({s,d,y:lod.position.y,mesh:lod});}return true;});};
  const barriers=[];for(const [frac,side] of region.blocks){const num=id==='city'?4:2;for(let j=0;j<num;j++){const s=frac*L+j*2.12; if(!track.hasRail(s,side))continue;barriers.push([s,side*(9.05+.052*Math.sin(s*.08)),.025*Math.sin(s*.1)]);}}
  assetsReady.push(loadScan('barrier',barriers),loadScan('manhole',serviceCovers(track)));
 }
 function* build(){yield* fixtures();buildWater();yield* flush();}
 track.furnitureRoot=root;
 function finish(){const interim=group.getObjectByName('Interim beam-post silhouettes');if(interim){group.remove(interim);interim.material.dispose();interim.dispose?.();}scans();return Promise.allSettled(assetsReady).then(v=>{track.furnitureErrors=v.filter(a=>a.status==='rejected').map(a=>String(a.reason));return true;});}
 const it=build();
 if(!live()){for(const _ of it){}return finish();}
 // Yield at station and batch boundaries. A tile holds ~200m of hardware; no
 // recreation on restart or per frame. requestIdleCallback never gates control.
 return new Promise(resolve=>{const slice=()=>{if(!group.parent){resolve(false);return;}const start=performance.now();let done=false;do{done=it.next().done;}while(!done&&performance.now()-start<3.1);artTimes.sliceMaxMs=Math.max(artTimes.sliceMaxMs,performance.now()-start);artTimes.slices++;if(done){resolve(finish());return;}if(typeof requestIdleCallback==='function'){let done=false;const next=()=>{if(done)return;done=true;clearTimeout(backup);slice();},backup=setTimeout(next,28);requestIdleCallback(next,{timeout:25});}else setTimeout(slice,0);};slice();});
}

export function installRoadHardware(T,group,track,ctx){
 const build=()=>makeRoadHardware(T,group,track,ctx);
 // Instant, cheap silhouettes remain on screen until optional formed hardware is
 // ready. Neither this idle task nor any PBR request gates initial driving.
 if(live())track.furnitureReady=new Promise((resolve,reject)=>{let begun=false;const run=()=>{if(begun)return;begun=true;clearTimeout(fallback);try{resolve(build());}catch(e){reject(e);}},fallback=setTimeout(run,500);requestAnimationFrame(()=>requestAnimationFrame(()=>{if(typeof requestIdleCallback==='function')requestIdleCallback(run,{timeout:275});else setTimeout(run,0);}));});
 else track.furnitureReady=build();
}
