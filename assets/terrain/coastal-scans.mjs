// Coastline GT native, local web derivatives of Poly Haven CC0 assets. See SOURCES.md.
// Geometry is kept in metrically scaled, indexed, quantized buffers, not vendor GLTF
// dependencies. The browser only fetches our small derivatives; offline JS QA may
// inspect the entire track without installing a texture/DOM shim.
import {standTransitions} from '../../src/world/stand-transition.mjs';
const here=(name)=>new URL(name,import.meta.url);
const canLoad=()=>typeof Image==='function'&&typeof globalThis.document?.createElementNS==='function'&&/^(https?:|blob:)$/.test(globalThis.location?.protocol||'');
export function decodeCoastalGeometry(T,buf){
  const d=new DataView(buf),n=d.getUint32(4,true),ni=d.getUint32(8,true);
  if(d.getUint32(0,false)!==0x434c4447 || !n || n>=65536 || ni%3 || 12+n*14+ni*2!==buf.byteLength)throw Error('Invalid local coastal geometry');
  const pos=new Float32Array(n*3),nor=new Int8Array(n*3),uv=new Uint16Array(n*2);
  for(let i=0,k=12;i<n;i++,k+=14){for(let j=0;j<3;j++){pos[i*3+j]=d.getInt16(k+2*j,true)/3000;nor[i*3+j]=d.getInt8(k+6+j);}uv[2*i]=d.getUint16(k+10,true);uv[2*i+1]=d.getUint16(k+12,true);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(nor,3,true));g.setAttribute('uv',new T.BufferAttribute(uv,2,true));g.setIndex(new T.BufferAttribute(new Uint16Array(buf,12+n*14,ni),1));g.computeBoundingBox();g.computeBoundingSphere();return g;
}
// Independent terrain modules often want the same bark, gravel or leaves.
// Keep each UV transform and colour space private, while sharing the immutable
// source. Three shares GPU storage only when both source and sampler match.
// A failed request is retryable. The cache does not own the last live view.
const photos=new WeakMap();
async function sharedPhoto(T,url,read){
 let pack=photos.get(T);
 if(!pack){pack=new Map();photos.set(T,pack);}
 let entry=pack.get(url);
 if(!entry){
  entry={ready:read(),users:0};
  pack.set(url,entry);
 }
 entry.users++;
 let source;
 try{source=await entry.ready;}
 catch(error){if(pack.get(url)===entry)pack.delete(url);throw error;}
 // Small offline test adapters have no GPU Source class.
 if(!source.source||!source.clone){
  if(pack.get(url)===entry)pack.delete(url);
  return source;
 }
 const view=source.clone();
 function release(){
  view.removeEventListener('dispose',release);
  if(!--entry.users&&pack.get(url)===entry)pack.delete(url);
 }
 view.addEventListener('dispose',release);
 return view;
}

export async function coastalTexture(T,file,color=true,repeat=false){
  if(canLoad()&&(file==='alpine-headwall.webp'||file==='ginestre-upland-crowns.webp')){
   // Regional art runs after the game constructs the active WebGL renderer.
   // Read its actual extension rather than creating a separate probe context.
   const gl=document.getElementById('world')?.getContext('webgl2');
   if(gl?.getExtension('WEBGL_compressed_texture_astc')){
    try{
     const {loadTerrainKtx}=await import('./compressed/native.mjs');
     const native=await loadTerrainKtx(T,file,color,repeat,gl);
     if(native)return native;
    }catch{
     // Unsupported, absent or invalid derivatives use the existing WebP.
    }
   }
  }
  const url=here(file).href;
  const tex=await sharedPhoto(T,url,()=>new Promise((resolve,reject)=>{
   let closed=false;
   const timer=setTimeout(()=>{closed=true;reject(Error('Texture deadline: '+file));},18000);
   const fail=error=>{if(closed)return;closed=true;clearTimeout(timer);reject(error);};
   try{
    new T.TextureLoader().load(url,t=>{
     if(closed){t.dispose();return;}
     closed=true;clearTimeout(timer);resolve(t);
    },undefined,fail);
   }catch(error){fail(error);}
  }));
  tex.name=file;tex.colorSpace=color?T.SRGBColorSpace:T.NoColorSpace;
  if(repeat)tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.anisotropy=4;
  return tex;
}
const loadGeometry=async(T,f)=>{const r=await fetch(here(f+'.geo'),{signal:AbortSignal.timeout(18000)});if(!r.ok)throw Error(f+': '+r.status);return decodeCoastalGeometry(T,await r.arrayBuffer());};
export function canLoadCoastal(){return canLoad();}

