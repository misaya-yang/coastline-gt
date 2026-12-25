import {assembly} from './geometry.mjs';
import {portConcreteFinish} from '../port-quay.mjs';
import {meridianRoadsideArt} from './works.mjs';

// Four individual sites along the existing loop. Width and length include
// the apron and fixed guards, not only the footprint of the main building.
const sites=[
  {id:'inspection',name:'North Transfer sample inspection',x:-100.4,z:147.3,width:28,length:19,range:178},
  {id:'exchange',name:'Exchange staff shuttle court',x:221.7,z:-12.5,width:12,length:28,range:152},
  {id:'reclamation',name:'Foundry reclaim and pressure plant',x:-54,z:-254,width:21,length:22,range:182},
  {id:'pilot',name:'West Basin pilots and floodgate',x:-235.9,z:-237.4,width:37,length:20,range:218},
];

const concrete=0x938d7e, apron=0x827e72, galvanized=0x7e8b80, frame=0x465950, yellow=0xb19958;
const deck=0x666d63, wear=0x58584f, fill=0x8c8778, sheet=0x67817d, asphalt=0x63635a;
const slab=(k,material,tone,x,y,z,w,h,d,rotation)=>k.slab(material,tone,[x,y,z],[w,h,d],rotation);

function patch(k,bed,kind,tone,x0,x1,z0,z1,lift=.04){
  const at=(x,z)=>[x,bed(x,z)+lift,z];
  k.face(kind,tone,[at(x0,z0),at(x0,z1),at(x1,z1),at(x1,z0)]);
}

function court(k,bed,x0,x1,z0,z1,count,tones,across=3){
  // Cast slab joints continue under the apparatus. The sloping apron meets
  // the local ground at its edge and the sweep marks follow vehicle access.
  for(let i=0;i<count;i++)for(let j=0;j<across;j++){
    const a=x0+(x1-x0)*i/count,b=x0+(x1-x0)*(i+1)/count;
    const c=z0+(z1-z0)*j/across,d=z0+(z1-z0)*(j+1)/across;
    const tint=tones[(i*3+j*7+(i+j)%3)%tones.length];
    patch(k,bed,'slab',fill,a,b,c,d,.028);
    patch(k,bed,'slab',tint,a+.019,b-.021,c+.019,d-.020,.045);
  }
}

function post(k,bed,x,z,height=.88){
  const y=bed(x,z);
  slab(k,'slab',apron,x,y+.062,z,.37,.17,.37);
  k.round('steel',yellow,[x,y+.095,z],[x,y+height,z],.074);
  k.round('steel',frame,[x,y+height-.23,z],[x,y+height-.128,z],.080);
}

function channel(k,bed,a,b,z,low) {
  patch(k,bed,'steel',0x353c35,a,b,z-.14,z+.14,.064);
  for(let x=a+.092;x<b-.04;x+=low?.33:.18){
    patch(k,bed,'steel',0x77796e,x,x+.057,z-.118,z+.119,.071);
  }
}

function kerb(k,bed,a,b,z,tint) {
  for(let x=a;x<b;x+=2.2) {
    const end=Math.min(x+2.2,b);
    k.beam('slab',tint,[x,bed(x,z)+.10,z],[end-.034,bed(end,z)+.10,z],.22,.26);
  }
}

function inspection(k,bed,low,base){
  court(k,bed,-13.9,13.9,5.81,9.42,8,[concrete,apron,0x878977]);
  channel(k,bed,-12.1,12.2,7.34,low);
  for(const x of [-12.9,-5.06,2.21,12.72]){
    post(k,bed,x,8.71);
    patch(k,bed,'paint',yellow,x+.19,x+.27,6.02,8.82,.087);
  }
  kerb(k,bed,-13.9,-11.0,9.27,fill);
  kerb(k,bed,10.8,13.95,9.27,fill);

  // The base silhouette stays usable in the low setting and during streaming.
  slab(base,'slab',concrete,0,-.12,0,23.8,.68,11.7);
  slab(base,'steel',sheet,0,5.30,0,23.9,.20,11.65,[.054,0,0]);
  slab(base,'slab',0xa49883,8.15,2.65,-.4,6.37,4.92,7.43);
  slab(base,'steel',0x788174,7.89,2.68,3.34,4.36,1.77,.11);
  slab(base,'steel',deck,0,2.83,-4.75,21.61,5.1,.42);
  for(const x of [-10.65,-4.18,3.02,10.69]){
    slab(base,'steel',frame,x,2.58,5.17,.32,4.99,.41);
    base.beam('steel',frame,[x,3.58,5.17],[x,4.91,3.81],.154,.19);
  }
}

