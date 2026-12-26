import {alderBridge} from '../grand-crossings.mjs';

// Linear reflectance of the remaining seal and the dominant loose material.
// These are mixed with each road's photographed aggregate. The coordinates
// belong to the world, including across the split between two meshes.
const beds={
 yunling:[[.062,.059,.053],[.153,.131,.097]],
 ginestre:[[.067,.064,.060],[.166,.147,.109]],
 alpine:[[.059,.059,.060],[.134,.128,.113]],
 desert:[[.069,.053,.045],[.233,.125,.070]],
 city:[[.051,.054,.058],[.084,.086,.088]],
 forest:[[.042,.042,.041],[.098,.077,.048]],
 akina:[[.048,.049,.050],[.092,.084,.068]],
 bayin:[[.069,.061,.052],[.165,.128,.077]]
};

const surveys=new WeakMap();

// Share the shoulder's packed scan with the sealed course and unbound
// sections. The original normal map remains valid during loading. Low never
// registers a survey and keeps the previous sampler count.
export function shareEdgeSurvey(track,shoulder){
 const data={edgeSurvey:{value:shoulder.normalMap},edgeMeasured:{value:0}};
 surveys.set(track,data);
 return texture=>{
  if(texture&&texture===shoulder.normalMap){
   data.edgeSurvey.value=texture;
   data.edgeMeasured.value=1;
  }
 };
}

export function roadEdgeGLSL(shader,track){
 const data=surveys.get(track),id=track.circuitId;
 const [seal,stone]=beds[id];
 if(data){
  Object.assign(shader.uniforms,data);
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <metalnessmap_fragment>',`
   // The drainage shader reads dry roughness at this boundary.
   roughnessFactor=mix(roughnessFactor,edgeRelief.b,edgeRelief.a*.71);
   #include <metalnessmap_fragment>`)
   .replace('#include <clearcoat_normal_fragment_begin>',`
   // Normal XY was rotated from the measured plane back into world XZ.
   // Resolve before rain levels the pools.
   if(edgeRelief.a>.001){
    vec3 clast=normalize(nonPerturbedNormal+mat3(viewMatrix)*vec3(edgeRelief.x,0.,edgeRelief.y));
    normal=normalize(mix(normal,clast,edgeRelief.a));
   }
   #include <clearcoat_normal_fragment_begin>`);
 }
 return `
 ${data?`uniform sampler2D edgeSurvey;
 uniform float edgeMeasured;
 vec4 edgeRelief=vec4(0.);`:''}
// Negative margin is on the pavement. The metalled width remains fixed
// while gravel washed across a broken edge may reach the outside stripe.
vec3 gradedRoadEdge(vec3 base,vec2 metres,float margin,float loose,vec2 dx,vec2 dy){
 if(margin<${id==='forest'?'-2.38':'-.57'}||margin>2.92)return base;
 const mat2 bearing=mat2(.83,-.558,.558,.83);
 vec2 basin=bearing*metres;
 float sheet=asphaltNoise(basin*vec2(.27,.14)+vec2(19.83,4.98));
 float rake=asphaltNoise(basin*vec2(1.27,2.64)+vec2(4.83,10.53));
 float footprint=max(length(dx),length(dy));
 float resolved=1.-smoothstep(.012,.063,footprint);
 float chips=.5,grain=.5;
 if(resolved>.001){
  chips=mix(.5,asphaltNoise(metres*13.8+vec2(35.1,95.7)),resolved);
 }
 ${data?`// Two orientations of the same gravel survey at the same scale.
 // Supplying both derivatives keeps shallow views sharp without shimmer.
 float nearBed=(1.-smoothstep(.026,.154,footprint))*edgeMeasured;
 if(nearBed>.001){
  const mat2 other=mat2(.384,.923,-.923,.384);
  vec4 a=textureGrad(edgeSurvey,basin*.50,bearing*dx*.50,bearing*dy*.50);
  vec4 b=textureGrad(edgeSurvey,other*metres*.50+vec2(.27,.53),other*dx*.50,other*dy*.50);
  a.xy=transpose(bearing)*(2.*a.xy-1.);
  b.xy=transpose(other)*(2.*b.xy-1.);
  vec4 pieces=mix(a,b,smoothstep(.28,.72,sheet));
  grain=mix(.5,pieces.b,nearBed);
  chips=mix(chips,clamp(.5+1.69*(pieces.b-.5),.04,.97),.81*nearBed);
  edgeRelief=vec4(pieces.rg*.89,clamp(pieces.a+.29,.60,.94),nearBed);
 }`:''}
 // Runoff scours some sections down to the binder. Elsewhere coarse
 // particles extend beyond a shallow finger of compacted silt.
 float runout=1.08*(sheet-.5)+.56*(rake-.5)+.36*(chips-.5);
 float signedLip=margin+${id==='city'?'.48':'1.'}*runout;
 float fine=smoothstep(-.34,.62,signedLip);
 float bed=smoothstep(-.055,.14+min(.135,footprint),signedLip+.18*(chips-.5));
 float spread=max(loose,mix(fine,bed,.64));
 vec3 material=mix(vec3(${seal})*1.13,vec3(${stone}),spread);
 float value=clamp(.97+(.14+.19*spread)*(sheet-.5)+.27*(rake-.5)+.56*(chips-.5)+1.22*(grain-.5),.43,1.62);
 ${id==='forest'?`// Crushed rock extends over the last consolidated lift. Do not
 // put loose material on the elevated truss. The wash density is continuous
 // on the two separate meshes at the nominal 6.2 m edge.
 float millShelf=smoothstep(-2.32,-1.48,margin+.55*(sheet-.5)+.26*(rake-.5))*
                  (1.-smoothstep(-.58,-.14,margin));
 ${track.layout==='grand'?`millShelf*=smoothstep(${alderBridge.halfSpan}.,${alderBridge.halfSpan+7}.,abs(regionalRoadPoint.w-${alderBridge.centre}.));`:''}
 float scour=abs(fract(dot(metres,vec2(.19,.32))+.41*sheet+.2*rake)-.5);
 float streak=(1.-smoothstep(.03,.36,scour))*.24*(.4+.6*resolved);
 value*=1.+.15*(sheet-.5)-streak+.62*(chips-.5);
 base*=1.+millShelf*clamp(.16*(rake-.5)+2.*(grain-.5)+1.25*(chips-.5),-.58,.86);`:''}
 // At the common lip both surfaces use the same mixture. The actual
 // course, local soil survey and rail-foot shading take over away from it.
 float coverage=smoothstep(-.55,-.015,margin)*
  (1.-smoothstep(.08,2.92,margin+.81*(sheet-.5)));
 ${data?'edgeRelief.a*=coverage*(.47+.5*spread);':''}
 ${data&&id==='forest'?'edgeRelief.a=max(edgeRelief.a,.88*millShelf*nearBed);':''}
 return mix(base,material*value,coverage*.96);
}`;
}
