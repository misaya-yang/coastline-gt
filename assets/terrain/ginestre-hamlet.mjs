import {applyRoadScan} from '../../src/world/road-scans.mjs';
import {coastForms} from './ginestre-biome-models.mjs';

// Plot widths are narrow enough for side-by-side houses with shared walls.
// Each front steps back, and the alley between the two rows climbs the hill.
const HOUSES = [
  {x:-170.0, z: 26.3, w:5.4, d:7.2, floors:2, paint:0xa98163, roof:0x805e50,roofPitch:.58,roofRise:.93},
  {x:-168.2, z: 32.0, w:5.8, d:7.8, floors:3, paint:0xb49a67, roof:0x73645a,roofPitch:.44,roofRise:1.24},
  {x:-167.8, z: 38.0, w:6.0, d:8.5, floors:2, paint:0xa07a69, roof:0x7b5d4e,roofPitch:.52,roofRise:1.11},
  {x:-166.5, z: 47.7, w:6.4, d:8.8, floors:3, paint:0xb2a088, roof:0x67616a},
  {x:-165.6, z: 53.9, w:5.5, d:7.8, floors:2, paint:0xada286, roof:0x845f47,roofPitch:.62,roofRise:.89},
  {x:-163.8, z: 59.7, w:5.7, d:7.4, floors:2, paint:0xb29d7b, roof:0x79634f},
  {x:-154.7, z: 29.2, w:6.6, d:6.9, floors:2, paint:0xbca58a, roof:0x7d6560},
  {x:-153.1, z: 52.2, w:5.9, d:7.4, floors:2, paint:0xb3876b, roof:0x737077},
];

const lime = 0xb9a890, dark = 0x51483b, glass = 0x40504a;
const greens = [0x47574d,0x4c6354,0x5a675b,0x605e4e];
const stones = [0x83786a,0x938774,0x8d8373,0x9e907b,0x756e64,0x9a8b77];

export function isGinestreHamletFootprint(x,z,pad=0) {
  return x > -182-pad && x < -143+pad && z > 20-pad && z < 66+pad;
}