function exchange(k,bed,low){
  court(k,bed,-5.65,5.66,-13.91,13.91,2,[asphalt,0x6f6c62,wear],7);
  const floor=bed(0,0),shelter=3.94;
  // Maintain a clear bus-width manoeuvring lane and a raised waiting island.
  slab(k,'slab',concrete,-1.51,floor+.083,-.96,3.35,.21,19.21);
  const rings=[-8.9,6.44];
  for(const z of rings)for(const x of [-2.73,.13]){
    const y=bed(x,z);
    slab(k,'slab',concrete,x,y+.19,z,.61,.28,.59);
    k.beam('steel',frame,[x,y+.29,z],[x,floor+shelter,z],.25,.20);
    k.beam('steel',frame,[x,floor+shelter-.92,z],[x+.72,floor+shelter-.11,z],.125,.14);
  }
  const a=-10.25,b=8.19;
  slab(k,'steel',sheet,-1.37,floor+shelter+.074,(a+b)/2,4.30,.16,b-a,[0,0,.052]);
  for(const x of [-3.51,.78])k.beam('steel',frame,[x,floor+shelter,a],[x,floor+shelter,b],.16,.18);
  for(let z=a+.52;z<b;z+=low?2.03:1.29){
    k.beam('steel',galvanized,[-3.40,floor+shelter-.08,z],[.76,floor+shelter+.13,z],.071,.105);
    k.beam('steel',galvanized,[-3.49,floor+shelter+.127,z],[.83,floor+shelter+.359,z],.034,.039);
  }
  for(const [z,d] of [[-6.5,4.0],[-.70,4.25],[4.72,3.81]]){
    const x=-2.77,y=floor+.73;
    slab(k,'steel',frame,x,y+.72,z,.137,1.71,d+.12);
    slab(k,'glass',0x718783,x+.08,y+.88,z,.105,1.34,d);
    for(const end of [-1,1])slab(k,'steel',frame,x+.118,y+.75,z+end*d*.5,.12,1.73,.069);
    for(const bill of [-.62,.62])slab(k,'steel',galvanized,x+.29,y-.20,z+bill,.408,.58,.12);
    slab(k,'paint',0x8b7560,x+.44,y+.084,z,.44,.108,2.07);
  }
  // The short planter doubles as a splash barrier along the service lane.
  for(const z of [-12.27,11.19]){
    const x=-2.33,y=bed(x,z);
    slab(k,'slab',fill,x,y+.14,z,2.68,.31,2.18);
    slab(k,'paint',0x676653,x,y+.31,z,2.33,.09,1.91);
    for(let i=0;i<(low?5:11);i++){
      const dx=Math.sin(i*3.1)*.98,dz=(i*.34)%1.73-.85;
      const base=[x+dx,y+.36,z+dz],head=[x+dx+.12,y+.68+(i%3)*.12,z+dz-.12];
      k.beam('paint',i%3===0?0x7a7755:0x626949,base,head,.14,.11);
    }
  }
  post(k,bed,.98,-12.34);
  post(k,bed,.98,11.03);
  for(let z=-11;z<11;z+=2){
    const length=z===-1?1.67:1.2;
    patch(k,bed,'paint',yellow,5.06,5.16,z,z+length,.071);
  }
}

