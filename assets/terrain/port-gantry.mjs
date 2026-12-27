import {assembly} from './port-industrial/geometry.mjs';
import {canLoadCoastal} from './coastal-scans.mjs';
import {portSheetTextures} from './region-light.mjs';
import {fitRailClamp,gantryLegStations,hangingCable,travelAccess,travelGear,travelReel} from './port-industrial/gantry-travel.mjs';

export const QUAY_RAIL_HALF_GAUGE=.82*15.24;
const gauge=QUAY_RAIL_HALF_GAUGE;
const layouts=[
  {boom:34,back:16,lift:28,stowed:true,steel:0x837055,roof:0x565b4d},
  {boom:42,back:18,lift:33,trolley:-34,pickup:12.0,steel:0x657e81,roof:0x4b6161},
  {boom:38,back:16,lift:31.4,trolley:-25,pickup:15.1,steel:0x858573,roof:0x5f6156,boxBoom:true},
];
const wire=0x3d4642,deck=0x535b55,ipe=0x65746e,guard=0xa69562;

function finishes(T){
  const finish=(name,roughness,metalness,envMapIntensity)=>new T.MeshStandardMaterial({name,vertexColors:true,roughness,metalness,envMapIntensity});
  const paint=finish('quay enamel over high tensile steel',.76,.12,.54);
  let scan,finishScan;
  if(canLoadCoastal())portSheetTextures(T).then(([photo,surface])=>{scan=photo;finishScan=surface;paint.needsUpdate=true;}).catch(()=>{});
  paint.customProgramCacheKey=()=>'meridian-gantry-coatings-'+!!scan;
  paint.onBeforeCompile=shader=>{
    if(scan){
      shader.uniforms.cranePhotograph={value:scan};
      shader.uniforms.craneRoughness={value:finishScan};
    }
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec3 vCraneEnamel,vCraneNormal;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvCraneEnamel=position;vCraneNormal=normal;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
varying vec3 vCraneEnamel,vCraneNormal;
${scan?'uniform sampler2D cranePhotograph,craneRoughness;':''}
float craneHash(vec3 p){
  p=fract(p*.1031);
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float cranePaintNoise(vec3 p){
  vec3 a=floor(p),b=fract(p);
  b=b*b*(3.-2.*b);
  float n0=mix(mix(craneHash(a),craneHash(a+vec3(1,0,0)),b.x),
               mix(craneHash(a+vec3(0,0,1)),craneHash(a+vec3(1,0,1)),b.x),b.z);
  a.y+=1.;
  float n1=mix(mix(craneHash(a),craneHash(a+vec3(1,0,0)),b.x),
               mix(craneHash(a+vec3(0,0,1)),craneHash(a+vec3(1,0,1)),b.x),b.z);
  return mix(n0,n1,b.y);
}`)
      .replace('#include <color_fragment>',`#include <color_fragment>
vec3 en=vCraneEnamel;
float railSplash=(1.-smoothstep(.65,3.85,en.y))*cranePaintNoise(en*vec3(1.6,.9,2.7));
float streak=cranePaintNoise(en*vec3(8.7,.62,6.23));
float paintPatch=cranePaintNoise(en*vec3(1.49,.44,1.69));
float flange=smoothstep(.70,.86,paintPatch)*smoothstep(.46,.80,streak);
float grease=(1.-smoothstep(.34,1.65,en.y))*smoothstep(.23,.66,streak)*.44;
float washdown=cranePaintNoise(en*vec3(2.66,.26,3.53));
diffuseColor.rgb*=.87+.19*paintPatch-.31*railSplash-.23*grease;
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.084,.051,.032),.52*flange+.33*railSplash);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.18,.171,.141),.24*washdown*railSplash);
${scan?`vec3 wn=abs(normalize(vCraneNormal));
vec2 uv=wn.y>.7?en.xz:vec2(wn.x>wn.z?en.z:en.x,en.y);
vec3 phot=texture2D(cranePhotograph,uv*.41).rgb;
float wash=dot(phot,vec3(.21,.72,.07));
diffuseColor.rgb*=mix(.76,1.11,smoothstep(.045,.34,wash));`:''}
`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
${scan?'roughnessFactor=mix(roughnessFactor,.50+.43*texture2D(craneRoughness,uv*.41).b,.44);':''}
roughnessFactor=mix(roughnessFactor,.49,grease*.69);`);
  };
  return {paint,
    metal:finish('worn gantry rail and winch steel',.63,.44,.57),
    glass:finish('opaque safety glazing',.34,.19,.77)};
}

