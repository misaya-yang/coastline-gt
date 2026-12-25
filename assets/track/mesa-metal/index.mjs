// Red Mesa treatment of the existing, collision-aligned W-beam. All dimensions
// below are metres. Sources for the metal finish and hardware are in CREDITS.md.
const beamName='W-beam / formed galvanized roadside barriers';
const installed=new WeakMap();
const mix=(a,b,t)=>a+(b-a)*t;
const keyGeometry='mesa-metal-microsurface-v1';

function metalFilm(T,mat){
 const compile=mat.onBeforeCompile,key=mat.customProgramCacheKey;
 mat.onBeforeCompile=function(shader,renderer){
  compile.call(this,shader,renderer);
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>',`#include <common>
float mesaSteelHash(vec2 cell){
 vec3 p=fract(vec3(cell.xyx)*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);
}
float mesaSteelCloud(vec2 p){
 vec2 q=floor(p), f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mesaSteelHash(q),mesaSteelHash(q+vec2(1.,0.)),f.x),
            mix(mesaSteelHash(q+vec2(0.,1.)),mesaSteelHash(q+1.),f.x),f.y);
}`)
   .replace('#include <alphamap_fragment>',`#include <alphamap_fragment>
float mesaSteelS=vMapUv.x/.53, mesaSteelT=vMapUv.y/.52;
float mesaSteelZone=1.-smoothstep(78.,170.,length(vViewPosition));
vec2 mesaSteelM=vec2(mesaSteelS,mesaSteelT*.371);
float mesaSteelH=0.,mesaSteelDirt=0.,mesaSteelAbrasion=0.;
if(mesaSteelZone>0.){
 float weather=mesaSteelCloud(mesaSteelM*vec2(.30,8.3)+vec2(10.87,13.91));
 float spray=mesaSteelCloud(mesaSteelM*vec2(2.6,16.));
 float oxide=mesaSteelCloud(mesaSteelM*vec2(11.9,52.)+vec2(16.4,-3.7));
 float grit=smoothstep(.32,.81,weather*.73+spray*.27);
 float fold=1.-smoothstep(.02,.55,mesaSteelT+.19*(spray-.56));
 mesaSteelDirt=mesaSteelZone*fold*grit*.54;
 float chalk=mesaSteelZone*(.17+.18*weather)*smoothstep(.20,.78,spray);
 float peel=mesaSteelZone*smoothstep(.59,.81,oxide)*smoothstep(.55,.91,weather)*.32;
 // Dents are sparse enough to read as old contact and handling marks,
 // localized at either exposed crown. No regular polished edge or damage holes.
 float cell=floor(mesaSteelS/5.7);
 float h=mesaSteelHash(vec2(cell,8.91));
 float c=mix(.15,.87,mesaSteelHash(vec2(cell,11.13)));
 float crest=mesaSteelHash(vec2(cell,1.37))<.5?.34:.77;
 float station=(fract(mesaSteelS/5.7)-c)*5.7;
 float v=mesaSteelT-crest-.028*sin(8.*station+h*6.);
 float localDent=(1.-smoothstep(.09,.37,abs(station)))*(1.-smoothstep(.035,.161,abs(v)));
 localDent*=smoothstep(.63,.94,h)*mesaSteelZone;
 mesaSteelAbrasion=localDent*(.37+.63*spray);
 mesaSteelH=-localDent*.0033+peel*.00027;
 float zinc=mesaSteelCloud(mesaSteelM*vec2(61.,84.));
 float fleck=(zinc-.5)*(1.-smoothstep(.011,.048,length(fwidth(mesaSteelM))));
 diffuseColor.rgb*=1.+.21*fleck+.12*(oxide-.5);
 mesaSteelAbrasion+=.17*abs(fleck);
 diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.92,.953,.99),mesaSteelZone*.43);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.193,.161,.132)*(.78+.22*spray),mesaSteelDirt);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.335,.321,.292),chalk*.26);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.211,.122,.073),peel);
 diffuseColor.rgb*=1.-mesaSteelAbrasion*.20;
}`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
roughnessFactor=clamp(roughnessFactor+.10*mesaSteelDirt+.17*mesaSteelAbrasion,.38,.94);`)
   .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
