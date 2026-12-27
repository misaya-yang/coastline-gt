import {ginestreTreeSet} from '../ginestre-crowns.mjs';
import {coastalSuccession} from '../ginestre-macchia.mjs';
import {coastalTexture,decodeCoastalGeometry} from '../coastal-scans.mjs';
import {lightFoliage} from '../../../src/render/foliage-light.mjs';
import {noteCanopy} from '../../../src/render/ground-cover.mjs';
import {standTransitions} from '../../../src/world/stand-transition.mjs';

// The opening coastal road passes through orchard margins, the cliff toe
// and low exposed pastures. Leave the driveways and the open viewpoints.
const beds=[
 [118,365,-1,8.9,21,'maritime'],
 [212,383,1,13.1,26,'orchard'],
 [347,503,1,9.8,25,'orchard'],
 [390,528,-1,9.0,20,'maritime'],
 [497,693,-1,9.0,24,'dry'],
 [520,717,1,9.6,27,'dry'],
 [691,929,1,9.3,25,'dry'],
 [715,884,-1,9.7,16,'maritime'],
 [938,1116,1,9.0,24,'dry'],
 [974,1119,-1,9.6,18,'maritime'],
];
// Uncut grass and scrub occupy orchard margins, field walls and the saddle's
// unmanaged bank. Cultivated interiors and the view from the crest stay open.
const northFields=[
 [1257,1460,-1,9.7,29,'orchard'],
 [1313,1434,1,9.3,27,'orchard'],
 [1458,1725,1,10.8,34,'dry'],
 [1538,1668,-1,9.2,25,'orchard'],
 [1685,1854,-1,10.1,33,'dry'],
 [1740,1838,1,9.2,20,'orchard'],
 [1858,1953,1,11.4,31,'dry'],
 [1944,2071,-1,9.3,27,'orchard'],
 [1987,2090,1,9.6,23,'orchard'],
 [1361,1438,1,26,54,'maquis'],
 [1460,1574,-1,22,57,'maquis'],
 [1628,1758,-1,19,52,'maquis'],
 [1789,1904,-1,23,59,'maquis'],
 [1939,2089,-1,25,57,'maquis'],
 [2063,2164,-1,11.2,29,'orchard'],
 [2079,2159,-1,30,64,'maquis'],
];
// Low scrub and grass stitch the exposed Lastre beds into the wooded banks.
const lastre=[
 [3040,3207,1,9.5,27,'dry'],[3055,3170,1,19,32,'maquis'],
 [3095,3294,-1,10.0,25,'orchard'],[3183,3336,1,10.6,30,'dry'],
 [3255,3376,1,18.8,37,'maquis'],[3316,3477,-1,10.3,28,'orchard'],
 [3378,3490,1,9.8,26,'dry'],[3413,3506,-1,18.3,33,'maquis'],
];
// Exposed cape, open olive terraces, the drier folds behind the lower
// houses, then the shaded gully beneath the aqueduct and the return coast.
// Gaps leave village entrances, the aqueduct abutments and landings clear.
const valley=[
 [1118,1260,-1,9.7,22,'maritime'],[1145,1250,1,11.1,29,'orchard'],
 [2105,2370,1,10.8,34,'dry'],[2198,2410,-1,9.2,26,'maritime'],
 [2380,2630,1,9.8,24,'orchard'],[2420,2590,-1,11.3,28,'maquis'],
 [2620,2810,-1,9.3,22,'orchard'],[2670,2960,1,10.7,28,'dry'],
 [2790,2945,-1,10.4,29,'dry'],[2852,2945,-1,19,39,'maquis'],
 [2943,3105,-1,9.4,27,'orchard'],[2960,3040,1,9.1,20,'orchard'],
 [3000,3090,-1,25.5,43,'maquis'],
];
const districts=[
 [3500,3675,1,9.3,28,'orchard'],[3530,3770,-1,11.3,31,'dry'],
 [3670,3775,1,15,40,'maquis'],[3858,4090,-1,9.6,28,'orchard'],
 [3904,4216,1,10.6,27,'dry'],[4110,4410,-1,10.0,26,'dry'],
 [4224,4525,1,10.2,28,'orchard'],[4372,4624,-1,16,38,'maquis'],
 [4536,4890,1,10.5,27,'orchard'],[4624,4977,-1,9.3,24,'dry'],
 [4868,5130,1,15.2,35,'maquis'],[5036,5366,-1,10.2,26,'orchard'],
 [5112,5433,1,9.4,24,'dry'],[5400,5778,-1,9.6,27,'dry'],
 [5460,5688,1,10.3,28,'orchard'],[5745,6040,1,11.1,34,'maquis'],
 [5765,6080,-1,10.5,26,'orchard'],[6084,6265,1,9.8,26,'dry'],
 [6130,6320,-1,9.4,25,'orchard'],[6310,6525,1,9.7,22,'orchard'],
 [6354,6458,-1,10.1,24,'dry'],[6547,6720,1,9.5,27,'maritime'],
];
// Tussocks in the unfinished margins of the two wine districts. Plant
// connected colonisation patches rather than individual waist-high dots.
const wineMargins=[
 [408,502,-1,9.3,19,'orchard'],[461,596,1,9.1,17,'maquis'],[506,588,-1,9.2,17,'maquis'],
 [530,675,1,9.3,24,'orchard'],[557,645,-1,9.5,16,'dry'],[605,712,1,9.1,17,'maquis'],
];
const valleyMargins=[
 [2712,2839,-1,9.7,23,'maquis'],[2801,2943,1,10.1,22,'maquis'],
 [2842,3023,-1,9.3,18,'orchard'],[2933,3104,1,9.4,17,'maquis'],
 [2988,3078,-1,9.4,17,'maquis'],[3044,3185,1,9.4,24,'orchard'],
];
const colours={
 maritime:[[.86, .85, .74], [.78, .81, .69]],
 orchard:[[.76, .78, .60], [.79, .83, .67]],
 dry:[[.95, .84, .62], [.90, .85, .66]],
 maquis:[[.79, .83, .65], [.82, .83, .68]]
};
const makeRandom=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const tau=2*Math.PI;