function cage(k,x,z,y,w,d,close){
  const a=x-w/2,b=x+w/2,c=z-d/2,e=z+d/2;
  for(const h of [y+.50,y+1.04]){
    for(const u of [a,b])k.round('metal',guard,[u,h,c],[u,h,e],.032);
    for(const v of [c,e])k.round('metal',guard,[a,h,v],[b,h,v],.032);
  }
  if(close)for(const u of [a,(a+b)/2,b])for(const v of [c,e])k.round('metal',guard,[u,y,v],[u,y+1.05,v],.030);
}

function stair(k,a,b,close){
  const q=(t,side)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+side*.45+(b[2]-a[2])*t];
  for(const s of [-1,1]){
    k.beam('metal',ipe,q(0,s),q(1,s),.087,.078);
    if(close){
      const p=q(0,s),e=q(1,s);p[1]+=.87;e[1]+=.87;k.round('metal',guard,p,e,.025);
    }
  }
  const n=close?15:7;
  for(let i=0;i<n;i++){
    const p=q((i+.5)/n,0);
    k.slab('metal',deck,p,[Math.abs(a[0]-b[0])/n+.031,.055,1.0]);
  }
}

// Welded hollow sections use actual chamfered flange corners and taper
// towards the pin. Chamfer size is large enough to read through distance mips.
function boxSection(T,k,from,to,start,end,color){
  const lo=new T.Vector3(...from),hi=new T.Vector3(...to);
  const axis=hi.clone().sub(lo).normalize();
  const up=Math.abs(axis.y)<.90?new T.Vector3(0,1,0):new T.Vector3(0,0,1);
  const side=up.clone().cross(axis).normalize();up.crossVectors(axis,side);
  const ring=(p,w,d)=>{
    const a=w*.5,b=d*.5,c=Math.min(a,b)*.175;
    return [[-a+c,-b],[a-c,-b],[a,-b+c],[a,b-c],[a-c,b],[-a+c,b],[-a,b-c],[-a,-b+c]]
      .map(([x,y])=>p.clone().addScaledVector(side,x).addScaledVector(up,y).toArray());
  };
  const a=ring(lo,...start),b=ring(hi,...end);
  for(let i=0;i<8;i++)k.face('paint',color,[a[i],a[(i+1)%8],b[(i+1)%8],b[i]]);
  k.face('paint',color,[...a].reverse());k.face('paint',color,b);
  return [a,b];
}

function portalIdentifier(k,slot,x,z,close){
  const plateX=x+.67,plateY=10.84,plateZ=z*.925;
  // The berth nameplate sits on stand-offs on the landside portal. Plate
  // graphics are sized to remain legible from the truck lane.
  k.slab('metal',0x52594e,[plateX-.12,plateY,plateZ],[.38,1.76,2.42]);
  k.slab('metal',0x374b51,[plateX+.12,plateY,plateZ],[.12,1.59,2.18]);
  const strokes=[
    [[-.37,-.40],[-.37,.38],[-.01,.38],[-.01,-.40],[-.37,-.40]],
    slot===0 ? [[.15,.25],[.33,.39],[.33,-.40]] :
    slot===1 ? [[.14,.36],[.51,.36],[.51,.06],[.14,-.40],[.52,-.40]] :
    [[.15,.38],[.51,.38],[.51,-.39],[.15,-.39],[.51,-.39],[.51,-.02],[.22,-.02]]
  ];
  for(const digit of strokes){
    for(let i=1;i<digit.length;i++){
      const point=([u,v])=>[plateX+.193,plateY+v,plateZ+u*1.41-.10];
      k.beam('metal',0xc1bca6,point(digit[i-1]),point(digit[i]),.028,.081);
    }
  }
  if(close)for(const v of [-.69,.69])for(const u of [-.95,.95]){
    k.round('metal',0xa29a86,[plateX+.182,plateY+v,plateZ+u],[plateX+.225,plateY+v,plateZ+u],.043);
  }
}

