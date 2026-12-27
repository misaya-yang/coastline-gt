// Dipped-beam geometry follows the real optical housings. The distribution
// uses angular coordinates so the cutoff holds on banks and vertical surfaces.
const angle=.64,range=84,tilt=.030;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const bell=(x,center,width)=>Math.exp(-(((x-center)/width)**2));
const toe=Math.tan(angle);
export const akinaBeamUVScale=.5/toe;

export function akinaBeam(x,y){
 // Negative X is the left side of the beam as seen from the driving position.
 // The low shoulder keeps the raised part away from oncoming traffic.
 const roadside=smooth(.012,.192,-x);
 const cutoff=.023+.016*roadside-.009*smooth(.08,.26,x);
 const edge=1.-smooth(cutoff-.0078,cutoff+.0085,y);
 const hotspot=bell(x,-.024,.179)*bell(y,cutoff-.0125,.0173);
 const lane=bell(x,-.018,.287)*bell(y,-.003,.031);
 const throwLight=bell(x,.01,.312)*bell(y,-.020,.018);
 const nearCrossfall=.52+.48*smooth(.049,.21,Math.abs(x));
 const verge=(.59+.41*roadside)*bell(x,-.091,.403)*bell(y,-.044,.083)*nearCrossfall;
 const under=bell(x,.008,.383)*bell(y,-.165,.092);
 const penumbra=.004*bell(x,-.026,.42)*bell(y,cutoff+.004,.024);
 return clamp(edge*(.72*hotspot+.324*lane+.239*throwLight+.16*verge+.029*under)+penumbra,0,1);
}

// Oren–Nayar rough diffuse return for the exposed aggregate. At grazing
// angles the observer sees illuminated stone faces looking back toward
// the lamp. Water-filled hollows suppress that return via GGX roughness.
// Keep the microfacet specular term and indirect sky contributions intact.
export function roadScatter(T,s){
 const lambert='reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';
 const rock=`
  float obsN=saturate(dot(geometryNormal,geometryViewDir));
  float slopeVar=.54*pow2(material.roughness);
  float facetA=1.-.5*slopeVar/(slopeVar+.33);
  float facetB=.45*slopeVar/(slopeVar+.09);
  float cosPlane=max(0.,dot(directLight.direction,geometryViewDir)-obsN*dotNL);
  float albedoGain=facetA+facetB*cosPlane/max(.076,max(obsN,dotNL));
  reflectedLight.directDiffuse += irradiance * BRDF_Lambert(material.diffuseColor) * albedoGain;
 `;
 const body=T.ShaderChunk.lights_physical_pars_fragment.replace(lambert,rock);
 s.fragmentShader=s.fragmentShader.replace('#include <lights_physical_pars_fragment>',()=>body);
}

function beamCookie(T){
 const width=256,height=768,bytes=new Uint8Array(width*height*4);
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){
  const x=((i+.5)*2/width-1)*toe,y=((j+.5)*2/height-1)*toe;
  const value=Math.round(255*akinaBeam(x,y)),k=(j*width+i)*4;
  bytes[k]=bytes[k+1]=bytes[k+2]=value;bytes[k+3]=255;
 }
 const map=new T.DataTexture(bytes,width,height,T.RGBAFormat);
 map.minFilter=map.magFilter=T.LinearFilter;map.generateMipmaps=false;
 map.colorSpace=T.NoColorSpace;map.needsUpdate=true;map.name='Akina / left-traffic dipped-beam profile';
 return map;
}

