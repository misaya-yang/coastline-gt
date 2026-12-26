import {layout,cells} from './ginestre-uplands-data.mjs';
import {canLoadCoastal,coastalTexture} from './coastal-scans.mjs';
import {ginestreTour} from './ginestre-tour-plan.mjs';
import {measuredSerra} from './ginestre-topography.mjs';

const [left,front,step,nx,nz] = layout;
const right=left+step*(nx-1),back=front+step*(nz-1);
const grid=new Uint8Array(cells.length);
for(let i=0;i<cells.length;i++)grid[i]=cells.charCodeAt(i);
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{
 const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
 return t*t*(3-2*t);
};
const inside=(x,z)=>x>left&&x<right&&z>front&&z<back;

function sample(x,z,out) {
 const u=(x-left)/step,v=(z-front)/step;
 const i=Math.floor(u),j=Math.floor(v),row=nx*4,k=(i+j*nx)*4;
 function interpolate(f,scale) {
  const a=f(k),b=f(k+4),c=f(k+row),d=f(k+row+4);
  return mix(mix(a,b,u-i),mix(c,d,u-i),v-j)*scale;
 }
 out.y=interpolate(k=>grid[k]+grid[k+1]*256,.25);
 out.woods=interpolate(k=>grid[k+2],1/255);
 out.fields=interpolate(k=>grid[k+3],1/255);
 return out;
}

function coverage(x,z,roadDistance) {
 return smooth(245,506,x)*smooth(front,front+201,z)*
  (1-smooth(back-190,back,z))*smooth(32,116,roadDistance);
}

const surface={};
export function surveyedGinestreUplands(x,z,h,roadDistance) {
 if(!inside(x,z)||roadDistance<=32)return h;
 const w=coverage(x,z,roadDistance);
 return mix(h,sample(x,z,surface).y,.84*w);
}

export function paintUplandCover(T) {
 const evergreen=new T.Color(0x414f37),deciduous=new T.Color(0x566341);
 const clearing=new T.Color(0x96875c),paint=new T.Color();
 const sampleOut={};
 return (color,x,z,slope,n,roadDistance) => {
  if(!inside(x,z)||roadDistance<=32)return;
  // Soil and forest advance downslope before the measured ridgeline does.
  // Preserve the cultivated foreground and feather in the oak belt.
  const w=smooth(226,337,x)*smooth(48,108,roadDistance)*
   smooth(front,front+186,z)*(1-smooth(back-154,back,z));
  if(w<=0)return;
  const {woods,fields,y}=sample(x,z,sampleOut);
  const treeCover=smooth(.21,.78,woods);
  const orchard=smooth(.16,.72,fields)*(1-treeCover);
  paint.copy(evergreen).lerp(deciduous,smooth(62,157,y)*(.68+.31*n));
  paint.multiplyScalar(.87+.21*n);
  color.lerp(clearing,w*orchard*.72);
  color.lerp(paint,w*treeCover*(.98-.32*smooth(.55,1.12,slope)));
 };
}

function noise(x,z,k) {
 let a=Math.imul(x+4243,1549531)^Math.imul(z-413,5576203)^Math.imul(k,6214202);
 a=Math.imul(a^(a>>>13),1597334677);
 return ((a^(a>>>16))>>>0)/4294967296;
}

function standPatch(x,z,scale,seed) {
 const u=x/scale,v=z/scale,i=Math.floor(u),j=Math.floor(v);
 return mix(mix(noise(i,j,seed),noise(i+1,j,seed),smooth(0,1,u-i)),
  mix(noise(i,j+1,seed),noise(i+1,j+1,seed),smooth(0,1,u-i)),smooth(0,1,v-j));
}

// Keep the two layouts on the same structural datum. Only the nearby
// building sites can limit a cut, pre-index their bearings once.
const bearings=new Map();
const sector=(x,z)=>Math.floor(x/58)+Math.floor(z/58)*1024;
for(const site of ginestreTour){
 const homes=site.belfry?[...site.houses,site.belfry]:site.houses;
 for(const [x,z] of homes){
  for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){
   const id=sector(x+58*i,z+58*j);
   if(!bearings.has(id))bearings.set(id,[]);
   bearings.get(id).push([x,z]);
  }
 }
}

// The spring watershed has two oblique spurs instead of a uniform ring of
// noise around the survey. Stream heads run up to the saddle, cutting across
// the tilted strata. Do not add fine peaks where the DEM is coarser than
// the beds. Keep the same roll-off on both sides of every district seam.
const spurs=[
 [364,119,175,92,.45,18.4,5.1],
 [492,209,214,117,.89,15.1,3.8],
 [408,-46,218,128,-1.08,21,2.3],
 [675,-589,260,114,1.18,28.6,1.2],
 [683,-830,235,146,.61,27.4,2.6],
 [439,-1103,378,211,.11,23.4,3.5],
 [617,657,323,109,-.48,18,2.1],
 [385,1068,340,160,.14,20,4.1],
 [936,-53,315,136,-1.28,19.5,3.1],
].map(([x,z,length,width,az,rise,phase])=>({x,z,length,width,
 radius:length+width*.36,c:Math.cos(az),s:Math.sin(az),rise,phase}));