metalnessFactor*=1.-.63*mesaSteelDirt-.31*mesaSteelAbrasion;`)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
vec3 mx=dFdx(-vViewPosition),my=dFdy(-vViewPosition);
vec3 rx=cross(my,normal),ry=cross(normal,mx);
float det=dot(mx,rx);
vec3 grad=(rx*dFdx(mesaSteelH)+ry*dFdy(mesaSteelH))*sign(det);
normal=normalize(max(abs(det),1.e-8)*normal-grad);`);
 };
 mat.customProgramCacheKey=function(){return key.call(this)+'|'+keyGeometry;};
 mat.needsUpdate=true;
}

function edgeDust(T,mat,track,shoulder){
 const compile=mat.onBeforeCompile,key=mat.customProgramCacheKey;
 const across=shoulder?2:2.1, along=track.length/Math.round(track.length/across);
 mat.onBeforeCompile=function(shader,renderer){
  compile.call(this,shader,renderer);
  shader.uniforms.mesaDustDimensions={value:new T.Vector3(across,along,track.width)};
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nuniform vec3 mesaDustDimensions; varying vec4 mesaDustLocation;')
   .replace('#include <begin_vertex>',`#include <begin_vertex>
   mesaDustLocation=vec4(position.xz, uv * mesaDustDimensions.xy);`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
   uniform vec3 mesaDustDimensions;
   varying vec4 mesaDustLocation;
   float mesaDustRnd(vec2 p){vec3 q=fract(vec3(p.xyy)*.1031);q+=dot(q,q.yxz+33.33);return fract((q.y+q.x)*q.z);}
   float mesaDustField(vec2 p){vec2 q=floor(p),u=fract(p);u=u*u*(3.-2.*u);return mix(mix(mesaDustRnd(q),mesaDustRnd(q+vec2(1.,0.)),u.x),mix(mesaDustRnd(q+vec2(0.,1.)),mesaDustRnd(q+1.),u.x),u.y);}`)
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   float mesaPowder=0.;
   float mesaDustFade=1.-smoothstep(67.,152.,length(vViewPosition));
   if(mesaDustFade>0.){
    float mesaOff=abs(mesaDustLocation.z)-mesaDustDimensions.z;
    float drift=mesaDustField(mesaDustLocation.xy*vec2(.105,.078)+vec2(-3.1,17.));
    float wind=mesaDustField(mesaDustLocation.xy*vec2(.41,.24)+vec2(4.5,8.81));
    float traces=smoothstep(.40,.78,drift*.60+wind*.40);
    float bank=smoothstep(.03,.49,mesaOff+.20*drift)* (1.-smoothstep(1.45,2.37,mesaOff));
    float ingress=(1.-smoothstep(-.33,.25,abs(mesaOff+.045)-.20*(wind-.48)))*traces*.43;
    mesaPowder=mesaDustFade*(bank*traces*.65+ingress);
    float damp=smoothstep(.42,.82,roughness);
    float grit=mesaDustField(mesaDustLocation.xy*28.1);
    vec3 powder=vec3(.266,.166,.098)*(.75+.35*grit)*mix(.59,1.,damp);
    diffuseColor.rgb=mix(diffuseColor.rgb,powder,mesaPowder*.43);
    roughnessFactor=mix(roughnessFactor,.95,mesaPowder*.35*damp);
   }`);
 };
 mat.customProgramCacheKey=function(){return key.call(this)+'|mesa-metal-dust-'+Number(shoulder);};
 mat.needsUpdate=true;
}

