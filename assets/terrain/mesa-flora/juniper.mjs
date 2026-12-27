// Crooked, low-branching Utah junipers. Photos supply real leaf and bark
// microstructure. The forks, root flares and broad fragmented crowns are 3D.
import {coastalTexture} from '../coastal-scans.mjs';
const tau=2*Math.PI;
const profiles=[
 // Azimuth, reach, height and retained foliage for each main stem.
 [[0,.32,.89,1],[.91,.84,.65,1],[2.81,.38,.57,.70],[4.00,.67,.47,.53]],
 [[0,.34,.91,1],[.67,.87,.72,.94],[1.68,.54,.51,.89],[3.94,.39,.66,.44]],
 [[0,.43,.78,.91],[.55,.83,.63,.97],[2.83,.58,.46,.90],[3.53,.57,.79,.30],[4.48,.32,.45,.69]]
];

export function utahJuniper(T,variant,low=false){
 const tree=profiles[variant],point=(x,y,z)=>new T.Vector3(x,y,z);
 const rad=(angle,r,y)=>point(r*Math.cos(angle),y,r*Math.sin(angle));
 const wood={p:[],u:[],i:[]},leaves={p:[],u:[],i:[],n:[]};
 let seed=891234+variant*877;
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const direction=rand()*tau;
 function stem(path,radii){
  const count=low?5:8,start=wood.p.length/3;
  const curve=new T.CatmullRomCurve3(path,false,'centripetal');
  const steps=(path.length-1)*(low?1:2);
  let arc=0;
  let previous=path[0];
  for(let j=0;j<=steps;j++){
   const f=j/steps,p=curve.getPoint(f),t=curve.getTangent(f);
   arc+=p.distanceTo(previous);
   previous=p;
   const u=point(.88,.21,.13).cross(t).normalize(),v=t.clone().cross(u);
   const section=f*(radii.length-1),lo=Math.min(Math.floor(section),radii.length-2);
   const radius=radii[lo]+(radii[lo+1]-radii[lo])*(section-lo);
   for(let i=0;i<=count;i++){
    const angle=tau*i/count+f*1.14, r=radius*(1+.145*Math.sin(angle*3+direction));
    const q=p.clone().addScaledVector(u,r*Math.cos(angle)).addScaledVector(v,r*Math.sin(angle));
    wood.p.push(q.x,q.y,q.z);
    wood.u.push((387+i/count*121)/512,1-(8+Math.min(237,arc*173))/256);
    if(i&&j){
     const a=start+j*(count+1)+i;
     wood.i.push(a-count-2,a,a-1,a-count-2,a-count-1,a);
    }
   }
  }
 }
 function spray(p,a,size,tile,tilt){
  const start=leaves.p.length/3;
  const left=rad(a,size,0),up=rad(a+Math.PI*.5,.34*size,1.10*size);
  for(let j=0;j<(low?2:3);j++){
   const h=low?j:j*.5;
   for(let i=0;i<3;i++){
    const w=i*.5;
    const q=p.clone().addScaledVector(left,w-.5).addScaledVector(up,h-.56);
    q.y+=size*tilt*(w-.5)-size*.14*Math.abs(w-.5);
    if(!low&&j===1)q.add(rad(a+Math.PI*.5,.105*size,0));
    leaves.p.push(q.x,q.y,q.z);
    leaves.u.push((tile*128+6+116*w)/512,1-(6+116*(1-h))/256);
    const n=point(p.x*.87+.2*q.x,.42+h*.5,p.z*.87+.2*q.z).normalize();
    leaves.n.push(n.x,n.y,n.z);
    if(i&&j){const k=start+j*3+i;leaves.i.push(k-4,k-1,k,k-4,k,k-3);}
   }
  }
 }
 // Make the same primary limbs and crown nuclei in both LODs.
 const taps=[],leaders=[];
 for(const [i,[azimuth,reach,height,live]] of tree.entries()){
  const a=direction+azimuth+(rand()-.5)*.46;
  const extent=reach*(.91+.13*rand());
  const heel=rad(a,.031+.02*i,-.055),fork=rad(a+.32,.075+.028*i,.109+.035*i),
   bend=rad(a-.34,.34*extent,.46*height+.044),
   crown=rad(a+.16,.73*extent,height*.71),tip=rad(a+.38,extent,height);
  const start=wood.i.length;
  stem([heel,fork,bend,crown,tip],[.055,.049,.034,.021,.005].map(r=>r*(i===0?1.19:.73)));
  leaders.push([start,wood.i.length]);
  const sideKnee=rad(a+.82,extent*.54,height*.48);
  const sideTip=rad(a+.73,extent*(live>.61?.84:.66),height*(live>.61?.76:.58));
  stem([bend,sideKnee,sideTip],[.017,.010,.0026]);
  if(live>.61)taps.push({c:sideTip,size:.205,dir:a+.91});
  if(live>.48)taps.push({c:tip,size:.25+.061*live,dir:a});
  if(live>.67){
   const shoulder=crown.clone().lerp(tip,.36).add(rad(a+.38,.10,.039));
   const inside=crown.clone().lerp(bend,.26).add(rad(a-.84,.11,.076));
   stem([bend,crown,shoulder],[.017,.009,.003]);
   taps.push({c:shoulder,size:.244,dir:a+.53});
   taps.push({c:inside,size:.229,dir:a-.63});
  }
  for(let j=0;j<4;j++){
   const heading=a+(j===0?.31:j%2===0?-.67:.48)+(rand()-.5)*.28;
   const foot=bend.clone().lerp(crown,.15+.21*j);
   const finalHeight=.35+height*.22+.29*rand();
   const reach=extent*.52+.11+.13*rand();
   const end=rad(heading,reach,finalHeight+.078*j);
   const elbow=foot.clone().lerp(end,.53).add(rad(heading+.7,.05,-.026));
   stem([foot,elbow,end],[.027-j*.002,.015,.0036]);
   if(rand()<live)taps.push({c:end,size:.178+.13*rand(),dir:heading});
   else stem([elbow,elbow.clone().lerp(end,.71).add(rad(heading-1,.13,.05))],[.009,.002]);
  }
  stem([fork,rad(a+.25,.14,-.025),rad(a,.23,-.081)],[.047,.038,.004]);
 }
 for(const {c,size,dir} of taps){
  const a=rand()*tau;
  const bend=.78+.37*rand(),tile=(rand()*3)|0;
  spray(c,dir,size*bend,tile,.13+.57*rand());
  spray(c.clone().add(rad(a,size*.17,-size*.06)),dir+1.29,size*.95,(tile+1)%3,-.52);
  spray(c.clone().add(rad(a+1.05,size*.26,size*.19)),dir-.43,size*.84,tile,.3);
  if(!low){
   spray(c.clone().add(rad(a+2.1,size*.30,.065)),dir+2.16,size*.72,(tile+1)%3,.37);
   spray(c.clone().add(rad(a-1.4,size*.37,-.078)),dir-.94,size*.70,(tile+2)%3,-.3);
   spray(c.clone().add(rad(a+3.7,size*.37,size*.14)),dir+.45,size*.77,(tile+2)%3,.22);
   spray(c.clone().add(rad(a+.6,size*.31,size*.36)),dir-1.62,size*.65,tile,.15);
  }
 }
 function geometry(source){
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(source.p,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(source.u,2));
  geo.setIndex(source.i);
  if(source.n)geo.setAttribute('normal',new T.Float32BufferAttribute(source.n,3));
  else geo.computeVertexNormals();
  geo.computeBoundingBox();geo.computeBoundingSphere();
  return geo;
 }
 const trunk=geometry(wood);
 trunk.userData.trunkSpans=leaders;
 return {wood:trunk,leaves:geometry(leaves)};
}

