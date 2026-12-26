import {vehicleStream} from '../../cars/geometry-stream.mjs';
import {coastalTexture} from '../coastal-scans.mjs';
import {surveySurface} from './survey-surface.mjs';
import {canyonPhotographs} from './index.mjs';
import {decodeTerraceArchive} from './canyon-reaches.mjs';

const spans=[5265,5366,5466,5566,5666];
const archives=[
 new URL('./chalk/cliffs-high.bin.gz',import.meta.url),
 new URL('./chalk/cliffs-low.bin.gz',import.meta.url),
];
const contacts=[
 new URL('./claron/benches-high.bin.gz',import.meta.url),
 new URL('./claron/benches-low.bin.gz',import.meta.url),
];
const valleys=[
 ['Tower',[48,160,272,384]],
 ['Ferry',[1660,1772,1884,1996]],
 ['Salt Pan',[6900,7012,7124,7236]],
];

function weatheredStone(T,wet,low,{photographs,scree},atlas,grain,relief){
 const material=new T.MeshStandardMaterial({name:'Chalk Narrows / sandstone and marl',vertexColors:true,
  roughness:wet?.83:.95,metalness:0});
 material.customProgramCacheKey=()=>'chalk-erosion/'+Number(wet)+'/'+Number(low);
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{
   chalkDeposit:{value:atlas},chalkDebris:{value:scree},
   chalkVarnish:{value:photographs[0].map},chalkTafoni:{value:photographs[1].map},
   chalkGrit:{value:grain},chalkResponse:{value:relief}
  });
  shader.vertexShader=`
   attribute vec4 chalkBeds;
   attribute float localOcclusion;
   varying vec3 cliffP,cliffN,cliffBeds;varying float cliffSeat,cliffOcclusion;
   `+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   cliffP=position;cliffN=normal;cliffBeds=chalkBeds.xyz;cliffSeat=chalkBeds.w;cliffOcclusion=localOcclusion;`);
  shader.fragmentShader=`
   varying vec3 cliffP,cliffN,cliffBeds;varying float cliffSeat,cliffOcclusion;
   uniform sampler2D chalkDeposit,chalkDebris,chalkVarnish,chalkTafoni,chalkGrit,chalkResponse;
   float redY(vec3 rgb){return dot(rgb,vec3(.2126,.7152,.0722));}
   vec4 fanSample(vec2 uv,vec2 corner){
    const float period=.489795918;
    return textureGrad(chalkDeposit,corner+vec2(.005102041)+fract(uv)*period,dFdx(uv)*period,dFdy(uv)*period);
   }
  `+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    // Resolve vertical joints in a basis aligned with the formation. Flat
    // ground uses the same two scanned materials as the north valley.
    vec3 chalkAxis=normalize(cliffN);
    vec3 chalkWeights=pow(abs(chalkAxis),vec3(5.));
    chalkWeights/=dot(chalkWeights,vec3(1.));
    float stone=cliffBeds.x,channel=cliffBeds.y,colluvium=cliffBeds.z;
    float veinWeight=cliffSeat<0.?.22:1.;
    float distantBed=smoothstep(18.,121.,length(vViewPosition));
    float dip=cliffP.y+.024*cliffP.x-.017*cliffP.z;
    // Varnish develops on exposed upright rock. The two independent
    // camera planes prevent varnish stretching across the tops of fans.
    vec2 heightAxis=vec2(.0104,.0253);
    vec2 chipAxis=vec2(.0452,.0961);
    vec2 along=vec2(cliffP.x,dip),across=vec2(cliffP.z,dip);
    vec3 windows=chalkWeights;
    vec3 varnish=texture2D(chalkVarnish,along*heightAxis+vec2(.33,.67)).rgb*windows.z+
                 texture2D(chalkVarnish,across*heightAxis+vec2(.78,.09)).rgb*windows.x;
    vec3 pores=texture2D(chalkTafoni,along*chipAxis+vec2(.30,.13)).rgb*windows.z+
               texture2D(chalkTafoni,across*chipAxis+vec2(.89,.36)).rgb*windows.x;
    float flutes=clamp(1.+(redY(varnish)-.205*(1.-windows.y))*5.26,.37,1.32);
    float cavities=clamp(1.+(redY(pores)-.185*(1.-windows.y))*4.79,.39,1.48);
    vec2 slant=mat2(.67,-.742,.742,.67)*cliffP.xz;
    vec3 chips=texture2D(chalkDebris,slant/15.+vec2(.09,.07)).rgb*2.-1.;
    vec3 chips2=texture2D(chalkDebris,slant/4.6+vec2(.28,.13)).rgb*2.-1.;
    vec2 xy=cliffP.xy/1.8;
    vec2 zy=cliffP.zy/1.8+vec2(.38,.11);
    vec2 xz=cliffP.xz/1.8+vec2(.16,.43);
    vec3 sampleStone=texture2D(chalkGrit,xy).rgb*chalkWeights.z+
     texture2D(chalkGrit,zy).rgb*chalkWeights.x+texture2D(chalkGrit,xz).rgb*chalkWeights.y;
    vec4 faces=texture2D(chalkResponse,xy);
    vec4 sides=texture2D(chalkResponse,zy);
    vec4 top=texture2D(chalkResponse,xz);
    float grain=clamp(sampleStone.r/.113,.41,1.63);
    ${low?'':`
    // Rotate a second exposure into the broad ribs to break the 1.8 m
    // tile cadence. A broad erosion field, not camera position, selects it.
    mat2 tilted=mat2(.838,.545,-.545,.838);
    float offsetGrain=texture2D(chalkGrit,tilted*xy*1.19).r*windows.z+
     texture2D(chalkGrit,tilted*zy*1.19).r*windows.x+
     texture2D(chalkGrit,tilted*xz*1.19).r*windows.y;
    grain=mix(grain,clamp(offsetGrain/.113,.48,1.52),.41+.39*chips.b);
    `}
    vec2 wash=slant/2.53;
    vec2 coarse=slant/1.50+vec2(.7,.13);
    float rubble=smoothstep(.18,.93,colluvium+.38*chips.r+.28*chips2.b);
    vec3 fines=pow(fanSample(wash,vec2(0.,.5)).rgb,vec3(2.2))*vec3(2.70,4.85,8.41);
    vec3 clasts=pow(fanSample(coarse,vec2(.5,.5)).rgb,vec3(2.2))*vec3(5.29,5.91,6.52);
    vec4 fanSurface=mix(fanSample(wash,vec2(0.,0.)),fanSample(coarse,vec2(.5,0.)),rubble);
    vec3 eroded=vec3(clamp(redY(mix(fines,clasts,rubble)),.51,1.53));
    eroded*=clamp(1.+.48*chips.r+.62*chips2.r+.43*chips2.g,.48,1.47)*mix(.57,1.04,fanSurface.a);
    // Oyler exposures carry the cemented strata (B) and finer cuts
    // (G). Decode the two responses on off-axis fracture planes.
    vec2 veinX=vec2(cliffP.x,dip-.073*cliffP.x);
    vec2 veinZ=vec2(cliffP.z,dip+.094*cliffP.z);
    vec3 cleavage=windows.x*texture2D(chalkGrit,veinZ*vec2(.126,.117)).rgb+
     windows.z*texture2D(chalkGrit,veinX*vec2(.113,.129)).rgb+
     windows.y*texture2D(chalkGrit,slant*.118).rgb;
    // Project the wider Oyler exposure along the dip and across each
    // separate face. The marl on a shallow slide still carries fluting
    // inherited from the exposed head. A top-down gravel sample on its
    // own stretched the avalanche into a continuous pale ramp.
    vec3 fanBasis=pow(abs(chalkAxis),vec3(1.65));
    fanBasis/=dot(fanBasis,vec3(1.));
    vec2 weatherX=vec2(cliffP.x+.19*cliffP.z,dip-.051*cliffP.x);
    vec2 weatherZ=vec2(cliffP.z-.13*cliffP.x,dip+.061*cliffP.z);
    vec2 wide=fanBasis.x*texture2D(chalkGrit,weatherZ*vec2(.0362,.067)+.18).gb+
      fanBasis.z*texture2D(chalkGrit,weatherX*vec2(.047,.073)-.31).gb+
      fanBasis.y*texture2D(chalkGrit,slant*vec2(.053,.036)-.24).gb;
    vec2 breaks=clamp((wide-vec2(.262,.263))*2.2,vec2(-.48),vec2(.53));
    float rill=clamp((cleavage.g-.262)*2.25,-.34,.38);
    float strata=clamp((cleavage.b-.263)*2.46,-.40,.43);
    float patina=smoothstep(-.31,.29,.46*breaks.y+.31*strata+.11*rill-.21*channel);
    float fissure=smoothstep(.16,.58,-breaks.x-.41*rill+.44*channel);
    float iron=smoothstep(.04,.46,.85*sampleStone.r+.28*chips.g+.37*cleavage.g);
    vec3 mineral=mix(vec3(1.,.98,.98),vec3(1.02,.85,.76),iron)*
      mix(1.,grain,.54-.26*distantBed)*mix(1.,flutes,.83*veinWeight)*mix(1.,cavities,.43);
    mineral*=1.+.36*strata+.14*rill+.22*breaks.y;
    mineral*=mix(vec3(.71,.58,.54),vec3(1.12,1.14,1.20),patina);
    mineral*=mix(vec3(1.),vec3(.76,.68,.64),fissure);
    // Gravel spans a horizontal footprint. Hand its grain and lighting
    // to the two upright scan planes as the apron steepens.
    float cliffGrade=smoothstep(.10,.47,1.-abs(chalkAxis.y));
    float faceWeight=max(.78*cliffGrade,smoothstep(.08,.92,stone+.18*chips.g+.18*chips2.g+.38*breaks.y));
    float debris=clamp(1.+.49*chips.b+.37*chips2.b,.69,1.33);
    eroded=mix(vec3(1.),eroded*debris,.83);
    float washout=clamp(.27+.30*channel+.42*rubble-.21*patina+.49*fissure,0.,1.);
    eroded*=mix(vec3(1.09,1.07,1.01),vec3(.55,.47,.43),washout);
    eroded*=1.+.41*breaks.x+.26*rill;
    // Thin beds and broad ferric lenses cross the wall on the actual
    // geologic dip. Use Oyler for both boundary breakup and weathering,
    // so a pale sunlit cornice cannot wash out the whole inclined face.
    float jointHeight=dip+2.26*breaks.x+1.71*chips.r;
    vec2 seamX=vec2(cliffP.x+.08*cliffP.z,jointHeight)*vec2(.0127,.163);
    vec2 seamZ=vec2(cliffP.z-.18*cliffP.x,jointHeight)*vec2(.0149,.148);
    float sealed=windows.z*texture2D(chalkGrit,seamX).g+windows.x*texture2D(chalkGrit,seamZ).g;
    float ironLine=clamp((sealed-.262*(1.-windows.y))*4.,-.78,.57);
    float contact=smoothstep(.035,.35,1.-abs(chalkAxis.y))*(.37+.63*stone);
    float stain=smoothstep(-.46,.41,ironLine+.24*strata+.34*breaks.y);
    mineral*=mix(vec3(1.),mix(vec3(.57,.46,.40),vec3(1.08,1.05,.96),stain),contact);
    // Keep the angular floor grains visible into the transition with the
    // survey. Facies affect pigment and roughness together at the fan toe.
    float shoulderGrain=mix(.61,.93,abs(cliffSeat));
    diffuseColor.rgb*=mix(vec3(1.),mix(eroded,mineral,faceWeight),shoulderGrain);
    diffuseColor.rgb*=mix(1.,.80,contact*fissure);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.58,.52,.47),channel);
    ${wet?'diffuseColor.rgb*=mix(vec3(.82,.80,.77),vec3(.58,.61,.63),clamp(channel+.30*stone+.23*rubble,0.,1.));':''}
   `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    float geologicalRoughness=dot(chalkWeights,vec3(sides.b,top.b,faces.b));
    float porous=mix(fanSurface.b,geologicalRoughness,faceWeight)+.041*(washout-patina);
    roughnessFactor=${wet?'clamp(porous-.02-.12*channel,.66,.94)':'clamp(porous+.06,.81,.98)'};
   `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    vec3 gritXYZ=chalkWeights.x*vec3(0.,sides.g-.5,sides.r-.5)+
     chalkWeights.y*vec3(top.r-.5,0.,top.g-.5)+chalkWeights.z*vec3(faces.rg-.5,0.);
    vec2 bankResponse=mat2(.67,.742,-.742,.67)*(fanSurface.rg-.5);
    vec3 slope=mix(vec3(bankResponse.x,0.,bankResponse.y)*1.34,gritXYZ*(1.39-.48*distantBed),faceWeight);
    slope-=chalkAxis*dot(chalkAxis,slope);
    normal=normalize(normal+mat3(viewMatrix)*slope);
    // Use the measured tangent response at a second physical scale.
    // A screen derivative of the face pigment produced conspicuous
    // two-pixel squares at grazing angles and shimmer in moving views.
    ${low?'':`
    vec2 frontFold=texture2D(chalkResponse,weatherX*.072+.33).rg-vec2(.502,.464);
    vec2 sideFold=texture2D(chalkResponse,weatherZ*.059-.23).rg-vec2(.502,.464);
    vec2 groundFold=texture2D(chalkResponse,slant*.087+.71).rg-vec2(.502,.464);
    groundFold=mat2(.67,.742,-.742,.67)*groundFold;
    vec3 broadSlope=vec3(frontFold,0.)*fanBasis.z+
     vec3(0.,sideFold.y,sideFold.x)*fanBasis.x+vec3(groundFold.x,0.,groundFold.y)*fanBasis.y;
    broadSlope-=chalkAxis*dot(chalkAxis,broadSlope);
    normal=normalize(normal+mat3(viewMatrix)*broadSlope*(.63+.34*faceWeight));
    `}
   `).replace('#include <aomap_fragment>',`#include <aomap_fragment>
    float overhang=1.-smoothstep(-.64,.07,chalkAxis.y);
    float occlusion=clamp(1.-cliffOcclusion*1.12,.30,1.);
    reflectedLight.indirectDiffuse*=(1.-.20*channel-.17*overhang)*occlusion;
    reflectedLight.indirectSpecular*=occlusion;
   `);
 };
 return material;
}