function watershedSpurs(x,z,y,d){
 let sum=0;
 for(const q of spurs){
  const dx=x-q.x,dz=z-q.z;
  if(Math.abs(dx)>q.radius||Math.abs(dz)>q.radius)continue;
  const u=dx*q.c+dz*q.s;
  if(Math.abs(u)>q.length)continue;
  const cross=-dx*q.s+dz*q.c;
  const v=cross-16*Math.sin(q.phase+.035*u)-9*Math.cos(.077*u);
  const span=1-smooth(.34,1,Math.abs(u)/q.length);
  const extent=span*(1-smooth(.12,1,Math.abs(v)/q.width));
  if(extent<.001)continue;
  const water=u+19*Math.sin(cross*.039+q.phase)+8*Math.cos(.08*v);
  const head=standPatch(water,v*.19,39,713);
  const stream=1-smooth(.012,.24,Math.abs(head-.44));
  const gully=stream*(1-smooth(.62,1,Math.abs(v/q.width)));
  const bed=(y+.24*cross-.03*u+11*standPatch(u,v,75,413))/17;
  const tier=smooth(.07,.64,bed-Math.floor(bed));
  const shoulder=standPatch(u,v*.39,67,913);
  sum+=extent*q.rise*((.32+.9*shoulder+.24*tier)*(1-.81*gully)-.49*gully);
 }
 return smooth(66,122,d)*Math.min(36,sum);
}

// Keep the broad watershed from the 14 m survey. Between the working
// benches and the ridge, cut smaller ravines across tilted sandstone.
// The transverse joints break the ribs at a different spacing to the
// drainage network. All distances are metres, including the shoulder
// reserve. Never move a terrace or its trees relative to the final bed.
export function weatherGinestreDivide(x,z,y,distance,valley){
 if(distance<=54||y<12)return y;
 let reserve=1;
 const homes=bearings.get(sector(x,z));
 if(homes){
  let r2=42*42;
  for(let i=0;i<homes.length;i++){
   const p=homes[i];
   r2=Math.min(r2,(x-p[0])**2+(z-p[1])**2);
  }
  if(r2<=22*22)return y;
  reserve=smooth(22,42,Math.sqrt(r2));
 }
 const separation=distance<85?distance:valley?.(x,z)??distance;
 const terrain=measuredSerra(x,z,y,separation,reserve);
 if(x<181||y<=51||Math.max(x,Math.abs(z))>1550)return terrain;
 const w=mix(.78,.41,smooth(94,200,separation))*reserve*smooth(56,111,distance)*smooth(181,302,x)*smooth(51,85,y)*
  (1-smooth(902,1550,Math.max(x,Math.abs(z))));
 const u=.76*x+.65*z,v=.76*z-.65*x;
 const warp=standPatch(.73*u,v,92,823)-.5;
 const cross=u+74*warp+14*(standPatch(u,v*.63,31,154)-.5);
 const along=v+21*(standPatch(u,v,61,635)-.5);
 const cut=standPatch(cross,along*.39,29,417);
 const joint=standPatch(cross+.6*along,.47*along-.68*cross,16,295);
 const scarp=standPatch(.8*cross,along*.57,49,347);
 const ravine=1-smooth(.025,.21,Math.abs(cut-.51));
 const spine=smooth(.39,.72,scarp)*(1-.8*ravine);
 const contact=standPatch(cross*.32,(y-.17*along+.09*cross)*1.5,13,572);
 const plate=smooth(.38,.64,contact+.2*(joint-.5));
 const flank=(joint-.48)*(3.5+4*spine);
 const knuckles=spine*(10.5+9.5*plate)-ravine*(5.5+7.2*scarp)+flank+4.2*(plate-.5);
 // Preserve the whole seeded Vallone parcel and the 5 m crossfall probes
 // that reserve it. Changing this grade also relocates downstream farms.
 const parcel=smooth(76,101,Math.max(Math.abs(x-326),Math.abs(z-155)));
 return terrain+w*(knuckles+parcel*(watershedSpurs(x,z,y,distance)-.51*smooth(175,370,distance)*knuckles));
}

const woodlandAtlases=new WeakMap();

