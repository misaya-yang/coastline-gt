import {assembly} from './port-industrial/geometry.mjs';
import {canLoadCoastal} from './coastal-scans.mjs';
import {portConcreteTextures,portSheetTextures} from './region-light.mjs';

const sites=[
  {id:'North dock fabrication works',x:-211,z:18,span:[34,24],kind:'fabrication'},
  {id:'South Exchange district steam plant',x:18,z:-410,span:[55,37],kind:'steam'},
];
const plate=0x71817a,rust=0x816453,dark=0x4b5550,trim=0x838a7a,brick=0x9c7961;

function skylineSurface(T,material,stone,low){
  if(low||!canLoadCoastal())return;
  const request=stone?portConcreteTextures:portSheetTextures;
  request(T).then(([color,relief])=>{
    material.customProgramCacheKey=()=>stone?'brick-and-mineral-hall':'skyline-weathered-sheet';
    material.onBeforeCompile=shader=>{
      shader.uniforms.plantPhoto={value:color};
      shader.uniforms.plantRelief={value:relief};
      shader.vertexShader=shader.vertexShader
        .replace('#include <common>','#include <common>\nvarying vec3 plantP,plantN;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\nplantP=position;plantN=normal;');
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>','#include <common>\nvarying vec3 plantP,plantN;uniform sampler2D plantPhoto,plantRelief;')
        .replace('#include <color_fragment>',`#include <color_fragment>
          vec3 n=abs(normalize(plantN));
          float wallU=n.x>n.z?plantP.z:plantP.x;
          vec2 wallUV=vec2(wallU,plantP.y);
          vec2 plantUV=(n.y>.65?plantP.xz:wallUV)*.47;
          float p=dot(texture2D(plantPhoto,plantUV).rgb,vec3(.2126,.7152,.0722));
          float run=(.56+.26*sin(wallU*1.7)+.18*sin(wallU*4.7-plantP.y*.32));
          float wash=texture2D(plantPhoto,plantUV*vec2(.38,.12)+vec2(.31,.90)).g;
          float seep=(1.-smoothstep(.15,2.80,plantP.y))*.24;
          diffuseColor.rgb *= (.78+.46*p)*(.83+.32*wash-seep*run);
          ${stone?`vec2 course=wallUV/vec2(.256,.091);
          course.x+=.5*mod(floor(course.y),2.);
          vec2 t=fract(course),aa=fwidth(course);
          float mortar=max(1.-smoothstep(.027,.048+aa.x,min(t.x,1.-t.x)),
                           1.-smoothstep(.052,.082+aa.y,min(t.y,1.-t.y)));
          float brickDetail=(1.-smoothstep(.36,1.31,max(aa.x,aa.y)))*(1.-n.y);
          diffuseColor.rgb*=1.-.23*mortar*brickDetail;
          `:''}`)
        .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          roughnessFactor=mix(roughnessFactor,.48+.52*texture2D(plantRelief,plantUV).b,.43);`);
    };
    material.needsUpdate=true;
  }).catch(()=>{});
}

function stand(k,ground,x,z,w,d){
  const base=Math.min(...[-1,1].flatMap(i=>[-1,1].map(j=>ground(x+i*w/2,z+j*d/2))))-.22;
  k.slab('masonry',0x8d8874,[x,(base+.05)/2,z],[w,.05-base,d]);
}

function northLightShed(k,ground,low){
  stand(k,ground,-5,0,22,19);
  k.slab('masonry',brick,[-5,2.92,0],[21.7,5.78,18.6]);
  const shed=(u)=>[[u-3.12,5.77],[u+3.12,5.77],[u+3.12,8.91],[u+2.49,8.91]];
  for(const z of [-6.2,0,6.2]){
    const profile=shed(z);
    k.profile('steel',plate,profile,21.8,{x:-5,bevel:.02});
    k.slab('steel',0x5d6d68,[-5,7.42,z+3.16],[21.86,1.91,.084]);
    if(!low)for(const x of [-13.0,-8.4,-3.8,.8,5.4]){
      k.slab('steel',trim,[x,7.42,z+3.22],[.092,1.91,.084]);
    }
  }
  k.slab('steel',dark,[-15.87,2.37,-1.7],[.21,4.59,6.23]);
  k.slab('steel',plate,[-15.88,4.76,-1.7],[.54,.24,6.72]);
}

function fabrication(k,ground,low,forge){
  if(!forge)northLightShed(k,ground,low);
  stand(k,ground,11,-6,6,7.4);
  k.slab('masonry',0x957364,[11,5.38,-6],[5.7,10.72,7.17]);
  k.slab('masonry',0xa08c72,[11,10.80,-6],[5.99,.22,7.42]);
  k.round('steel',rust,[11,10.92,-5.47],[11,19.45,-5.47],.69);
  k.round('steel',dark,[11,19.16,-5.47],[11,19.46,-5.47],.79);
  k.round('steel',rust,[12.76,10.92,-7.17],[12.76,15.38,-7.17],.44);
  k.round('steel',dark,[12.76,15.19,-7.17],[12.76,15.39,-7.17],.51);
  for(const z of [-.6,5.9]){
    for(const x of [8.0,15.2]){
      stand(k,ground,x,z,1.24,1.30);
      k.beam('steel',plate,[x,.045,z],[x,5.15,z],.32,.39);
    }
    k.beam('steel',trim,[8,5.15,z],[15.2,5.15,z],.35,.43);
    if(!low)k.beam('steel',rust,[8,1.04,z],[15.2,5.12,z],.147,.18);
  }
  for(const x of [9.08,11.69,14.08]){
    k.round('steel',x===11.69?rust:plate,[x,5.56,-2.6],[x,5.56,7.6],.24);
    k.round('steel',dark,[x,5.56,7.4],[x,5.56,7.8],.33);
  }
}

function steam(k,ground,low){
  stand(k,ground,-6,-4,37,25);
  // A tall travelling-crane bay and lower roof provide different profiles.
  const wall=0x927564,foot=0x82786a,aged=0x586763;
  k.slab('masonry',wall,[-6,4.51,-4.40],[36.7,8.97,23.85]);
  k.profile('steel',aged,[[-16.54,8.9],[8.61,8.9],[.3,13.48]],37.35,{x:-6,bevel:.035});
  for(const z of [-16.45,8.49])k.slab('steel',dark,[-6,8.96,z],[37.2,.318,.37]);
  k.slab('steel',0x626d65,[-9,13.45,.1],[23.9,1.68,2.45]);
  k.slab('steel',dark,[-9,14.37,.1],[24.3,.20,2.75]);
  if(!low)for(let x=-20.2;x<2.45;x+=2.63){
    k.slab('steel',0x708683,[x,13.70,1.341],[2.35,.82,.15]);
    k.slab('steel',dark,[x,13.70,1.434],[.068,.93,.089]);
  }
  for(const x of [-21.5,-15.2,-8.94,-2.69,3.5,9.75]){
    k.slab('masonry',foot,[x,3.11,8.36],[.56,6.25,.84]);
    k.slab('masonry',0x9d846d,[x,7.58,8.32],[.56,2.69,.86]);
    if(x>6)continue;
    k.slab('masonry',0xa08870,[x+3.12,7.04,8.06],[4.95,2.85,.28]);
    k.slab('steel',0x404b46,[x+3.12,6.99,8.22],[4.61,2.53,.21]);
    k.slab('steel',0x627875,[x+3.12,7.04,8.36],[4.37,2.28,.09]);
    k.slab('steel',dark,[x+3.12,7.54,8.43],[4.38,.103,.105]);
    if(!low)for(const dx of [-1.31,0,1.31])k.slab('steel',dark,[x+3.12+dx,7.03,8.43],[.102,2.35,.105]);
  }
  // Open steel access gantry ties the turbine hall to the header and stack.
  const catY=10.37, catZ=13.33;
  for(const x of [-19.89,-11.6,-3.25,5.0,13.29]){
    stand(k,ground,x,catZ,1.14,1.22);
    k.beam('steel',plate,[x,.058,catZ],[x,catY,catZ],.285,.365);
    k.beam('steel',plate,[x,catY-.62,catZ],[x,catY-.62,8.54],.229,.272);
    if(!low)k.beam('steel',dark,[x,catY-2.65,catZ],[x,catY-.58,catZ-2.19],.168);
  }
  k.slab('steel',aged,[-3.35,catY,catZ-.45],[33.89,.275,1.48]);
  for(const y of [catY+.13,catY+1.24])k.beam('steel',dark,[-20.1,y,catZ+.219],[13.65,y,catZ+.219],.107,.115);
  for(let x=-19.88;x<13.54;x+=low?2.51:1.67)k.beam('steel',trim,[x,catY+.11,catZ+.219],[x,catY+1.26,catZ+.219],.066);
  for(const [x,z,h,size,old] of [[9.1,3.6,31.3,1.47,true],[17.35,-3.3,23.44,.92,false]]){
    stand(k,ground,x,z,4.24,4.37);
    k.slab('masonry',foot,[x,1.17,z],[3.47,2.32,3.47]);
    const kind=old?'masonry':'steel',tone=old?0x8c6f5d:0x6a746d;
    const stops=old?[2.13,6.4,10.1,14.24,19.1,24.3,28.6,h]:[2.18,10.,18.1,h];
    for(let i=1;i<stops.length;i++){
      const r=size*(1-.28*i/stops.length);
      k.round(kind,tone,[x,stops[i-1]-.015,z],[x,stops[i]+.015,z],r);
      if(i>1)k.round('steel',old?0x686151:dark,[x,stops[i-1]-.077,z],[x,stops[i-1]+.078,z],r+.055);
    }
    k.round('steel',dark,[x,h-.28,z],[x,h+.04,z],size*.838);
    k.round('steel',rust,[x,8.76,z],[x,8.76,z+4.89],size*.52);
    for(const u of [-.26,.26])k.beam('steel',dark,[x+size*.54+u,3.2,z+.76],[x+size*.54+u,h-1.08,z+.76],.047);
    if(!low)for(let y=4;y<h-1;y+=.49)
      k.beam('steel',trim,[x+size*.54-.31,y,z+.77],[x+size*.54+.31,y,z+.77],.027);
  }
  stand(k,ground,19.8,-9.6,10.35,7.4);
  for(const [x,r,h] of [[17.2,2.22,4.50],[22.0,2.54,6.73]]){
    k.round('steel',0x89938a,[x,.044,-9.5],[x,h,-9.5],r);
    for(const y of [.52,h-.23])k.round('steel',0x636d64,[x,y,-9.5],[x,y+.085,-9.5],r+.048);
    k.round('steel',dark,[x,h,-9.5],[x,h+.47,-9.5],.17);
  }
  for(const [y,r,c] of [[11.33,.44,0x878c7d],[12.49,.32,0x80837a]]){
    k.round('steel',c,[5.42,y,12.81],[22.15,y,12.81],r);
    k.round('steel',c,[22.16,y,12.80],[22.16,y,-8.43],r);
    k.round('steel',c,[22.17,y,-8.42],[22.17,6.83,-8.42],r);
    for(const x of [9.57,14.85,20.13])
      k.round('steel',dark,[x,y,12.81],[x+.19,y,12.81],r+.112);
  }
}

export function createPortSkyline(T,{groundY,clearance,width,low=false,forge=null}){
  const materials={
    masonry:new T.MeshStandardMaterial({name:'mineral render and dark kiln brick',vertexColors:true,roughness:.94}),
    steel:new T.MeshStandardMaterial({name:'oxidised rolled steel and enamel ducts',vertexColors:true,roughness:.73,metalness:.21,envMapIntensity:.66})
  };
  skylineSurface(T,materials.masonry,true,low);
  skylineSurface(T,materials.steel,false,low);
  return sites.flatMap(site=>{
    const ground=[];
    const y=groundY(site.x,site.z);
    let margin=Infinity;
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
      const x=site.x+site.span[0]*i/4,z=site.z+site.span[1]*j/4;
      margin=Math.min(margin,clearance(x,z)-width);ground.push(groundY(x,z));
    }
    if(margin<7||Math.max(...ground)-Math.min(...ground)>.44)return [];
    const kit=assembly(T,materials,{segments:low?8:12});
    const build=site.kind==='fabrication'?fabrication:steam;
    build(kit,(x,z)=>groundY(site.x+x,site.z+z)-y,low,forge);
    const model=kit.finish('Meridian / '+site.id);
    if(forge&&site.kind==='fabrication'){
      forge.position.x=-5;
      model.add(forge);
    }
    model.position.set(site.x,y,site.z);
    model.userData.portSkyline={kind:site.kind,margin,relief:Math.max(...ground)-Math.min(...ground)};
    return [model];
  });
}
