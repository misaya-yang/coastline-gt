import {registerTrunks} from '../../../src/world/solid-trunks.mjs';
// Original Ligurian woodland geometry and placement. Visual reference:
// https://www.donnamoderna.com/green/trekking-liguria (photograph only).
// Two bark finishes reuse process-colour from the CC0 Pine Tree 01 bark
// by Rob Tuytel and Rico Cilliers (../SOURCES.md). Foliage is solid geometry.
import {canLoadCoastal,terrainTile} from '../coastal-scans.mjs';
import {seeded} from './fabrication.mjs';

const tau=2*Math.PI,spiral=2.39996323;
const lerp=(a,b,t)=>a+(b-a)*t;
const species=[
 {label:'holm oak',stems:1,arms:6,spread:.43,start:.36,leaf:[.087,.169,.042],bark:[.123,.089,.058]},
 {label:'strawberry tree',stems:3,arms:4,spread:.36,start:.27,leaf:[.113,.200,.046],bark:[.223,.099,.049]},
 {label:'Aleppo pine',stems:1,arms:6,spread:.43,start:.57,leaf:[.106,.176,.048],bark:[.155,.108,.073]}
];

// Patches turn away from the road into the valley. Mixed heights and
// irregular retention gaps preserve long views into and through the arch.
const pockets=[
 // station, transverse offset, length/width radii, grade/height cohort
 [3749,24,12,8,0,5.6,9.0],[3773,32,13,11,1,3.4,6.2],[3791,23,11,7,2,5.5,8.8],
 [3778,48,22,12,0,6.0,9.6],[3747,46,20,11,2,6.6,10.3],
 [3845,21,13,6,1,3.6,5.9],[3843,-22,13,7,0,4.3,7.0],[3847,39,14,11,2,5.0,9.7],
 [3869,-34,19,11,2,6.3,10.5],[3878,24,17,9,0,5.4,9.1],[3895,41,18,13,0,4.9,9.0],
 [3906,-40,22,12,1,4.5,7.5],[3936,26,20,10,1,3.9,6.8],[3949,-52,22,13,0,6.2,9.9],
 [3970,50,24,15,2,6.8,11.3],[3975,-73,36,20,0,6.6,10.5],[4012,35,26,18,0,6.1,10.6],
 [4032,-56,39,19,2,6.2,10.1],[4063,65,41,26,0,5.4,9.2],[4099,-80,48,27,0,6.2,9.9],
 [4138,70,45,28,1,4.9,8.3],
 [3859,55,24,14,0,3.2,6.4],[3874,72,23,18,1,3.0,5.3],
 [3894,61,21,13,0,3.8,6.6],[3919,46,19,14,2,4.5,7.8],
 [3879,-59,20,16,0,3.5,6.2],[3908,-71,24,16,1,3.2,6.6],
 [3933,-53,22,15,0,3.8,6.9],
 // Cohorts tuck into the central ravine and the high ridge visible
 // through the far-right opening. Leave outcrops and ledges between them.
 [3887,-24,7,4,1,2.5,4.4],[3899,-28,8,5,0,2.8,5.2],
 [3914,-29,10,6,1,2.8,4.8],[3925,-37,12,6,0,3.6,5.8],
 [3964,-70,24,12,1,3.9,6.8],[3490,-161,19,12,0,4.0,7.8]
];