export function ginestreWoodlandMaterial(T,low){
 const material=new T.MeshStandardMaterial({
  color:0xf3f0df,vertexColors:true,roughness:.97,envMapIntensity:.32,
  side:T.DoubleSide,forceSinglePass:true,alphaTest:.21,alphaToCoverage:!low,
  name:'Ligurian ridge / baked broadleaf crowns',
 });
 material.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`
   float faceWeight=smoothstep(.28,.67,abs(dot(normalize(vNormal),normalize(vViewPosition))));
   // Atlas already contains diffuse occlusion. Avoid applying that loss twice.
   diffuseColor.rgb=pow(diffuseColor.rgb,vec3(.73))*vec3(1.04,.98,.96);
   diffuseColor.a*=faceWeight;
   #include <alphatest_fragment>`).replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   normal=normalize(mat3(viewMatrix)*vec3(.035,.98,.14)+.14*normal);`);
 };
 if(canLoadCoastal()&&!woodlandAtlases.has(T)){
  woodlandAtlases.set(T,coastalTexture(T,'ginestre-upland-crowns.webp').catch(error=>{
   woodlandAtlases.delete(T);
   throw error;
  }));
 }
 const ready=woodlandAtlases.get(T)?.then(atlas=>{
  material.map=atlas;
  material.needsUpdate=true;
  material.visible=true;
  return true;
 }).catch(()=>false)??Promise.resolve(false);
 material.visible=false;
 return {material,ready};
}

// Four fixed views of one crown from the local atlas. Geometry and terrain
// contact remain stable as the car turns toward or away from the hillside.
export function appendGinestreWoodland(buffers,{x,base,z,h,width,az,kind,leaf,low}){
 const {points,colors,uv,indices}=buffers;
 for(let slot=0;slot<4;slot+=low?2:1){
  const a=az+slot*Math.PI/4;
  const dx=Math.cos(a)*width*.5,dz=-Math.sin(a)*width*.5;
  const k=points.length/3;
  for(const [y,v] of [[base,0],[base+h,1]])for(const side of [-1,1]){
   points.push(x+dx*side,y,z+dz*side);
   colors.push(leaf.r,leaf.g,leaf.b);
   uv.push((slot+.5+side*.489)/4,(1-kind+.010+.98*v)/2);
  }
  indices.push(k,k+1,k+2,k+2,k+1,k+3);
 }
}

export function buildGinestreDistantWoods(T,root,bed,roadDistance,{low=false}={}) {
 const sector=288,batches=new Map(),sampleOut={};
 const planes=low?2:4;
 const {material,ready}=ginestreWoodlandMaterial(T,low);
 const leaf=new T.Color(),warm=new T.Color(0xf9efc7),cool=new T.Color(0xd8eccd);
 let sum=0;
 function add(x,z,i,j,stand){
  const base=bed(x,z)-.12;
  const age=noise(i,j,42),variation=noise(i,j,315),kind=age>.43?0:1;
  const h=mix(3.5,8.6,age)*mix(.87,1.17,stand);
  const width=h*mix(1.21,2.06,variation)*mix(.92,1.12,stand);
  const az=noise(i,j,512)*Math.PI*2;
  const id=Math.floor((x-left)/sector)+31*Math.floor((z-front)/sector);
  if(!batches.has(id))batches.set(id,{points:[],colors:[],uv:[],indices:[]});
  leaf.copy(cool).lerp(warm,noise(i,j,114)).multiplyScalar(.82+.27*variation);
  appendGinestreWoodland(batches.get(id),{x,base,z,h,width,az,kind,leaf,low});
  sum++;
 }
 function seedZone(x0,x1,z0,z1,spacing,seed){
  for(let j=0;z0+(j+1)*spacing<z1;j++){
   for(let i=0;x0+(i+1)*spacing<x1;i++){
    const ix=seed+i;
    const x=x0+(i+.06+.87*noise(ix,j,692))*spacing;
    const z=z0+(j+.06+.87*noise(ix,j,317))*spacing;
    const d=roadDistance(x,z);
    const w=smooth(269,367,x)*smooth(78,137,d)*(1-smooth(back-130,back,z));
    if(w<.23||d<(low?138:83))continue;
    const {woods}=sample(x,z,sampleOut);
    // Keep the actual woodland edge and let younger, denser stands develop
    // underneath it in broad irregular pockets, with small sunlit clearings.
    const patch=.72*standPatch(x,z,101,438)+.28*standPatch(x,z,31,872);
    const stand=smooth(.29,.71,patch);
    const occupied=smooth(.34,.78,woods)*w*(.14+.80*stand);
    if(occupied<noise(ix,j,966))continue;
    add(x,z,ix,j,stand);
    if(!low&&stand>.51&&woods>.73&&noise(ix,j,652)<stand*.60){
     const angle=noise(ix,j,533)*Math.PI*2;
     const radius=3.2+3.0*noise(ix,j,683);
     const cx=x+radius*Math.cos(angle),cz=z+radius*Math.sin(angle);
     if(inside(cx,cz)&&sample(cx,cz,sampleOut).woods>.73&&roadDistance(cx,cz)>86)
      add(cx,cz,ix+7100,j,stand);
    }
   }
  }
 }
 seedZone(278,506,front+90,back-90,low?23:12.5,839);
 seedZone(506,right-24,front+90,back-90,low?34:23.2,3491);
 let triangles=0;
 for(const {points,colors,uv,indices} of batches.values()){
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const mesh=new T.Mesh(geo,material);
  mesh.name='Ginestre / surveyed ridge woodland';
  mesh.userData.ginestreUplandForest=true;
  mesh.userData.cardsPerCrown=planes;
  root.add(mesh);
  triangles+=indices.length/3;
 }
 return {trees:sum,triangles,sectors:batches.size,ready};
}