function lensMaterial(T){
 const mat=new T.MeshStandardMaterial({color:0xffffff,roughness:.38,metalness:0,envMapIntensity:.50});
 mat.onBeforeCompile=s=>{
  s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
   #if NUM_SPOT_LIGHTS > 0
    vec3 returnRay=normalize(vViewPosition);
    for(int lamp=0;lamp<NUM_SPOT_LIGHTS;lamp++){
     IncidentLight flash;
     getSpotLightInfo(spotLights[lamp],-vViewPosition,flash);
     if(flash.visible){
      float aperture=smoothstep(.964,.999,dot(returnRay,flash.direction));
      float incidence=smoothstep(.18,.65,dot(normal,flash.direction));
      outgoingLight+=diffuseColor.rgb*min(vec3(1.28),flash.color)*aperture*incidence*.38;
     }
    }
   #endif
   #include <opaque_fragment>`);
 };
 mat.customProgramCacheKey=()=>'mesa-roadside-prismatic-return';
 return mat;
}

function readProfiles(geometry){
 const {uv,position,color,railRunOrigin}=geometry.attributes;
 if(!railRunOrigin||!uv||!color)return [];
 let n=1;
 while(n<uv.count && uv.getX(n)===uv.getX(0))n++;
 if(n<4||n>24||uv.count%n!==0)return [];
 const runs=[];
 for(let i=0;i<position.count;){
  const origin=railRunOrigin.getX(i),rows=[];
  do{ rows.push({i,s:uv.getX(i)/.53});i+=n; }while(i<position.count&&railRunOrigin.getX(i)===origin);
  if(rows.length>1)runs.push({origin,side:Math.sign(origin),rows,n});
 }
 return runs;
}

