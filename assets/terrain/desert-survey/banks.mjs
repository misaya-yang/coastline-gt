import {installSandstoneFins} from './fins.mjs';
import {loadOutcrops} from '../mesa-outcrops/loader.mjs';

const sectionSites=[
 // Embed the scans in low spoil at the toe. The high ridge is one
 // continuous terrain surface, including the layers on its exposed slope.
 [-343,-13,21,.71],[-351,7,17,.81],[-363,82,24,.50],[-371,99,22,.43],
 [-194,316,21,.62],[-155,428,29,.74],
 [83,-271,24,.49],[102,-303,27,.46],[-129,-406,27,.55]
];
const smooth=(a,b,x)=>{
 const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
 return t*t*(3-2*t);
};

export async function installRedMesaBanks(T,group,{track,datum,ground,low=false,wet=false,rockMaterial,profile}){
 if(rockMaterial&&profile)installSandstoneFins(T,group,rockMaterial,{ground,track,datum,low});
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
     vec3 warm=mix(vec3(.161,.084,.046),vec3(.34,.220,.143),oxidized);
     warm*=.75+.29*clamp((mineral+.016)/.153,.32,1.56);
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
   const target=rimY+height*span*thickness+cross-1.26;
   const terrain=ground(px,pz),tail=1-smooth(-.17,.02,v);
   const end=smooth(.32,.47,Math.abs(u));
   const assembly=Math.max(end*.83,tail);
   const foot=target+(Math.min(target,terrain-.69)-target)*assembly;
   p.setXYZ(k,px,foot,pz);
   // Blend normals with the supporting soil over the last few centimetres
   // at the toe, keeping the captured crevices and millimetre-scale charts.
   const shade=.66+.34*smooth(.14,2.31,foot-terrain);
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
}
