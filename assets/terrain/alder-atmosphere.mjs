// Alder Mill's rain volume follows its rendered terrain, wet banks, and
// canopy. An RGBA8 field supplies ground height, drainage, canopy and sky
// opening with one texture binding and no extra render pass.
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const lerp=(a,b,t)=>a+(b-a)*t;
const smooth=(lo,hi,x)=>{const f=clamp((x-lo)/(hi-lo));return f*f*(3-2*f);};
const limits=[-30,229];
export const alderHorizon=[.185,.224,.248];
const waterLevel=x=>13+3*Math.sin(.005*x);
const creekLine=x=>12+.22*x+36*Math.sin(.0091*x);
const slopeDirections=[[1,0],[0,1],[-1,0],[0,-1],[.707,.707],[-.707,.707],[-.707,-.707],[.707,-.707]];

export function buildAlderAirField(track,ground,canopy,{low=false}={}){
 const size=low?64:96,data=new Uint8Array(size*size*4),cover=new Float32Array(size*size);
 let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
 for(let s=0;s<track.length;s+=23){
  const {x,z}=track.sample(s);
  minX=Math.min(minX,x);maxX=Math.max(maxX,x);
  minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z);
 }
 minX-=405;minZ-=405;maxX+=405;maxZ+=405;
 const dx=(maxX-minX)/size,dz=(maxZ-minZ)/size;
 // Query the rendered terrain once per texel. Broad relief then comes from
 // the exact same lattice, even on an older regional mesh with costly queries.
 const heights=new Float32Array(size*size);
 for(let z=0;z<size;z++)for(let x=0;x<size;x++)heights[x+z*size]=ground(minX+(x+.5)*dx,minZ+(z+.5)*dz);
 function height(x,z){
  const u=clamp(x,0,size-1),v=clamp(z,0,size-1),a=Math.min(size-2,Math.floor(u)),b=Math.min(size-2,Math.floor(v));
  const k=a+b*size;
  return lerp(lerp(heights[k],heights[k+1],u-a),lerp(heights[k+size],heights[k+size+1],u-a),v-b);
 }
 for(const {x,z,height,width=height*.82} of canopy){
  const radius=width*.35+3.7,cx=(x-minX)/dx,cz=(z-minZ)/dz;
  const rx=radius/dx,rz=radius/dz;
  for(let j=Math.max(0,Math.floor(cz-rz));j<Math.min(size,Math.ceil(cz+rz));j++){
   for(let i=Math.max(0,Math.floor(cx-rx));i<Math.min(size,Math.ceil(cx+rx));i++){
    const r2=((i+.5-cx)/rx)**2+((j+.5-cz)/rz)**2,k=j*size+i;
    cover[k]+=(1-cover[k])*.89*(1-smooth(.08,1,r2));
   }
  }
 }
 for(let z=0;z<size;z++)for(let x=0;x<size;x++){
  const px=minX+(x+.5)*dx,pz=minZ+(z+.5)*dz,k=x+z*size,y=heights[k];
  let basin=0,wall=0,drop=0;
  for(const [ux,uz] of slopeDirections){
   const rise=height(x+ux*46/dx,z+uz*46/dz)-y;
   const ridge=height(x+ux*106/dx,z+uz*106/dz)-y;
   basin+=.75*rise+.25*ridge;
   drop+=Math.max(0,-rise);
   wall+=smooth(2,44,Math.max(rise,.62*ridge));
  }
  const distance=Math.abs(pz-creekLine(px)),water=waterLevel(px);
  const river=(1-smooth(12,58,distance))*(1-smooth(1.6,21,y-water))*smooth(-21,-9,y-water);
  const ravine=smooth(.8,19,basin/8)*(1-smooth(2.1,12,drop/8));
  const wash=Math.max(river*.94,ravine*.95);
  const open=clamp(1-.62*wall/8-.41*cover[k],.18,1);
  const byte=v=>Math.round(255*clamp(v));
  data.set([byte((y-limits[0])/limits[1]),byte(wash),byte(cover[k]),byte(open)],k*4);
 }
 const region=new Float32Array([minX,minZ,1/(maxX-minX),1/(maxZ-minZ)]);
 function sample(x,z){
  const p=clamp((x-minX)/dx-.5,0,size-1),q=clamp((z-minZ)/dz-.5,0,size-1);
  const a=Math.min(size-2,Math.floor(p)),b=Math.min(size-2,Math.floor(q));
  const f=p-a,g=q-b,offset=(a+b*size)*4;
  const cells=Array.from({length:4},(_,k)=>lerp(lerp(data[offset+k],data[offset+4+k],f),
   lerp(data[offset+size*4+k],data[offset+size*4+4+k],f),g)/255);
  return {ground:limits[0]+cells[0]*limits[1],drainage:cells[1],cover:cells[2],open:cells[3]};
 }
 return {size,data,region,sample};
}