function geometryWriter(T) {
  const position = [], colors = [], index = [], kind = [], wallElevation=[], color = new T.Color();
  let floor=0;
  function setFloor(y){floor=y;}
  function face(points, tint, exposure=1, wall=0) {
    const a = position.length / 3;
    color.setHex(tint).multiplyScalar(exposure);
    for (const p of points) {
      position.push(...p);
      colors.push(color.r,color.g,color.b);
      kind.push(wall);
      wallElevation.push(p[1]-floor);
    }
    for (let i = 1; i < points.length - 1; i++) index.push(a,a + i,a + i + 1);
  }
  function front(x,y0,y1,z0,z1,tint,exposure,wall) {
    face([[x,y0,z0],[x,y0,z1],[x,y1,z1],[x,y1,z0]],tint,exposure,wall);
  }
  function slab(x0,x1,z0,z1,y,tint,exposure) {
    face([[x0,y,z0],[x0,y,z1],[x1,y,z1],[x1,y,z0]],tint,exposure);
  }
  function mesh(name, material) {
    const g = new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(position,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setAttribute('limeFinish',new T.Float32BufferAttribute(kind,1));
    g.setAttribute('limeHeight',new T.Float32BufferAttribute(wallElevation,1));
    g.setIndex(index);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const out = new T.Mesh(g,material);
    out.name = 'Ginestre / Strette del Molo / ' + name;
    out.receiveShadow = true;
    return out;
  }
  return {face,front,slab,mesh,setFloor};
}

function buildHouse(out,bed,p,i, tileEaves = true) {
  const {face,front,slab} = out;
  const x = p.x, back = x + p.d, left = p.z - p.w / 2, right = p.z + p.w / 2;
  const base = (Math.ceil(bed(x - .20,p.z) / .17) + 1) * .17;
  out.setFloor(base);
  const height = 2.66 + 2.52 * (p.floors - 1) + .48+.13*(i%4);
  const top = base + height;
  const tint = p.paint, paint = greens[i % greens.length];
  const foot = Math.min(bed(x,left),bed(x,right),bed(back,left),bed(back,right)) - .18;
  front(x,foot,base+.06,left,right,stones[i % stones.length],.80,3);
  front(x-.032,base+.06,base+.33,left,right,stones[(i+2)%stones.length],.91,3);
  for(const [side,edge] of [[-1,left],[1,right]]){
    const panel=(a,b,y0,y1,c,h,shift=0,lime=1)=>{
      const q=[[a,y0,edge+shift],[b,y0,edge+shift],[b,y1,edge+shift],[a,y1,edge+shift]];
      face(side===1?q:q.reverse(),c,h,lime);
    };
    const sill=base+1.15+(i%3)*.22,head=sill+.95;
    const a=x+p.d*(.26+i%3*.11),b=a+.56+(i%2)*.12;
    panel(x,back,foot,base,stones[i%stones.length],.77,0,3);
    panel(x,back,base,sill,tint,.82);
    panel(x,back,head,top,tint,.91);
    panel(x,a,sill,head,tint,.89);
    panel(b,back,sill,head,tint,.89);
    panel(a,b,sill,head,dark,.59,-side*.18,0);
    face([[a,sill,edge],[a,sill,edge-side*.18],[a,head,edge-side*.18],[a,head,edge]],
         lime,.74);
    face([[b,sill,edge-side*.18],[b,sill,edge],[b,head,edge],[b,head,edge-side*.18]],
         lime,.80);
    panel(a-.088,b+.089,sill-.10,sill+.006,lime,.78,side*.10,0);
    panel(a-.22,a-.025,sill+.02,head-.04,paint,.68,side*.049,0);
    panel(b+.025,b+.22,sill+.02,head-.04,paint,.74,side*.049,0);
    for(let row=1;row<4;row++){
      const y=sill+row*.222;
      panel(a-.22,a-.025,y,y+.018,paint,.47,side*.054,0);
    }
    if(i%2&&p.floors>2){
      const upland=base+5.75;
      panel(a+.15,b+.08,upland,upland+.86,dark,.77,side*.013,0);
      panel(a+.10,b+.16,upland-.083,upland+.01,lime,.81,side*.067,0);
    }
  }
  face([[back,foot,right],[back,foot,left],[back,top,left],[back,top,right]],tint,.86,1);
  for (let floor = 0; floor < p.floors; floor++) {
    const floorY = base + (floor === 0 ? 0 : 2.66 + (floor - 1) * 2.52);
    const storyTop = floorY + (floor === 0 ? 2.66 : 2.52);
    const y0 = floorY + (floor === 0 ? .10 : .66);
    const y1 = floorY + (floor === 0 ? 1.98 : 1.94);
    front(x,floorY,y0,left,right,tint,floor === 0 ? .91 : 1,1);
    front(x,y1,storyTop,left,right,tint,1,1);
    let cursor = left;
    for (const [column,k] of [.24+.028*(i%3),.72-.017*(i%2)].entries()) {
      const centre = left + p.w * k;
      const w = (floor === 0 ? 1.04 : .73) + .08 * ((i+column) % 3);
      const l = centre - w / 2, r = centre + w / 2;
      const depth = floor ? .25 + .06 * ((i+column)%3) : .35;
      front(x,y0,y1,cursor,l,tint,1,1);
      front(x+depth,y0,y1,l,r,floor ? glass : dark,.88);
      face([[x,y0,l],[x+depth,y0,l],[x+depth,y1,l],[x,y1,l]],lime,.78);
      face([[x+depth,y0,r],[x,y0,r],[x,y1,r],[x+depth,y1,r]],lime,.83);
      face([[x,y1,l],[x+depth,y1,l],[x+depth,y1,r],[x,y1,r]],lime,.71);
      slab(x-.23,x+depth,l-.12,r+.10,y0,lime,.89);
      front(x-.226,y0-.079,y0+.024,l-.116,r+.10,lime,.83,3);
      if (floor || column) {
        const surround = i%3===1 ? 0xa09178 : 0xb1a18b;
        front(x-.036,y1-.029,y1+.14,l-.112,r+.096,surround,.93,3);
        front(x-.037,y0+.022,y1-.028,l-.086,l+.006,surround,.89,3);
        front(x-.052,y0+.022,y1-.027,r-.005,r+.084,surround,.76,3);
        front(x+depth-.022,y0+.09,y1-.12,centre-.021,centre+.023,0x627064,.86);
      }
      if(!floor&&column===0){
        // Heavy leaf and stone lintel inside the recessed opening.
        const returnX=x+depth*.76;
        front(returnX,y0+.04,y1-.08,l+.07,r-.07,0x67564a,.80);
        for(let plank=1;plank<4;plank++){
          const z=l+(r-l)*plank/4;
          front(returnX-.008,y0+.05,y1-.10,z,z+.019,dark,.63);
        }
        front(returnX-.019,y0+.74,y0+.79,r-.27,r-.19,0x887964,1);
      }
      if (floor) {
        const closed=(i+floor+column)%5===1;
        const [shL,shR]=closed?[centre-.025,centre+.025]:[l-.016,r+.015];
        front(x-.056,y0+.07,y1-.04,shL-.33,shL,paint);
        front(x-.062,y0+.04,y1-.06,shR,shR+.31,paint,.86);
        // A deep sill and horizontal slats give the façade something to
        // catch the light from an oblique driving angle.
        for (let s = 1; s <= 4; s++) {
          const y = y0 + (y1 - y0) * s / 5;
          front(x-.062,y,y+.023,shL-.32,shL-.005,paint,.73);
          front(x-.069,y,y+.022,shR+.01,shR+.30,paint,.70);
        }
        if(i%3!==0&&floor===1&&column===(i%2)){
          const outer=x-.81,lip=y0-.09,a=l-.17,b=r+.16;
          slab(outer,x-.018,a,b,lip,lime,.87);
          front(outer,lip-.12,lip,a,b,lime,.75,3);
          for(let k=0;k<6;k++){
            const z=a+.037+(b-a-.070)*k/5;
            front(outer-.009,lip+.023,lip+.67,z,z+.024,0x4e4b44,.81);
          }
          front(outer-.012,lip+.655,lip+.693,a-.018,b+.014,0x555049,.92);
        }
      }
      cursor = r;
    }
    front(x,y0,y1,cursor,right,tint,1,1);
  }
  front(x,base+2.66+2.52*(p.floors-1),top,left,right,tint,1,1);
  front(x-.10,top-.15,top,left-.12,right+.12,lime,.93);
  const drain=i%2?left+.16:right-.16;
  front(x-.092,base+.31,top-.09,drain-.036,drain+.036,0x776353,.83);
  const span = p.roofRise??(1.02 + .15 * (i % 3)), ridge = x + p.d * (p.roofPitch??.49);
  for (const side of [-1,1]) {
    const eave = side < 0 ? x-.27 : back+.26;
    const point = (t,z) => [eave+(ridge-eave)*t,top+span*t,z];
    if (tileEaves) {
      const tileWidth = .217 + .012*(i%3), count = Math.ceil((p.w+.40)/tileWidth);
      const direction = Math.sign(ridge-eave), length = Math.abs(ridge-eave);
      for (let tile=0; tile<count; tile++) {
        const centre = left-.20+(tile+.5)*(p.w+.40)/count;
        const start = -.004 + .026*Math.sin(tile*2.87+i);
        const origin = point(start/length,centre);
        origin[1] += .021;
        const tint = [p.roof,0x81604c,0x76594d,0x765e55][(tile*11+Math.floor(tile/5)+i)%4];
        out.roofTile?.(origin,[direction*.454,span*.454/length,0],[0,0,direction*tileWidth*.50],tint);
      }
      const edge = side < 0 ? eave-.04 : eave+.04;
      front(edge,top-.14,top-.07,left-.21,right+.21,0x655b50,.85);
    }
    for (let band = 0; band < 3; band++) for (let tile = 0; tile < 3; tile++) {
      const a = band / 3, b = (band + 1) / 3;
      const z0 = left - .20 + (p.w + .40) * tile / 3, z1 = z0 + (p.w + .40) / 3;
      const q = [point(a,z0),point(a,z1),point(b,z1),point(b,z0)];
      face(side < 0 ? q : q.reverse(),p.roof,.82+.23 * ((i * 3 + band * 7 + tile * 11) % 13) / 12,2);
    }
  }
  face([[x,top,left],[ridge,top+span,left],[back,top,left]],tint,.87);
  face([[back,top,right],[ridge,top+span,right],[x,top,right]],tint,.84);
  if(i!==5){
    const z=left+p.w*(i%2?.26:.72),y=top+span-.28,cap=y+.75+.18*(i%3),cx=ridge+.25;
    for(const k of [-1,1]){
      front(cx+k*.206,y,cap,z-.21,z+.21,lime,k>0?.82:.73,1);
      const e=z+k*.21;
      face([[cx-.206,y,e],[cx+.206,y,e],[cx+.206,cap,e],[cx-.206,cap,e]],lime,.86,1);
    }
    slab(cx-.27,cx+.27,z-.27,z+.27,cap,0x655a52,.88);
  }
}

function farmGable(out,bed,p,i){
  const {face,slab}=out;
  const base=(Math.ceil(bed(p.x-.20,0)/.17)+1)*.17;
  const top=base+2.66+2.52*(p.floors-1)+.48+.13*(i%4);
  for(const side of [-1,1]){
    const z=side*p.w*.5,front=p.x,back=front+p.d;
    const facing=(a,b,y0,y1,depth,color,shade,kind=0)=>{
      const zz=z+side*depth,q=[[a,y0,zz],[b,y0,zz],[b,y1,zz],[a,y1,zz]];
      face(side>0?q:q.reverse(),color,shade,kind);
    };
    for(let row=1;row<p.floors;row++){
      if(row>1&&i%3===0)continue;
      const floor=base+2.66+2.52*(row-1),sill=floor+.76,lintel=sill+1.10;
      const a=front+p.d*(.25+(i%4)*.10),b=a+(i%3===0?.83:.65);
      facing(a-.060,b+.061,sill-.068,lintel+.095,.025,0x75695d,.87,3);
      facing(a,b,sill,lintel,.041,glass,.74);
      facing(a-.06,b+.05,lintel-.045,lintel+.063,.052,lime,.78,3);
      facing(a-.112,b+.109,sill-.095,sill-.006,.119,lime,.94,3);
      const trim=greens[(i+1)%greens.length];
      for(const [left,right] of [[a-.29,a+.03],[b-.03,b+.27]]){
        facing(left,right,sill+.03,lintel-.03,.065,trim,.72);
        for(let k=1;k<7;k++){
          const y=sill+.15*k;
          facing(left+.015,right-.013,y,y+.018,.073,trim,.56);
        }
      }
    }
    const footing=.39+.14*(i%3);
    const run=Math.ceil(p.d/1.35);
    for(let k=0;k<run;k++){
      const a=front+k*p.d/run,b=front+(k+1)*p.d/run;
      const land=Math.min(bed(a,z),bed(b,z));
      const lip=Math.min(base+.72,Math.max(base+.24,land+footing));
      if(lip<=land)continue;
      facing(a,b,land-.16,lip,.09,stones[(i+k)%stones.length],.83,3);
      facing(a+.014,b-.018,lip-.052,lip,.125,lime,.78,3);
    }
    const drain=back-.25-.08*(i%2);
    facing(drain-.040,drain+.038,base+.21,top,.084,0x64584d,.92);
    facing(front-.11,back+.10,top-.15,top+.011,.13,0x766559,.76,3);
    if(i%3===1&&side===-1){
      const a=front+p.d*.51,b=a+1.27,end=z+side*1.09;
      const land=Math.min(bed(a,end),bed(b,end)),cap=base+2.16;
      if(cap-land>3.4)continue;
      const roof=cap+.39,color=0x776555;
      face([[a,land-.09,end],[b,land-.09,end],[b,cap,end],[a,cap,end]],color,.90,3);
      face([[a,land-.09,z],[a,land-.09,end],[a,cap,end],[a,roof,z]],color,.87,3);
      face([[b,land-.09,end],[b,land-.09,z],[b,roof,z],[b,cap,end]],color,.83,3);
      face([[a-.12,cap+.05,end-.12],[b+.12,cap+.05,end-.12],[b+.12,roof,z],[a-.12,roof,z]],p.roof,.9,2);
      slab(a-.10,b+.11,end-.21,end+.03,land+.02,lime,.82);
    }
  }
}

function lanes(out,bed) {
  const {face,front,slab} = out;
  const rim = z => -174.1 + .09*(z-24) + .55*Math.sin(z*.30);
  for (let z = 23; z < 64; z += 1.35) {
    const end = Math.min(z + 1.35,64), mid = (z + end) / 2;
    const x = rim(z), x1 = rim(end), cap = bed(x + 1.08,mid) + .39;
    const foot = Math.min(bed(x,z),bed(x1,end)) - .21;
    const courses = 3;
    for (let course = 0; course < courses; course++) {
      const a = foot + (cap - foot) * course / courses, b = a + (cap - foot) / courses;
      const batter = course * .11;
      const tint = stones[(Math.floor(z*7) + course*5) % stones.length];
      if (mid > 41.2 && mid < 44.2) continue;
      face([[x+batter,a,z+.014],[x1+batter,a,end-.014],
        [x1+batter+.10,b-.026,end-.014],[x+batter+.10,b-.026,z+.014]],tint);
    }
    if (mid < 41.2 || mid > 44.2) face([[x+.33,cap,z],[x1+.33,cap,end],[x1+.74,cap,end],[x+.74,cap,z]],lime,.87);
  }

  // The through-alley climbs from the scenic-bank wall to the rear garden.
  // Each tread is supported by the ground and is deep enough for a footfall.
  const start = -179.7, end = -155.1, centre = 42.7, half = 1.04;
  const rise = bed(end,centre) - bed(start,centre), steps = Math.max(9,Math.ceil(rise / .18));
  let prev = bed(start,centre) - .06;
  for (let i = 0; i < steps; i++) {
    const x0 = start+(end-start)*i/steps, x1 = start+(end-start)*(i+1)/steps;
    const h = Math.max(prev+.015,bed(x0,centre-half),bed(x0,centre+half),
      bed(x1,centre-half),bed(x1,centre+half))+.041;
    slab(x0-.028,x1,centre-half,centre+half,h,stones[(i+3)%stones.length]);
    front(x0-.028,prev-.075,h,centre-half,centre+half,lime,.75);
    prev = h;
  }
  return steps;
}

// The plaster scan already used by the route's façade kit is sampled in
// metres. Window, roof and stone faces keep their own original materials.
function weatherHamlet(T,material) {
  const scan={value:null};
  const ready={value:0};
  const textureRef=new T.MeshStandardMaterial();
  applyRoadScan(T,textureRef,{albedo:'limewash.webp',repeat:[3.5,2.5]})?.then(ok=>{
    if(ok){scan.value=textureRef.map;ready.value=1;}
    textureRef.dispose();
  });
  material.customProgramCacheKey=()=> 'ginestre-hamlet-lime-finish-v2';
  material.onBeforeCompile=program=>{
    program.uniforms.hamletScan=scan;
    program.uniforms.hamletScanReady=ready;
    program.vertexShader=program.vertexShader.replace('#include <common>',`#include <common>
      attribute float limeFinish,limeHeight;varying vec3 plasterPoint,plasterNormal;varying vec2 plasterFinish;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        plasterPoint=(modelMatrix*vec4(position,1.)).xyz;
        plasterNormal=mat3(modelMatrix)*normal;
        plasterFinish=vec2(limeFinish,limeHeight);`);
    program.fragmentShader=program.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 plasterPoint,plasterNormal; varying vec2 plasterFinish;
      uniform sampler2D hamletScan;uniform float hamletScanReady;
      float plasterHash(vec2 p){return fract(sin(dot(p,vec2(112.73,89.11)))*43758.5453);}
      float plasterNoise(vec2 p){
        vec2 cell=floor(p), f=fract(p);
        vec2 u=f*f*(3.-2.*f);
        return mix(mix(plasterHash(cell),plasterHash(cell+vec2(1.,0.)),u.x),
                   mix(plasterHash(cell+vec2(0.,1.)),plasterHash(cell+vec2(1.)),u.x),u.y);
      }`)
       .replace('#include <color_fragment>',`#include <color_fragment>
         vec2 wallAxis=vec2(plasterNormal.z,-plasterNormal.x);
         wallAxis=dot(wallAxis,wallAxis)>.01?normalize(wallAxis):vec2(1.,0.);
         vec2 plasterUV=vec2(dot(plasterPoint.xz,wallAxis)*.58,plasterPoint.y*.59);
         if(hamletScanReady>.5&&plasterFinish.x>.5&&plasterFinish.x<1.5){
           vec3 grain=texture2D(hamletScan,plasterUV).rgb;
           vec3 slow=texture2D(hamletScan,plasterUV*vec2(.24,.08)+vec2(.32,.74)).rgb;
           float mottling=plasterNoise(plasterUV*2.8+vec2(3.2,9.7))*.38+
                          plasterNoise(plasterUV*.84)*.62;
           float runoff=smoothstep(.50,.83,plasterNoise(plasterUV*vec2(5.2,.45)));
           float patches=smoothstep(.34,.78,mottling*1.18+.15*slow.r);
           float damp=1.-smoothstep(.23,.66+.50*mottling,plasterFinish.y);
           diffuseColor.rgb*=mix(vec3(.68,.66,.60),vec3(1.10,1.06,1.0),patches)*mix(.70,1.25,dot(grain,vec3(.21,.72,.07)));
           diffuseColor.rgb*=mix(vec3(1.),vec3(.60,.63,.53),damp*.70+runoff*(.16+.18*damp));
         }
         if(plasterFinish.x>1.5&&plasterFinish.x<2.5){
           float pan=plasterPoint.z*4.58+.17*sin(plasterPoint.x*2.1);
           float joint=plasterPoint.x*2.82+.22*sin(plasterPoint.z*.38);
           float AA=max(.07,fwidth(pan));
           float barrel=smoothstep(.12-AA,.42+AA,abs(fract(pan)-.5));
           float lay=smoothstep(.35,.48,abs(fract(joint)-.5));
           diffuseColor.rgb*=1.06-.29*barrel-.11*lay;
         }
         if(hamletScanReady>.5&&plasterFinish.x>2.5){
           float mortar=texture2D(hamletScan,plasterUV*2.1).r;
           diffuseColor.rgb*=.72+.38*mortar;
         }`);
  };
}

function roofTiles(T){
  const tiles=[];
  const roofTile=(origin,axisX,axisZ,tint)=>tiles.push({origin,axisX,axisZ,tint});
  function attach(parent){
    if(!tiles.length)return;
    const {p,i}=coastForms.roofPan[1],g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setIndex(i);
    g.computeVertexNormals();
    const material=new T.MeshStandardMaterial({roughness:.92,side:T.DoubleSide,envMapIntensity:.29});
    const batch=new T.InstancedMesh(g,material,tiles.length);
    batch.name='Ginestre / curved clay roof eaves';
    batch.receiveShadow=true;
    const origin=new T.Vector3(),x=new T.Vector3(),y=new T.Vector3(0,.51,0),z=new T.Vector3();
    const m=new T.Matrix4(), colour=new T.Color();
    for(const [i,q] of tiles.entries()){
      m.makeBasis(x.fromArray(q.axisX),y,z.fromArray(q.axisZ)).setPosition(origin.fromArray(q.origin));
      batch.setMatrixAt(i,m);
      batch.setColorAt(i,colour.setHex(q.tint));
    }
    batch.computeBoundingSphere();
    parent.add(batch);
  }
  return {roofTile,attach};
}

function villageMaterial(T){
  const material = new T.MeshStandardMaterial({
    vertexColors:true, roughness:.91, side:T.DoubleSide, envMapIntensity:.30,
  });
  weatherHamlet(T,material);
  return material;
}

/** A single original hamlet with narrow plots and a shared contour lane. */
export function makeGinestreHamlet(T,{bed, plant}) {
  const material=villageMaterial(T);
  const group = new T.Group();
  group.name = 'Ginestre / Strette del Molo';
  for (const [start,end] of [[0,3],[3,6],[6,8]]) {
    const out = geometryWriter(T), roofs=roofTiles(T);
    for (let i = start; i < end; i++) buildHouse({...out,roofTile:roofs.roofTile},bed,HOUSES[i],i);
    const housing=out.mesh('stepped house fronts '+start,material);
    roofs.attach(housing);
    housing.castShadow=true;
    group.add(housing);
  }
  const out = geometryWriter(T);
  group.userData.stairTreads = lanes(out,bed);
  group.userData.houseCount = HOUSES.length;
  group.add(out.mesh('shared dry wall and stair lane',material));
  for (const [x,z,size,yaw] of [[-175.6,25.0,.56,3.2],[-173.2,34.6,.66,1.9],
    [-171.4,50.5,.66,4.1],[-171.1,57.4,.59,3.7],[-153.9,65.1,2.4,1.1],[-151.4,20.8,2.2,2.5]]) {
    plant?.(x,z,size>1?'olive':'scrub',size,yaw,{sx:1.14,sz:1.07,tint:0x98a68a});
  }
  return group;
}

// Preserve each occupied plot while replacing the generic cottages of the
// upper bend with separate towers, a farmhouse and their ground-level yards.
export function makeGinestreFieldHomes(T,{bed,sites,low=false,name='Borgo delle Fasce',middleDistance=false}){
  const material=villageMaterial(T), group=new T.Group();
  group.name='Ginestre / '+name;
  const variants=[
    [2,.81,1.02,0xb8a28c,0x806452],[3,.65,.83,0xb6917a,0x6c6360],
    [2,.98,.95,0xb9b2a0,0x85614f],[2,.76,.76,0xa88271,0x785647],
    [1,1.03,.78,0x928674,0x7d6656],[3,.71,.87,0xa9a082,0x6a5e5c],
    [2,.87,.97,0xba9e84,0x826451],
  ];
  for(const [i,site] of sites.entries()){
    const [originalFloors,ws,ds,originalPaint,originalRoof]=variants[i%variants.length];
    const floors=site.floors??originalFloors,paint=site.paint??originalPaint,roof=site.roof??originalRoof;
    const d=middleDistance?site.d:site.d*ds,w=middleDistance?site.w:Math.min(6.8,site.w*ws);
    const angle=site.az+(i%2?.097:-.128);
    const c=Math.cos(angle),s=Math.sin(angle);
    const world=(x,z)=>[site.x+c*x+s*z,site.z-s*x+c*z];
    const founded=(x,z)=>bed(...world(x,z));
    const out=geometryWriter(T);
    const face=(points,tint,shade=1,kind=0)=>out.face(points.map(([x,y,z])=>{
      const [xx,zz]=world(x,z);
      return [xx,y,zz];
    }),tint,shade,kind);
    const front=(x,y0,y1,z0,z1,tint,shade,kind)=>face([[x,y0,z0],[x,y0,z1],[x,y1,z1],[x,y1,z0]],tint,shade,kind);
    const slab=(x0,x1,z0,z1,y,tint,shade)=>face([[x0,y,z0],[x0,y,z1],[x1,y,z1],[x1,y,z0]],tint,shade,3);
    const x=-d*.5,p={x,z:0,w,d,floors,paint,roof,roofRise:[1.16,.81,1.35,.97,.69,1.14,.71][i%7],
      roofPitch:[.49,.58,.52,.45,.49,.52,.59][i%7]};
    const roofs=roofTiles(T);
    const roofTile=(origin,axisX,axisZ,tint)=>{
      const [wx,wz]=world(origin[0],origin[2]);
      const rotate=([x,y,z])=>[c*x+s*z,y,-s*x+c*z];
      roofs.roofTile([wx,origin[1],wz],rotate(axisX),rotate(axisZ),tint);
    };
    buildHouse({face,front,slab,setFloor:out.setFloor,roofTile},founded,p,i,!low&&!middleDistance);
    if(!low)farmGable({face,slab},founded,p,i);
    const y=(Math.ceil(founded(x-.20,0)/.17)+1)*.17;
    const half=w*.44,reach=i%2?1.64:2.11;
    const courses=low?1:3;
    for(let k=0;k<courses;k++){
      const a=x-reach+(reach/courses)*k,b=x-reach+reach*(k+1)/courses+.013;
      const top=y-.078-.105*(courses-k-1);
      const grade=Math.min(founded(a,-half),founded(a,half))-.09;
      if(grade>=top)continue;
      slab(a,b,-half,half,top,stones[(i+k)%stones.length],.90);
      front(a,grade,top,-half,half,stones[(i+k+2)%stones.length],.83,3);
    }
    // A small stone wing at the gable bears against the bank behind each yard.
    const side=i%2?-1:1,z=side*(half+.41);
    for(let k=0;k<4;k++){
      const a=x-reach*.81+k*.57,b=a+.55;
      const grade=Math.min(founded(a,z),founded(b,z))-.11,cap=grade+.52+k*.046;
      face([[a,grade,z],[b,grade,z],[b,cap,z],[a,cap,z]],stones[(k+i)%stones.length],.86,3);
      slab(a,b,z-.24,z+.24,cap,lime,.83);
    }
    const home=out.mesh('contour farm '+i,material);
    roofs.attach(home);
    home.castShadow=!low;
    group.add(home);
  }
  group.userData.houseCount=sites.length;
  return group;
}
