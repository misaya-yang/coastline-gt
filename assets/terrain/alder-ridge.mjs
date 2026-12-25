// Upland stands form a middle layer between roadside trunks and the divide.
// Each full-quality crown grows in depth around a bole. The low tier uses
// the smaller stand atlas baked from the roadside models.
import {canLoadCoastal,coastalTexture} from './coastal-scans.mjs';
import {alderForestNeedles} from './alder-conifers.mjs';
const mix=(a,b,t)=>a+(b-a)*t;
const TAU=Math.PI*2;
const smoothly=t=>t*t*(3-2*t);
const restrict=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>smoothly(restrict((x-a)/(b-a),0,1));
export const alderCreek=x=>12+.22*x+36*Math.sin(.0091*x);
export const alderWater=x=>13+3*Math.sin(.005*x);

function hash(x,z){
 let k=Math.imul(x,374761393)+Math.imul(z,668265263);
 k=Math.imul(k^(k>>>13),1274126177);
 return ((k^(k>>>16))>>>0)/4294967295;
}

function noise(x,z){
 const i=Math.floor(x),j=Math.floor(z),u=smoothly(x-i),v=smoothly(z-j);
 return mix(mix(hash(i,j),hash(i+1,j),u),mix(hash(i,j+1),hash(i+1,j+1),u),v);
}

// Offsets are in metres from the existing road. The long axes follow
// different parts of the valley, with cutover and retention boundaries.
const compartments=[
 [144,-227,166,157,2],[318,205,143,137,0],[488,-186,143,170,2],
 [624,161,141,117,1],[832,-251,186,158,0],[957,217,149,159,2],
 [1164,-184,199,122,0],[1310,237,152,154,1],[1474,-163,142,131,2],
 [1649,196,142,132,0],[1758,-287,165,146,2],
 [1836,-113,91,71,1],[1878,120,116,79,2],[1972,203,146,118,0],
 [2010,-235,79,76,1],[2040,-322,132,117,2],[1979,-458,185,123,0],
 [1919,-445,176,135,0],[1248,-515,212,138,2]
];
const forestGaps=[
 [81,-81,65,51],[630,154,60,52],[1020,170,53,84],
 [1538,200,57,61],[1938,132,45,41]
];

function forestCompartmentField(track){
 const place=([station,offset,along,wide,kind])=>{
  const p=track.sample(station*track.length/2088.5565),c=Math.cos(p.yaw),s=Math.sin(p.yaw);
  return {x:p.x+c*offset,z:p.z-s*offset,c,s,along,wide,kind};
 };
 const groups=compartments.map(place),gaps=forestGaps.map(place);
 return (x,z)=>{
  const xx=x+25*(noise(x*.010+8,z*.012-17)-.5),zz=z+31*(noise(x*.009-11,z*.010+23)-.5);
  const radius=({x,z,c,s,along,wide})=>((xx-x)*s+(zz-z)*c)**2/(along*along)+
   ((xx-x)*c-(zz-z)*s)**2/(wide*wide);
  let edge=Infinity,kind=0;
  for(const stand of groups){
   const q=radius(stand);
   if(q<edge){edge=q;kind=stand.kind;}
  }
  let gap=0;
  for(const opening of gaps)gap=Math.max(gap,1-smooth(.50,1.35,radius(opening)));
  return {cover:(1-smooth(.52,1.22,edge))*(1-gap*.96),kind,gap};
 };
}

// The immediate road grid falls back to a constant outside its covered
// area. Use 36 m polyline segments for distances on the outer hills.
function ridgeRoadDistance(track){
 const count=Math.ceil(track.length/36);
 const points=Array.from({length:count+1},(_,i)=>track.sample(track.length*i/count));
 const segments=points.slice(0,-1).map(({x,z},i)=>{
  const dx=points[i+1].x-x,dz=points[i+1].z-z;
  return {x,z,dx,dz,inverse:1/(dx*dx+dz*dz)};
 });
 return (x,z,local)=>{
  if(local<100)return local;
  let closest=Infinity;
  for(const a of segments){
   const u=x-a.x,v=z-a.z,t=restrict((u*a.dx+v*a.dz)*a.inverse,0,1);
   closest=Math.min(closest,(u-a.dx*t)**2+(v-a.dz*t)**2);
  }
  return Math.sqrt(closest);
 };
}

