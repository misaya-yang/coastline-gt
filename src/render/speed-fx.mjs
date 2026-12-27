import {roadSupport} from '../world/road-network.mjs';
// Original track-contact effects. At most two indexed world-space draws; no webcam,
// frame grab, global blur, texture download, or influence on vehicle physics.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
const finite=(v,d=0)=>Number.isFinite(v)?v:d;
const corners=[-1,-1,1,-1,1,1,-1,1];
const WET_MIST=5,WET_GRIT=6;

// The tyre leaves a narrow deposit in the surface it actually travelled over.
// A bounded ring holds both rear tyres' tracks. Nothing is attached to the
// camera; settled marks age in the shader without repacking their vertices.
function rubberStrips(T,scene,track,roadWidth) {
 const cap=384,ttl=10.5;
 const geometry=new T.BufferGeometry(),points=new Float32Array(cap*12),stamps=new Float32Array(cap*16),ix=new Uint16Array(cap*6);
 const pts=new T.BufferAttribute(points,3).setUsage(T.DynamicDrawUsage),ink=new T.BufferAttribute(stamps,4).setUsage(T.DynamicDrawUsage);
 geometry.setAttribute('position',pts);geometry.setAttribute('stamp',ink);
 for(let i=0;i<cap;i++){const k=i*4;ix.set([k,k+1,k+2,k+2,k+1,k+3],i*6);}
 geometry.setIndex(new T.BufferAttribute(ix,1));geometry.setDrawRange(0,0);
 const clock={value:0},material=new T.ShaderMaterial({name:'Rubber transferred to asphalt',side:T.DoubleSide,transparent:true,
  depthWrite:false,depthTest:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,uniforms:{clock},
  vertexShader:`attribute vec4 stamp;varying vec4 tread;
   void main(){tread=stamp;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform float clock;varying vec4 tread;
   void main(){float age=clock-tread.z,edge=abs(tread.x);
    // Bands run along the tyre, not across the car. Use derivatives so these
    // collapse to a smooth mark at distance rather than flickering stripes.
    float q=tread.x*9.42,aa=1.-smoothstep(.20,1.45,fwidth(q));
    float ribs=1.-.13*aa*(.5+.5*cos(q));
    float grain=.96+.04*sin(abs(tread.y)*4.4+tread.x*2.)*cos(abs(tread.y)*7.1);
    float a=tread.w*ribs*grain*(1.-smoothstep(.56,1.,edge))*(1.-smoothstep(4.,10.5,age));
    if(a<.008)discard; vec3 mark=tread.y<0.?vec3(.11,.077,.042):vec3(.018,.018,.017);gl_FragColor=vec4(mark,a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 });
 material.forceSinglePass=true;
 const mesh=new T.Mesh(geometry,material);mesh.name='Rear tyre rubber / road-space tracks';mesh.renderOrder=2;mesh.frustumCulled=false;mesh.visible=false;scene.add(mesh);
 const ends=[null,null];let serial=0,size=0,lastStamp=-Infinity;
 const blank=()=>{serial=0;size=0;lastStamp=-Infinity;ends.fill(null);geometry.setDrawRange(0,0);mesh.visible=false;};
 function advance(h){
  if(!mesh.visible&&!ends[0]&&!ends[1])clock.value=0;
  clock.value+=h;if(mesh.visible&&clock.value-lastStamp>ttl){blank();}
 }
 function feed(k,x,z,y,cy,sy,power,roadDistance,speed,h,loose=false){
  let old=ends[k];
  // An established line fades to a taper. Do not join two separate slides,
  // draw a bridge from grass, or draw lines when previously parked/reset.
  if(power<.07||speed<6||roadDistance>=roadWidth+.04){ends[k]=null;return;}
  const dist=old?Math.hypot(x-old.x,z-old.z):0;
  if(old&&dist<.47)return;
  if(old&&dist>Math.max(2.2,speed*(h+.05)+.45))old=null;
  const p=track?.project?.(x,z);
  if(p&&Math.abs(p.lateral)>=(p.width??roadWidth)-.015){ends[k]=null;return;}
  const half=.073+.048*smooth(.15,.92,power),dx=cy*half,dz=-sy*half;
  const cs=p?Math.cos(p.yaw):1,sn=p?Math.sin(p.yaw):0,cross=cs*dx-sn*dz,along=sn*dx+cs*dz;
  const height=(side)=>p?finite(track.surfaceY&&roadSupport(track,p,p.lateral+side*cross,side*along),p.y)+.025:y+.025;
  const next={x,z,left:[x-dx,height(-1),z-dz],right:[x+dx,height(1),z+dz],
   s:old?Math.abs(old.s)+dist:0,loose,born:clock.value,alpha:old ? .48*smooth(.07,.84,power) : 0};
  ends[k]=next;if(!old)return;
  const slot=serial++%cap,ids=[old.left,old.right,next.left,next.right];
  for(let j=0;j<4;j++){
   const v=slot*4+j,s=j<2?old:next;
   points.set(ids[j],v*3);stamps.set([j%2?1:-1,s.loose?-s.s-.0001:s.s,s.born,s.alpha],v*4);
  }
  pts.addUpdateRange(slot*12,12);ink.addUpdateRange(slot*16,16);
  pts.needsUpdate=true;ink.needsUpdate=true;
  size=Math.min(cap,size+1);geometry.setDrawRange(0,size*6);mesh.visible=true;lastStamp=clock.value;
 }
 return {advance,feed,reset(){clock.value=0;pts.clearUpdateRanges();ink.clearUpdateRanges();blank();},dispose(){scene.remove(mesh);geometry.dispose();material.dispose();}};
}

export function createSpeedFX(T,scene,{track=null,footprint=null,limit=152}={}){
 const max=clamp(Math.floor(finite(limit,152)),32,192);
 let halfTrack,rearZ;
 function setFootprint(f){
  const rear=f?.axles?.find(a=>a.z<0);
  halfTrack=finite(rear?.halfTrack,.83);rearZ=finite(rear?.z,-1.3);
 }
 setFootprint(footprint);
 const width=finite(track?.width,6.2);
 const marks=rubberStrips(T,scene,track,width);
 const pool=Array.from({length:max},()=>({life:0}));
 const geometry=new T.BufferGeometry();
 const data=(label,size)=>{
  const array=new Float32Array(max*4*size),attr=new T.BufferAttribute(array,size);
  attr.setUsage(T.DynamicDrawUsage);geometry.setAttribute(label,attr);
  return {array,attr,size};
 };
 const centres=data('position',3),motion=data('motion',3),style=data('styleData',4),pigment=data('pigment',4);
 const quad=new Float32Array(max*8),ix=new Uint16Array(max*6);
 for(let i=0;i<max;i++){
  quad.set(corners,i*8);const k=i*4;ix.set([k,k+1,k+2,k,k+2,k+3],i*6);
 }
 geometry.setAttribute('quad',new T.BufferAttribute(quad,2));
 geometry.setIndex(new T.BufferAttribute(ix,1));geometry.setDrawRange(0,0);
 // Mass and light transmittance of real 3-D (authored) mineral eddies, baked
 // once offline, not four ordinary smoke photos. Pack in the existing contact
 // pass so dry debris, asphalt slip and steel sparks keep a shared draw.
 let powderTexture=null,retired=false,powderAssetReady=Promise.resolve();
 const powder={value:null},powderReady={value:0},saltSun={value:new T.Vector3(-.57,.66,-.31).normalize()};
 if(track?.circuitId==='bayin'&&typeof document!=='undefined'&&T.TextureLoader){
  const source=new URL('../../assets/fx/mineral-powder.png',import.meta.url);
  powderAssetReady=new Promise(resolve=>{let done=false;const timeout=setTimeout(()=>{done=true;resolve();},4100);powderTexture=new T.TextureLoader().load(source.href,t=>{if(retired||done){t.dispose();return;}done=true;clearTimeout(timeout);t.colorSpace=T.NoColorSpace;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.needsUpdate=true;powder.value=t;powderReady.value=1;resolve();},undefined,()=>{if(!done){done=true;clearTimeout(timeout);resolve();}});});
 }
 const material=new T.ShaderMaterial({
  uniforms:{mineralField:powder,mineralReady:powderReady,mineralSun:saltSun},
  name:'Tyre contact • dust / wet gravel / sparks',transparent:true,depthWrite:false,depthTest:true,
  vertexShader:`
   attribute vec2 quad;
   attribute vec3 motion;
   attribute vec4 styleData;
   attribute vec4 pigment;
   varying vec2 vQuad;
   varying vec4 vStyle;
   varying vec4 vPigment;
   varying float vRange;
   uniform vec3 mineralSun;
   varying float mineralLightX;
   void main(){
    vec4 v=modelViewMatrix*vec4(position,1.);
    vRange=length(v.xyz);mineralLightX=(mat3(viewMatrix)*mineralSun).x;
    vec2 heading=(viewMatrix*vec4(motion,0.)).xy;
    vec2 axis=(dot(heading,heading)>.0001)?normalize(heading):vec2(0.,1.);
    if(styleData.w<1.5){
     // Mostly buoyant billows, with just a hint of motion in the lower edge.
     float a=(pigment.w-.5)*1.26+motion.y*.13;
     axis=vec2(sin(a),cos(a));
    }
    vec2 crossAxis=vec2(axis.y,-axis.x);
    if(styleData.w==${WET_MIST}.){
     vec2 along=motion.xz*inversesqrt(max(.001,dot(motion.xz,motion.xz)));
     axis=(viewMatrix*vec4(along.x,.48,along.y,0.)).xy;
     crossAxis=(viewMatrix*vec4(-along.y,0.,along.x,0.)).xy;
     if(crossAxis.x*axis.y-crossAxis.y*axis.x<0.)crossAxis=-crossAxis;
    }
    v.xy+=crossAxis*quad.x*styleData.x+axis*quad.y*styleData.y;
    gl_Position=projectionMatrix*v;
    vQuad=quad;vStyle=styleData;vPigment=pigment;
   }`,
  fragmentShader:`
   varying vec2 vQuad;
   varying vec4 vStyle;
   varying vec4 vPigment;
   varying float vRange;
   uniform sampler2D mineralField;
   uniform float mineralReady;
   varying float mineralLightX;
   float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
   float grain(vec2 p){
    vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y);
   }
   void main(){
    vec2 v=vQuad;
    float a=vStyle.z;
    vec3 coat=vPigment.rgb;
    if(vStyle.w<0.&&mineralReady>.5){
     // Four different solids: R integrates their thickness along the
     // view, G is the baked light transport from the sky, B is the
     // horizontal gradient presented toward our regional sun.
     float tile=floor(vPigment.w*3.999);
     vec2 u=v*.5+.5;
     if(fract(vPigment.w*7.123)<.5)u.x=1.-u.x;
     vec2 tc=(u*.985+.0075+vec2(mod(tile,2.),floor(tile*.5)))*.5;
     vec3 densityLight=texture2D(mineralField,tc).rgb;
     float density=densityLight.r;
     float lit=clamp(.10+.80*densityLight.g+.36*(densityLight.b-.5)*mineralLightX+.10*v.y,0.,1.);
     // Warm fresh earth in the dense shadow; diffuse beige sunlit rim.
     // Total optical depth fades to zero rather than whitening the view.
     coat=mix(vec3(.068,.042,.027),vec3(.99,.70,.402),lit*lit);
     coat*=.88+.35*vPigment.w;a*=density;
    }else if(vStyle.w<1.5||vStyle.w==${WET_MIST}.){
     // Multiscale porous plume. A very soft underside reads as road contact
     // without a round, opaque 'cloud sprite' pasted into the chase camera.
     vec2 nudged=v*vec2(1.,.97)-vec2(.04*sin(v.y*4.+vPigment.w*6.),0.);
     float r=dot(nudged,nudged);
     if(r>1.18) discard;
     float fog=.62*grain(v*2.18+vPigment.w*39.)+.38*grain(v*5.3-vPigment.w*81.);
     a*=(1.-smoothstep(.18,1.04,r+(fog-.47)*.40))*smoothstep(.23,.68,fog);
     a*=smoothstep(-1.,-.64,v.y);
     coat*=.74+.32*smoothstep(-.65,.91,v.y)+.11*fog;
    }else if(vStyle.w==${WET_GRIT}.){
     // Rounded, mud-coated grit carries a small highlight on its leading edge.
     float r=dot(v,v);
     a*=1.-smoothstep(.12,.87,r);
     coat*=.74+.43*smoothstep(-.15,.68,v.y);
    }else{
     // Sparks and gravel are narrow, angular streaks aligned to real
     // tangential velocity. None of the strokes are fixed to the screen.
     float width=(vStyle.w>2.5?.63:.69)*(1.-.72*pow(abs(v.y),1.65));
     a*=(1.-smoothstep(width*.30,width,abs(v.x)))*(1.-smoothstep(.16,1.,abs(v.y)));
     if(vStyle.w>2.5&&vStyle.w<3.5){
      coat+=vec3(1.10,.61,.15)*(1.-smoothstep(0.,.46,abs(v.x)))*smoothstep(-.64,.10,v.y);
     }
    }
    a*=smoothstep(.44,1.44,vRange)*(1.-smoothstep(40.,86.,vRange));
    if(a<.007) discard;
    gl_FragColor=vec4(coat,a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 });
 const mesh=new T.Mesh(geometry,material);
 mesh.name='Contact wakes / local moving debris';mesh.frustumCulled=false;mesh.renderOrder=7;mesh.visible=false;scene.add(mesh);
 let serial=0,rand=451819,previous=null,lastImpact=0,impactAt=0,vergeTimer=0,disposed=false;
 const dragCarry=[0,0],gritCarry=[0,0];
 const r=()=>((rand=(Math.imul(rand,1664525)+1013904223)>>>0)/4294967296);
 // Tyre smoke, dry dust/gravel, sparks, verge husk, wet mist and muddy grit.
 const tones=[[.50,.49,.46],[.53,.418,.28],[.38,.28,.18],[1.75,.65,.18],[.58,.49,.27],[.22,.24,.23],[.16,.127,.091]];
 function spawn(kind,x,y,z,vx,vy,vz,life,wide,length,opacity,shade=1){
  const p=pool[serial++%max];
  p.kind=kind;p.age=0;p.life=life;p.x=x;p.y=y;p.z=z;p.vx=vx;p.vy=vy;p.vz=vz;
  p.wide=wide;p.long=length;p.opacity=opacity;p.shade=shade;p.seed=r();p.floor=y-.049;
 }
 function reset(){
  for(const p of pool)p.life=0;
  previous=null;lastImpact=0;impactAt=0;vergeTimer=0;
  marks.reset();dragCarry.fill(0);gritCarry.fill(0);geometry.setDrawRange(0,0);mesh.visible=false;
 }
 function surfaceAt(x,z,y){
  if(!track?.project)return y;
  const p=track.project(x,z);if(!p)return y;
  const road=track.surfaceY?roadSupport(track,p):p.y;
  const side=smooth(width+1.1,width+5.8,Math.abs(p.lateral));
  const ground=side>0?(track.groundY?.(x,z)??road):road;
  const h=road+(ground-road)*side;
  return clamp(finite(h,y),y-.55,y+.45);
 }
 function pack(){
  let live=0;
  for(const p of pool){
   if(!(p.life>0))continue;
   const t=p.age/p.life,wetMist=p.kind===WET_MIST,puff=p.kind<2||wetMist;
   const fade=1-smooth(puff?.22:.17,1,t),appear=smooth(0,puff?.066:.025,p.age);
   const a=p.opacity*fade*appear;if(a<.009)continue;
   const scale=wetMist?1+1.14*t:p.kind===1&&p.wide>.45?1+2.42*t:puff?1+2.7*t:1+.12*t;
   const blur=puff?1+.77*t:1+Math.min(1.36,Math.hypot(p.vx,p.vz)*.037);
   const col=tones[p.kind],temp=p.kind===3?1.12-.53*t:1,j=live*4;
   for(let q=0;q<4;q++){
    const a3=(j+q)*3,a4=(j+q)*4;
    centres.array[a3]=p.x;centres.array[a3+1]=p.y;centres.array[a3+2]=p.z;
    motion.array[a3]=p.vx;motion.array[a3+1]=p.vy;motion.array[a3+2]=p.vz;
    style.array[a4]=p.wide*scale;style.array[a4+1]=p.long*scale*blur;style.array[a4+2]=a;style.array[a4+3]=p.kind===1&&p.wide>.45?-1:p.kind;
    pigment.array[a4]=col[0]*temp*p.shade;pigment.array[a4+1]=col[1]*temp*p.shade;pigment.array[a4+2]=col[2]*temp*p.shade;pigment.array[a4+3]=p.seed;
   }
   live++;
  }
  geometry.setDrawRange(0,live*6);mesh.visible=live>0;
  if(!live)return;
  for(const a of [centres,motion,style,pigment]){
   a.attr.clearUpdateRanges();a.attr.addUpdateRange(0,a.size*live*4);a.attr.needsUpdate=true;
  }
 }
 function update(s,dt,driving){
  if(disposed)return;
  if(!driving||!s||!Number.isFinite(s.x+s.y+s.z+s.yaw)){if(previous||mesh.visible)reset();return;}
  const h=clamp(finite(dt),0,.10),spd=Math.abs(finite(s.speed)),forward=s.speed>0;
  if(!h)return;
  if(previous&&Math.hypot(s.x-previous.x,s.z-previous.z)>Math.max(5.,spd*(h+.058)+3.4)) reset();
  marks.advance(h);
  const cy=Math.cos(s.yaw),sy=Math.sin(s.yaw),angle=s.yaw-finite(s.roadYaw,s.yaw),lat=finite(s.lateral);
  const vx=finite(s.vx,s.speed*sy),vz=finite(s.vz,s.speed*cy);
  const slide=clamp(Math.max(finite(s.rearScrub),.67*finite(s.drift),smooth(.085,.345,Math.abs(finite(s.driftAngle)))),0,1)*smooth(7,16,spd);
  const water=s.wetness??(s.weather==='rain'?1:0);
  const wetGravel=(track?.circuitId==='bayin'||track?.circuitId==='yunling'||track?.branches?.length)&&finite(s.roadGravelRatio)>.25
    ?smooth(.12,.67,water):0;
  for(const p of pool){
   if(!(p.life>0))continue;
   p.age+=h;if(p.age>=p.life){p.life=0;continue;}
   const wetMist=p.kind===WET_MIST,smoke=p.kind<2,decay=Math.exp(-(wetMist?2.8:p.kind===1&&p.wide>.45?1.38:smoke?2.3:1.37)*h);
   p.x+=p.vx*h;p.z+=p.vz*h;p.y+=p.vy*h;p.vx*=decay;p.vz*=decay;
   if(wetMist)p.vy*=Math.exp(-6.2*h);
   else if(smoke){p.vy*=Math.exp(-.8*h);p.vx+=.10*h;p.vz-=.14*h;}
   else {
    p.vy-=(p.kind===4?2.2:8.6)*h;
    if(p.y<p.floor){
     if(p.kind===3||p.kind===WET_GRIT){p.life=0;continue;}
     p.y=p.floor+.018;p.vy=Math.abs(p.vy)*.24;p.vx*=.66;p.vz*=.66;
    }
   }
  }
  for(let k=0;k<2;k++){
   const side=k*2-1,lx=side*halfTrack,offset=lat+lx*Math.cos(angle)+rearZ*Math.sin(angle),
    edge=Math.max(smooth(width-.03,width+.54,Math.abs(offset)),s.surface==='grass'?.89:0,finite(s.roadGravelRatio)),
    naturalDust=finite(s.roadGravelRatio)>.25?1:0,
    dust=edge*smooth(3.8,18,spd)*(1-.65*water),
    smoke=slide*(1-edge)*(1-smooth(.05,.58,water));
   // Side-specific contact stops the outside strip when one wheel finds gravel.
   marks.feed(k,s.x+lx*cy+rearZ*sy,s.z-lx*sy+rearZ*cy,s.y,cy,sy,forward&&!s.airborne&&s.surface!=='grass'?Math.max(smoke,finite(s.roadGravelRatio)*slide*.60):0,Math.abs(offset),spd,h,finite(s.roadGravelRatio)>.25);
   const exhaustOfTyres=forward&&!s.airborne?Math.max(dust,smoke):0;
   dragCarry[k]=Math.min(4,dragCarry[k]+(exhaustOfTyres<.12?0:h*(smoke*15+dust*(naturalDust?29+14*wetGravel:17))));
   const count=dragCarry[k]|0;dragCarry[k]-=count;
   for(let i=0;i<count;i++){
    const u=(i+.65)/Math.max(1,count),x0=previous?previous.x+(s.x-previous.x)*u:s.x,z0=previous?previous.z+(s.z-previous.z)*u:s.z;
    const x=x0+lx*cy+(rearZ-.13)*sy,z=z0-lx*sy+(rearZ-.13)*cy;
    if(wetGravel===1||wetGravel>0&&r()<wetGravel){
     // Gravel binds much of the fine sediment when wet. The remaining wake
     // travels along the contact patches, close to the ground and short-lived.
     const across=side*(.51+r()*1.29),carry=.56+r()*.22;
     spawn(WET_MIST,x,surfaceAt(x,z,s.y)+.072+r()*.034,z,
       vx*carry+cy*across,.22+r()*.42,vz*carry-sy*across,
       .40+r()*.24,.14+r()*.10,.20+r()*.16,.165+dust*(.27+r()*.18),.85+r()*.24);
     continue;
    }
    const soil=dust>smoke,power=soil?dust:smoke,y=surfaceAt(x,z,s.y)+.11+r()*.062,scatter=(r()-.42)*1.24;
    if(naturalDust&&soil){
     // Fine powder takes up some of the tyre's forward velocity. A fast rear
     // axle no longer leaves every puff 15–25 m behind the chase camera before
     // it has faded in. Relatively coarse jets separate outward; airborne fines
     // entrain below the bumper and broaden into a common translucent wake.
     const u=r(),entrained=u<.61,outer=entrained&&u<.42,roll=entrained?.62+.12*u:.19+.13*u,
      across=entrained?(outer?side*(2.42+u*2.85):-side*(.57+.97*u))+scatter*.54:side*(.42+r()*1.55),
      haze=entrained?.54+.16*u:.18+.09*u;
     spawn(1,x,y,z,vx*roll+cy*across,(entrained?(outer?1.09:.71):.43)+r()*.52,vz*roll-sy*across,
       (entrained?1.62:.67)+r()*.26,haze,(entrained?.30:.16)+(entrained?.20:.07)*r(),
       (.11+power*(entrained?.145:.20))*(.70+.34*r()),.90+r()*.22);
    }else spawn(soil?1:0,x,y,z,vx*(soil?.065:.083)+cy*scatter,.32+r()*.42,vz*(soil?.065:.083)-sy*scatter,
     (soil?.52:.36)+r()*.34,.15+r()*.16,.105+r()*.10,
     (soil?.18+power*.43:.10+power*.32)*(.80+.20*r()),.79+r()*.24);
   }
   gritCarry[k]=Math.min(4,gritCarry[k]+(forward&&!s.airborne?h*dust*14:0));
   const rocks=gritCarry[k]|0;gritCarry[k]-=rocks;
   for(let i=0;i<rocks;i++){
    const x=s.x+lx*cy+(rearZ-.2)*sy,z=s.z-lx*sy+(rearZ-.2)*cy,scatter=side*(.38+r()*2.22);
    const ground=surfaceAt(x,z,s.y);
    if(wetGravel===1||wetGravel>0&&r()<wetGravel){
     const carry=.38+r()*.20;
     spawn(WET_GRIT,x,ground+.029,z,vx*carry+cy*scatter,.30+r()*.76,vz*carry-sy*scatter,
      .16+r()*.21,.005+r()*.009,.013+r()*.025,.44+r()*.19,.76+r()*.46);
     pool[(serial-1)%max].floor=ground;
    }else spawn(2,x,ground+.033,z,vx*.13+cy*scatter,.40+r()*1.6,vz*.13-sy*scatter,
     .25+r()*.33,.019+r()*.027,.062+r()*.10,.40+r()*.27,.79+r()*.46);
   }
  }
  // A short scattering burst only when metal actually reaches the rail. A
  // front/side bump into a rival near track centre must never make rail sparks.
  const impact=finite(s.impact),edgeSide=Math.sign(lat)||1,nearRail=s.impactMaterial?
    s.impactMaterial==='rail':
    Math.abs(lat)>width+.12 && (typeof track?.hasRail==='function'?track.hasRail(s.s,edgeSide):false);
  impactAt=Math.max(0,impactAt-h);
  if(nearRail&&impact>.16&&(lastImpact<.11||impact-lastImpact>.085)&&impactAt===0&&spd>5){
   const rx=Math.cos(finite(s.roadYaw,s.yaw)),rz=-Math.sin(finite(s.roadYaw,s.yaw));
   const x=s.x+edgeSide*rx*.94,z=s.z+edgeSide*rz*.94;
   const n=Math.round(9+19*smooth(.16,.82,impact));
   for(let i=0;i<n;i++){
    const d=.30+r()*2.92,along=.17+r()*.345,y=s.y+.20+r()*.29;
    spawn(3,x+sy*(r()-.45),y,z+cy*(r()-.45),vx*along-edgeSide*rx*d,
     .27+r()*2.2,vz*along-edgeSide*rz*d,.12+r()*.22,.009+r()*.012,.042+r()*(.078+.095*impact),
     .62+r()*.31,.92+r()*.30);
    // The bumper height is not the ground height.
    pool[(serial-1)%max].floor=s.y+.025;
   }
   impactAt=.19;
  }
  lastImpact=impact;
  // No artificial full-screen speed lines: a few sunlit dry seed husks close
  // to the verge provide periphery parallax, and only on genuinely fast laps.
  vergeTimer-=h;
  if(forward&&vergeTimer<=0&&spd>41&&track?.sample&&Number.isFinite(s.s)){
    const side=r()<.50?-1:1,d=side*(width+.66+r()*.48),q=track.sample(s.s+12+r()*18),c=Math.cos(q.yaw),n=Math.sin(q.yaw);
    const x=q.x+c*d,z=q.z-n*d;
    spawn(4,x,surfaceAt(x,z,q.y)+.17+r()*.20,z,c*(-side*.35+r()*.33),.35+r()*.35,-n*(-side*.35+r()*.33),.29+r()*.36,
      .012+r()*.021,.049+r()*.083,.35+r()*.31,.78+r()*.40);
    vergeTimer=.035+r()*.11;
  }
  previous={x:s.x,z:s.z};pack();
 }
 function dispose(){
  if(disposed)return;
  disposed=true;retired=true;reset();marks.dispose();scene.remove(mesh);geometry.dispose();material.dispose();powderTexture?.dispose();
 }
 return {update,reset,dispose,setFootprint,ready:powderAssetReady};
}