export function valleyTreeSites(track,ground,low=false){
 const sites=[],arch=track.sample(3816),sinA=Math.sin(arch.yaw),cosA=Math.cos(arch.yaw);
 for(const [ordinal,[station,lateral,reach,depth,kind,min,max]] of pockets.entries()){
  const rand=seeded(17271+ordinal*5927),count=(ordinal>12?10:ordinal>4?7:5)-(low?2:0);
  for(let j=0,placed=0;j<count*4&&placed<count;j++){
   const offset=j===0?0:Math.sqrt(rand()),a=j*spiral+.32*rand(),h=lerp(min,max,rand());
   const s=station+Math.cos(a)*offset*reach,d=lateral+Math.sin(a)*offset*depth;
   const p=track.sample(s),x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
   const y=ground(x,z),clearance=Math.abs(track.project(x,z).lateral);
   const shape=j===0||rand()<.72?kind:(kind+1+(rand()>.68?1:0))%species.length;
   const radius=.83*h,density=species[shape].spread*h*1.12;
   // Keep the entire crown beyond the clear zone, and preserve the
   // right-hand wall on the approach and the bearing plane itself.
   if(clearance-radius<11||d<0&&s>3761&&s<3818)continue;
   if(Math.abs((x-arch.x)*sinA+(z-arch.z)*cosA)<6+radius)continue;
   const gx=(ground(x+1.2,z)-ground(x-1.2,z))/2.4,gz=(ground(x,z+1.2)-ground(x,z-1.2))/2.4;
   if(!Number.isFinite(y)||Math.hypot(gx,gz)>(h<5?1.66:1.42))continue;
   if(sites.some(q=>Math.hypot(x-q.x,z-q.z)<2.3+.67*(density+q.density)))continue;
   const hero=ordinal<10&&clearance<35&&placed<1;
   const tier=low?2:hero?0:ordinal<11&&placed<4?1:2;
   sites.push({x,y:y-.18,z,kind:shape,radius,density,height:h,tier,s,lateral:d,
    yaw:tau*rand(),tone:lerp(.80,1.18,rand()),variant:(rand()*2)|0});
   placed++;
  }
 }
 return sites;
}

function buffers(T){
 const positions=[],colors=[],uv=[],faces=[];
 return {positions,colors,uv,faces,vertex(v,c,u=0,n=0){
  positions.push(v.x,v.y,v.z);colors.push(...c);uv.push(u,n);
 },end(){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(faces);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
  return g;
 }};
}