const materials=new WeakMap();
export async function loadJunipers(T,low){
 if(!materials.has(T)){
  const task=Promise.all([
   coastalTexture(T,'mesa-flora/utah-juniper.webp'),
   coastalTexture(T,'mesa-flora/utah-juniper-normal.webp',false)
  ]).then(([map,normalMap])=>{
   map.anisotropy=4;
   const wood=new T.MeshStandardMaterial({map,normalMap,normalScale:new T.Vector2(.33,.33),
    roughness:.89,envMapIntensity:.44});
   wood.color.setRGB(1.13,1.09,1.02);
   wood.onBeforeCompile=shader=>{
    // Scene-level growth tints vary foliage color. Weathered bark responds
    // to the same luminance variation but has its own nearly neutral hue.
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
     #if defined(USE_COLOR)
      diffuseColor.rgb*=max(.64,dot(vColor.rgb,vec3(.28,.61,.11)));
     #endif`);
   };
   wood.customProgramCacheKey=()=>'Fruita juniper bark';
   const leaves=new T.MeshStandardMaterial({map,roughness:.93,side:T.DoubleSide,
    alphaTest:.30,alphaToCoverage:true,forceSinglePass:true,envMapIntensity:.42});
   leaves.color.setRGB(1.37,1.40,1.22);
   leaves.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader
     .replace('#include <alphatest_fragment>',`diffuseColor.a*=1.+.46*smoothstep(14.,130.,length(vViewPosition));
      #include <alphatest_fragment>`)
     // These are crown normals, so reversing a leaf patch must not invert
     // the sun direction. Both sides represent the same group of twigs.
     .replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
      normal*=faceDirection;`)
     .replace('#include <aomap_fragment>',`#include <aomap_fragment>
      reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.094,.088,.074);`);
   };
   leaves.customProgramCacheKey=()=>'Fruita juniper foliage';
   return [wood,leaves];
  });
  materials.set(T,task);task.catch(()=>materials.delete(T));
 }
 const [wood,leaves]=await materials.get(T);
 return profiles.map((_,variant)=>({species:'juniper',variant,height:1.05,radius:1.1,
  lod:(low?[true]:[false,true]).map(far=>{
   const geometry=utahJuniper(T,variant,far);
   return [{geo:geometry.wood,material:wood},{geo:geometry.leaves,material:leaves}];
  })
 }));
}