export function planCoastalUnderstory(track,surface,accept,low=false){
 const plants=[],cells=new Map();
 // Even two large mature scrub radii need less than four metres of spacing.
 function crowded(x,z,radius,type){
  const a=Math.floor(x/5),b=Math.floor(z/5);
  for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++){
   const cell=cells.get(i*4096+j);
   if(cell?.some(q=>q.type===type&&Math.hypot(q.x-x,q.z-z)<(type==='scrub'?.52:.29)*(radius+q.radius)))return true;
  }
  const key=a*4096+b;
  if(!cells.has(key))cells.set(key,[]);
  cells.get(key).push({x,z,radius,type});
  return false;
 }
 const margins=track.layout==='grand'?[...wineMargins,...valleyMargins]:wineMargins;
 const base=track.layout==='grand'?[...beds,...northFields,...lastre,...valley,...districts]:beds;
 for(const parcel of [...base,...margins]){
  const [start,end,side,edge,outer,habitat]=parcel;
  const vineyard=margins.includes(parcel);
  const next=makeRandom(start*1987+side*131);
  const maquis=habitat==='maquis';
  for(let station=start+3;station<end;station+=(vineyard?9+next()*12:14+next()*21)){
   const centre=edge+(outer-edge)*(.10+.44*next());
   const length=6.8+next()*13.5,spread=2.9+next()*5.0;
   const quantity=habitat==='orchard'?12:habitat==='maritime'?20:18;
   for(let i=0;i<quantity;i++){
    const shrub=i<(maquis?13:habitat==='maritime'?7:5),type=shrub?'scrub':'turf';
    const s=station+(next()+next()-1)*length;
    const d=side*Math.min(outer,Math.max(edge,centre+(next()+next()-1)*spread-(shrub?0:1.5)));
    const form=Math.floor(next()*3),yaw=next()*tau;
    const scale=vineyard?(shrub?1.44+1.18*next():1.06+1.04*next()):shrub?(maquis?1.71+1.76*next():.92+1.30*next()):.86+1.02*next();
    const colour=colours[habitat][i&1].map(v=>v*(.88+.17*next()));
    const keep=next();
    if(s<start||s>end||low&&keep<.29&&i>3)continue;
    const p=track.sample(s),x=p.x+d*Math.cos(p.yaw),z=p.z-d*Math.sin(p.yaw);
    const radius=scale*(shrub?.88:.56);
    if(!accept(x,z,2.1+radius))continue;
    const y=surface(x,z),dx=(surface(x+.51,z)-surface(x-.51,z))/1.02;
    const dz=(surface(x,z+.51)-surface(x,z-.51))/1.02;
    if(!Number.isFinite(y)||Math.hypot(dx,dz)>(maquis?.86:shrub?.81:.60)||
      y-p.y<(maquis?-9.8:-1.4)&&Math.abs(d)>14)continue;
    // Several clumps overlap to make a patch. Roots and the mature shrub
    // volumes stay separated, so adjoining leaves do not form a green wall.
    if(crowded(x,z,radius,type))continue;
    plants.push({s,x,y:y-.035,z,yaw,scale,form,type,colour,radius,dx,dz});
   }
  }
 }
 return plants.concat(coastalSuccession(track,surface,accept,low,crowded));
}