function rowCount(points){
 let n=1;
 while(3*n<points.length&&points[3*n]===points[0])n++;
 return n;
}

// Each bank has its own unrolled station frame. Bend the measured
// sections and their seated fragments together onto the actual track.
function buildBanks(T,group,{track,ground},forms,material,name,spans,sideAt,debrisAt){
 const result=new T.Group(),colourAt=surveySurface(group);
 const strips=spans.length-1,origin=(spans[0]+spans.at(-1))*.5;
 result.name='Painted Rim / '+name;
 const smooth=T.MathUtils.smoothstep,mix=T.MathUtils.lerp;
 for(const [i,{p,pigment,water,idx}] of forms.entries()){
  const side=sideAt(i),range=spans.slice(i%strips,i%strips+2);
  const points=new Float32Array(p.length),colours=new Float32Array(p.length);
  const facies=new Float32Array(p.length/3*4),contact=new Uint8Array(p.length/3);
  const rubble=debrisAt(i),width=rubble?0:rowCount(p);
  let row,station;
  for(let j=0;j<p.length;j+=3){
   if(station!==p[j]){station=p[j];row=track.sample(origin+station);}
   const d=side*p[j+2],x=row.x+d*Math.cos(row.yaw),z=row.z-d*Math.sin(row.yaw);
   // The low terrain uses a wider base grid. Seal all open sides against
   // its drawn triangles too, leaving the shared cross-sections intact.
   const soil=rubble?0:ground(x,z);
   const rim=!rubble&&(j/3%width===0||(j/3+1)%width===0||
    (range[0]===spans[0]&&j<3*width)||(range[1]===spans.at(-1)&&j>=p.length-3*width));
   const height=rim?Math.min(soil-.57,row.y+p[j+1]):row.y+p[j+1];
   const cover=rubble?1:smooth(height-soil,.02,.91);
   const base=cover>.999?null:colourAt?.(x,z)??{r:.34,g:.18,b:.099};
   points[j]=x;points[j+1]=height;points[j+2]=z;
   contact[j/3]=(water[j+2]>>4)*17;
   colours[j]=mix((base?.r??0)*.55,pigment[j]/255,cover);
   colours[j+1]=mix((base?.g??0)*.58,pigment[j+1]/255,cover);
   colours[j+2]=mix((base?.b??0)*.53,pigment[j+2]/255,cover);
   for(let k=0;k<2;k++)facies[4*j/3+k]=water[j+k]/255;
   facies[4*j/3+2]=(water[j+2]&15)/15;
   facies[4*j/3+3]=rubble?-1:cover;
  }
  const order=idx.slice();
  if(side<0)for(let k=0;k<order.length;k+=3){
   const swap=order[k+1];order[k+1]=order[k+2];order[k+2]=swap;
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(points,3));
  geometry.setAttribute('color',new T.BufferAttribute(colours,3));
  geometry.setAttribute('chalkBeds',new T.BufferAttribute(facies,4));
  geometry.setAttribute('localOcclusion',new T.BufferAttribute(contact,1,true));
  geometry.setIndex(new T.BufferAttribute(order,1));
  geometry.computeVertexNormals();
  const normal=geometry.attributes.normal,vector=new T.Vector3(),support=new T.Vector3();
  for(let k=0;k<contact.length;k++){
   if(rubble||facies[4*k+3]>.999)continue;
   const x=points[k*3],z=points[k*3+2];
   support.set(ground(x-.86,z)-ground(x+.86,z),1.72,ground(x,z-.86)-ground(x,z+.86)).normalize();
   support.lerp(vector.fromBufferAttribute(normal,k),facies[4*k+3]).normalize();
   normal.setXYZ(k,support.x,support.y,support.z);
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const mesh=new T.Mesh(geometry,material);
  mesh.name=result.name+' '+(side<0?'sandstone':'marl')+' '+range[0];
  if(rubble)mesh.name+=' / debris';
  mesh.userData={range,side,debris:rubble};
  mesh.receiveShadow=true;
  mesh.castShadow=rubble;
  result.add(mesh);
 }
 // Split draw ranges share end stations. Retain a single lighting
 // normal at the weld, irrespective of the neighbouring tile's visibility.
 const joined=new T.Vector3(),adjacent=new T.Vector3();
 for(let index=1;index<forms.length;index++){
  if(index%strips===0||debrisAt(index))continue;
  const a=result.children[index-1].geometry.attributes;
  const b=result.children[index].geometry.attributes;
  const count=rowCount(forms[index].p),first=a.position.count-count;
  for(let j=0;j<count;j++){
   joined.fromBufferAttribute(a.normal,first+j);
   adjacent.fromBufferAttribute(b.normal,j);
   joined.add(adjacent).normalize();
   a.normal.setXYZ(first+j,joined.x,joined.y,joined.z);
   b.normal.setXYZ(j,joined.x,joined.y,joined.z);
  }
 }
 return result;
}

export function buildChalkNarrows(T,group,survey,raw,material){
 return buildBanks(T,group,survey,decodeTerraceArchive(raw,16),material,'Chalk Narrows',spans,
  i=>i%8<4?-1:1,i=>i>=8);
}

export function buildClaronBanks(T,group,survey,raw,material){
 const forms=decodeTerraceArchive(raw,36);
 const result=new T.Group();
 result.name='Painted Rim / Claron contacts';
 for(const [j,[name,stations]] of valleys.entries()){
  const n=stations.length-1,start=4*j*n;
  const banks=buildBanks(T,group,survey,forms.slice(start,start+4*n),material,name,stations,
   i=>i<2*n?-1:1,i=>i%(2*n)>=n);
  result.add(banks);
 }
 return result;
}

// The cactus stems were rooted when the parent survey loaded. Re-seat
// only the ones overtaken by a fan. An overhang should not teleport a
// cactus onto the rim. Move it down the same transect to a stable pocket.
export function seatClaronStems(T,group,banks,{ground,track}){
 const cuts=banks.children.flatMap(g=>g.children.filter(m=>!m.userData.debris));
 const matrix=new T.Matrix4(),cast=new T.Raycaster();
 cast.ray.direction.set(0,-1,0);
 for(const mesh of group.children){
  if(!mesh.isInstancedMesh||!mesh.name.startsWith('Saguaro /'))continue;
  let changed=false;
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,matrix);
   const p=matrix.elements,x=p[12],z=p[14];
   const near=cuts.filter(m=>{
    const {min,max}=m.geometry.boundingBox;
    return x>=min.x&&x<=max.x&&z>=min.z&&z<=max.z;
   });
   if(!near.length)continue;
   cast.ray.origin.set(x,260,z);
   const hit=cast.intersectObjects(near,false)[0];
   if(!hit||hit.point.y<=ground(x,z)+.04)continue;
   const q=track.project(x,z),row=track.sample(q.s);
   // Keep the offset of the stem in its original planting medium.
   const root=p[13]-ground(x,z);
   for(let d=Math.abs(q.lateral);d>=track.width+7;d-=1.4){
    const a=row.x+d*Math.sign(q.lateral)*Math.cos(row.yaw);
    const b=row.z-d*Math.sign(q.lateral)*Math.sin(row.yaw);
    cast.ray.origin.set(a,260,b);
    const floor=ground(a,b),under=cast.intersectObjects(cuts,false)[0];
    if(under?.point.y>floor&&(under.face.normal.y<.64||under.point.y>row.y+8.3))continue;
    p[12]=a;p[13]=Math.max(floor,under?.point.y??floor)+root-.11;p[14]=b;
    mesh.setMatrixAt(i,matrix);changed=true;
    break;
   }
  }
  if(changed){mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();}
 }
}

export async function createChalkNarrows(T,group,survey){
 const {profile,wet,low,sediment}=survey;
 const photos=canyonPhotographs(profile);
 if(!photos)return;
 const face=(stem,colour)=>coastalTexture(T,'mesa-beds/cliff-side-'+stem+(low?'-lo':'')+'.webp',colour,true);
 const [raw,atlas,albedo,relief,scarps]=await Promise.all([
  vehicleStream(archives[+low],1500000),sediment,face('colour',true),face('relief',false),
  vehicleStream(contacts[+low],2400000).catch(error=>console.warn('Claron relief unavailable',error))
 ]);
 const stone=weatheredStone(T,wet,low,photos,atlas,albedo,relief);
 const result=buildChalkNarrows(T,group,survey,raw,stone);
 if(scarps){
  try{
   const districts=buildClaronBanks(T,group,survey,scarps,stone);
   seatClaronStems(T,group,districts,survey);
   result.add(districts);
   result.userData.claron=true;
  }catch(error){console.warn('Claron banks unavailable',error);}
 }
 return result;
}