export function alderRidgeGrove(track,ground,datum,occupied,low=false){
 const centers=Array.from({length:20},(_,i)=>track.sample(i*track.length/20));
 const anchors=centers.reduce((a,{x,z})=>[
  Math.min(a[0],x),Math.min(a[1],z),Math.max(a[2],x),Math.max(a[3],z)
 ],[Infinity,Infinity,-Infinity,-Infinity]);
 const rows=[];
 const step=low?10.6:9.8,margin=730;
 const field=low?null:forestCompartmentField(track);
 const distance=low?null:ridgeRoadDistance(track);
 for(let j=Math.floor((anchors[1]-margin)/step);j<(anchors[3]+margin)/step;j++){
  for(let i=Math.floor((anchors[0]-margin)/step);i<(anchors[2]+margin)/step;i++){
   const x=step*(i+hash(i-18,j+64)*.95);
   const z=step*(j+hash(i+15,j-35)*.95);
   const local=datum?.near?.(x,z)?.d??Math.abs(track.project(x,z).lateral);
   const lane=distance?distance(x,z,local):local;
   if(lane<=108||lane>=725)continue;
   const stand=field?.(x,z);
   const outer=stand&&lane>325&&stand.cover<.12;
   if(stand&&stand.cover<.12&&!outer)continue;
   const y=ground(x,z);
   const y0=ground(x-4,z),y1=ground(x+4,z),y2=ground(x,z-4),y3=ground(x,z+4);
   const grade=Math.hypot(y1-y0,y3-y2)*.125;
   if(y<alderWater(x)+1.8||y>(outer?252:189)||grade>1.21)continue;
   const draw=(y0+y1+y2+y3)*.25-y;
   const shelter=smooth(-1.1,1.3,draw);
   const lowGully=smooth(19,84,Math.abs(z-alderCreek(x)));
   const retained=smooth(.23,.70,.74*noise(x*.0074+91,z*.0074-36)+.26*noise(x*.021-9,z*.021+24));
   const clearing=smooth(.34,.52,smooth(.33,.69,noise(x*.031-99,z*.031+12))*.55+retained*.45);
   const nearFade=smooth(108,227,lane);
   const scree=1-smooth(.68,1.21,grade);
   const oldCover=(.14+.86*retained)*(.29+.71*clearing)*(.70+.30*shelter)*nearFade*scree;
   // In established stands, adjacent crowns cross in projection and short
   // shade-tolerant trees form a stepped lower layer along the opening.
   // Upper swales carry isolated fingers of timber between logged slopes.
   // Let these patches thin toward exposed ridge crests and the far divide.
   const upland=smooth(.51,.67,noise(x*.0082+15,z*.0094-31)*.78+noise(x*.020,z*.019)*.22);
   const exposure=(.42+.58*shelter)*(1-smooth(169,240,y))*(1-smooth(491,725,lane));
   const cover=outer?upland*exposure*scree*.65*smooth(325,437,lane):
    stand?stand.cover*(.53+.47*retained)*scree*smooth(107,143,lane):oldCover;
   if(hash(i+86,j+37)>cover||!occupied.add(x,z,stand&&stand.cover>.60?6.6:8.8))continue;
   const age=hash(i+9,j-32);
   // Protected hemlock and cedar below the ridge, wind-pruned fir toward
   // the exposed shoulders, with younger trees along the edges of clearings.
   const moist=shelter*.48+lowGully*.12+.40*noise(x*.009-31,z*.009+72);
   const kind=stand?(stand.kind===1||age<.17?1:moist>.55||stand.kind===2?2:0):moist>.62?2:age<.28?1:0;
   const height=stand&&!outer?(kind===1?mix(12.8,18.2,age):mix(17.6,32.6,Math.pow(age,.57)))
    *mix(.80,1,stand.cover)*mix(.92,1.05,moist):mix(10.4,27.5,Math.pow(age,.59))*mix(.88,1.07,moist);
   const width=height*(stand?mix(.82,1.13,hash(i+71,j+2)):mix(.69,.92,hash(i+71,j+2)))*(kind===2?1.11:1);
   const foot=Math.min(y,ground(x-.48,z),ground(x+.48,z),ground(x,z-.48),ground(x,z+.48));
   rows.push({x,z,y:foot-.09,height,width,kind,yaw:TAU*hash(i-54,j+65),
    ink:hash(i-30,j-13),radius:Math.hypot(height*.52,width*.52),distance:lane,stand:outer?undefined:stand?.kind});
  }
 }
 return rows;
}