function addAttachments(T,track,beam,runs){
 const root=new T.Group();root.name='Red Mesa / rolled laps and roadside delineators';
 const {position,color,uv}=beam.geometry.attributes;
 const mushroom=new T.LatheGeometry([
  new T.Vector2(0,-.0009),new T.Vector2(.016,-.0009),new T.Vector2(.0181,.0008),
  new T.Vector2(.0171,.0032),new T.Vector2(.0128,.0061),new T.Vector2(.0051,.0071),new T.Vector2(0,.0074)
 ],10);
 const bracket=new T.BoxGeometry(1,1,1),lens=new T.PlaneGeometry(1,1);
 const boltMaterial=new T.MeshStandardMaterial({color:0xffffff,metalness:.76,roughness:.47,envMapIntensity:.76});
 const backing=new T.MeshStandardMaterial({color:0xffffff,metalness:.51,roughness:.73,envMapIntensity:.64});
 const reflective=lensMaterial(T);
 const palette=[0xa3a6a0,0xa9aca5,0x8d9089,0xadb0a6].map(x=>new T.Color(x));
 const lenses=[0xe1d4a2,0xdbd8c7,0xa22d1c].map(x=>new T.Color(x));
 const boot=new T.Color(0x494c45),mount=new T.Color(0x8a8d80);
 const groups=new Map();
 const up=new T.Vector3(0,1,0),front=new T.Vector3(0,0,1);
 const obj=new T.Object3D(),q=new T.Quaternion();
 function sector(s){
  const key=Math.floor(s/108);
  if(!groups.has(key))groups.set(key,{key,p:[],uv:[],col:[],origin:[],index:[],instances:new Map()});
  return groups.get(key);
 }
 function placed(tile,type,p,rotation,scale,tint){
  obj.position.copy(p);obj.quaternion.copy(rotation);obj.scale.set(...scale);obj.updateMatrix();
  const row=tile.instances.get(type)??[];
  row.push([obj.matrix.clone(),tint]);tile.instances.set(type,row);
 }
 function profileAt(run,s,band){
  const rows=run.rows;
  let lo=0,hi=rows.length-1;
  while(hi-lo>1){const i=(lo+hi)>>1;if(rows[i].s<=s)lo=i;else hi=i;}
  const u=Math.max(0,Math.min(1,(s-rows[lo].s)/(rows[hi].s-rows[lo].s)));
  const j=Math.floor(band),j2=Math.min(run.n-1,j+1),v=band-j;
  function lookup(a){
   const r=rows[lo].i,l=rows[hi].i;
   return [mix(mix(a.getX(r+j),a.getX(r+j2),v),mix(a.getX(l+j),a.getX(l+j2),v),u),
    mix(mix(a.getY(r+j),a.getY(r+j2),v),mix(a.getY(l+j),a.getY(l+j2),v),u),
    a.itemSize>=3?mix(mix(a.getZ(r+j),a.getZ(r+j2),v),mix(a.getZ(l+j),a.getZ(l+j2),v),u):0];
  }
  return {p:new T.Vector3(...lookup(position)),c:lookup(color),v:lookup(uv)[1]};
 }
 function inward(run,s){
  const angle=track.sample(s).yaw;
  return new T.Vector3(-run.side*Math.cos(angle),0,run.side*Math.sin(angle));
 }
 function lap(run,s){
  const tile=sector(s),row=tile.p.length/3,dir=-run.side;
  // 50 mm beyond the two columns set 216 mm apart. The additional two
  // rings close the traffic-facing lip at the thickness of the lapped sheet.
  const cross=[[-.162,.0027],[0,.0035],[.162,.0035],[.163,.0005]];
  for(const [i,[x,depth]] of cross.entries()){
   const along=s+x*dir,normal=inward(run,along);
   for(let band=0;band<run.n;band++){
    const a=profileAt(run,along,band);
    a.p.addScaledVector(normal,depth);
    const lapTone=[.97,1.025,.94,.73][i]+.028*Math.sin(s*.16+band*.22);
    tile.p.push(...a.p);tile.uv.push(along*.53,a.v);tile.col.push(...a.c.map(v=>v*lapTone));tile.origin.push(run.origin);
   }
  }
  for(let j=0;j<3;j++)for(let k=0;k<run.n-1;k++){
   const a=row+j*run.n+k,b=a+run.n;
   if(dir>0)tile.index.push(a,a+1,b,a+1,b+1,b);
   else tile.index.push(a,b,a+1,a+1,b,b+1);
  }
  for(const d of [-.108,.108])for(const b of [1.26,2.48,4.42,5.54]){
   const station=s+d,aim=inward(run,station);
   const high=profileAt(run,station,b+.10).p,low=profileAt(run,station,b-.10).p;
   const left=profileAt(run,station-.025,b).p,right=profileAt(run,station+.025,b).p;
   const normal=right.sub(left).cross(high.sub(low)).normalize();
   if(normal.dot(aim)<0)normal.negate();
   const pt=profileAt(run,station,b).p.addScaledVector(aim,.0034);
   q.setFromUnitVectors(up,normal);
   placed(tile,'bolts',pt,q,[1,1,1],palette[(Math.floor(s/8.4)+(b>3?1:0))%palette.length]);
  }
 }
 function guide(run,s){
  const tile=sector(s),center=profileAt(run,s,run.n-1).p;
  const yaw=track.sample(s).yaw,traffic=-run.side;
  const look=new T.Vector3(-Math.sin(yaw)*traffic,0,-Math.cos(yaw)*traffic).addScaledVector(inward(run,s),.28).normalize();
  q.setFromUnitVectors(front,look);
  const normal=inward(run,s);
  const base=center.clone().addScaledVector(normal,.008);
  placed(tile,'boots',base.clone().add(new T.Vector3(0,.017,0)),q,[.053,.059,.014],mount);
  base.y+=.048;
  placed(tile,'boots',base,q,[.047,.044,.014],boot);
  const tone=run.side>0?lenses[0]:lenses[1];
  placed(tile,'lenses',base.clone().addScaledVector(look,.0073),q,[.041,.037,1],tone);
  q.setFromUnitVectors(front,look.clone().negate());
  placed(tile,'lenses',base.clone().addScaledVector(look,-.0073),q,[.041,.037,1],lenses[2]);
 }
 for(const run of runs){
  const start=Math.abs(run.origin)-1,last=run.rows.at(-1).s;
  for(let s=start+5.8;s<last-3.5;s+=8.4)lap(run,s);
  for(let s=start+8.7;s<last-5.2;){
   guide(run,s);
   const a=track.sample(s-9).yaw,b=track.sample(s+9).yaw;
   const curvature=Math.abs(Math.atan2(Math.sin(b-a),Math.cos(b-a)));
   s+=curvature>.16?18.9:34.6;
  }
 }
 const specifications={bolts:[mushroom,boltMaterial],boots:[bracket,backing],lenses:[lens,reflective]};
 for(const tile of groups.values()){
  if(tile.p.length){
   const geo=new T.BufferGeometry();
   for(const [name,values,size]of [['position',tile.p,3],['uv',tile.uv,2],['color',tile.col,3],['railRunOrigin',tile.origin,1]]){
    geo.setAttribute(name,new T.Float32BufferAttribute(values,size));
   }
   geo.setIndex(tile.index);geo.computeVertexNormals();geo.computeBoundingSphere();
   const sheet=new T.Mesh(geo,beam.material);
   sheet.name='Red Mesa / lapped zinc sheet joints';sheet.receiveShadow=true;root.add(sheet);
  }
  const p=track.sample((tile.key+.5)*108),lod=new T.LOD(),details=new T.Group();
  lod.position.set(p.x,p.y,p.z);details.position.copy(lod.position).negate();
  for(const [type,rows] of tile.instances){
   const [geometry,mat]=specifications[type];
   const mesh=new T.InstancedMesh(geometry,mat,rows.length);
   mesh.name='Red Mesa / '+type;mesh.receiveShadow=true;
   rows.forEach(([matrix,tint],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,tint);});
   mesh.computeBoundingSphere();details.add(mesh);
  }
  lod.addLevel(details,0);lod.addLevel(new T.Group(),typeRange(tile),.1);root.add(lod);
 }
 return root;
}