function fogScatter(T){
 // Additional near-ground wisps for the direct fog path. Rain resolves the
 // continuous beam through the opaque depth buffer in haruna-rain-air.mjs.
 const geometry=new T.InstancedBufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3));
 geometry.setIndex([0,1,2,1,3,2]);
 const count=35,data=new Float32Array(count*4);
 let seed=3119;
 for(let i=0;i<data.length;i++)data[i]=(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
 geometry.setAttribute('mistSeed',new T.InstancedBufferAttribute(data,4));geometry.instanceCount=count;
 const uniforms={
  scatterOrigin:{value:new T.Vector3()},scatterForward:{value:new T.Vector3()},scatterSide:{value:new T.Vector3()},
  scatterPower:{value:.027}
 };
 const material=new T.ShaderMaterial({
  uniforms,depthWrite:false,depthTest:true,transparent:true,blending:T.AdditiveBlending,
  vertexShader:`
   attribute vec4 mistSeed;
   uniform vec3 scatterOrigin,scatterForward,scatterSide;
   uniform float scatterPower;
   varying vec2 uvMist;
   varying float brightness;
   void main(){
    float reach=5.+47.*mistSeed.z;
    float side=(mistSeed.x-.5)*(1.9+.149*reach);
    vec3 p=scatterOrigin+reach*scatterForward+side*scatterSide;
    p.y+=.38*(mistSeed.y-.26)+.006*reach;
    vec4 q=viewMatrix*vec4(p,1.);
    float gap=-q.z;
    float spread=.55+.032*reach;
    q.xy+=position.xy*vec2(spread,spread*.34);
    brightness=scatterPower*smoothstep(2.,5.4,gap)*(1.-smoothstep(27.,52.,reach))*
      (1.-smoothstep(.57,1.,abs(mistSeed.x-.5)*2.))*(.61+.39*mistSeed.w);
    uvMist=position.xy;
    gl_Position=projectionMatrix*q;
   }`,
  fragmentShader:`
   varying vec2 uvMist;varying float brightness;
   void main(){
    float d=dot(uvMist,uvMist);
    float a=brightness*exp(-2.7*d)*(1.-smoothstep(.50,1.,d));
    if(a<.001)discard;
    gl_FragColor=vec4(.70,.77,.83,a);
    #include <colorspace_fragment>
   }`
 });
 const mesh=new T.Mesh(geometry,material);
 mesh.name='Akina / lamp-lit ground fog';mesh.renderOrder=4;mesh.frustumCulled=false;
 return {mesh,uniforms};
}

export function createAkinaHeadlamps(T,root,weather,halfSpacing,model){
 const map=beamCookie(T);
 // Approximate projector types fitted to these vehicles. Players may
 // drive classic warm halogen lamps or a modern, cooler HID/LED pair.
 function setCar(id,spacing){
  halfSpacing=spacing;
  const vintage=id==='930'||id==='f40';
  for(const light of lights){
   light.color.setHex(vintage?0xffebd2:id==='gtr'||id==='r8'?0xf8f6ef:0xf0f5fc);
   light.intensity=vintage?318:415;
  }
 }
 const lights=[1,-1].map(side=>{
  // Aim luminous flux at the near-to-middle horizon. Foreground stays
  // lower in the angular distribution to avoid a small overexposed patch.
  const light=new T.SpotLight(0xffffff,1,range,angle,.59,1.08);
  light.castShadow=false;light.map=map;light.shadow.camera.near=.34;light.shadow.focus=1.;
  light.name=side>0?'Player / left dipped headlamp':'Player / right dipped headlamp';
  root.add(light,light.target);return light;
 });
 setCar(model,halfSpacing);
 const scatter=weather==='fog'?fogScatter(T):null;
 if(scatter)root.add(scatter.mesh);
 const direction=new T.Vector3(),steered=new T.Vector3();
 function aim(origin,forward,side,up,bend,reduce,grade=0){
  direction.copy(forward).addScaledVector(side,bend).addScaledVector(up,grade-tilt).normalize();
  for(let i=0;i<lights.length;i++){
   const lamp=lights[i],sign=i===0?1:-1;
   lamp.position.copy(origin).addScaledVector(side,sign*halfSpacing);
   // Aim the two projectors to overlap the road at about 33 metres.
   steered.copy(direction).addScaledVector(side,-sign*.015).normalize();
   lamp.target.position.copy(lamp.position).addScaledVector(steered,37.);
   lamp.shadow.camera.up.copy(up);
  }
  if(scatter){
   const u=scatter.uniforms;
   u.scatterOrigin.value.copy(origin);u.scatterForward.value.copy(direction);u.scatterSide.value.copy(side);
   scatter.mesh.visible=!reduce;
  }
  return direction;
 }
 return {lights,map,range,aim,setCar,
  scatterVisible:()=>!!scatter?.mesh.visible,
  reduce(value){if(scatter)scatter.mesh.visible=!value;},
  dispose(){map.dispose();if(scatter){scatter.mesh.geometry.dispose();scatter.mesh.material.dispose();}}
 };
}
