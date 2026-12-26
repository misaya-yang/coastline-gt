// Height envelope for reflections across the docks. The inner city's existing
// rectangular office lots stop at 512 m. Here we project the pitched roofs
// and tank covers of the installed, rotated harbour structures themselves.
// 2 m plan cells, 0.5 m vertical steps, two channels. Never read back the GPU.
const W=800,H=1280,X=-368,Z=-1280,cell=2;

export function quayElevations(T,district,station=[]){
 const pixels=new Uint8Array(W*H*2);
 const atlas=new T.DataTexture(pixels,W,H,T.RGFormat);
 atlas.name='Meridian / roof sections of working slips';
 atlas.minFilter=atlas.magFilter=T.LinearFilter;
 atlas.needsUpdate=true;
 district.updateWorldMatrix(true,true);
 let projected=new Float32Array(0);
 function project(mesh){
  if(!mesh.castShadow||!mesh.isMesh||mesh.isInstancedMesh)return;
  const {geometry,matrixWorld:{elements:m}}=mesh;
  const {position:p}=geometry.attributes;
  // Only horizontal covers and pitched surfaces can occupy a plan cell.
  const bound=geometry.boundingBox;
  if(!bound||bound.max.y+m[13]<4.5)return;
  if(projected.length<p.count*3)projected=new Float32Array(p.count*3);
  const v=projected;
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
   v[3*i]=(m[0]*x+m[4]*y+m[8]*z+m[12]-X)/cell-.5;
   v[3*i+1]=(m[2]*x+m[6]*y+m[10]*z+m[14]-Z)/cell-.5;
   v[3*i+2]=m[1]*x+m[5]*y+m[9]*z+m[13];
  }
  const index=geometry.index?.array;
  const straw=/brick|sheet|oxidized|oxidised/.test(mesh.name)?193:64;
  for(let i=0;i<(index?.length??p.count);i+=3){
   const a=3*(index?index[i]:i),b=3*(index?index[i+1]:i+1),c=3*(index?index[i+2]:i+2);
   const ax=v[a],ay=v[a+1],bx=v[b]-ax,by=v[b+1]-ay,cx=v[c]-ax,cy=v[c+1]-ay;
   const det=bx*cy-by*cx;
   if(det>-.12)continue;
   const x0=Math.max(0,Math.ceil(ax+Math.min(0,bx,cx))),x1=Math.min(W-1,Math.floor(ax+Math.max(0,bx,cx)));
   const y0=Math.max(0,Math.ceil(ay+Math.min(0,by,cy))),y1=Math.min(H-1,Math.floor(ay+Math.max(0,by,cy)));
   for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const f=((x-ax)*cy-(y-ay)*cx)/det,g=((y-ay)*bx-(x-ax)*by)/det;
    if(f<0||g<0||f+g>1)continue;
    const h=(1-f-g)*v[a+2]+f*v[b+2]+g*v[c+2],k=(x+W*y)*2;
    if(h<4.5||pixels[k]>=2*h)continue;
    pixels[k]=Math.min(255,Math.round(2*h));pixels[k+1]=straw;
   }
  }
 }
 // Ignore the driver's current LOD selection. The last non-empty tier has
 // the surveyed silhouette without fasteners, open hooks or moving lights.
 function visit(node){
  if(node.isLOD){
   for(let i=node.levels.length-1;i>=0;i--){
    const model=node.levels[i].object;
    if(model.isGroup&&model.children.length){model.traverse(project);break;}
   }
  }else for(const child of node.children)visit(child);
 }
 visit(district);
 for(const parcel of station){
  parcel.updateWorldMatrix(true,true);
  visit(parcel);
 }
 return atlas;
}

const survey= /* glsl */ `
uniform sampler2D quayRoofs;
vec2 quayRoofAt(vec2 p){
 vec2 uv=(p-vec2(${X}.,${Z}.))/vec2(${cell*W}.,${cell*H}.);
 return textureLod(quayRoofs,uv,0.).rg*vec2(127.5,1.);
}`;

