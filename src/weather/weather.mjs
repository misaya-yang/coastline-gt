/**
 * World-space weather. No downloads, screen overlay, extra shadow casting lights,
 * physics mutation, PMREM rebuild or postprocess targets. Clear is the exact
 * author-lit circuit. The upper hemisphere is replaced only during bad weather;
 * regional ground, sky asset handles, headlamps and environment maps are retained.
 */
const finite=Number.isFinite, clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const valid=(id,region)=>id==='rain'||id==='fog'||(id==='snow'&&region==='alpine')?id:'clear';
const cloudVertex=`varying vec3 wxDir;
void main(){wxDir=position;vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=clip.xyww;}`;
const cloudFragment=`uniform sampler2D wxNoise;uniform vec3 wxAir,wxTop,wxVapour;uniform float wxClock,wxMist;
varying vec3 wxDir;
void main(){
  vec3 d=normalize(wxDir);float h=max(d.y,0.);vec2 uv=d.xz/(h+.19)*.30;
  float a=texture2D(wxNoise,uv+vec2(.00056,.00021)*wxClock).r;
  float b=texture2D(wxNoise,uv*2.06+vec2(.35,.71)-vec2(.00027,.00013)*wxClock).r;
  float shelf=smoothstep(.22,.77,.72*a+.28*b), altitude=smoothstep(mix(.015,.13,wxMist),mix(.69,.87,wxMist),h);
  vec3 sky=mix(wxAir,wxTop,pow(altitude,.70));
  sky=mix(sky,wxVapour,altitude*(.11+.73*shelf)*(1.-.64*wxMist));
  gl_FragColor=vec4(sky,1.);
  #include <colorspace_fragment>
}`;
const precipVertex=`attribute float edgeT;attribute float seedV;
uniform float wxClock,wxSnow,wxFloor; uniform vec3 wxEye; uniform vec4 wxBay[3];uniform vec3 wxRoofY;
varying float wxAlpha;
float sheet(vec2 wp, vec4 line){vec2 v=line.zw-line.xy;float s=clamp(dot(wp-line.xy,v)/max(.001,dot(v,v)),0.,1.);return length(wp-line.xy-s*v);}
void main(){
 vec3 dims=vec3(48.,22.,48.);float t=wxClock,s=seedV;
 vec3 vel=mix(vec3(2.6+s*1.3,-14.-s*6.,1.0+s),vec3(1.05+s,-1.44-s*1.12,.56+s*.6),wxSnow);
 vec3 origin=position + vel*t; origin.xz+=wxSnow*vec2(.48*sin(1.4*t+s*58.),.38*cos(t+s*17.));
 // Lattice fixed in world space. Only cell wrapping follows camera position.
 vec3 off=mod(origin-wxEye+.5*dims,dims)-.5*dims;
 vec3 p=wxEye+off; float dist=length(off);
 float cap=clamp((p.y-wxFloor)*1.6,0.,1.);
 float inside=0.;
 for(int i=0;i<3;i++){float d=sheet(p.xz,wxBay[i]);inside=max(inside,(1.-smoothstep(9.45,10.35,d))*(1.-smoothstep(wxRoofY[i]-.08,wxRoofY[i]+.28,p.y)));}
 float fade=(1.-smoothstep(17.,24.,length(off.xz)))*smoothstep(.85,3.,dist)*smoothstep(0.,1.5,11.-abs(off.y));
 vec4 eye=viewMatrix*vec4(p+edgeT*mix(vec3(-.04,-.24-s*.42,-.025),vec3(0.),wxSnow),1.);
 wxAlpha=fade*cap*(1.-inside)*mix(.46+.44*s,.63+.29*s,wxSnow)*mix(.62,1.,edgeT*(1.-wxSnow)+wxSnow);
 gl_Position=projectionMatrix*eye;
 gl_PointSize=clamp((15.+9.*s)/max(1.,-eye.z),1.05,2.7);
}`;
const precipFragment=`uniform vec3 wxCol;uniform float wxOpacity; varying float wxAlpha;
void main(){float a=wxAlpha*wxOpacity;
 #ifdef WX_SNOW
 vec2 p=gl_PointCoord-.5;a*=1.-smoothstep(.09,.25,dot(p,p));
 #endif
 if(a<.013)discard;gl_FragColor=vec4(wxCol,a);
 #include <colorspace_fragment>
}`;
const day={
 rain:{air:0x89959c,top:0x324652,cloud:0x99a9b5,sun:0xbecbd6,bounce:0xc5d0d7,drop:0xe0eff8,k:.0046,dir:.44,env:.72},
 fog:{air:0xb9c1c8,top:0x81949f,cloud:0xc4c9d0,sun:0xe1e1d4,bounce:0xe0e4dc,drop:0xd7e1e4,k:.0115,dir:.46,env:.83},
 snow:{air:0xa9bac4,top:0x657c8f,cloud:0xbac8d0,sun:0xd7e5ed,bounce:0xe0eaf0,drop:0xf6fbff,k:.0070,dir:.52,env:.85}
};
const night={
 rain:{air:0x304252,top:0x111c2b,cloud:0x424e5d,sun:0x96adcb,bounce:0x8399b0,drop:0xb7d0e1,k:.0043,dir:.69,env:.86},
 fog:{air:0x455567,top:0x243344,cloud:0x535e70,sun:0xb4c6d7,bounce:0xa7b9c9,drop:0xc0cfdd,k:.0100,dir:.66,env:.88}
};
function noiseTexture(T){
 // One original seamless multiscale cloud field, 9 KiB. Also sampled by
 // asphalt puddles; no geometry subdivisions, reflection buffers or new draw.
 const N=96,d=new Uint8Array(N*N),h=(x,y)=>{let n=Math.imul(x+31,0x1f123bb5)^Math.imul(y+7,0x5f356495);n=Math.imul(n^(n>>>13),0x27d4eb2d);return ((n^(n>>>16))>>>0)/4294967295;};
 const wave=(x,y,n)=>{const X=x*n/N,Y=y*n/N,i=Math.floor(X),j=Math.floor(Y),a=X-i,b=Y-j,u=a*a*(3-2*a),v=b*b*(3-2*b);
   const s=h(i,j),q=h((i+1)%n,j),t=h(i,(j+1)%n),r=h((i+1)%n,(j+1)%n);return (s+(q-s)*u)*(1-v)+(t+(r-t)*u)*v;};
 for(let y=0;y<N;y++)for(let x=0;x<N;x++)d[x+y*N]=Math.round(255*clamp(.52*wave(x,y,4)+.27*wave(x,y,8)+.14*wave(x,y,16)+.07*wave(x,y,32),0,1));
 const m=new T.DataTexture(d,N,N,T.RedFormat);m.name='Weather / cloud and water-film microfield';m.wrapS=m.wrapT=T.RepeatWrapping;m.minFilter=T.LinearMipmapLinearFilter;m.magFilter=T.LinearFilter;m.generateMipmaps=true;m.needsUpdate=true;return m;
}
// Original tiny, already-downsampled CubeUV reflection atlas for PBR while
// optional regional measurements load. No equirect -> GPU PMREM convolution on
// the starting grid. Broad sky and ground have deliberately low bandwidth.
// Three r180 CubeUV: 32px level 5, 16px level 4 and six 16px rougher tiles.
function overcastProbe(T,cfg,noise){
 const W=336,H=128,buf=new Uint8Array(W*H*4),horizon=new T.Color(cfg.air),top=new T.Color(cfg.cloud),soil=new T.Color(cfg.air).multiplyScalar(.17),field=noise.image,c=new T.Color(),avg=horizon.clone().lerp(soil,.34),v=new T.Vector3();
 for(let level=5;level>=-2;level--){const size=level===5?32:16,x0=Math.max(0,4-level)*48,y0=4*(32-size),rough=clamp((5-level)/7,0,1);
  for(let f=0;f<6;f++)for(let j=0;j<size;j++)for(let i=0;i<size;i++){const u=2*(i-.5)/(size-2)-1,w=2*(j-.5)/(size-2)-1;
   if(f===0)v.set(1,w,u);else if(f===1)v.set(-u,1,-w);else if(f===2)v.set(-u,w,1);else if(f===3)v.set(-1,w,-u);else if(f===4)v.set(-u,-1,w);else v.set(u,w,-1);
   v.normalize();const elev=v.y,fx=(.5+Math.atan2(v.z,v.x)/(2*Math.PI))*(field.width-1),fy=(.5+.5*elev)*(field.height-1),grain=field.data[(fy|0)*field.width+(fx|0)]/255;
   if(elev>0)c.copy(horizon).lerp(top,.20+.48*elev).multiplyScalar(.87+.26*grain);else c.copy(soil).lerp(horizon,Math.pow(1+elev,5)*.82);
   c.lerp(avg,rough*rough*.78);const n=((y0+((f/3)|0)*size+j)*W+x0+(f%3)*size+i)*4;
   buf[n]=Math.round(255*clamp(c.r,0,1));buf[n+1]=Math.round(255*clamp(c.g,0,1));buf[n+2]=Math.round(255*clamp(c.b,0,1));buf[n+3]=255;
  }
 }
 const tex=new T.DataTexture(buf,W,H,T.RGBAFormat);tex.name='Weather / overcast diffuse reflection fallback';tex.mapping=T.CubeUVReflectionMapping;tex.colorSpace=T.LinearSRGBColorSpace;tex.magFilter=tex.minFilter=T.LinearFilter;tex.generateMipmaps=false;tex.needsUpdate=true;return tex;
}
// At roughness 1 Three samples +Y of the last 16px CubeUV tile.
 // The centre straddles four texels. Match the *linear* upper hemisphere
 // of the calibrated rain probe even on devices without float targets.
