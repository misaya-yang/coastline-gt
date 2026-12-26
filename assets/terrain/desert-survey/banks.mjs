import {installDivides} from './divides.mjs';
import {installStrikeBelts} from './strike-belts.mjs';
import {installSandstoneFins} from './fins.mjs';
import {loadOutcrops} from '../mesa-outcrops/loader.mjs';

const sectionSites=[
 // Embed the scans in low spoil at the toe. The high ridge is one
 // continuous terrain surface, including the layers on its exposed slope.
 [-343,-13,21,.71],[-351,7,17,.81],[-363,82,24,.50],[-371,99,22,.43],
 [-194,316,21,.62],[-155,428,29,.74],
 // Thin resistant faces in the diagonal dip slope. The smaller scars
 // disappear into individual fans at the foot of the returning cut.
 [352,-107,22,.42],[342,-131,17,.43],[297,-202,26,.57],
 [240,-236,19,.46],[185,-279,15,.51],
 [83,-271,20,.43],[102,-303,22,.39],[-129,-406,27,.55]
];
const smooth=(a,b,x)=>{
 const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
 return t*t*(3-2*t);
};

const loadingBanks=new WeakMap();
export function installRedMesaBanks(T,group,settings){
 const pending=buildBanks(T,group,settings);
 loadingBanks.set(group,pending);
 return pending;
}
export function redMesaSurfaceReady(group){return loadingBanks.get(group);}