function typeRange(tile){return tile.instances.has('lenses')?195:145;}

function suppressOriginalAttachments(T,track){
 const hardware=new Set(['Rail seam shoulder bolts','Stud washers']);
 const oldMarkers=new Set(['Black reflector bezels','Oxblood red retroreflectors','Glass studs and face reflectors']);
 const matrix=new T.Matrix4(),world=new T.Matrix4(),zero=new T.Matrix4().makeScale(0,0,0),p=new T.Vector3();
 track.root.updateWorldMatrix(false,true);
 track.root.traverse(mesh=>{
  if(!mesh.isInstancedMesh||(!hardware.has(mesh.name)&&!oldMarkers.has(mesh.name)))return;
  let change=false;
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,matrix);p.setFromMatrixPosition(world.multiplyMatrices(mesh.matrixWorld,matrix));
   const at=track.project(p.x,p.z),d=Math.abs(at.lateral),dy=p.y-at.y;
   if(oldMarkers.has(mesh.name)&&!(dy>.38&&dy<.63&&d>7.68&&d<8.21&&track.hasRail(at.s,Math.sign(at.lateral))))continue;
   mesh.setMatrixAt(i,zero);change=true;
  }
  if(change)mesh.instanceMatrix.needsUpdate=true;
 });
}

export async function weatherMesaMetal(T,track){
 if(track?.circuitId!=='desert'||!track.root)return false;
 if(installed.has(track))return installed.get(track);
 const run=(async()=>{
  const beam=track.root.getObjectByName(beamName);
  if(!beam?.material?.isMeshStandardMaterial)return false;
  const runs=readProfiles(beam.geometry);
  if(!runs.length)return false;
  const fittings=addAttachments(T,track,beam,runs);
  const finishes=new Map();
  track.root.traverse(o=>{
   if(!o.isMesh||!o.material?.isMeshStandardMaterial)return;
   if(o.userData.drivingSurface==='asphalt')finishes.set(o.material,false);
   else if(o.name.startsWith('Sealed road shoulder /'))finishes.set(o.material,true);
  });
  metalFilm(T,beam.material);
  for(const [mat,shoulder] of finishes)edgeDust(T,mat,track,shoulder);
  suppressOriginalAttachments(T,track);
  track.root.add(fittings);
  return true;
 })();
 installed.set(track,run);
 return run;
}
