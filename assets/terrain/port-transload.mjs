import {assembly} from './port-industrial/geometry.mjs';
import {portConcreteFinish} from './port-quay.mjs';

// The northern industrial precinct carries steel between the quay and the
// inland rail siding. The yard is separate from the coastal container berth.
const site={x:-8.1,z:329.8,length:105.0};
const gauge=1.435;
const ties=0x666257,steel=0x585d5b,oldPaint=0x665747,iron=0x403f38;

function coilGeometry(T,detail) {
  // Closed rolled strip exterior and exposed round core. There is an actual
  // opening through the eye where the lifting hook can pass.
  const segments=detail?22:14;
  const xyz=[],uv=[],indices=[];
  for(const [j,r] of [.32,1,.989,.32].entries())for(let i=0;i<=segments;i++){
    const a=i/segments*Math.PI*2;
    const z=j<2?-.5:.5;
    xyz.push(r*Math.cos(a),r*Math.sin(a),z);
    uv.push(i/segments,j/3);
  }
  for(let j=0;j<4;j++)for(let i=0;i<segments;i++){
    const a=j*(segments+1)+i,b=((j+1)%4)*(segments+1)+i;
    indices.push(a,a+1,b,a+1,b+1,b);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function railbed(k,height,low) {
  for(let x=-site.length/2;x<site.length/2-.25;x+=1.25) {
    const y=height(x,0);
    k.slab('concrete',0x797568,[x,y-.024,0],[1.257,.113,3.09]);
    for(const dz of [-gauge/2,gauge/2]) {
      const nextX=Math.min(site.length/2,x+1.25);
      k.beam('metal',steel,[x,y+.055,dz],[nextX,height(nextX,0)+.055,dz],.074,.074);
      if(!low || Math.round(x*4)%3===0) {
        k.slab('iron',ties,[x+.56,y+.010,0],[.25,.074,2.09]);
      }
    }
  }
}

function transportWagon(T,k,center,deckZ,railHeight,type,low) {
  const head=railHeight+.092;
  const wheel=.451,bed=head+1.104;
  const frameLen=13.54,frameWidth=2.78;
  for(const dz of [-gauge/2,gauge/2])for(const dx of [-5.04,-3.23,3.23,5.04]) {
    k.round('iron',railBlack,[center+dx,head+wheel,deckZ+dz-.115],[center+dx,head+wheel,deckZ+dz+.115],wheel);
    k.round('metal',steel,[center+dx,head+wheel,deckZ+dz-.126],[center+dx,head+wheel,deckZ+dz+.126],.241);
  }
  k.slab('iron',iron,[center,bed-.11,deckZ],[frameLen,.30,frameWidth]);
  k.slab('paint',oldPaint,[center,bed+.11,deckZ],[frameLen-.26,.15,frameWidth-.20]);
  for(const dz of [-1.33,1.33]) {
    k.slab('paint',type===0?0x6e5b51:0x67736c,[center,bed+.24,deckZ+dz],[frameLen,.42,.14]);
    k.slab('paint',0x9d937d,[center+2.16,bed+.234,deckZ+dz*1.056],[.71,.135,.036]);
  }
  for(const end of [-1,1]) {
    k.slab('iron',0x454a43,[center+end*6.76,bed-.065,deckZ],[.18,.46,2.68]);
    k.slab('metal',0x575a52,[center+end*6.88,bed-.18,deckZ],[.42,.24,.37]);
    for(const dz of [-1.15,1.15]) {
      k.round('metal',steel,[center+end*6.87,bed+.32,deckZ+dz],[center+end*6.87,bed+1.04,deckZ+dz],.033);
    }
    k.round('metal',steel,[center+end*6.87,bed+1.04,deckZ-1.15],[center+end*6.87,bed+1.04,deckZ+1.15],.032);
  }
  const xs=[-4.5,-2.26,0,2.26,4.55];
  const coil=coilGeometry(T,!low);
  for(const [i,s] of xs.entries()) {
    for(const side of [-1,1]) {
      const tint=type===0?0x70604e:0x5f685e;
      k.slab('paint',tint,[center+s+side*.66,bed+.26,deckZ],[.37,.35,2.58],[0,0,side*.36]);
    }
    if(type===1&&i===3)continue;
    const r=[.74,.91,.84,.725,.916][i],w=[1.48,1.60,1.72,1.65,1.66][i];
    k.add(coil,'metal',i%2===0?0x737771:0x87897d,[center+s,bed+.15+r,deckZ],[r,r,w]);
    // Circumferential retaining band catches daylight where the strip bends.
    if(!low)k.add(coil,'iron',0x5b5a50,[center+s,bed+.15+r,deckZ+w*.29],[r+.011,r+.011,.052]);
  }
  coil.dispose();
}
const railBlack=0x303630;

function overheadBay(k,height,low) {
  const side=[-5.82,5.75],bents=[-28.2,-14.6,-.8],cap=8.64;
  for(const z of side)for(const x of bents) {
    const bed=height(x,z);
    k.slab('concrete',0x817a6e,[x,bed+.19,z],[1.12,.51,1.12]);
    k.beam('paint',0x725e4c,[x,bed+.41,z],[x,cap,z],.30,.397);
    k.slab('metal',0x68594d,[x,cap-.47,z],[.77,.21,.75]);
    k.beam('paint',0x736355,[x,cap-1.88,z],[x-1.37,cap-.44,z],.132,.19);
  }
  for(const z of side) {
    const a=bents[0]-.42,b=bents[2]+.45;
    k.beam('paint',0x675c4a,[a,cap-.30,z],[b,cap-.30,z],.55,.42);
    k.beam('metal',0x535856,[a,cap+.038,z],[b,cap+.038,z],.12,.14);
  }
  const trolley=-14.21;
  for(const x of [trolley-.63,trolley+.63]) {
    k.beam('paint',0x927547,[x,cap+.465,side[0]-.07],[x,cap+.465,side[1]+.12],.63,.54);
  }
  k.slab('metal',0x555550,[trolley,cap+.09,-.07],[2.55,.44,1.80]);
  for(const g of [-.32,.32]) {
    k.round('metal',railBlack,[trolley+g,cap-.09,-.28],[trolley+g,4.74,-.28],.035);
  }
  k.beam('paint',0x9e824a,[trolley-.67,4.63,-.28],[trolley+.67,4.63,-.28],.19,.22);
  k.round('metal',railBlack,[trolley,4.63,-.28],[trolley,4.24,-.28],.087);
  if(!low)for(let j=0;j<6;j++) {
    const x=bents[0]+j*4.55;
    k.round('metal',steel,[x,cap+.24,side[1]+.48],[x,cap+.64,side[1]+.48],.027);
    if(j<5)k.round('metal',steel,[x,cap+.62,side[1]+.48],[x+4.55,cap+.62,side[1]+.48],.022);
  }
}

export function northRailTransload(T,track,groundY,{low=false,loadTextures=false}={}) {
  const y=groundY(site.x,site.z);
  const floor=(x,z)=>groundY(site.x+x,site.z+z)-y;
  let clearance=Infinity;
  for(let x=-site.length/2;x<=site.length/2;x+=4.5)for(const z of [-6.8,0,6.8]) {
    const wx=site.x+x,wz=site.z+z;
    const q=track.sample(track.project(wx,wz).s);
    clearance=Math.min(clearance,Math.hypot(wx-q.x,wz-q.z)-track.width);
  }
  if(clearance<6) return null;
  const finish=(name,roughness,metalness)=>new T.MeshStandardMaterial({
    color:0xffffff,name,vertexColors:true,roughness,metalness,envMapIntensity:.59
  });
  const materials={
    concrete:portConcreteFinish(T),
    metal:finish('Transfer / rolled dark steel and coil eyes',.57,.61),
    iron:finish('Transfer / dirty rolling stock steel',.86,.23),
    paint:finish('Transfer / weathered siding and crane enamel',.82,.14)
  };
  if(loadTextures&&!low)materials.concrete.userData.loadScan().catch(()=>{});
  const kit=assembly(T,materials,{segments:low?8:13});
  railbed(kit,floor,low);
  transportWagon(T,kit,-19.8,0,floor(-19.8,0),0,low);
  transportWagon(T,kit,-5.52,0,floor(-5.52,0),1,low);
  overheadBay(kit,floor,low);
  const group=kit.finish('Meridian / North Transfer rail siding and coil transload');
  group.position.set(site.x,y,site.z);
  group.userData.transload={clearance,railGauge:gauge,wagons:2,length:site.length};
  return group;
}