function reclamation(k,bed,low,base){
  court(k,bed,-10.38,10.38,-10.93,-7.08,7,[concrete,0x8a8174,0x82796b]);
  channel(k,bed,-9.92,9.32,-9.11,low);
  for(const x of [-9.81,-1.42,5.98,9.8])post(k,bed,x,-9.74);
  // About half the front area remains clear for trucks to turn. The fixtures
  // frame a heavier set of ground-level equipment at the rear of the court.
  kerb(k,bed,-10.40,-7.09,-10.34,apron);
  kerb(k,bed,6.53,10.42,-10.34,apron);
  slab(base,'slab',apron,-.4,-.14,0,15.8,.66,17.3);
  slab(base,'slab',0x8c6a55,0,3.41,0,13.4,6.55,11.49);
  for(const side of [-1,1]){
    slab(base,'steel',0x54675f,0,7.32,side*3.06,13.71,.139,6.38,[side*.184,0,0]);
  }
  for(const [x,z,r,h] of [[-6.51,5.57,1.29,8.75],[-3.36,6.68,1.03,6.69],[4.78,3.93,.61,12.47]]){
    base.round('steel',x>0?0x855a49:galvanized,[x,.33,z],[x,h,z],r);
    base.round('steel',deck,[x,h-.28,z],[x,h+.07,z],r+.091);
  }
  slab(base,'steel',frame,-.88,2.54,-5.75,3.37,4.45,.22);
  slab(base,'steel',0x758578,2.69,3.85,-5.80,3.54,2.91,.14);
}

function pilot(k,bed,low,base){
  court(k,bed,-17.93,10.4,2.93,9.44,8,[0x8d8979,apron,0x76776d]);
  court(k,bed,-17.91,-5.84,-5.66,2.89,4,[0x7e7e72,apron,0x76776d]);
  channel(k,bed,-8.32,8.25,6.45,low);
  for(const x of [-8.42,-6.87,6.63,8.35]){
    post(k,bed,x,6.91);
    patch(k,bed,'paint',yellow,x+.15,x+.24,5.24,7.64,.088);
  }
  for(const x of [-9.21,9.37]){
    const y=bed(x,7.0);
    // Independent collision barrier casts a shadow on its foundation, away
    // from the game guardrail. Ground plates are fitted to the approach grade.
    slab(k,'slab',apron,x,y+.28,7.0,1.49,.74,1.38);
    slab(k,'steel',deck,x,y+.64,7.0,1.42,.125,1.18);
  }
  // The intake priming gear forms an independent, lower yard beside the
  // pilot office. The pipe shoes and guard rails attach to the slab.
  const serviceX=-11.2,serviceZ=-1.06,grade=bed(serviceX,serviceZ);
  for(const x of [-15.35,-11.31,-7.19]){
    const base=bed(x,serviceZ);
    slab(k,'slab',concrete,x,base+.129,serviceZ,.88,.38,1.14);
    k.beam('steel',frame,[x,base+.34,serviceZ],[x,grade+2.8,serviceZ],.24,.29);
    k.beam('steel',galvanized,[x,grade+2.51,serviceZ-.95],[x,grade+2.51,serviceZ+.92],.181,.24);
  }
  for(const [z,radius] of [[-1.42,.28],[-.53,.22]]){
    k.round('steel',galvanized,[-15.75,grade+2.88,z],[-6.72,grade+2.88,z],radius);
    k.round('steel',frame,[-15.75,grade+.42,z],[-15.75,grade+2.88,z],radius);
    k.round('steel',deck,[-6.71,grade+.46,z],[-6.71,grade+2.88,z],radius*.98);
    for(const x of [-14.72,-11.58,-7.96]){
      k.round('steel',0x7e614d,[x,grade+2.88,z],[x+.155,grade+2.88,z],radius+.059);
    }
  }
  slab(k,'slab',concrete,-10.06,grade+.083,-2.39,4.61,.198,2.11);
  k.round('steel',0x78847e,[-11.81,grade+1.28,-2.71],[-8.27,grade+1.28,-2.71],.885);
  for(const x of [-10.94,-9.05]){
    slab(k,'steel',deck,x,grade+.43,-2.71,.234,.58,1.57);
    if(!low)k.round('steel',0x6f6856,[x,grade+1.27,-2.71],[x+.118,grade+1.27,-2.71],.916);
  }
  for(const x of [-16.32,-13.33,-8.87,-6.25])post(k,bed,x,2.67,.95);
  for(const y of [.41,.76]){
    for(const [x0,x1] of [[-16.32,-13.33],[-8.87,-6.25]]){
      k.beam('steel',galvanized,[x0,bed(x0,2.67)+y,2.67],[x1,bed(x1,2.67)+y,2.67],.058,.073);
    }
  }
  slab(base,'slab',0x8f7764,-1.86,1.46,-.39,6.25,3.08,7.11);
  slab(base,'slab',concrete,0,4.38,-.03,8.93,2.48,6.11);
  slab(base,'steel',frame,0,5.68,.09,10.33,.173,7.32);
  slab(base,'glass',0x687d79,0,4.47,3.061,8.2,1.38,.11);
  for(const x of [-3.54,-.13,3.56]){
    slab(base,'steel',frame,x,4.47,3.12,.135,1.44,.12);
  }
  for(const x of [1.9,4.02])slab(base,'slab',concrete,x,1.58,2.55,.50,3.27,.54);
  base.beam('steel',frame,[3.25,5.73,-.91],[3.21,10.51,-.91],.111);
}