const reflected= /* glsl */ `
vec3 portEye=normalize(vViewPosition)*mat3(viewMatrix);
vec3 portNormal=normal*mat3(viewMatrix);
vec3 portPoint=cameraPosition-vViewPosition*mat3(viewMatrix);
vec3 portRay=reflect(-portEye,portNormal);
float portRange=length(vViewPosition);
float aperture=1.-smoothstep(94.,222.,portRange);
if(aperture>.01&&abs(portNormal.y)<.32){
 // Lateral distortion is constant on each piece of rolled plate glass.
 // Subtle changes follow pane repairs rather than changing with the camera.
 vec2 paneCentre=floor(vec2(portPoint.x+portPoint.z,portPoint.y)*vec2(.56,.39));
 float finish=fract(dot(paneCentre,vec2(.3913,.8111)));
 portRay.y+=(finish-.5)*.019;
 float distanceAlong=4.;
 vec4 hit=vec4(0.);
 for(int k=0;k<15;k++){
  vec3 q=portPoint+portRay*distanceAlong;
  if(q.y<1.7||q.y>71.)break;
  vec2 roof=quayRoofAt(q.xz);
  if(q.y<roof.x){
   float course=fract((roof.x-q.y)/4.);
   float hatch=smoothstep(.28,.41,abs(course-.52));
   vec3 brick=mix(vec3(.14,.145,.124),vec3(.186,.105,.062),roof.y);
   hit=vec4(brick*(.43+.57*hatch),smoothstep(0.,1.7,roof.x-q.y));
   break;
  }
  distanceAlong+=min(13.,2.6+.223*distanceAlong);
 }
 float glancing=pow(1.-clamp(dot(portNormal,portEye),0.,1.),5.);
 vec3 reflectedColour=(.07+.87*glancing)*hit.rgb;
 outgoingLight=max(vec3(0.),outgoingLight+aperture*hit.a*(reflectedColour-.90*reflectedLight.indirectSpecular));
}`;

// Measure the nearby solid angle at a few metre scales around foundations.
// This is diffuse occlusion only. The site's surveyed sun and moving shadow
// remain directional, with no shadow baked into the wall photography.
const paving= /* glsl */ `
vec3 yardPoint=cameraPosition-vViewPosition*mat3(viewMatrix);
vec3 yardN=normal*mat3(viewMatrix);
if(yardN.y>.36&&yardPoint.y<11.){
 vec2 yard=yardPoint.xz;
 vec2 r=vec2(2.1,1.2);
 vec4 heights=vec4(quayRoofAt(yard+r).x,quayRoofAt(yard-r).x,
                  quayRoofAt(yard+vec2(r.y,-r.x)).x,quayRoofAt(yard+vec2(-r.y,r.x)).x);
 vec4 access=smoothstep(vec4(1.),vec4(7.),heights-yardPoint.y);
 float enclosure=dot(access,vec4(.25));
 float toe=smoothstep(1.,7.,quayRoofAt(yard).x-yardPoint.y);
 float contact=(.43*enclosure+.22*toe)*(1.-smoothstep(110.,240.,length(vViewPosition)));
 outgoingLight*=1.-contact;
}`;

function install(material,map,glass){
 const previous=material.onBeforeCompile.bind(material);
 const key=material.customProgramCacheKey.bind(material);
 // A material property, so releaseWorld sees and disposes the shared map.
 material.quayRoofs=map;
 material.customProgramCacheKey=()=>key()+(glass?'/quay-return':'/quay-contact');
 material.onBeforeCompile=(s,renderer)=>{
  previous(s,renderer);
  s.uniforms.quayRoofs={value:map};
  s.fragmentShader=survey+'\n'+s.fragmentShader.replace('#include <opaque_fragment>',
   '{\n'+(glass?reflected:paving)+'\n}\n#include <opaque_fragment>');
 };
 material.needsUpdate=true;
}

export function lightWorkingQuays(T,district,materials){
 // The Rail Gate is shared with the classic circuit, so its lots live on
 // the parent, outside the grand route's additional harbour group.
 const station=[];
 district.parent?.traverse(o=>{if(o.userData.railwayParcel)station.push(o);});
 const atlas=quayElevations(T,district,station);
 const windows=new Set([materials.glass]);
 for(const group of [district,...station])group.traverse(obj=>{
  if(obj.isMesh&&obj.parent.userData.meridianWorks&&obj.name.endsWith(' / glass'))windows.add(obj.material);
 });
 for(const material of windows)install(material,atlas,true);
 install(materials.concrete,atlas,false);
 return ground=>{
  if(ground.quayRoofs!==atlas)install(ground,atlas,false);
 };
}