function crownShape(T,kind,low){
 const positions=[],normals=[],uv=[],indices=[];
 for(let i=0;i<4;i+=low?2:1){
  const a=i*Math.PI/4,x=Math.cos(a),z=-Math.sin(a);
  const start=positions.length/3;
  for(const [y,v] of [[-.05,0],[1.13,1]])for(const side of [-1,1]){
   positions.push(x*side*.48,y,z*side*.48);
   normals.push(-z,0,x);
   uv.push((i+.5+side*.499)/4,(2-kind+v)/3);
  }
  indices.push(start,start+1,start+2,start+2,start+1,start+3);
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geometry.setIndex(indices);
 return geometry;
}

export function alderRidgeCrown(T,kind,far=false){
 const positions=[],normals=[],uv=[],colors=[],indices=[];
 const total=far?12:14,branches=far?5:6;
 const start=[.24,.10,.14][kind],spread=[.51,.46,.50][kind]*(far?.92:1);
 const phase=kind*2.41,lean=kind===2?.058:.025;
 function vertex(x,y,z,nx,ny,nz,u,v,r,g,b){
  positions.push(x,y,z);normals.push(nx,ny,nz);uv.push(u,v);colors.push(r,g,b);
 }
 const trunkSides=5,trunkRings=[[-.035,.026],[.13,.016],[.41,.011],[.70,.006],[.96,.0018]];
 for(let i=0;i<trunkRings.length;i++){
  const [y,r]=trunkRings[i];
  for(let j=0;j<trunkSides;j++){
   const a=phase+j*TAU/trunkSides,x=Math.cos(a),z=Math.sin(a);
   vertex(x*r+lean*y*y,y,z*r,x,0,z,0,-1,.115,.077,.052);
   if(i){
    const at=i*trunkSides+j,next=i*trunkSides+(j+1)%trunkSides;
    indices.push(at-trunkSides,at,next,next,at-trunkSides,next-trunkSides);
   }
  }
 }
 for(let level=0;level<total;level++){
  const f=level/(total-1),y=mix(start,.974,f),a0=phase+level*2.399963;
  const width=spread*(.76+.28*Math.sin(Math.PI*Math.sqrt(f)))*(1-f*.95)**[.79,.89,1.04][kind];
  const n=branches-(f>.68?1:0),notch=.21+.34*Math.sin(9.62*f+kind);
  for(let j=0;j<n;j++){
   const a=a0+(j+.46*hash(j+27,level+kind*13))*TAU/n;
   const x=Math.cos(a),z=Math.sin(a),angleShade=.75+.25*hash(j+41,level+kind*9);
   const length=width*(.75+.45*hash(j+5,level+kind*19))*(1-Math.max(0,Math.cos(a-phase-3.0))*notch*.42);
   const wide=length*(far?.65:.55)*(kind===1?.94:1);
   const crownY=y+(hash(j-11,level*5+kind)-.5)*.082*(.52+.48*(1-f));
   const rise=mix(.018,.077,(.45+.55*hash(j*3,level-43))*(1-f))*(kind===2?-.64:1);
   const tile=(level+j+kind)%2,first=positions.length/3;
   const rows=far?[[.01,.53,0],[1.06,.95,1]]:[[.00,.52,0],[.53,1,.52],[1.06,.65,1]];
   for(const [dist,span,v] of rows){
    for(const edge of [-1,0,1]){
     const s=length*dist,k=wide*span*edge,fold=edge*(.031+.054*hash(j+3,level+83))*(1-f);
     const cx=lean*crownY*crownY,crest=dist*rise+(edge===0?.016:fold);
     const lift=(.54+.33*f+.14*v)*angleShade*(edge?.88:1.04);
     vertex(cx+x*s-z*k,crownY+crest,z*s+x*k,x*.61-z*edge*.16,.78,z*.61+x*edge*.16,
      (tile+.035+.93*(edge+1)*.5)*.50,.085+v*.88,lift*.91,lift,lift*.90);
    }
   }
   // The coarse crown still has four curved triangles at each whorl,
   // with axes spanning the tree's volume rather than a vertical cross.
   for(let row=1;row<rows.length;row++){
    const o=first+row*3;
    indices.push(o-3,o,o+1,o-3,o+1,o-2,o-2,o+1,o+2,o-2,o+2,o-1);
   }
   if(f<.96&&(!far||(j+level)%2===0)){
    // Inner needle clusters have thickness in the direction of the shoot.
    // Their mottled sides occlude each other and leave gaps between whorls.
    const size=(.60+.35*hash(j+53,level+4))*length,foot=positions.length/3;
    const lateral=wide*(.53+.37*hash(j-22,level+1));
    const deep=.025+.075*(1-f)*hash(j,level+6);
    const tint=(.62+.32*f)*angleShade;
    const cx=lean*crownY*crownY;
    const parts=[[-.08,0,-.17],[.37,-.83,-.04],[.37,.83,-.02],[.46,0,.81],
     [.56,0,-.62],[1,0,.05]];
    for(const [u,v,h] of parts){
     const forward=u*size,end=v*lateral;
     const up=h>0?.90:.36;
     vertex(cx+x*forward-z*end,crownY+deep*h+rise*u,z*forward+x*end,
      x*.61-z*v*.24,up,z*.61+x*v*.24,(tile+.12+u*.76)*.50,-.16-Math.max(0,v+.85)*.36,
      tint*.87,tint,tint*.88);
    }
    for(const i of [0,1,3,0,3,2,3,1,5,3,5,2,1,4,5,4,2,5])indices.push(foot+i);
    if(!far)for(const i of [0,4,1,0,2,4])indices.push(foot+i);
   }
  }
 }
 const g=new T.BufferGeometry();
 for(const [name,data,size] of [['position',positions,3],['normal',normals,3],['uv',uv,2],['color',colors,3]]){
  g.setAttribute(name,new T.Float32BufferAttribute(data,size));
 }
 g.setIndex(indices);g.computeBoundingBox();g.computeBoundingSphere();return g;
}

export function mountAlderRidge(T,group,sites,low){
 const material=new T.MeshStandardMaterial({
  color:0xeeeeeb,roughness:1,envMapIntensity:low?.22:.32,side:T.DoubleSide,
  forceSinglePass:true,alphaTest:low?.18:.139,alphaToCoverage:!low,vertexColors:!low
 });
 material.onBeforeCompile=low?shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`
   // Avoid a sharp upright edge when a section is viewed nearly edge-on.
   diffuseColor.a*=smoothstep(.08,.36,abs(dot(normalize(vNormal),normalize(vViewPosition))));
   #include <alphatest_fragment>`)
   .replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    normal=normalize(normal*.18+normalize(mat3(viewMatrix)*vec3(.03,.97,.17))); `);
 }:shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   #ifdef USE_MAP
    if(vMapUv.y>=0.) {
     vec4 spray=texture2D(map,vMapUv);
     diffuseColor.rgb*=mix(vec3(.092,.141,.064),spray.rgb,.56);
     diffuseColor.a*=spray.a;
    }
    else if(vMapUv.y>-.9){
     vec4 spray=texture2D(map,vec2(vMapUv.x,-vMapUv.y),.36);
     diffuseColor.rgb*=mix(vec3(.070,.114,.057),spray.rgb,spray.a*.62);
     diffuseColor.a*=.079+.91*spray.a;
    }
   #endif`)
   .replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    #ifdef USE_MAP
    if(vMapUv.y>-.9) {
     vec3 skyDirection=normalize(mat3(viewMatrix)*vec3(0.02,.999,.02));
     normal=normalize(normalize(vNormal)*.58+skyDirection*.62);
    }
    #endif`);
 };
 const colors=low?[0xd3d6b8,0xe1dfba,0xb8cbb8]:[0xb9c7a8,0xd1d6aa,0xa7baaa];
 let ready=false,disposed=false;
 const photo=canLoadCoastal()&&(low?coastalTexture(T,'woodland-v98/ridge-crowns.webp'):alderForestNeedles(T));
 const loaded=photo?photo.then(atlas=>{
  if(disposed||!atlas){if(low)atlas?.dispose();return;}
  material.map=atlas;
  material.needsUpdate=true;
  ready=true;
  previous.set(Infinity,0,Infinity);
 }).catch(error=>console.warn('Alder upland crowns unavailable',error)):Promise.resolve();
 const bins=[];
 const temp=new T.Object3D(),tint=new T.Color(),cellSphere=new T.Sphere(),clip=new T.Frustum(),matrix=new T.Matrix4();
 const previous=new T.Vector3(Infinity,0,Infinity),view=new T.Quaternion();
 for(let kind=0;kind<3;kind++){
  const inventory=sites.filter(site=>site.kind===kind&&(!low||site.ink<.74));
  const geometries=low?[crownShape(T,kind,true)]:[alderRidgeCrown(T,kind),alderRidgeCrown(T,kind,true)];
  const meshes=geometries.map((geometry,tier)=>{
   const mesh=new T.InstancedMesh(geometry,material,inventory.length);
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.visible=false;mesh.count=0;mesh.frustumCulled=false;
   mesh.name=['Alder uplands / mature fir','Alder uplands / regeneration','Alder uplands / hemlock'][kind]+(tier?' distant':'');
   group.add(mesh);return mesh;
  });
  const cells=new Map(),size=81;
  for(const site of inventory){
   const {x,y,z,height,width,yaw}=site;
   const oval=low?1:.84+site.ink*.36;
   temp.position.set(x,y,z);temp.scale.set(width*oval,height,width/oval);
   temp.rotation.y=yaw;temp.updateMatrix();
   site.pose=temp.matrix.clone();
   site.center=new T.Vector3(x,y+height*.48,z);
   site.color=tint.setHex(colors[kind]).multiplyScalar(low?.71+.38*site.ink:.65+.47*site.ink).clone();
   const key=Math.floor(x/size)+4096*Math.floor(z/size);
   if(!cells.has(key))cells.set(key,{bounds:new T.Sphere().makeEmpty(),rows:[]});
   const cell=cells.get(key);
   cell.rows.push(site);cell.bounds.union(cellSphere.set(site.center,site.radius));
  }
  bins.push({meshes,cells:[...cells.values()]});
 }
 function update(camera){
  if(!ready||disposed)return;
  const p=camera.position,q=camera.quaternion;
  if(previous.distanceToSquared(p)<24&&(!q||1-Math.abs(view.dot(q))<.0025))return;
  previous.copy(p);if(q)view.copy(q);
  if(camera.isCamera){
   camera.updateMatrixWorld();
   clip.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  }
  const reach=low?605:830;
  for(const {meshes,cells} of bins){
   const count=[0,0];
   for(const {bounds,rows} of cells){
    if(p.distanceToSquared(bounds.center)>(reach+bounds.radius)**2||
      camera.isCamera&&!clip.intersectsSphere(bounds))continue;
    for(const row of rows){
     const distance=p.distanceToSquared(row.center);
     if(distance>reach*reach||
       camera.isCamera&&!clip.intersectsSphere(cellSphere.set(row.center,row.radius)))continue;
     const tier=Number(!low&&distance>(row.ridgeFar?304:332)**2);
     row.ridgeFar=!!tier;
     const mesh=meshes[tier],slot=count[tier]++;
     mesh.setMatrixAt(slot,row.pose);mesh.setColorAt(slot,row.color);
    }
   }
   for(const [tier,mesh] of meshes.entries()){
    mesh.visible=count[tier]>0;mesh.count=count[tier];
    if(mesh.count){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;}
   }
  }
 }
 return {update,ready:loaded,dispose(){
  disposed=true;
  if(low)material.map?.dispose();
  for(const {meshes} of bins)for(const mesh of meshes){mesh.geometry.dispose();mesh.dispose();group.remove(mesh);}
  material.dispose();
 }};
}