const yardWork={inspection,exchange,reclamation,pilot};

function survey(track,ground,site){
  const {x,z,width,length}=site;
  const grade=ground(x,z);
  let lowest=grade,highest=grade,clearance=Infinity;
  for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
    const wx=x+i*width/8,wz=z+j*length/8;
    const p=track.sample(track.project(wx,wz).s);
    clearance=Math.min(clearance,Math.hypot(p.x-wx,p.z-wz)-track.width);
    const h=ground(wx,wz);
    lowest=Math.min(lowest,h);highest=Math.max(highest,h);
  }
  if(!Number.isFinite(grade)||clearance<4||highest-lowest>3.05)return null;
  return {grade,clearance,relief:highest-lowest};
}

export function installMeridianRoadside(T,parent,track,ground,{low=false,wet=false,loadTextures=false}={}){
  const finish=(name,roughness,metalness=0)=>new T.MeshStandardMaterial({
    name,vertexColors:true,roughness,metalness,envMapIntensity:.55
  });
  const materials={
    slab:portConcreteFinish(T),
    steel:finish('Meridian roadside / aged structural and barrier paint',.73,.23),
    glass:finish('Meridian roadside / industrial safety glass',wet?.38:.51,.19),
    paint:finish('Meridian roadside / worn pavement marks and timber',.90)
  };
  if(wet){
    materials.slab.roughness=.73;
    const setup=materials.slab.onBeforeCompile;
    materials.slab.onBeforeCompile=shader=>{
      setup(shader);
      shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        float damp=smoothstep(.35,.71,quayCastNoise(pCast.xz*vec2(.32,.17)));
        roughnessFactor=mix(roughnessFactor,.33,damp*.43);
        diffuseColor.rgb*=1.-damp*.24;
      `);
    };
    const key=materials.slab.customProgramCacheKey;
    materials.slab.customProgramCacheKey=()=>key()+'-roadside-rain';
  }
  const group=new T.Group();group.name='Meridian / north transfer, public exchange and west basin works';
  const high=loadTextures&&!low;
  const art=high?meridianRoadsideArt(T,wet):null;
  const ready=high?[art.ready,materials.slab.userData.loadScan()]:[];
  const installed=[];
  for(const site of sites){
    const datum=survey(track,ground,site);
    if(!datum)continue;
    const {x,z,range,id,name}=site;
    const {grade,clearance,relief}=datum;
    const bed=(a,b)=>ground(x+a,z+b)-grade;
    const make=()=>assembly(T,materials,{segments:low?6:9});
    const surround=make(),base=make();
    yardWork[id](surround,bed,low,base);
    const siteNode=surround.finish('Meridian / '+name);
    const fallback=base.finish('Meridian / '+name+' base massing');
    if(fallback.children.length)siteNode.add(fallback);
    siteNode.position.set(x,grade,z);
    siteNode.userData.roadside={id,clearance,relief,grade,art:false};
    if(art&&id!=='exchange'){
      ready.push(art.load(id).then(model=>{
        siteNode.remove(fallback);
        for(const mesh of fallback.children)mesh.geometry.dispose();
        siteNode.add(model);
        siteNode.userData.roadside.art=true;
      }));
    }
    group.add(siteNode);
    installed.push({siteNode,x,z,range});
  }
  parent.add(group);
  return {
    group,
    update(camera){
      for(const {siteNode,x,z,range} of installed){
        siteNode.visible=(camera.x-x)**2+(camera.z-z)**2<range**2;
      }
    },
    ready:Promise.allSettled(ready).then(results=>{
      for(const result of results){
        if(result.status==='rejected')console.warn('Optional Meridian roadside art unavailable',result.reason);
      }
    })
  };
}