export function valleyTreeGeometry(T,kind,tier=0,variation=0,distant=false){
 const model=species[kind],rand=seeded(552873+kind*7193+variation*6877),fine=seeded(19931+kind*359+variation*649);
 const bark=buffers(T),leaf=buffers(T),vector=(x,y,z)=>new T.Vector3(x,y,z);
 const tube=(path,thickness)=>{
  const start=bark.positions.length/3,n=tier===2?5:7;
  let along=0;
  for(const [row,p] of path.entries()){
   if(row)along+=p.distanceTo(path[row-1]);
   const tangent=path[Math.min(path.length-1,row+1)].clone().sub(path[Math.max(0,row-1)]).normalize();
   const right=vector(.41,.03,1).cross(tangent).normalize(),up=tangent.clone().cross(right);
   for(let i=0;i<=n;i++){
    const a=tau*i/n,r=thickness[row]*(1+.095*Math.cos(3*a+.8*row));
    const v=p.clone().addScaledVector(right,r*Math.cos(a)).addScaledVector(up,r*Math.sin(a));
    const gain=.78+.27*Math.sin(i*2.40+row*.81)+.10*row/path.length;
    bark.vertex(v,model.bark.map(c=>c*gain),i/n,along*3);
    if(i&&row){
     const k=start+row*(n+1)+i,lo=k-n-1;
     bark.faces.push(lo-1,k,k-1,lo-1,lo,k);
    }
   }
  }
 };
 const step=(p,yaw,length,rise)=>p.clone().add(vector(Math.cos(yaw)*length,rise,Math.sin(yaw)*length));
 const twigLeaf=(root,yaw,len,width,shade,rise)=>{
  const dir=vector(Math.cos(yaw),rise,Math.sin(yaw)).normalize();
  const across=vector(-dir.z,.26+.63*(fine()-.5),dir.x).normalize();
  const tip=root.clone().addScaledVector(dir,len);
  const center=root.clone().addScaledVector(dir,len*.55).add(vector(0,len*.16,0));
  const l=center.clone().addScaledVector(across,width);
  const r=center.clone().addScaledVector(across,-width);
  l.y-=len*.18;r.y-=len*.13;
  const index=leaf.positions.length/3;
  const fold=tier===0&&!distant;
  const folded=fold?[root,l,tip,r,center]:[root,l,tip,r];
  for(const [i,p] of folded.entries()){
   const gain=shade*(i===0?.59:i===4?1.12:1);
   leaf.vertex(p,[model.leaf[0]*gain,model.leaf[1]*gain,model.leaf[2]*gain]);
  }
  if(fold)leaf.faces.push(index,index+1,index+4,index+1,index+2,index+4,
   index+2,index+3,index+4,index+3,index,index+4);
  else leaf.faces.push(index,index+1,index+2,index,index+2,index+3);
 };
 function terminal(p,yaw,span){
  // Each branched fan carries individual geometry through the interior
  // and silhouette. Elliptical oak sprays and upright arbutus fans retain
  // separate profiles from the flatter, tufted Aleppo pine needles.
  const fill=lerp(.68,1.12,fine()),pine=kind===2;
  const center=step(p,yaw,span*.32,span*.24);
  const fans=[12,9,7][tier],blades=[10,8,7][tier];
  if(tier!==2&&!distant)tube([p,center],[.0019,.0011]);
  for(let i=0;i<fans;i++){
   const a=yaw+i*spiral+lerp(-.37,.41,fine()),pitch=lerp(-.54,kind===1?1.22:.80,fine());
   const h=step(center,a,span*lerp(.04,.28,fine()),span*lerp(-.36,.40,fine()));
   const len=span*lerp(.42,.86,fine()),branch=step(h,a,len,len*pitch*(pine?.43:.68));
   if(tier!==2&&i%2===0&&!distant)tube([center,h.clone().lerp(branch,.42),branch],[.00115,.00066,.00015]);
   for(let j=0;j<blades;j++){
    const f=(j+.32)/blades,piece=h.clone().lerp(branch,f);
    const light=Math.pow(f,.8)*.42;
    const side=j%2?1:-1;
    const length=span*lerp(.32,.59,fine())*(1.16-.35*f)*(tier===2?1.29:1);
    const width=length*(pine?.155:kind===1?.31:.30);
    const heading=a+side*lerp(.39,1.76,fine()),shade=fill*(light+lerp(.38,1.08,fine()));
    const rise=pitch+lerp(-1.02,1.12,fine());
    const keep=!distant||j===blades-1||i%2===0&&(j+i)%3===0;
    // Keep each fan's perimeter. Broaden a subset of interior leaves so
    // the canopy keeps its fill at distance, and advance the same RNG.
    if(keep)twigLeaf(piece,heading,length,width*(distant&&j!==blades-1?2.3:1),shade,rise);
    else fine();
    if(pine&&j%2===0){
     const heading=a-side*lerp(.33,.81,fine()),rise=pitch+lerp(-.80,.72,fine());
     if(keep)twigLeaf(piece,heading,length*.88,width*(distant?1.68:.86),fill*(light+.62),rise);
     else fine();
    }
   }
  }
 }
 for(let stem=0;stem<model.stems;stem++){
  const a=rand()*tau+stem*spiral,lean=lerp(.061,.126,rand())+(stem?.09:0);
  const foot=step(vector(0,-.043,0),a,stem?.037:0,0);
  const collar=step(foot,a+1.8,lean*.27,.115);
  const shoulder=step(collar,a-.63,lean*.69,.139);
  const middle=step(shoulder,a+.95,lean*.62,kind===2?.269:.172);
  const top=step(middle,a-.83,lean*.81,kind===2?.227:stem?.21:.285);
  const r=kind===2?.027:kind===1?.024:.042;
  tube([foot,collar,shoulder,middle,top],[r*1.47,r*.97,r*.72,r*.48,r*.24]);
  if(stem===0)for(let root=0;root<5;root++){
   const b=a+root*spiral;
   const bulge=step(foot,b,r*1.43,.029);
   const toe=step(foot,b,r*2.7,-.103);
   tube([collar.clone().lerp(foot,.52),bulge,toe],[r*.56,r*.42,r*.12]);
  }
  const arms=kind===1?model.arms-1:model.arms-(tier===2?1:0);
  for(let arm=0;arm<arms;arm++){
   const b=a+spiral*arm+lerp(-.52,.52,rand());
   const tie=shoulder.clone().lerp(middle,lerp(model.start,1.3,rand()));
   if(kind===2)tie.lerp(top,.35+.42*rand());
   const reach=model.spread*lerp(.61,.99,rand())*(stem?.75:1);
   const elbow=step(tie,b-.36,reach*.20,lerp(.03,.094,rand()));
   const fork=step(elbow,b+.10,reach*.40,lerp(.016,.12,rand()));
   const end=step(fork,b+.52,reach*.36,lerp(.016,.13,rand()));
   tube([tie,elbow,fork,end],[r*.54,r*.39,r*.22,.0031]);
   const forks=tier===2?2:3;
   for(let j=0;j<forks;j++){
    const side=b+(j-1)*1.22,origin=fork.clone().lerp(end,(j+.2)/forks);
    const curve=step(origin,side-.36,reach*lerp(.06,.16,rand()),.027);
    const pod=step(curve,side+.28,reach*lerp(.08,.16,rand()),lerp(.023,.10,rand()));
    tube([origin,curve,pod],[.0052,.0033,.00115]);
    terminal(pod,side,lerp(.114,.171,rand())*(kind===2?1.08:1));
   }
   if(arm%2===0){
    const side=b+.71,inner=step(elbow,side,.09,.11);
    tube([elbow,inner],[r*.182,.0019]);
    terminal(inner,side,kind===2?.112:.133);
   }
  }
  terminal(step(top,a,.07,kind===2?.14:.19),a,.14);
 }
 return {bark:bark.end(),leaves:leaf.end()};
}