async function buildBanks(T,group,{track,datum,ground,low=false,wet=false,rockMaterial,profile}){
 if(rockMaterial&&profile)installSandstoneFins(T,group,rockMaterial,{ground,track,datum,low});
 const outer=rockMaterial&&profile&&installDivides(T,group,{rockMaterial,ground,datum,low,track}).catch(error=>{
  console.warn('Optional Red Canyon divides unavailable',error);
 });
 const resources=await loadOutcrops(T,{ids:['cliff-02','cliff-01'],low:true,far:false});
 const mats=resources.map(r=>{
  const m=r.material.clone();
  m.name='Red Mesa / exposed sandstone in road cuts';
  m.vertexColors=true;m.normalScale.setScalar(.78);
  m.roughness=wet?.84:.94;
  m.envMapIntensity=wet?.30:.46;
  m.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
    #ifdef USE_MAP
     vec3 stone=texture2D(map,vMapUv).rgb;
     float mineral=dot(stone,vec3(.2126,.7152,.0722));
     float oxidized=smoothstep(.080,.28,mineral);
     vec3 warm=mix(vec3(.158,.084,.057),vec3(.348,.209,.136),oxidized);
     warm*=.82+.21*clamp((mineral+.018)/.148,.47,1.40);
     diffuseColor.rgb*=warm*(${wet?'vec3(.72,.75,.79)':'vec3(1.04,.96,.87)'});
    #endif
   `);
  };
  m.customProgramCacheKey=()=>'red-mesa-photogrammetric-cut-'+Number(wet);
  return m;
 });
 for(let i=0;i<sectionSites.length;i++){
  if(low&&i%3===2)continue;
  const [x,z,span,thickness]=sectionSites[i],n=+(i%4===2),res=resources[n];
  const hit=datum.near(x,z);
  if(hit.d<track.width+13+span*.26)continue;
  const dx=(ground(x+7,z)-ground(x-7,z))/14,dz=(ground(x,z+7)-ground(x,z-7))/14;
  const tilt=Math.hypot(dx,dz);
  if(tilt<.21||tilt>1.37)continue;
  // Z points downhill. The back is buried along the direction of the
  // existing slope and the overhang is only exposed above a natural toe.
  const yaw=Math.atan2(-dx,-dz)+(i%2===0?.17:-.12);
  const co=Math.cos(yaw),si=Math.sin(yaw);
  const sweep=(u,v)=>[x+u*co+v*si,z-u*si+v*co];
  const core=ground(x,z);
  const max=res.geometry.boundingBox.max;
  const limit=res.geometry.boundingSphere.radius*span;
  if(hit.d<limit+track.width+4)continue;
  const rimY=ground(...sweep(0,span*max.z*.74));
  const geom=res.geometry.clone(),p=geom.attributes.position;
  const color=new Float32Array(p.count*3);
  let exposed=0;
  for(let k=0;k<p.count;k++){
   const u=p.getX(k),v=p.getZ(k),height=p.getY(k);
   const [px,pz]=sweep(u*span,v*span);
   const cross=ground(...sweep(u*span,0))-core;
   const target=rimY+height*span*thickness+cross-1.19;
   const terrain=ground(px,pz),tail=1-smooth(-.17,.02,v);
   const end=smooth(.32,.47,Math.abs(u));
   const assembly=Math.max(end*.83,tail);
   const foot=target+(Math.min(target,terrain-.69)-target)*assembly;
   p.setXYZ(k,px,foot,pz);
   // Blend normals with the supporting soil over the last few centimetres
   // at the toe, keeping the captured crevices and millimetre-scale charts.
   const shade=.76+.24*smooth(.14,1.68,foot-terrain);
   const oxidation=.91+.096*Math.sin(4.3*u-.3*i+2.2*v);
   color[k*3]=shade*oxidation;color[k*3+1]=shade;color[k*3+2]=shade*(.99+.026*(i%3));
   exposed+=foot>terrain+.26;
  }
  if(exposed<p.count*.10){geom.dispose();continue;}
  geom.setAttribute('color',new T.BufferAttribute(color,3));
  geom.computeVertexNormals();
  geom.computeBoundingSphere();geom.computeBoundingBox();
  const mesh=new T.Mesh(geom,mats[n]);
  mesh.name='Red Mesa / embedded scan '+i;
  mesh.userData.support=1-exposed/p.count;
  mesh.receiveShadow=true;
  mesh.castShadow=true;
  group.add(mesh);
 }
 const survey={track,datum,ground,low,wet,rockMaterial};
 const belts=cuts=>installStrikeBelts(T,group,survey,cuts).catch(error=>{
  console.warn('Red Canyon strike belts unavailable',error);
 });
 if(track.layout==='grand'){
  const [{installGrandRedMesaCuts},{installGrandShoulders},{installGrandArroyos},{installGrandFloodplains},{installCanyonReaches},
   {installRedMesaBeds,sedimentAtlas},{createChalkNarrows}]=await Promise.all([
   import('./grand-cuts.mjs'),import('./grand-shoulders.mjs'),import('./grand-arroyos.mjs'),
   import('./grand-floodplains.mjs'),import('./canyon-reaches.mjs'),import('./northern-beds.mjs'),import('./chalk-scarp.mjs')
  ]);
  const sediment=sedimentAtlas(T,low);
  const chalk=createChalkNarrows(T,group,{track,datum,ground,low,wet,profile,sediment}).catch(error=>{
   console.warn('Optional Chalk Narrows unavailable',error);
  });
  installGrandShoulders(T,group,{track,datum,ground,low,wet,rockMaterial,resources,materials:mats});
  const floodplain=installGrandFloodplains(T,group,{...survey,resources,scanMaterials:mats});
  const beds=installRedMesaBeds(T,group,{...survey,floodplain,cliffs:resources,sediment,chalk});
  const tower=group.userData.topographicalSurvey?.waterTower
   ?import('./water-tower/index.mjs').then(m=>m.installWaterTowerCliffs(T,group,survey))
   :null;
  const piedmont=belts(chalk);
  await Promise.all([installGrandArroyos(T,group,{...survey,returnBeds:beds,chalk,piedmont}),
   installCanyonReaches(T,group,{...survey,floodplain,chalk}),beds,tower,
   chalk.then(section=>installGrandRedMesaCuts(T,group,
    {track,datum,ground,low,rockMaterial,resources,materials:mats,chalk:section}))]);
 }else if(rockMaterial&&profile)await belts();
 await outer;
}