async function readPlant(T,type,form,tier){
 const url=new URL(`./${type}-${form}-${tier}.geo.gz`,import.meta.url);
 const response=await fetch(url,{signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error('Coastal understory HTTP '+response.status);
 const stream=response.body??new Blob([await response.arrayBuffer()]).stream();
 const bytes=await new Response(stream.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 return decodeCoastalGeometry(T,bytes);
}

function leafMaterial(T,type,images,wind,low,weather){
 const {map,normalMap,roughnessMap}=images;
 const material=new T.MeshStandardMaterial({
  name:`Coastal understory / ${type}`,map,normalMap,roughnessMap,
  normalScale:new T.Vector2(.50,.50),roughness:weather==='rain'?.86:1,
  envMapIntensity:.37,side:T.DoubleSide,alphaTest:type==='scrub'?.20:.32,alphaToCoverage:!low,
 });
 material.customProgramCacheKey=()=> 'coastal-understory / stem sway / '+weather;
 material.onBeforeCompile=shader=>{
  shader.uniforms.coastStemTime=wind;
  // At distance the ARM footprint includes empty atlas gutters. Prevent
  // those dark texels from turning the surviving tips into tiny mirrors.
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   roughnessFactor=max(roughnessFactor,${weather==='rain'?'.43':'.56'});`);
  shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
uniform float coastStemTime;`)
   .replace('#include <begin_vertex>',`#include <begin_vertex>
#ifdef USE_INSTANCING
vec2 root=instanceMatrix[3].xz;
float leaf=position.y*position.y;
float breeze=sin(coastStemTime*1.80+root.x*.36+root.y*.23)
  +.40*sin(coastStemTime*3.17+root.y*.81);
transformed.x+=leaf*breeze*.28;
transformed.z+=leaf*breeze*.16;
#endif`);
 };
 if(type==='scrub')lightFoliage(T,material,{center:.33,spread:1.17,transmission:.23});
 return material;
}

export function mountCoastalUnderstory(T,parent,track,surface,accept,{low,weather}){
 const plants=planCoastalUnderstory(track,surface,accept,low);
 const shrubs=ginestreTreeSet(T,parent,low);
 const wind={value:0},tiles=[],bins=new Map();
 const stands=standTransitions(T);
 const root=new T.Group();
 root.name='Ginestre / cliff grass and coastal understory';
 parent.add(root);
 for(const plant of plants){
  const tile=[plant.type,plant.form,Math.floor(plant.x/51),Math.floor(plant.z/51)].join('/');
  if(!bins.has(tile))bins.set(tile,[]);
  bins.get(tile).push(plant);
 }

 const types=[...new Set(plants.map(plant=>plant.type))];
 const tiers=low?['mid']:['near','mid'];
 const jobs=new Map();
 for(const type of types){
  const textures=low?['color']:['color','normal','surface'];
  for(const name of textures){
   jobs.set(`${type}/${name}`,coastalTexture(T,`coast-understory/${type}-${name}.webp`,name==='color'));
  }
 }
 for(const key of new Set(plants.map(({type,form})=>`${type}/${form}`))){
  const [type,form]=key.split('/');
  for(const tier of tiers)jobs.set(`${key}/${tier}`,readPlant(T,type,form,tier));
 }
 const ready=Promise.allSettled(jobs.values()).then(results=>{
  const assets=new Map([...jobs.keys()].flatMap((key,i)=>results[i].status==='fulfilled'?[[key,results[i].value]]:[]));
  const failure=results.find(result=>result.status==='rejected');
  if(failure){for(const asset of assets.values())asset.dispose();root.removeFromParent();throw failure.reason;}
  // Alpha-cut meshes are excluded from the static solid bounds. Project
  // only the rooted volume once, before constructing the two visible LODs.
  const materials=new Map(types.map(type=>[type,leafMaterial(T,type,{
   map:assets.get(`${type}/color`),normalMap:assets.get(`${type}/normal`)??null,
   roughnessMap:assets.get(`${type}/surface`)??null
  },wind,low,weather)]));
  const pose=new T.Object3D(),shade=new T.Color(),up=new T.Vector3(0,1,0);
  const lean=new T.Vector3(),yaw=new T.Quaternion();
  for(const list of bins.values()){
   const {type,form}=list[0];
   // Tall established colonies spread into a compact evergreen thicket.
   // Reserve the more open scanned specimen for young shoots and gaps.
   // One habitat per existing cell keeps the same draw and shadow budget.
   const thicket=type==='scrub'&&list.some(p=>p.scale>2.23+.23*form);
   if(type==='scrub'){
    const g=thicket?shrubs.lentisk(form,true).geometry:assets.get(`scrub/${form}/mid`);
    const b=g.boundingBox;
    for(const p of list)noteCanopy(parent,p.x,p.z,'scrub',1.07*p.scale*(b.max.x-b.min.x),1.16*p.scale*b.max.y);
   }
   const levels=tiers.map(tier=>{
    const plant=thicket?shrubs.lentisk(form,tier==='mid'):null;
    const mesh=new T.InstancedMesh(plant?.geometry??assets.get(`${type}/${form}/${tier}`),
     plant?.material??materials.get(type),list.length);
    if(plant)mesh.customDepthMaterial=plant.shadow;
    mesh.name=`Coastal understory / ${type} ${tier}`;
    mesh.castShadow=!low&&type==='scrub'&&tier==='near';
    mesh.receiveShadow=true;
    for(let i=0;i<list.length;i++){
     const p=list[i],incline=type==='turf'?.75:.18;
     pose.position.set(p.x,p.y,p.z);
     const horizontal=p.scale*(type==='scrub'?1.07:1.32);
     pose.scale.set(horizontal,type==='scrub'?1.16*p.scale:p.scale,horizontal);
     pose.quaternion.setFromUnitVectors(up,lean.set(-p.dx*incline,1,-p.dz*incline).normalize())
      .multiply(yaw.setFromAxisAngle(up,p.yaw));
     pose.updateMatrix();
     mesh.setMatrixAt(i,pose.matrix);
     mesh.setColorAt(i,shade.setRGB(...p.colour));
    }
    mesh.computeBoundingSphere();
    mesh.visible=false;
    root.add(mesh);
    return mesh;
   });
   const range=type==='scrub'?126:60,split=type==='scrub'?31:21;
   if(!low)stands.fixed([levels[0]],0,0,split-5,split+5);
   stands.fixed([levels.at(-1)],low?0:split-5,low?0:split+5,.82*range,range);
   const bounds=levels[0].boundingSphere.clone().union(levels.at(-1).boundingSphere);
   tiles.push({levels,bounds,range,split});
  }
  root.userData.plantCount=plants.length;
  return shrubs.ready;
 });
 function update(time,camera,pose){
  wind.value=Number.isFinite(time)?time:0;
  stands.prepare(camera,pose);
  for(const {levels,bounds,range,split} of tiles){
   const {center,radius}=bounds;
   const distance=Math.hypot(camera.position.x-center.x,camera.position.z-center.z);
   const lead=stands.ahead(center.x,center.z);
   if(!low)levels[0].visible=distance-radius<split+5+lead;
   levels.at(-1).visible=distance-radius<range+lead&&(low||distance+radius>split-5);
  }
 }
 return {ready,update};
}