export async function growValley({T,root,track,ground,low=false}){
 const sites=valleyTreeSites(track,ground,low),packs=new Map(),tiles=new Map();
 const grove=new T.Group();grove.name='Acquedotto / oak, arbutus and pine ravine';root.add(grove);
 const bark=new T.MeshStandardMaterial({vertexColors:true,roughness:.95,envMapIntensity:.26});
 const leaves=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.80,envMapIntensity:.28});
 for(const tree of sites){
  const x=Math.floor(tree.x/36),z=Math.floor(tree.z/36),key=x+':'+z;
  if(!tiles.has(key))tiles.set(key,{x:(x+.5)*36,z:(z+.5)*36,trees:[]});
  tiles.get(key).trees.push(tree);
 }
 const pose=new T.Object3D(),color=new T.Color(),surfaces=[['bark',bark],['leaves',leaves]];
 const pack=(tree,distant=false)=>{
  const key=[tree.kind,tree.tier,tree.variant,Number(distant)].join('/');
  if(!packs.has(key))packs.set(key,valleyTreeGeometry(T,tree.kind,tree.tier,tree.variant,distant));
  return packs.get(key);
 };
 const matrix=(tree,origin)=>{
  pose.position.set(tree.x-origin.x,tree.y-origin.y,tree.z-origin.z);
  pose.rotation.set(0,tree.yaw,0);
  pose.scale.setScalar(tree.height);pose.updateMatrix();
  return pose.matrix;
 };
 function plant(groups,origin,parent){
  const bins=new Map();
  for(const tree of groups){
   const shape=pack(tree);
   if(!bins.has(shape))bins.set(shape,[]);
   bins.get(shape).push(tree);
  }
  for(const [shape,trees] of bins)for(const [surface,material] of surfaces){
   const mesh=new T.InstancedMesh(shape[surface],material,trees.length);
   for(const [i,tree] of trees.entries()){
    mesh.setMatrixAt(i,matrix(tree,origin));mesh.setColorAt(i,color.setScalar(tree.tone));
   }
   const tree=trees[0];
   mesh.name='Acquedotto / '+species[tree.kind].label+' / '+surface;
   if(surface==='bark')registerTrunks(mesh);
   mesh.receiveShadow=true;mesh.castShadow=!low&&tree.tier===0;
   mesh.computeBoundingSphere();parent.add(mesh);
  }
 }
 const p=new T.Vector3(),n=new T.Vector3(),normalMatrix=new T.Matrix3();
 function distantTile(trees,origin,parent){
  for(const [surface,material] of surfaces){
   const inputs=trees.map(tree=>[tree,pack(tree,true)[surface]]);
   const vertexCount=inputs.reduce((count,[,geo])=>count+geo.attributes.position.count,0);
   const indexCount=inputs.reduce((count,[,geo])=>count+geo.index.count,0);
   const positions=new Float32Array(3*vertexCount),normals=new Int8Array(3*vertexCount);
   const colors=new Uint16Array(3*vertexCount);
   const uv=surface==='bark'?new Float32Array(2*vertexCount):null;
   const indices=vertexCount>65535?new Uint32Array(indexCount):new Uint16Array(indexCount);
   let vertex=0,index=0;
   for(const [tree,geo] of inputs){
    const m=matrix(tree,origin),a=geo.attributes,start=vertex;
    normalMatrix.getNormalMatrix(m);
    for(let i=0;i<a.position.count;i++,vertex++){
     p.fromBufferAttribute(a.position,i).applyMatrix4(m).toArray(positions,3*vertex);
     n.fromBufferAttribute(a.normal,i).applyNormalMatrix(normalMatrix).multiplyScalar(127).round().toArray(normals,3*vertex);
     p.fromBufferAttribute(a.color,i).multiplyScalar(tree.tone*65535).round().toArray(colors,3*vertex);
     if(uv){uv[2*vertex]=a.uv.getX(i);uv[2*vertex+1]=a.uv.getY(i);}
    }
    for(const i of geo.index.array)indices[index++]=start+i;
   }
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.BufferAttribute(positions,3));
   g.setAttribute('normal',new T.BufferAttribute(normals,3,true));
   g.setAttribute('color',new T.BufferAttribute(colors,3,true));
   if(uv)g.setAttribute('uv',new T.BufferAttribute(uv,2));
   g.setIndex(new T.BufferAttribute(indices,1));
   g.computeBoundingSphere();
   // Dynamic instance bins are omitted from the static sky survey. The
   // detailed placements alone bake the unchanged tree shadows there.
   const mesh=new T.InstancedMesh(g,material,1);
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
   mesh.computeBoundingSphere();mesh.name='Acquedotto / distant grove / '+surface;
   mesh.receiveShadow=true;parent.add(mesh);
  }
 }
 for(const {x,z,trees} of tiles.values()){
  const y=trees.reduce((sum,tree)=>sum+tree.y+.5*tree.height,0)/trees.length;
  const origin=new T.Vector3(x,y,z);
  const fixed=trees.filter(tree=>tree.tier===0),changing=trees.filter(tree=>tree.tier>0);
  const tile=new T.Group();tile.position.copy(origin);grove.add(tile);
  plant(fixed,origin,tile);
  if(changing.length){
   const lod=new T.LOD(),detail=new T.Group(),distant=new T.Group();
   lod.name='Acquedotto / grove distance tile';
   plant(changing,origin,detail);
   distantTile(changing,origin,distant);
   const extent=Math.max(...changing.map(t=>Math.hypot(t.x-x,t.y+t.height*.5-y,t.z-z)+t.height*.70));
   // Each pass uses its own camera. The radius keeps near foliage in full
   // detail even when the camera lies on the edge of a tile.
   lod.addLevel(detail,0);lod.addLevel(distant,(low?61:81)+extent,.12);
   distant.visible=false;tile.add(lod);
  }
 }
 if(canLoadCoastal())try{
  bark.map=await terrainTile(T,'pine-bark.webp');
  bark.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
     diffuseColor.rgb*=.62+.58*clamp(2.7*texture2D(map,vMapUv).rgb,0.,1.);
   `);
  };
  bark.needsUpdate=true;
 }catch{}
 return grove;
}