function diffuseZenith(probe){
 const {width,height,data}=probe.image;
 const cx=width-24,cy=height/2+8;
 let y=0;
 for(const x of [cx-1,cx])for(const row of [cy-1,cy]){
  const i=(row*width+x)*4;
  y+=.2126*data[i]+.7152*data[i+1]+.0722*data[i+2];
 }
 return y/(4*255);
}
function makeCloud(T,tex,cfg,mist){
 const uniforms={wxNoise:{value:tex},wxAir:{value:new T.Color(cfg.air)},wxTop:{value:new T.Color(cfg.top)},wxVapour:{value:new T.Color(cfg.cloud)},wxClock:{value:0},wxMist:{value:mist?1:0}};
 const o=new T.Mesh(new T.BoxGeometry(2,2,2),new T.ShaderMaterial({name:'Weather / overcast atmospheric layer',uniforms,vertexShader:cloudVertex,fragmentShader:cloudFragment,side:T.BackSide,depthTest:false,depthWrite:false,blending:T.NoBlending,toneMapped:false,fog:false}));
 o.name='Weather / cloud ceiling';o.renderOrder=-9800;o.frustumCulled=false;return o;
}
function makePrecip(T,snow,cfg,track){
 const N=snow?410:480,per=snow?1:2,g=new T.BufferGeometry(),p=new Float32Array(3*N*per),e=new Float32Array(N*per),s=new Float32Array(N*per);
 let hash=3058781;const rng=()=>{hash=(Math.imul(hash,1664525)+1013904223)>>>0;return hash/4294967296;};
 for(let i=0;i<N;i++){const a=48*rng(),b=22*rng(),c=48*rng(),v=rng();for(let j=0;j<per;j++){const k=i*per+j;p[3*k]=a;p[3*k+1]=b;p[3*k+2]=c;e[k]=j;s[k]=v;}}
 g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('edgeT',new T.BufferAttribute(e,1));g.setAttribute('seedV',new T.BufferAttribute(s,1));
 const bays=Array.from({length:3},()=>new T.Vector4(-3e4,-3e4,-3e4+1,-3e4)),heights=new T.Vector3(-3e4,-3e4,-3e4);
 if(track?.circuitId==='alpine'&&typeof track.sample==='function'){
   const start=.24*track.length;
   for(let i=0;i<3;i++){const a=track.sample(start+i*26),b=track.sample(start+(i+1)*26);bays[i].set(a.x,a.z,b.x,b.z);heights.setComponent(i,(a.y+b.y)*.5+5.95);}
 }
 const uniforms={wxClock:{value:0},wxSnow:{value:+snow},wxEye:{value:new T.Vector3()},wxFloor:{value:0},wxCol:{value:new T.Color(cfg.drop)},wxOpacity:{value:snow?.74:.55},wxBay:{value:bays},wxRoofY:{value:heights}};
 const mat=new T.ShaderMaterial({name:snow?'Weather / slow snowflakes':'Weather / falling rain streaks',uniforms,defines:snow?{WX_SNOW:1}:{},vertexShader:precipVertex,fragmentShader:precipFragment,transparent:true,depthWrite:false,depthTest:true,toneMapped:false,fog:false});
 const o=snow?new T.Points(g,mat):new T.LineSegments(g,mat);o.name=snow?'Weather / snowfall':'Weather / rainfall';o.renderOrder=7;o.frustumCulled=false;return o;
}
// Each rear tyre sheds its own finite cloud. Particles stay where the tyre
// released them (unlike HUD rain) and disperse along the actual yaw heading.
function makeSpray(T,cfg){
 const N=72,sides=N/2,p=new Float32Array(3*N),dir=new Float32Array(3*N),born=new Float32Array(N).fill(-10),strength=new Float32Array(N),seed=new Float32Array(N),g=new T.BufferGeometry();
 for(let i=0;i<N;i++)seed[i]=((i*97+83)%233)/233;
 function dyn(name,arr,m){const a=new T.BufferAttribute(arr,m);a.setUsage(T.DynamicDrawUsage);g.setAttribute(name,a);}
 dyn('position',p,3);dyn('wxDrift',dir,3);dyn('wxBorn',born,1);dyn('wxThrow',strength,1);g.setAttribute('wxSeed',new T.BufferAttribute(seed,1));
 const uniforms={wxClock:{value:0},wxCol:{value:new T.Color(cfg.drop)},wxPixel:{value:1}};
 const mat=new T.ShaderMaterial({name:'Weather / twin wheel atomization',uniforms,transparent:true,depthWrite:false,depthTest:true,toneMapped:false,
 vertexShader:`attribute vec3 wxDrift;attribute float wxBorn,wxSeed,wxThrow;uniform float wxClock,wxPixel;varying float wxAlpha,wxNoise,wxSheet;
 void main(){float age=wxClock-wxBorn;wxSheet=step(wxSeed,.64);float life=mix(.28+.18*wxSeed,.32+.18*wxSeed,wxSheet);wxAlpha=0.;wxNoise=wxSeed;
 if(age<0.||age>life){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;}
 float f=age/life;
 vec3 p=position+wxDrift*age;
 // Low entrained mist stays close to the tyre contact plane; bigger droplets loft, then fall.
 p.y-=mix(2.35,.36,wxSheet)*age*age;p.x+=.13*age*age;
 vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;
 float reach=smoothstep(.0,.52,age);
 float diameter=mix(.026+.11*f,.17+1.53*reach+.28*f+wxSeed*.12,wxSheet);
 gl_PointSize=clamp(diameter*wxPixel/max(1.,-v.z),1.5,164.);
 float haze=(.075+.048*wxSeed)*smoothstep(.008,.085,age)*(1.-smoothstep(.18,.85,f));
 float core=(.23+.09*wxSeed)*smoothstep(.006,.056,age)*(1.-smoothstep(.075,.87,f));
 wxAlpha=mix(core,haze,wxSheet)*smoothstep(.5,1.92,-v.z)*wxThrow;
 }`,fragmentShader:`uniform vec3 wxCol;varying float wxAlpha,wxNoise,wxSheet;
 void main(){vec2 q=(gl_PointCoord-.5)*2.;
 // Broad particles are a horizontal, very soft wake, not two vertical exhaust nozzles.
 q.y*=mix(.70,1.70,wxSheet);q+=.11*vec2(sin(q.y*3.2+wxNoise*17.),cos(q.x*4.+wxNoise*31.));
 float r=dot(q,q),air=.72+.16*sin(q.x*4.3+q.y*.8+wxNoise*23.)+.10*cos(q.x*6.-q.y*3.+wxNoise*9.);
 float a=exp(-1.4*r)*(1.-smoothstep(.26,1.,r))*wxAlpha*air;if(a<.003)discard;gl_FragColor=vec4(wxCol,a);
 #include <colorspace_fragment>
 }`});
 const o=new T.Points(g,mat);o.name='Weather / rear tyre water fans';o.frustumCulled=false;o.renderOrder=6;o.visible=false;
 let next=0,acc=0,prevX=NaN,prevZ=NaN,prevY=0,prevYaw=0,lastBirth=-10;
 function reset(){born.fill(-10);g.attributes.wxBorn.needsUpdate=true;next=0;acc=0;lastBirth=-10;o.visible=false;prevX=NaN;}
 function move(q,dt,time,axle,reduced){
  const x=q?.x,y=q?.y,z=q?.z,yaw=q?.yaw,speed=Number(q?.speed);
  mat.uniforms.wxClock.value=time;
  if(reduced||![x,y,z,yaw,speed].every(finite)){if(!Number.isNaN(prevX))reset();return;}
  if(!finite(prevX)||Math.hypot(x-prevX,z-prevZ)>15){reset();prevX=x;prevY=y;prevZ=z;prevYaw=yaw;}
  if(speed>3.4&&dt>0&&!q.airborne&&q?.surface!=='grass'){
   const rate=clamp(8+speed*1.15,8,46)*(q?.surface==='gravel'?.62:1);
   acc+=dt*rate;const count=Math.min(12,Math.floor(acc));acc-=count;
   for(let k=0;k<count;k++){const f=(k+1)/(count+1),angle=prevYaw+f*Math.atan2(Math.sin(yaw-prevYaw),Math.cos(yaw-prevYaw)),sn=Math.sin(angle),cs=Math.cos(angle),tx=prevX+(x-prevX)*f,tz=prevZ+(z-prevZ)*f,ty=prevY+(y-prevY)*f,grade=finite(q.roadPitch)?Math.tan(q.roadPitch):0,bank=finite(q.roadBank)?Math.tan(q.roadBank):0;
    for(let l=0;l<2;l++){const j=next+l*sides,b=3*j,sign=l?1:-1,r=seed[j],u=sign*(axle.halfTrack+(r-.5)*.14),v=axle.z-.07-r*.15,back=1.15+speed*.155+r*1.45,side=sign*(.65+r*1.53);
     p[b]=tx+cs*u+sn*v;p[b+1]=ty+.065+grade*v+bank*u;p[b+2]=tz+cs*v-sn*u;
     // Forward momentum keeps the first metre attached to the rolling tyre.
     // Most of the atomized phase is entrained in the low-pressure wake and
     // widens behind each contact. Ballistic droplets disperse faster.
     const film=r<=.64,lateral=film?sign*(.14+.54*r):side*.48,roll=film?speed*(.68+r*.17)-1.1:speed*.33-back*.65;
     dir[b]=cs*lateral+sn*roll;dir[b+1]=film?.66+r*.72:.70+r*.92+Math.min(speed,46)*.012;dir[b+2]=-sn*lateral+cs*roll;born[j]=time-dt*(1-f);
     const spraySpeed=clamp((speed-3.4)/18,0,1);strength[j]=(.06+.62*spraySpeed*spraySpeed)*(.72+.28*r);
    }
    next=(next+1)%sides;lastBirth=time;
   }
   if(count){g.attributes.position.needsUpdate=true;g.attributes.wxBorn.needsUpdate=true;g.attributes.wxDrift.needsUpdate=true;g.attributes.wxThrow.needsUpdate=true;}
  }else acc=0;
  prevX=x;prevY=y;prevZ=z;prevYaw=yaw;o.visible=time-lastBirth<1.03;
 }
 return {o,move,reset};
}
// Two soft low-beam lobes in one indexed draw. No PointLight/SpotLight,
// shadow map, volumetric pass or "headlight doubled on Akina" side effect.
function makeBeams(T,isNight){
 // One broad, camera-facing scattering sheet per headlamp with a smooth optical
 // density across each lobe. Shading the side of a thin cone used to expose two
 // straight, bright triangular edges on Metal. Both sheets remain one draw.
 const p=[],uv=[],sg=[],idx=[],N=8,M=5;
 for(const hand of [-1,1]){const offset=p.length/3;
  for(let j=0;j<=M;j++)for(let i=0;i<=N;i++){
   const f=j/M,h=2*i/N-1;p.push(h,0,16.4*f);uv.push(f,h);sg.push(hand);
   if(j<M&&i<N){const a=offset+j*(N+1)+i;idx.push(a,a+1,a+N+1,a+1,a+N+2,a+N+1);}
  }}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('wxHand',new T.Float32BufferAttribute(sg,1));g.setIndex(idx);
 const uniforms={wxLamp:{value:new T.Vector3(.69,.63,2.03)},wxTint:{value:new T.Color(isNight?0xdce9f9:0xfff0d4)},wxPower:{value:isNight?.092:.049}};
 const mat=new T.ShaderMaterial({name:'Weather / feathered forward scattering',uniforms,transparent:true,depthWrite:false,depthTest:true,side:T.DoubleSide,toneMapped:false,blending:T.AdditiveBlending,
 vertexShader:`attribute float wxHand;uniform vec3 wxLamp;varying vec2 wxUV;
 void main(){float f=uv.x;vec3 lamp=vec3(wxHand*wxLamp.x,wxLamp.y,wxLamp.z);
 vec3 center=lamp+vec3(wxHand*.34*f,-.29*f,position.z);
 vec3 cameraLocal=transpose(mat3(modelMatrix))*(cameraPosition-modelMatrix[3].xyz);
 vec2 look=cameraLocal.xy-lamp.xy;
 // View-dependent thickness of an elliptical horizontal cone cross-section.
 // When viewed from the side, its metres of width do not stand up vertically.
 vec2 wide=vec2(look.y,-look.x);float m=length(wide);
 wide=m>.0001?wide/m:vec2(1.,0.);
 vec2 rad=vec2(.22+2.84*f,.13+.58*f),outline=wide*length(wide*rad);
 vec3 pos=center+vec3(outline*uv.y,0.);wxUV=uv;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);}`,
 fragmentShader:`uniform vec3 wxTint;uniform float wxPower;varying vec2 wxUV;
 void main(){float f=wxUV.x,h=abs(wxUV.y);
 float crossFade=exp(-2.9*h*h)*(1.-smoothstep(.54,.995,h));
 float depth=smoothstep(.0,.145,f)*exp(-f*2.35)*(1.-smoothstep(.69,1.,f));
 float a=wxPower*crossFade*depth;if(a<.00012)discard;gl_FragColor=vec4(wxTint,a);
 #include <colorspace_fragment>
 }`});
 mat.forceSinglePass=true;const o=new T.Mesh(g,mat);o.frustumCulled=false;o.name='Weather / twin low beams in fog';o.renderOrder=4;o.visible=false;return o;
}
// A diffuse overcast still receives some regional ground/sky bounce. Keep the
// weather exposure (luminance) bounded; only the low spatial frequency colour
// of the authored twilight/daylight can tint its ceiling. No new per-frame work.
function ceilingColours(T,cloud,terrain,scene,id,isNight){
 const sky=terrain?.sky?.material?.uniforms,skyLow=sky?.low?.value??scene.fog?.color,skyHigh=sky?.high?.value??skyLow;
 const Y=c=>.2126*c.r+.7152*c.g+.0722*c.b,adapt=(dst,src,k)=>{
  if(!src?.isColor)return;
  const q=src.clone(),l=Y(dst),r=Math.max(.025,Y(q));q.multiplyScalar(l/r);dst.lerp(q,k);
 };
 const u=cloud.material.uniforms;
 adapt(u.wxTop.value,skyHigh,isNight?.18:id==='fog'?.30:.37);
 adapt(u.wxVapour.value,skyLow,isNight?.15:.27);
}
// A non-destructive overlay on scalar, reference and colour properties.
// If a late capture overwrites one of our values, that new value is the baseline
// on the next reconciliation; untouched components aren't "unapplied" twice.
function ledger(T){
 const rows=[],registry=new WeakMap();
 function add(obj,key,kind,op){if(!obj)return;let keys=registry.get(obj);if(!keys)registry.set(obj,keys=new Set());if(keys.has(key))return;
  const a=obj[key];if((kind==='n'&&!finite(a))||(kind==='c'&&!a?.isColor))return;keys.add(key);
  rows.push({obj,key,kind,op,base:kind==='c'?a.clone():a,last:kind==='c'?a.clone():a,tmp:kind==='c'?new T.Color():null});}
 function sync(restore=false){for(const r of rows){
  const {obj,key,kind,op}=r,v=obj[key];if(kind==='c'){
   if(!v?.isColor)continue;if(!v.equals(r.last))r.base.copy(v);
   if(restore)v.copy(r.base);else v.copy(op(r.tmp.copy(r.base)));r.last.copy(v);
  }else{if(v!==r.last)r.base=v;const n=restore?r.base:op(r.base);
   if(kind!=='n'||finite(n))obj[key]=n;r.last=obj[key];}
 }}
 return {add,sync};
}
function coatKind(name=''){
 const s=name.toLowerCase();
 if(/gravel fan|compact canyon aggregate/.test(s))return 'gravel';
 if(/worn basalt asphalt|crowned.*asphalt|bayin.*(asphalt|pavement)/.test(s))return 'road';
 if(/tar-filled/.test(s))return 'seam';
 if(/clifftop pull-off|patched approach/.test(s))return 'apron';
 if(/sealed road shoulder|verge gravel|gravel segments|gravel (sector|shoulder|strip)|riverbed grit/.test(s))return 'gravel';
 if(/gypsum-white paint|stencilled hill-climb|timing paint|graphite cells/.test(s))return 'mark';
 return null;
}
// Inject only into the selected road's built-in PBR shader. Markings, gravel,
// bodywork and façade glass are never turned into a universal mirror.
function puddleShader(mat,tex,air,clock,port=false){
 let enabled=true;const oldFn=mat.onBeforeCompile,oldKey=mat.customProgramCacheKey;
 const fn=function(shader,renderer){
  oldFn.call(this,shader,renderer);if(!enabled)return;shader.uniforms.wxFilmicNoise={value:tex};shader.uniforms.wxSkyFilm={value:air};shader.uniforms.wxWaterClock=clock;
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 wxRoad;varying float wxAcross;')
   .replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nwxRoad=(modelMatrix*vec4(transformed,1.)).xyz;wxAcross=uv.x*2.1;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 wxRoad;varying float wxAcross;uniform sampler2D wxFilmicNoise;uniform vec3 wxSkyFilm;uniform float wxWaterClock;')
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
  // The binder's broad damp field and the thin water in wheel grooves
  // share the crown and normals of the running surface. Break the boundary
  // with local aggregate instead of drawing a coplanar polygon.
  float wxField=texture2D(wxFilmicNoise,wxRoad.xz*vec2(.034,.023)).r;
  float wxBreak=texture2D(wxFilmicNoise,wxRoad.xz*.32+vec2(.18,.47)).r;
  float wxTrack=abs(wxAcross)+.52*(wxBreak-.5);
  float wxChannel=1.-smoothstep(.12,.58,min(abs(wxTrack-1.90),abs(wxTrack-4.18)));
  float wxGutter=smoothstep(4.28,5.30,wxTrack);
  float wxPool=smoothstep(${port?'.48,.74':'.46,.68'},wxField*.76+wxBreak*.24+.08*wxGutter+.036*wxChannel);
  roughnessFactor=mix(roughnessFactor,${port?'.165':'.10'}+.055*(1.-wxBreak),wxPool);`)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
  // A new ripple seed per surface cell and cycle; no synchronised circles.
  // Blend out beyond the range at which the rings are subpixel.
  if(dot(vViewPosition,vViewPosition)<26.*26.){
    vec2 cell=floor(wxRoad.xz*1.82),local=fract(wxRoad.xz*1.82);
    vec2 seed=vec2(fract(sin(dot(cell,vec2(14.27,79.13)))*43758.5),fract(sin(dot(cell,vec2(37.31,21.8)))*12394.7));
    vec2 v=local-mix(vec2(.25),vec2(.75),seed);float d=max(length(v),.001);
    float phase=fract(wxWaterClock*(.70+.57*seed.y)+seed.x);
    float rad=.025+.26*phase;float width=.035+min(.035,fwidth(d));
    float ring=clamp(1.-abs(d-rad)/width,0.,1.)*sin((d-rad)*110.);
    float perturb=ring*(1.-phase)*wxPool*(1.-smoothstep(12.,26.,length(vViewPosition)));
    normal=normalize(normal+(mat3(viewMatrix)*vec3(v.x/d,0.,v.y/d))*.18*perturb);
  }`)
   .replace('#include <opaque_fragment>','float wxV=max(dot(normal,normalize(vViewPosition)),0.);float wxGlance=.0204+.9796*pow(1.-wxV,5.);float wxSurface=wxPool*(.71+.29*wxBreak);outgoingLight=mix(outgoingLight*(1.-.18*wxSurface),wxSkyFilm*(.86+.14*wxBreak),wxGlance*(.04+.39*wxSurface));\n#include <opaque_fragment>');
  shader.fragmentShader=shader.fragmentShader.replace('#include <dithering_fragment>',
    '#include <dithering_fragment>\ngl_FragColor.a=1.-(.19+.65*wxSurface);');
 };
 // Opaque render targets leave alpha free. Encode the *local* water film
 // here so the HDR resolve can trace reflections without a material pass.
 const key=function(){return oldKey.call(this)+(enabled?'|coast-weather-wetfilm-v3'+(port?'-dock':''):'');};mat.onBeforeCompile=fn;mat.customProgramCacheKey=key;mat.needsUpdate=true;
 return ()=>{enabled=false;if(mat.onBeforeCompile===fn)mat.onBeforeCompile=oldFn;if(mat.customProgramCacheKey===key)mat.customProgramCacheKey=oldKey;mat.needsUpdate=true;};
}
function seaFog(mat,air,density){
 if(!mat?.isShaderMaterial||!mat.fragmentShader.includes('gl_FragColor=vec4(sea,1.);'))return ()=>{};
 const original=mat.fragmentShader,patch='uniform vec3 wxSeaAir; uniform float wxSeaDensity;\n'+original.replace('gl_FragColor=vec4(sea,1.);','gl_FragColor=vec4(sea*.80,1.);').replace('#include <colorspace_fragment>','#include <colorspace_fragment>\nfloat wxDepth=abs((viewMatrix*vec4(wp,1.)).z);float wxHaze=1.-exp(-pow(wxDepth*wxSeaDensity,2.));gl_FragColor.rgb=mix(gl_FragColor.rgb,linearToOutputTexel(vec4(wxSeaAir,1.)).rgb,wxHaze);');
 mat.fragmentShader=patch;mat.uniforms.wxSeaAir={value:air};mat.uniforms.wxSeaDensity={value:density};mat.needsUpdate=true;
 return ()=>{if(mat.fragmentShader===patch)mat.fragmentShader=original;delete mat.uniforms.wxSeaAir;delete mat.uniforms.wxSeaDensity;mat.needsUpdate=true;};
}
export function applyWeather(T,scene,terrain,track,{weather='clear',reducedEffects=false,physicalRain=false,stormLight=null,byteSky=false}={}){
 const region=track?.circuitId??terrain?.climate??'ginestre',isNight=(region==='akina'&&!track?.day)||terrain?.sky?.material?.uniforms?.night?.value===1;
 let current='clear',dead=false,active=null,t=0,poll=0,fp=null;const defaultRear={z:-1.37,halfTrack:.83};
 const disposeMesh=o=>{if(!o)return;o.removeFromParent();o.geometry.dispose();o.material.dispose();};
 function end(){if(!active)return;const a=active;
  scene.removeEventListener('childadded',a.addSky);track?.root?.removeEventListener('childadded',a.addSurface);
  a.values.sync(true);for(const stop of a.undo)stop();disposeMesh(a.particles);disposeMesh(a.cloud);disposeMesh(a.spray?.o);disposeMesh(a.beams);a.tex.dispose();a.probe?.dispose();active=null;
 }
 function refresh(){
  const a=active;if(!a||dead)return;
  // Async providers may mutate *the same* FogExp2/Light/Material in place or
  // install a different fog object/toolkit. Do not replace or desaturate HDR data.
  if(!scene.fog?.isFogExp2&&!a.fallback){
   const own=new T.FogExp2(a.cfg.air,a.cfg.k);a.values.add(scene,'fog','ref',v=>v?.isFogExp2?v:own);a.fallback=own;
  }
  const fog=scene.fog?.isFogExp2?scene.fog:a.fallback;
  if(fog&&fog!==a.fog){
   a.fog=fog;a.values.add(a.fog,'density','n',v=>Math.max(v,a.cfg.k));
   a.values.add(a.fog,'color','c',v=>v.lerp(a.air,isNight?.74:current==='fog'?.68:.65));
  }
  a.values.sync();
  if(scene.fog?.color)a.cloud.material.uniforms.wxAir.value.copy(scene.fog.color);
  a.skyBackdrop.copy(a.cloud.material.uniforms.wxAir.value);
 }
 function setWeather(choice){
  if(dead)return current;const id=valid(choice,region);if(id===current)return current;
  end();current=id;poll=0;if(current==='clear')return current;
  const cfg=(isNight?night:day)[id]??day[id],a=active={cfg,tex:noiseTexture(T),values:ledger(T),surfaces:new Set(),undo:[],air:new T.Color(cfg.air),fallback:false,fog:null,waterClock:{value:0},skyBackdrop:new T.Color(cfg.air)};
  const wet=id==='rain',snow=id==='snow',sunCol=new T.Color(cfg.sun),fillCol=new T.Color(cfg.bounce),val=a.values.add;
  a.cloud=makeCloud(T,a.tex,cfg,id==='fog');ceilingColours(T,a.cloud,terrain,scene,id,isNight);a.particles=(wet&&!physicalRain||snow)?makePrecip(T,snow,cfg,track):null;a.spray=wet&&!physicalRain?makeSpray(T,cfg):null;a.beams=id==='fog'?makeBeams(T,isNight):null;
  val(scene,'background','ref',()=>a.skyBackdrop);
  const lighting=physicalRain&&wet?stormLight:null;
  const forceByteSky=byteSky&&!!lighting;
  if(!scene.environment||forceByteSky){
   a.probe=overcastProbe(T,cfg,a.tex);
   val(scene,'environment','ref',v=>forceByteSky?a.probe:v??a.probe);
   if(lighting)a.byteIntensity=lighting.probeY/Math.max(.01,diffuseZenith(a.probe));
  }
  // Only a dry probe needs attenuating. The registered rain sky has
  // already been integrated from the cloud ceiling at storm radiance.
  val(scene,'environmentIntensity','n',v=>{
   if(scene.environment&&terrain?.rainProbe?.texture===scene.environment)return v;
   if(a.byteIntensity&&scene.environment===a.probe)return a.byteIntensity;
   return v*cfg.env;
  });
  const key=terrain?.sun,fill=terrain?.group?.getObjectByProperty?.('isHemisphereLight',true)??scene.getObjectByProperty?.('isHemisphereLight',true);
  if(lighting){
   val(key,'intensity','n',()=>lighting.key);
   val(key,'color','c',v=>v.setRGB(...lighting.tint));
   val(fill,'intensity','n',()=>lighting.fill);
   val(fill,'color','c',v=>v.setRGB(...lighting.sky));
   val(fill,'groundColor','c',v=>v.setRGB(...lighting.soil));
  }else{
   val(key,'intensity','n',v=>v*cfg.dir*(physicalRain?(isNight?.52:.69):1));val(key,'color','c',v=>v.lerp(sunCol,isNight?.28:.59));
   val(fill,'intensity','n',v=>physicalRain?v*(isNight?1.48:1.30):isNight?v*.99:v*(wet?1.13:1.09));val(fill,'color','c',v=>v.lerp(fillCol,.43));
  }
  a.addSky=ev=>{const o=ev?.child;if(o?.isMesh&&(o===terrain?.sky||o.renderOrder<=-9900)&&o!==a.cloud){val(o,'visible','ref',()=>false);}};
  a.addSky({child:terrain?.sky});for(const child of scene.children)a.addSky({child});scene.addEventListener('childadded',a.addSky);
  function surface(o){
   // A regional fork can own the only instance of its material. It has a
   // local road name, not the main loop's historical mesh label.
   const kind=o?.userData?.weatherCoat??coatKind(o?.name);
   if(!kind||!o?.isMesh||(!wet&&!snow))return;
   const m=o.material;if(!m?.isMeshStandardMaterial||a.surfaces.has(m))return;a.surfaces.add(m);
   if(wet){
    if(physicalRain&&(kind==='road'||o.name.startsWith('Sealed road shoulder /'))&&
      !['gravel','packedGravel','channel'].includes(o.userData.drivingSurface))return;
    const gravel=kind==='gravel',mark=kind==='mark',seam=kind==='seam';
    val(m,'roughness','n',v=>gravel?Math.min(v,.76):mark?Math.min(v,.37):seam?Math.min(v,.155):Math.min(v,.43));
    val(m,'color','c',v=>v.multiplyScalar(gravel?.77:mark?.84:seam?.70:.64));
    val(m,'envMapIntensity','n',v=>v*(gravel?1.08:1.38));
    if(!gravel&&!mark&&m.normalScale){val(m.normalScale,'x','n',v=>.63*v);val(m.normalScale,'y','n',v=>.63*v);}
    if(kind==='road'||kind==='apron')a.undo.push(puddleShader(m,a.tex,a.roadSky,a.waterClock,region==='city'));
   }else{
    // Ploughed running lanes remain readable. Snow is most apparent at the shoulder.
    if(kind==='gravel')val(m,'color','c',v=>v.lerp(new T.Color(0xf0f3ef),.66).multiplyScalar(1.35));
    val(m,'roughness','n',v=>kind==='gravel'?.97:Math.min(v,.67));
   }
  }
  a.roadSky=a.cloud.material.uniforms.wxAir.value;a.addSurface=e=>{surface(e?.child);};
  track?.root?.traverse(surface);track?.root?.addEventListener('childadded',a.addSurface);
  if(terrain?.sea)a.undo.push(seaFog(terrain.sea.material,a.roadSky,cfg.k));
  scene.add(a.cloud);if(a.spray)scene.add(a.spray.o);if(a.beams)scene.add(a.beams);if(a.particles){a.particles.visible=!reducedEffects;scene.add(a.particles);}
  refresh();return current;
 }
 function setReducedEffects(value){reducedEffects=!!value;if(active?.particles)active.particles.visible=!reducedEffects;if(reducedEffects)active?.spray?.reset();}
 function setFootprint(f){
  if(!f)return;
  const rear=Array.isArray(f.axles)?f.axles.reduce((a,b)=>finite(b?.z)&&b.z<a.z?b:a,{z:Infinity,halfTrack:.83}):defaultRear;
  fp={length:finite(f.length)?f.length:4.65,width:finite(f.width)?f.width:1.93,rear:finite(rear.z)&&finite(rear.halfTrack)?rear:defaultRear};
 }
 function update(camera,car,dt,volumeLights=false){
  if(!active||dead)return;
  const delta=finite(dt)?clamp(dt,0,.20):0;t+=delta;poll+=delta;
  if(poll>.45){refresh();poll=0;}
  active.cloud.material.uniforms.wxClock.value=reducedEffects?0:t;
  active.waterClock.value=reducedEffects?0:t;const state=car?.state??car;
  if(car?.footprint&&!fp)setFootprint(car.footprint);
  if(active.spray){
   // Perspective scaling in physical viewport pixels, not an assumed 290px
   // test canvas. The same world-space spray is legible on a Retina display.
   const h=typeof window!=='undefined'&&finite(window.innerHeight)?window.innerHeight:466,dpr=typeof window!=='undefined'&&finite(window.devicePixelRatio)?clamp(window.devicePixelRatio,.55,1.35):1;
   active.spray.o.material.uniforms.wxPixel.value=h*.5*dpr/Math.tan((finite(camera?.fov)?camera.fov:57)*Math.PI/360);active.spray.move(state,delta,t,fp?.rear??defaultRear,reducedEffects);
  }
  const beam=active.beams;
  if(beam){
   const x=state?.x,y=state?.y,z=state?.z,yaw=state?.yaw;
   beam.visible=!volumeLights&&finite(x)&&finite(y)&&finite(z)&&finite(yaw);
   if(beam.visible){beam.position.set(x,y,z);beam.rotation.set(-(finite(state.roadPitch)?state.roadPitch:0),yaw,finite(state.roadBank)?state.roadBank:0,'YXZ');beam.material.uniforms.wxLamp.value.set((fp?.width??1.92)*.363,.61,(fp?.length??4.65)*.441);}
  }
  const u=active.particles?.material.uniforms,eye=camera?.position;if(!u||!eye||!finite(eye.x)||!finite(eye.y)||!finite(eye.z))return;
  u.wxClock.value=t;u.wxEye.value.copy(eye);const carY=car?.y??car?.state?.y??car?.root?.position?.y;
  const clearance=finite(state?.groundClearance)?Math.max(0,state.groundClearance):0;
  u.wxFloor.value=finite(carY)?carY-clearance-.12:eye.y-4.8;
 }
 function dispose(){if(dead)return;end();dead=true;current='clear';}
 const api={update,refresh,setWeather,setReducedEffects,setFootprint,dispose,get weather(){return current;},get region(){return region;},
  inspect(){return {id:current,region,night:isNight,surfaceCount:active?.surfaces.size??0,fogDensity:scene.fog?.density??null,precipitation:!!active?.particles?.visible,particleCount:(active?.particles?.visible?(current==='rain'?480:410):0),extraObjects:active?1+(active.particles?1:0)+(active.spray?1:0)+(active.beams?1:0):0,tyreSpray:!!active?.spray?.o.visible,fogBeams:!!active?.beams?.visible,wetRipples:current==='rain'&&!reducedEffects};}};
 setWeather(weather);return api;
}