// Used by the placement regression and mirrored by the fragment program.
export function alderAirLayer(site,y,front=.5){
 const agl=Math.max(0,y-site.ground+1.6);
 const wet=site.drainage*(.45+.65*front);
 const canopy=site.cover*(1-smooth(4,23,agl));
 const bank=wet*Math.exp(-agl/(7+8*site.drainage));
 const base=104+33*front-site.drainage*12;
 const cloud=smooth(base-38,base+13,y)*(.34+.66*front);
 const extinction=.18+.26*front+1.8*bank+.88*cloud+.17*canopy;
 const light=lerp(.52,1.07,site.open)*(1-.24*canopy);
 return {extinction,light,bank,cloud};
}

const stormCells=`
float alderNoise(vec2 p){
 vec2 a=floor(p),t=fract(p);t=t*t*(3.-2.*t);
 vec4 h=fract(vec4(dot(a,vec2(.1031,.0973)))+vec4(0.,.1031,.0973,.2004));
 h*=h+33.33;h=fract(h*h);
 return mix(mix(h.x,h.y,t.x),mix(h.z,h.w,t.x),t.y);
}
float alderFront(vec2 p,float time){
 vec2 drift=p-vec2(1.18,.52)*time;
 float sheet=alderNoise(drift*vec2(.0039,.0028)+vec2(8.6,2.1));
 float eddy=alderNoise(drift*.012+vec2(1.3,17.7));
 return smoothstep(.12,.81,.72*sheet+.28*eddy);
}`;

const samples=`
uniform sampler2D alderField;
uniform vec4 alderFieldRegion;
uniform float alderFrontClock,alderFieldReady;
${stormCells}
vec2 alderVolume(vec3 p){
 vec4 field=vec4(.19,.17,.20,.81);
 if(alderFieldReady>.5){
   vec2 uv=(p.xz-alderFieldRegion.xy)*alderFieldRegion.zw;
   float edge=1.-smoothstep(.41,.50,max(abs(uv.x-.5),abs(uv.y-.5)));
   field=mix(field,texture2D(alderField,clamp(uv,0.,1.)),edge);
 }
 float front=alderFront(p.xz,alderFrontClock);
 float agl=max(0.,p.y-(-30.+229.*field.r)+1.6);
 float shelter=field.b*(1.-smoothstep(4.,23.,agl));
 float bank=field.g*(.45+.65*front)*exp(-agl/(7.+8.*field.g));
 float base=104.+33.*front-field.g*12.;
 float cloud=smoothstep(base-38.,base+13.,p.y)*(.34+.66*front);
 float extinction=.18+.26*front+1.8*bank+.88*cloud+.17*shelter;
 float light=mix(.52,1.07,field.a)*(1.-.24*shelter);
 return vec2(extinction,extinction*light);
}
`;