/** Original ship-to-shore crane, world-aligned X gantry travel span and unscaled rail contact. */
export function createPortGantry(T,slot,{close=false}={}){
  const profile=layouts[slot];
  if(!profile)throw RangeError(`Unknown gantry berth ${slot}`);
  const k=assembly(T,finishes(T),{segments:close?12:8});
  const {steel,lift,back,roof,stowed,boxBoom}=profile;
  const log=(x,y,z,w,h,d,c=steel)=>k.slab('paint',c,[x,y,z],[w,h,d]);
  const chord=(a,b,w,d=w,c=steel)=>k.beam('paint',c,a,b,w,d);
  const rope=(a,b,r=.063)=>k.round('metal',wire,a,b,r);
  const hinge=-gauge,hingeY=lift+.31,out=hinge-profile.boom;
  const head=lift+13.1,headX=-3.7;
  const bridgeZ=boxBoom?3.51:4.9;
  const portal=gantryLegStations,legs=[];
  for(const x of [-gauge,gauge])for(const z of portal){
    const truck=travelGear(k,{x,z,paint:steel,close});
    if(x>0&&z<0)fitRailClamp(k,x,z,steel,close);
    const leanX=x*.96,leanZ=z*.79;
    const rings=boxSection(T,k,[x,1.25,z],[leanX,lift-1.78,leanZ],[1.46,1.25],[1.24,1.06],steel);
    legs.push({rings,truck});
    if(x>0){
      portalIdentifier(k,slot,leanX+.34,z,close);
      for(const h of [1.68,5.94]){
        const p=(h-1.25)/(lift-3.03);
        const seamX=x+(leanX-x)*p,seamZ=z+(leanZ-z)*p;
        log(seamX,h,seamZ,1.49,.115,1.31,0x6f6e61);
        if(close)for(const offset of [-.36,.36]){
          k.round('metal',0x959080,[seamX+.738,h+.075,seamZ+offset],[seamX+.783,h+.075,seamZ+offset],.041);
        }
      }
    }
    if(boxBoom){
      log(x,2.19,z,.98,.46,1.28,deck);
      chord([x,3.23,z],[leanX,lift-1.95,leanZ],.66,.52,roof);
    }else chord([x,6.50,z],[leanX,lift-2.05,leanZ],.45,.53,roof);
  }
  travelAccess(k,{x:gauge,z:portal[0],steel,low:!close});
  travelReel(k,gauge,portal[1],steel,close);
  for(const x of [-gauge,gauge]){
    if(x<0)chord([x,4.52,portal[0]],[x,4.52,portal[1]],.615,.81);
    else{
      boxSection(T,k,[x-.043,5.20,portal[0]],[x-.043,5.20,portal[1]],[.89,1.19],[.88,1.09],steel);
      const lower=x+.542, higher=x+.675;
      for(const [i,z] of portal.entries()){
        const toward=i===0?1:-1;
        // The gusset follows the actual span and diagonal, with a shoulder
        // into the web. It casts a small shadow on the steel beneath it.
        const gusset=[[z-toward*.47,4.56],[z+toward*1.28,4.66],[z+toward*.84,5.57],
          [z+toward*.38,6.64],[z-toward*.43,6.23]];
        k.profile('paint',i===0?0x77837b:0x6d7b72,gusset,.097,{x:lower,bevel:.019});
        if(close){
          k.round('metal',deck,[lower,5.11,z+toward*.15],[higher,5.11,z+toward*.15],.189);
          k.round('metal',ipe,[higher-.012,5.11,z+toward*.15],[higher+.044,5.11,z+toward*.15],.137);
          for(const [u,v] of [[.67,4.88],[.41,5.41],[.10,5.80],[-.13,4.87]])
            k.round('metal',0x8d8774,[lower+.039,v,z+toward*u],[lower+.105,v,z+toward*u],.066);
        }
        log(x+.08,2.68,z+toward*.04,.30,.23,1.33,0x998958);
      }
    }
    chord([x,lift-2.30,portal[0]*.79],[x,lift-2.30,portal[1]*.79],.89,1.09);
    chord([x,5.15,portal[0]*.98],[x,lift-2.20,portal[1]*.79],.56,.63);
    chord([x,5.15,portal[1]*.98],[x,lift-2.20,portal[0]*.79],.43,.54);
  }
  for(const z of portal){
    chord([-gauge,lift-2.37,z*.79],[gauge,lift-2.37,z*.79],.94,.93);
    chord([-gauge,lift-2.35,z*.79],[headX,head,z*.47],.64,.59);
    chord([gauge,lift-2.35,z*.79],[headX,head,z*.47],.82,.90);
  }
  chord([headX,head,-4.03],[headX,head,4.03],.65,.65);
  for(const z of [-bridgeZ,bridgeZ]){
    // Full backreach has chords, diagonals and visible cavities.
    if(boxBoom){
      boxSection(T,k,[hinge,hingeY,z],[gauge+back,hingeY,z],[1.05,2.45],[.88,1.84],steel);
      for(const x of [hinge+3.11,-.58,gauge-.78,gauge+back-1.44])
        log(x,hingeY,z,close?.28:.37,1.97,1.13,0x777665);
    }else{
      for(const y of [hingeY-1.24,hingeY+1.16])chord([hinge,y,z],[gauge+back,y,z],.70,.69);
      for(let i=0;i<8;i++){
        const a=hinge+(gauge*2+back)*i/8,b=hinge+(gauge*2+back)*(i+1)/8;
        chord([a,hingeY+(i%2?1.17:-1.20),z],[b,hingeY+(i%2?-1.20:1.17),z],.28,.31);
        if(close)chord([a,hingeY-1.17,z],[a,hingeY+1.13,z],.13,.14);
      }
    }
    rope([headX,head,z*.77],[gauge+back-.52,hingeY+1.21,z]);
    const boomPoint=(t,offset=0)=>stowed?[hinge-13.9*t,hingeY+31.0*t+offset,z]:[hinge+(out-hinge)*t,hingeY+t*.73+offset,z];
    if(boxBoom){
      boxSection(T,k,boomPoint(0),boomPoint(1),[1.05,2.43],[.66,.95],steel);
      chord(boomPoint(.82,-.36),boomPoint(1,-.34),.29,.29,roof);
    }else{
      for(const h of [-.86,1.03])chord(boomPoint(0,h),boomPoint(1,h),.58,.59);
      const panels=stowed?7:10;
      for(let i=0;i<panels;i++){
        chord(boomPoint(i/panels,i%2?1.03:-.86),boomPoint((i+1)/panels,i%2?-.86:1.03),.236,.25);
        if(close)chord(boomPoint(i/panels,-.86),boomPoint(i/panels,1.03),.107,.129);
      }
    }
    for(const t of [.19,.47,.72,1.0]){
      const a=boomPoint(t,-.85);if(z>0)chord([a[0],a[1],-bridgeZ],a,.29,.36);
    }
    rope([headX,head+.18,z*.76],boomPoint(stowed?.77:.74,1.11));
    rope([headX,head+.12,z*.76],boomPoint(1.0,1.17),.056);
  }
  // Backreach carries the hoist machinery, access landing and boom-balance ballast.
  const rear=gauge+back-4.4;
  log(rear,lift+2.70,0,7.9,3.29,6.6,steel);
  log(rear,lift+4.43,0,8.59,.27,7.11,roof);
  log(rear+1.0,lift-1.61,-.04,4.94,1.73,4.63,0x74776b);
  log(rear+.98,lift-.64,-.04,5.07,.26,4.83,roof);
  for(const j of [-2.18,.34,2.04])log(rear+j,lift+2.65,3.342,1.29,.91,.075,deck);
  log(rear-3.44,lift+2.78,-3.345,1.21,2.36,.10,roof);
  if(close){
    for(const u of [-2.66,-2.08,-1.50])for(let y=lift+2.36;y<lift+3.24;y+=.19)log(rear+u,y,3.394,.45,.031,.058,ipe);
    log(rear,lift+1.12,0,9.19,.16,8.45,deck);cage(k,rear,0,lift+1.20,9.05,8.12,true);
    stair(k,[rear-8.38,lift-1.13,-4.12],[rear-4.39,lift+1.12,-4.12],true);
    stair(k,[gauge-4.80,4.51,8.03],[gauge+.18,7.72,8.03],true);
    for(const x of [rear-2.65,rear+2.55])k.round('metal',ipe,[x,lift+4.51,.66],[x,lift+5.08,.66],.29);
    const serviceX=boxBoom?gauge+back*.27:rear-5.8;
    const serviceY=hingeY-1.58, serviceZ=bridgeZ+.96;
    log(serviceX,serviceY,serviceZ,back*.64,.165,1.72,deck);
    cage(k,serviceX,serviceZ,serviceY+.09,back*.65,1.68,true);
    for(const x of [serviceX-back*.28,serviceX+back*.29])
      k.beam('metal',ipe,[x,serviceY-.055,serviceZ+.784],[x,serviceY-.91,bridgeZ-.09],.093);
  }
  if(!stowed){
    const t=profile.trolley,pickup=profile.pickup;
    log(t,lift-1.03,0,4.94,.82,8.32,deck);
    log(t+1.06,lift-2.90,3.93,2.69,.96,2.41,roof);
    log(t+2.19,lift-2.00,3.93,.42,1.62,2.41,roof);
    k.slab('glass',0x596b6b,[t-.236,lift-2.00,3.94],[.069,1.53,2.19]);
    k.slab('glass',0x607471,[t+1.03,lift-2.00,5.111],[2.39,1.53,.051]);
    for(const x of [t-.28,t+.79,t+1.99])log(x,lift-1.97,5.148,.085,1.58,.10,roof);
    log(t+.84,lift-2.29,5.149,2.40,.064,.085,roof);
    log(t+1.06,lift-.96,3.96,2.97,.19,2.66,steel);
    for(const f of [-1,1]){
      const z=f*1.06;
      k.round('metal',deck,[t-.93,lift-1.27,z],[t+.93,lift-1.27,z],.319);
      for(const side of [-1,1]){
        const x=t+side*.85;
        k.round('metal',ipe,[x-.080,lift-1.27,z],[x+.080,lift-1.27,z],.392);
        rope([x,lift-1.62,z],[t+side*.77,pickup+.78,f*.92],.058);
      }
      k.round('metal',wire,[t-.72,pickup+.65,f*.91],[t+.72,pickup+.65,f*.91],.184);
    }
    log(t,pickup+.50,0,2.27,.44,4.10,guard);
    log(t,pickup+.20,0,1.32,.29,6.09,deck);
    for(const s of [-1,1])log(t,pickup+.18,s*2.91,2.58,.27,.39,guard);
    if(close){
      for(const z of [-2.89,2.89])for(const x of [-1.04,1.04]){
        const end=[t+x,pickup+.092,z];
        chord([t+x,pickup+.30,z],end,.161,.178,0x686458);
        log(t+x,pickup+.06,z,.178,.10,.13,0x4f544d);
      }
      const bridgeCable=bridgeZ+.12;
      for(let j=0;j<7;j++){
        const x=t-3.35+1.18*j;
        k.round('metal',ipe,[x-.13,lift+1.17,bridgeCable],[x+.13,lift+1.17,bridgeCable],.072);
        hangingCable(k,[x,lift+1.08,bridgeCable],[x+1.18,lift+1.08,bridgeCable],.59+j*.037,.039,wire,6);
      }
    }
  }
  const root=k.finish(`Meridian / ${stowed?'raised service crane':'ship-to-shore crane '+slot}`);
  for(const mesh of root.children)mesh.castShadow=close&&mesh.material.name!=='opaque safety glazing';
  root.userData.gantry={railCenters:[-gauge,gauge],spreader:stowed?null:profile.pickup,stowed,close,boxBoom:!!boxBoom,legs};
  return root;
}