// Decode large, repeat-wrapped terrain scans independently of the first
// draw. WebGL ignores UNPACK_FLIP_Y_WEBGL for an ImageBitmap, so flip here.
// Survey rasters with top-left addressing and sprites still use coastalTexture.
export async function terrainTile(T,file,color=true){
 if(typeof createImageBitmap!=='function'||!canLoad())return coastalTexture(T,file,color,true);
 let bitmap;
 try{
  const response=await fetch(here(file),{signal:AbortSignal.timeout(18000)});
  if(!response.ok)throw Error('Terrain tile HTTP '+response.status);
  bitmap=await createImageBitmap(await response.blob(),{
   imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'
  });
 }catch{
  // Keep the HTML image path for decoders without option or format support.
  return coastalTexture(T,file,color,true);
 }
 const texture=new T.Texture(bitmap);
 texture.name=file;
 texture.colorSpace=color?T.SRGBColorSpace:T.NoColorSpace;
 texture.wrapS=texture.wrapT=T.RepeatWrapping;
 texture.anisotropy=4;
 texture.needsUpdate=true;
 function release(){
  texture.removeEventListener('dispose',release);
  bitmap.close();
 }
 texture.addEventListener('dispose',release);
 return texture;
}
export function applyScannedGround(T,mat,status){
 if(!canLoad())return Promise.resolve(false);
 return Promise.all([coastalTexture(T,'path-color.webp',true,true),coastalTexture(T,'shore-color.webp',true,true),coastalTexture(T,'path-surface.webp',false,true),coastalTexture(T,'shore-surface.webp',false,true)]).then(([path,shore,pathNR,shoreNR])=>{
  // All four maps are local, repeatable native textures. No sampler arrays or per-pixel
  // noise stacks. Relief and roughness share texture fetches; distant normals fade out.
  mat.userData.shoreTile=shore;mat.userData.shoreSurface=shoreNR;mat.userData.vergeScan={map:path,scale:.24,neutral:.22};mat.customProgramCacheKey=()=> 'coast-ph-ground-triplanar-v2';mat.onBeforeCompile=s=>{
   Object.assign(s.uniforms,{pathColor:{value:path},shoreColor:{value:shore},pathSurface:{value:pathNR},shoreSurface:{value:shoreNR}});
   s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>\nattribute vec2 coastalHabitat; varying vec2 coastHabitat; varying vec3 landPos,landNormal;`)
     .replace('#include <begin_vertex>',`#include <begin_vertex>\nlandPos=position; landNormal=normal; coastHabitat=coastalHabitat;`);
   s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>\nvarying vec2 coastHabitat; varying vec3 landPos,landNormal;
   uniform sampler2D pathColor,shoreColor,pathSurface,shoreSurface;
   float coastHash(vec2 p){return fract(sin(dot(p,vec2(112.73,89.11)))*43758.5453);}
   float coastNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(coastHash(i),coastHash(i+vec2(1,0)),f.x),mix(coastHash(i+vec2(0,1)),coastHash(i+vec2(1.)),f.x),f.y);}
   mat3 landTangentFrame(vec3 norm,vec3 viewP,vec2 coords){vec3 q1=dFdx(viewP),q2=dFdy(viewP);vec2 st1=dFdx(coords),st2=dFdy(coords);vec3 qw2=cross(q2,norm),qw1=cross(norm,q1);vec3 t=qw2*st1.x+qw1*st2.x,b=qw2*st1.y+qw1*st2.y;float f=inversesqrt(max(1e-10,max(dot(t,t),dot(b,b))));return mat3(t*f,b*f,norm);}
   vec3 triRock(sampler2D tex,vec3 p,vec3 w){return texture2D(tex,p.zy).rgb*w.x+texture2D(tex,p.xz).rgb*w.y+texture2D(tex,p.xy).rgb*w.z;}`)
    .replace('#include <map_fragment>',`// Three-axis rock mapping, local slope and broad mineral/vegetation patches.
    vec3 nLand=normalize(landNormal),triWeights=pow(abs(nLand),vec3(4.));triWeights/=max(.001,dot(triWeights,vec3(1.)));
    float macro=.69*coastNoise(landPos.xz*.012)+.31*coastNoise(landPos.xz*.035+vec2(5.2,13.7));
    float slopeRock=1.-smoothstep(.75,.845,abs(nLand.y));
    float cliffs=max(smoothstep(.13,.9,coastHabitat.x),slopeRock);float m=coastHabitat.y-.5;
    vec2 pUV=vec2(landPos.x*.237+landPos.z*.033,landPos.z*.236-landPos.x*.033)+vec2(2.1+m*1.8,m*1.45);
    vec3 rockP=landPos*.132+vec3(m*.25,macro*.35,m*.17);
    vec3 pCol=texture2D(pathColor,pUV).rgb,sCol=triRock(shoreColor,rockP,triWeights);
    vec3 alb=mix(pCol,sCol,cliffs);
    diffuseColor.rgb*=mix(vec3(.80),alb*1.36,.9)*mix(.83,1.12,macro);`)
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>\nvec3 pathNR=texture2D(pathSurface,pUV).rgb,rockNR=triRock(shoreSurface,rockP,triWeights); float grazingFade=1.-smoothstep(32.,145.,length(vViewPosition));roughnessFactor=mix(roughnessFactor,mix(.82,1.,mix(pathNR.b,rockNR.b,cliffs)),.80);`)
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>\nvec2 pn=(pathNR.rg*2.-1.)*.40*grazingFade;vec3 soilN=landTangentFrame(normal,-vViewPosition,pUV)*vec3(pn,sqrt(max(.1,1.-dot(pn,pn))));
      vec2 nx=(texture2D(shoreSurface,rockP.zy).rg*2.-1.)*.68*grazingFade,nz=(texture2D(shoreSurface,rockP.xy).rg*2.-1.)*.68*grazingFade,ny=(texture2D(shoreSurface,rockP.xz).rg*2.-1.)*.68*grazingFade;
      vec3 stoneN=landTangentFrame(normal,-vViewPosition,rockP.zy)*vec3(nx,sqrt(max(.1,1.-dot(nx,nx))))*triWeights.x+
        landTangentFrame(normal,-vViewPosition,rockP.xz)*vec3(ny,sqrt(max(.1,1.-dot(ny,ny))))*triWeights.y+
        landTangentFrame(normal,-vViewPosition,rockP.xy)*vec3(nz,sqrt(max(.1,1.-dot(nz,nz))))*triWeights.z;
      normal=normalize(mix(soilN,stoneN,cliffs));`);
  };mat.needsUpdate=true;status.ground='CC0 grass path + weathered shore';return true;
 }).catch(e=>{status.ground='procedural fallback';console.warn('Local ground scans unavailable',e);return false;});
}
// A ten metre scan cannot use the normal at one point on a triangulated
// headland. Fit across the footprint, then seat both LODs together. Keep
// raycast placements on the separate vertical cape mesh in their own frame.
function seatShelves(T,sites,meshes,bed){
 const rim=new Map(),v=new T.Vector3(),up=new T.Vector3(0,1,0);
 for(const mesh of meshes){
  const p=mesh.attributes.position;
  for(let i=0;i<p.count;i++){
   v.fromBufferAttribute(p,i);
   if(v.y>.14)continue;
   const cell=Math.round(v.x*2)+':'+Math.round(v.z*2);
   if(!rim.has(cell)||rim.get(cell).y>v.y)rim.set(cell,v.clone());
  }
 }
 const normal=new T.Vector3(),rotation=new T.Quaternion(),yaw=new T.Quaternion();
 const origin=new T.Vector3(),scale=new T.Vector3();
 return sites.map(([site,tint])=>{
  if(site.isMatrix4)return [site,tint];
  const {x,z,az,sx,sy,sz,embed}=site;
  const c=Math.cos(az),s=Math.sin(az),matrix=new T.Matrix4();
  yaw.setFromAxisAngle(up,az);
  origin.set(x,bed(x,z)-embed,z);
  const slope=(a,b,d)=>(bed(x+a*d,z+b*d)-bed(x-a*d,z-b*d))/(2*d);
  // Span less of a tight fold before sinking the bottom rim into the bank.
  // Preserve the measured proportions, normals and UVs of the rigid scan.
  for(const k of [1,.72,.5,.35]){
   const across=slope(c,-s,2*sx*k),along=slope(s,c,4.5*sz*k);
   normal.set(-c*across-s*along,1,s*across-c*along).normalize();
   rotation.setFromUnitVectors(up,normal).multiply(yaw);
   matrix.compose(origin,rotation,scale.set(sx*k,sy*k,sz*k));
   let gap=0;
   for(const p of rim.values()){
    v.copy(p).applyMatrix4(matrix);
    gap=Math.max(gap,v.y-bed(v.x,v.z));
   }
   if(gap<.32*sy*k||k===.35){
    matrix.elements[13]-=gap;
    break;
   }
  }
  return [matrix,tint];
 });
}

export function placeCoastMeshes(T,group,rockSites,grassSites,qty,bed){
 const stands=standTransitions(T);
 let ready=false,last=new T.Vector3(Infinity,Infinity,Infinity);const tiles=[],windTime={value:0};
 function addTileMeshes(name,geometry,material,items,cellLimit,range,high,low,shadows){
   // The two scans don't have identical pivots or radii. A sphere cutoff
   // on each scan independently could hide both versions of one rock.
   const bins=new Map();for(const item of items){const el=item[0].elements,x=el[12],z=el[14],key=Math.floor(x/cellLimit)+'|'+Math.floor(z/cellLimit);if(!bins.has(key))bins.set(key,[]);bins.get(key).push(item);}
   for(const part of bins.values()){const o=new T.InstancedMesh(geometry,material,part.length);o.name=name;o.castShadow=shadows;o.receiveShadow=true;
    for(let j=0;j<part.length;j++){o.setMatrixAt(j,part[j][0]);o.setColorAt(j,part[j][1]);}o.computeBoundingBox();o.computeBoundingSphere();group.add(o);
    const start=low?68:0,finish=low?84:0,outer=high?84:range;
    stands.fixed([o],start,finish,high?68:.84*outer,outer);
    tiles.push({o,rx:o.boundingSphere.center.x,rz:o.boundingSphere.center.z,r:o.boundingSphere.radius,start,outer});}
 }
 async function fillRocks(){const [hi,lo,c,n]=await Promise.all([loadGeometry(T,'coastal-shelf-hi'),loadGeometry(T,'coastal-shelf-lo'),coastalTexture(T,'coastal-shelf-color.webp'),coastalTexture(T,'coastal-shelf-normal.webp',false)]);const mat=new T.MeshStandardMaterial({name:'Photogrammetry / tide-weathered coastal ledges',map:c,normalMap:n,roughness:.94,normalScale:new T.Vector2(.73,.73),envMapIntensity:.64});
 const seated=seatShelves(T,rockSites,[hi,lo],bed);
 addTileMeshes('Detailed scanned rock shelves',hi,mat,seated,49,520,true,false,false);addTileMeshes('Distant scanned rock shelves',lo,mat,seated,49,520,false,true,false);qty.rockShelves=rockSites.length;}
 async function fillVerge(){const [a,b,c,t]=await Promise.all([loadGeometry(T,'grass-tall'),loadGeometry(T,'grass-small'),loadGeometry(T,'grass-spire'),coastalTexture(T,'verge-grass.webp')]);const mat=new T.MeshStandardMaterial({name:'Photographed grass blades / sun-bleached tips',map:t,alphaTest:.30,alphaToCoverage:true,side:T.DoubleSide,roughness:.94,envMapIntensity:.42,forceSinglePass:true});
 mat.customProgramCacheKey=()=> 'coast-native-grass-wind-v1';mat.onBeforeCompile=shader=>{
 shader.uniforms.coastWindTime=windTime;
 shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform float coastWindTime;')
 .replace('#include <begin_vertex>',`#include <begin_vertex>
 #ifdef USE_INSTANCING
 vec2 q=instanceMatrix[3].xz;float g=clamp(position.y*3.0,0.,1.);g*=g;
 transformed.x+=.045*g*sin(coastWindTime*1.8+q.x*.36+q.y*.21);
 transformed.z+=.028*g*sin(coastWindTime*1.3+q.x*.17-q.y*.29);
 #endif`);
 };mat.needsUpdate=true;
 [a,b,c].forEach((g,k)=>addTileMeshes('Roadside grass / photographed cultivar '+(k+1),g,mat,grassSites[k],46,k===1?67:78,false,false,false));qty.grassTufts=grassSites.reduce((n,a)=>n+a.length,0);}
 let lastCam=null;
 const promise=(canLoad()?Promise.allSettled([fillRocks(),fillVerge()]):Promise.resolve([])).then(results=>{for(const r of results)if(r.status==='rejected')console.warn('Local coastal prop unavailable',r.reason);ready=true;if(lastCam)update(lastCam,true);return qty;});
 function update(cam,force=false,pose){
  lastCam=cam;
  if(!ready||!cam?.position)return;
  stands.prepare(cam,pose);
  const p=cam.position;
  if(!force&&(p.x-last.x)**2+(p.z-last.z)**2<9)return;
  last.copy(p);
  for(const {o,rx,rz,r,start,outer} of tiles){
   const d=Math.hypot(p.x-rx,p.z-rz);
   o.visible=d<outer+r+Math.max(3,stands.ahead(rx,rz))&&d>start-r-3;
  }
 }
 return {update,ready:promise,setWind(t){windTime.value=Number.isFinite(t)?t:0;}};
}