export function alderAtmosphere(low=false,{T}={}){
 const clock={value:0},ready={value:0},region={value:new Float32Array([0,0,1,1])};
 const placeholder=T?new T.DataTexture(new Uint8Array([48,43,51,207]),1,1,T.RGBAFormat):null;
 if(placeholder)placeholder.needsUpdate=true;
 const field={value:placeholder};
 const code=source=>samples+source.replace('float f=1.-exp(-clamp(tau,0.,12.));',`
  vec2 column;
  ${low?`
  float spread=.26*smoothstep(64.,120.,range);
  if(range>64.)column=.5*(alderVolume(cameraPosition+(.50-spread)*ray)+alderVolume(cameraPosition+(.50+spread)*ray));
  else column=alderVolume(cameraPosition+.50*ray);`:`
  column=alderVolume(cameraPosition+.50*ray);
  if(range>52.){
   vec2 wide=column*.44+.28*(alderVolume(cameraPosition+.1127*ray)+alderVolume(cameraPosition+.8873*ray));
   column=mix(column,wide,smoothstep(52.,120.,range));
  }`}
  float volumeTau=max(range-5.,0.)*.00169*column.x;
  tau+=volumeTau;
  float f=1.-exp(-clamp(tau,0.,12.));`).replace('air*=1.-coastAirShelter*inStand;',`
  // Blend the source radiance with the same density weights as extinction.
  // Canopy shade fades naturally as the far haze tends to the visible ceiling.
  float incident=column.y/max(column.x,.01);
  float shaded=smoothstep(.06,.56,f)*(1.-smoothstep(325.,1160.,range));
  air*=mix(1.,incident,shaded);
  #ifdef TONE_MAPPING
   air=toneMapping(air);
  #endif`);
 return {
  key:low?'|alder-storm-low':'|alder-storm',
  uniforms:{alderField:field,alderFieldRegion:region,alderFrontClock:clock,alderFieldReady:ready},
  code,
  tune(U){
   U.coastAirLayer.value.set(12,1/68,.74,3.5);
   U.coastAirRho.value=.00059;
   U.coastAirSky.value.setRGB(...alderHorizon);
   U.coastAirLight.value.copy(U.coastAirSky.value).multiplyScalar(1.13);
   U.coastAirShelter.value=0;
   U.coastAirSunK.value=.12;
   U.coastWxIBL.value.x=0;
  },
  update(time){clock.value=Number.isFinite(time)?time:0;},
  configure(engine,atlas){
   const texture=new engine.DataTexture(atlas.data,atlas.size,atlas.size,engine.RGBAFormat);
   texture.name='Alder rain / topography, drainage and vegetation';
   texture.colorSpace=engine.NoColorSpace;
   texture.minFilter=texture.magFilter=engine.LinearFilter;
   texture.generateMipmaps=false;texture.needsUpdate=true;
   field.value?.dispose();field.value=texture;region.value=atlas.region;ready.value=1;
  }
 };
}

export const alderCloudCeiling=`
 uniform sampler2D wxCapture;
 uniform vec3 wxSun,wxGround,alderSkyHorizon;
 varying vec3 wxDir;uniform float wxClock;
 ${stormCells}
 void main(){
  vec3 d=normalize(wxDir);
  float h=max(0.,d.y);
  float u=atan(d.z,d.x)*.159154943+.5+wxSun.x;
  vec3 encoded=texture2D(wxCapture,vec2(u+wxClock*.00012,asin(clamp(h,0.,1.))*.63662)).rgb;
  vec3 photo=(exp2(encoded*7.6)-1.)*.2*wxSun.y;
  float luma=dot(photo,vec3(.2126,.7152,.0722));
  photo*=1./(1.+max(0.,luma-.31)*1.7);
  // The lower cloud deck rolls on the same slow front as the rain volume.
  // Its directional light is broad enough to agree with the overcast probe.
  vec2 horizonRay=normalize(d.xz+vec2(.0001))*620.;
  vec2 samplePlane=d.xz*clamp((126.-cameraPosition.y)/max(.08,h),95.,940.);
  float cover=alderFront(cameraPosition.xz+mix(horizonRay,samplePlane,smoothstep(.025,.31,h)),wxClock);
  float bank=alderNoise((samplePlane+cameraPosition.xz-vec2(.93,.42)*wxClock)*.006+vec2(8.23,2.65));
  vec3 shelter=alderSkyHorizon*mix(vec3(1.06,1.09,1.09),vec3(.65,.68,.75),cover*.69+bank*.31);
  vec3 deck=mix(shelter,photo,smoothstep(.09,.50,h)*.77);
  vec3 sky=mix(alderSkyHorizon,deck,smoothstep(-.02,.17,d.y));
  gl_FragColor=vec4(mix(wxGround,sky,smoothstep(-.15,-.005,d.y)),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`;
