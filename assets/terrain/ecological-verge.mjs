// Geometry near the verge is rooted to the actual rendered triangles. All data is
// deterministic, fixed in world space and generated only near the current camera.
// No collider, remote service, resource import, clone for each plant or full-track prepass.
import {coastalTexture,canLoadCoastal} from './coastal-scans.mjs';
function plantGeometry(T,kind){
 const p=[],uv=[],vc=[],ix=[];
 function card(x,y,z,yaw,w,h,bend,rect,shade=1,heave=.10){
  const a=p.length/3,c=Math.cos(yaw),s=Math.sin(yaw),[u0,v0,u1,v1]=rect;
  for(const [q,width,k]of [[0,.48,.48],[.48,.58,.89],[1,.42,1.03]])for(const d of [-1,1]){const lean=bend*q*q,dx=c*w*width*d+s*lean,dz=-s*w*width*d+c*lean;p.push(x+dx,y+h*q+heave*q*d,z+dz);uv.push(d<0?u0:u1,v0+q*(v1-v0));vc.push(shade*k*.95,shade*k,shade*k*.84);}ix.push(a,a+2,a+1,a+1,a+2,a+3,a+2,a+4,a+3,a+3,a+4,a+5);
 }
 const gPatch=[[155/768,1-696/768,385/768,1-565/768],[448/768,1-673/768,641/768,1-570/768]];
 const leaves=[[.255,.035,.495,.965],[.505,.035,.745,.965],[.755,.035,.995,.965],[.005,.035,.245,.965]];
 if(kind==='sod'){for(let i=0;i<3;i++){const a=2.399*i;card(.23*Math.sin(a),-.045,.23*Math.cos(a),a,1.38,.62+.11*(i%2),.18,gPatch[i%2],.9+.04*i,.033);}}
 else {
  // Do not use opaque spheres for bushes. Four real broadleaf twig cutouts
  // are laid along low, wind-bent branches, backed by three upright leaf fans.
  for(let i=0;i<7;i++){const a=2.399*i+(i>3?.13:0),r=i<4?.39:.14,k=i%4;card(r*Math.cos(a),-.065,r*Math.sin(a),a+.56,1.0+(i%3)*.19,.69+(i%3)*.18,.32+.14*(i%2),leaves[k],.78+.035*i,.056);}
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('color',new T.Float32BufferAttribute(vc,3));g.setIndex(ix);g.computeVertexNormals();g.computeBoundingSphere();return g;
}
export function installEcology(T,group,{id,packedSource}){
 if(!['bayin','akina'].includes(id))return null;const bay=id==='bayin',grassGeometry=plantGeometry(T,'sod'),leafGeometry=plantGeometry(T,'lowShrub');
 const grass=new T.MeshLambertMaterial({color:0xffffff,side:T.DoubleSide,vertexColors:true,alphaTest:.33,alphaToCoverage:true}),leaves=new T.MeshLambertMaterial({color:0xffffff,side:T.DoubleSide,vertexColors:true,alphaTest:.31,alphaToCoverage:true});
 grass.name=id+' / scanned wild tussocks';leaves.name=id+' / scanned low deciduous sprays';
 function stopDist(m,begin,end){m.customProgramCacheKey=()=>id+' / ecology '+end;m.onBeforeCompile=sh=>{sh.vertexShader=sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvec3 ecoBase=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;float ecoFade=1.-smoothstep('+begin.toFixed(1)+','+end.toFixed(1)+',length(ecoBase.xz-cameraPosition.xz));transformed*=ecoFade;').replace('#include <project_vertex>','#include <project_vertex>\nif(ecoFade<.0001)gl_Position=vec4(2.,2.,2.,1.);');};}
 stopDist(grass,24,30);stopDist(leaves,90,120);
 // The cutout atlas contains real, low-key forest leaf values. Multiplying a dark
 // shrub tint by those baked shadows generated near-black silhouettes in sunlit
 // pasture. Compress only diffuse-photo range; keep every photographed alpha hole.
 if(bay){for(const [m,k]of[[leaves,.31],[grass,.17]]){const prior=m.onBeforeCompile.bind(m);m.onBeforeCompile=sh=>{prior(sh);sh.fragmentShader=sh.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
 #ifdef USE_MAP
 vec3 ec=diffuseColor.rgb;float eL=dot(ec,vec3(.213,.715,.072));vec3 eHue=clamp(ec/max(.015,eL),vec3(.65),vec3(1.45));diffuseColor.rgb=(.15+.76*sqrt(max(0.,eL)))*mix(vec3(1.),eHue,.51);
 #endif`);};m.emissive.setHex(m===leaves?0x41472c:0x3d492d);m.emissiveIntensity=k;}}
 
 // TWO small dynamic batches, even though growth is continuous around the route.
 // Ecology was grown offline against the actual terrain. The race never samples terrain
 // for plants; grid data are stable across frames, cameras and lap changes.
 const make=(g,m,n,tag)=>{const ob=new T.InstancedMesh(g,m,n);ob.name=id+' / mesic verge / '+tag;ob.count=0;ob.frustumCulled=false;ob.castShadow=false;ob.receiveShadow=true;ob.instanceMatrix.setUsage(T.DynamicDrawUsage);ob.instanceColor=new T.InstancedBufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage);ob.visible=false;group.add(ob);return ob;};
 const cl=make(grassGeometry,grass,3400,'tussocks'),bs=make(leafGeometry,leaves,1000,'shrubs');
 const stencil=15,tiles=new Map(),tint=new T.Color();let matReady=false,plantReady=false,lastX=Infinity,lastZ=Infinity;
 const turfTint=bay?[0x83a986,0xa9ac75,0x87a578,0x77a088,0xb8b78c,0xaca279]:[0x849981,0x889a82,0x90a58b,0x799074];
 const bushTint=bay?[0x7f9e75,0x779e86,0xa6a47a,0x929e72,0x779b83]:[0x78896c,0x889374,0x929b75,0x889b7f,0x70816a];
 if(!bay){
  // Dim cool bounce keeps both sides of a shrub readable at night.
  leaves.emissive.setHex(0x283b30);leaves.emissiveIntensity=.22;
  grass.emissive.setHex(0x253228);grass.emissiveIntensity=.15;
 }

 // Each 9-byte specimen contains sub-cell horizontal coordinates, 9-mm-quantized
 // terrain height, anisotropic width/height, heading and a photography-palette index.
 // Expand the small active route file once during optional asset warmup. Inner loops
 // in-race are only metre-window selection + 2 bulk typed-array copies per sector.
 function decode(buf){const dv=new DataView(buf),bytes=new Uint8Array(buf);if(dv.getUint32(0,false)!==0x45434f31)throw Error('Invalid ecology index');const count=dv.getUint32(4,true);if(count>8000)throw Error('Invalid ecology grid');let o=8;
 const colors=[turfTint,bushTint].map(arr=>arr.map(v=>{tint.setHex(v);return [tint.r,tint.g,tint.b];})),sn=new Float32Array(256),co=new Float32Array(256);for(let j=0;j<256;j++){sn[j]=Math.sin(j/255*6.28318531);co[j]=Math.cos(j/255*6.28318531);}
 for(let k=0;k<count;k++){const x=dv.getInt16(o,true),z=dv.getInt16(o+2,true),ng=dv.getUint16(o+4,true),ns=dv.getUint16(o+6,true);o+=8;const tile=[];for(let ti=0;ti<2;ti++){const n=ti?ns:ng,ms=new Float32Array(n*16),cs=new Float32Array(n*3),pa=colors[ti];for(let j=0;j<n;j++,o+=9){const m=j*16,c=j*3,w=bytes[o+4]/64,h=bytes[o+5]/64,l=bytes[o+6]/64,si=sn[bytes[o+7]],cr=co[bytes[o+7]],col=pa[bytes[o+8]];ms[m]=w*cr;ms[m+2]=-w*si;ms[m+5]=h;ms[m+8]=l*si;ms[m+10]=l*cr;ms[m+12]=(x+bytes[o]/255)*stencil;ms[m+13]=dv.getInt16(o+2,true)/110;ms[m+14]=(z+bytes[o+1]/255)*stencil;ms[m+15]=1;cs[c]=col[0];cs[c+1]=col[1];cs[c+2]=col[2];}tile.push({n,ms,cs});}tiles.set(x+z*65536,tile);}if(o!==bytes.length)throw Error('Unexpected ecology data length');plantReady=true;lastX=Infinity;
 }
 function write(ob,t,at){const n=Math.min(t.n,ob.instanceMatrix.count-at);if(n<=0)return at;const ms=ob.instanceMatrix.array,cs=ob.instanceColor.array;if(n===t.n){ms.set(t.ms,at*16);cs.set(t.cs,at*3);}else{ms.set(t.ms.subarray(0,n*16),at*16);cs.set(t.cs.subarray(0,n*3),at*3);}return at+n;}
 function update(_time,cam){if(!plantReady||!cam?.position)return;const p=cam.position;if((p.x-lastX)**2+(p.z-lastZ)**2<25)return;lastX=p.x;lastZ=p.z;let ng=0,ns=0;const cx=Math.floor(p.x/stencil),cz=Math.floor(p.z/stencil);
  for(let a=cx-8;a<=cx+8;a++)for(let b=cz-8;b<=cz+8;b++){const dx=(a+.5)*stencil-p.x,dz=(b+.5)*stencil-p.z,rr=dx*dx+dz*dz;if(rr>128*128)continue;const t=tiles.get(a+b*65536);if(!t)continue;if(rr<42*42)ng=write(cl,t[0],ng);ns=write(bs,t[1],ns);}
  for(const [ob,n]of[[cl,ng],[bs,ns]]){ob.count=n;ob.visible=matReady&&!!n;ob.instanceMatrix.clearUpdateRanges();ob.instanceMatrix.addUpdateRange(0,n*16);ob.instanceMatrix.needsUpdate=true;ob.instanceColor.clearUpdateRanges();ob.instanceColor.addUpdateRange(0,n*3);ob.instanceColor.needsUpdate=true;}}
 let packed=Promise.resolve();if(packedSource){decode(packedSource);}else if(canLoadCoastal())packed=(async()=>{const url=new URL('./regions/'+id+'-ecology.bin.gz',import.meta.url),r=await fetch(url,{signal:AbortSignal.timeout(18000)});if(!r.ok)throw Error('Ecology HTTP '+r.status);if(typeof DecompressionStream!=='function')throw Error('Gzip unavailable');let buf=await r.arrayBuffer();const u=new Uint8Array(buf);if(u[0]===31&&u[1]===139)buf=await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();decode(buf);})().catch(e=>console.warn('Optional roadside survey unavailable',e));
 const tex=canLoadCoastal()?Promise.all([coastalTexture(T,'verge-grass.webp'),coastalTexture(T,'regions/akina-broadleaf.webp')]).then(([a,b])=>{grass.map=a;leaves.map=b;grass.needsUpdate=leaves.needsUpdate=true;matReady=true;cl.visible=!!cl.count;bs.visible=!!bs.count;}).catch(e=>console.warn('Optional ecological cover unavailable',e)):Promise.resolve();
 return {ready:Promise.allSettled([packed,tex]),update,rendered:[cl,bs],testView:(cam)=>{lastX=Infinity;update(0,cam);return[cl.count,bs.count];}};
}
