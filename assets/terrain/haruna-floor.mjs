// Haruna's road cuts carry ash-grey andesite, old needles and roots above
// the rail line. All geometry is cosmetic and follows the rendered ground.
import { canLoadCoastal, coastalTexture, decodeCoastalGeometry } from './coastal-scans.mjs';
import { vergeStoneGeometry } from './arid-verge.mjs';
import { mountHarunaDuff } from './haruna-flora/duff.mjs';
import {installHarunaBiomes} from './haruna-flora/biomes.mjs';
import {installHarunaWoodlandCloses} from './haruna-flora/old-growth.mjs';
import {installHarunaWeirs} from './haruna-geology/weirs.mjs';
import {harunaDrainageClear,installHarunaDrainage} from './haruna-drainage.mjs';
import {harunaToeProfiles} from './haruna-geology/saddle-ledges.mjs';
import {installHarunaReach} from './haruna-reach.mjs';
import {installHarunaStrata} from './haruna-geology/strata.mjs';
import {harunaStonePhoto,harunaTalusMaterial,parentRock} from './haruna-geology/andesite.mjs';
import {harunaRunoffSamples} from './haruna-geology/runoff.mjs';
import {watershedChannels,watershedReach} from './haruna-geology/watershed-plan.mjs';
import { clearHarunaPlanting } from './haruna-flora/reserves.mjs';

const floorBounds = { x: -440, z: -370, span: 920 };
const tau = 2 * Math.PI;
const mix = (a, b, t) => a + (b - a) * t;
const clamp = n => Math.max(0, Math.min(1, n));
const smooth = (lo, hi, n) => { const t = clamp((n - lo) / (hi - lo)); return t * t * (3 - 2 * t); };
const verges = [
  { start: 1, end: 201, from: 13, to: 46, bias: .31 },
  { start: 371, end: 558, from: 12, to: 36, bias: .53 },
  { start: 735, end: 893, from: 13, to: 39, bias: .48 },
  { start: 1054, end: 1249, from: 12, to: 39, bias: .73 },
  { start: 1409, end: 1562, from: 12, to: 40, bias: .56 },
  { start: 1743, end: 1909, from: 12, to: 42, bias: .61 },
  { start: 2190, end: 2690, from: 12, to: 50, bias: .27 },
  { start: 2840, end: 3040, from: 13, to: 47, bias: .38 },
  { start: 3094, end: 3439, from: 13, to: 49, bias: .62 },
  { start: 3514, end: 4020, from: 13, to: 48, bias: .37 },
];
const debrisPockets = [
  [34,-13.8],[66,-14.4],[118,14.8],[153,13.5],
  [3171,14.6],[3236,13.8],[3309,-13.9],[3342,12.7],
  [427,-15.8],[450,-13.8],[543,14.8],[815,14.6],[1117,-15.5],[1169,-15.8],
  [1473,14.6],[1791,-14.8],[1857,14.9],[2242,-18.8],[2420,-20.6],[2551,14.5],[2867,16.7],[3677,-16.2],
];
const windthrows = [
  [33, -12.5, 6.2, .69], [53, 13.3, 5.7, -.30], [102, -19.0, 5.6, .54], [150, 20.7, 4.5, .32],
  [3164, 14.3, 4.8, .48], [3224, 12.9, 6.3, -.45], [3252, 14.2, 5.8, -.31], [3326, 12.9, 4.5, .58],
  [421,-15.6,6.7,-.38],[536,16.3,5.2,.44],[876,15.2,6.1,.18],[1113,-18.2,4.7,-.61],
  [1551,16.6,5.4,.42],[1860,17.1,6.7,.57],[2418,-15.6,7.3,-.27],[2560,14.4,5.3,.43],
  [3660,-16.7,6.4,.52],
];
const at = (track, station, d) => {
  const p = track.sample(station);
  return [p.x + Math.cos(p.yaw) * d, p.z - Math.sin(p.yaw) * d, p.yaw];
};

export function harunaFloorField(track, surface, datum, stems, low = false) {
  const size = low ? 256 : 480;
  const data = new Uint8Array(size * size * 4);
  const scale = size / floorBounds.span;
  function stamp(x, z, w, l, a, strength, channel) {
    const u = (x - floorBounds.x) * scale, v = (z - floorBounds.z) * scale;
    const ra = w * scale, rb = l * scale, r = Math.max(ra, rb);
    const ca = Math.cos(a), sa = Math.sin(a);
    for (let j = Math.max(1, Math.floor(v - r)); j < Math.min(size - 1, Math.ceil(v + r)); j++) {
      for (let i = Math.max(1, Math.floor(u - r)); i < Math.min(size - 1, Math.ceil(u + r)); i++) {
        const dx = i + .5 - u, dz = j + .5 - v;
        const f = ((dx * ca - dz * sa) / ra) ** 2 + ((dx * sa + dz * ca) / rb) ** 2;
        const k = 4 * (i + j * size) + channel;
        const c = Math.round(255 * strength * Math.max(0, 1 - f) ** .84);
        data[k] = Math.min(255, data[k] + (255 - data[k]) * c / 255);
      }
    }
  }
  // Formerly, gaps between the local talus masks reverted to flat unlit
  // turf. The blanket of litter carries around both sides of the pass.
  for (const side of [-1,1]) {
    for(let s=0; s<track.length; s+=10) {
      const [x,z,yaw]=at(track,s,side*(track.width+12.5));
      stamp(x,z,14.2,16,yaw,.88,3);
    }
  }
  for (const { start, end, from, to, bias } of verges) {
    for (const side of [-1, 1]) {
      for (let station = start; station <= end; station += 9) {
        const phase = station * .026 + side;
        const d = mix(from, to, .44 + .26 * Math.sin(phase + 4));
        const [x, z, yaw] = at(track, station, side * d);
        stamp(x, z, 19 + 7 * Math.sin(phase * .55) ** 2, 24, yaw, .75, 3);
        const [fx, fz] = at(track, station, side * (from + 5.3 * Math.sin(phase) ** 2));
        const fall = Math.hypot(surface(fx + 2, fz) - surface(fx - 2, fz), surface(fx, fz + 2) - surface(fx, fz - 2)) / 4;
        const rib = .5 + .5 * Math.sin(phase * 1.84 + 1.2 * Math.sin(phase * 2.72));
        const wet = (.29 + .56 * (1 - smooth(.17, .93, fall))) * (1 - .57 * rib);
        stamp(fx, fz, 7.2, 11 + 6 * rib, yaw + .27 * side, wet, 1);
        stamp(x, z, 9.5 + 3.1 * rib, 9.5 + 6.5 * rib, yaw - .22 * side, smooth(.14, 1.31, fall + bias * rib), 2);
      }
    }
  }
  for (const [x, , z, h, aspect] of stems) {
    const radius = Math.max(1, h * aspect * .18);
    stamp(x, z, radius, 1.20 * radius, .55, .41, 0);
    stamp(x, z, radius * .67, radius * .59, 1.15, .53, 1);
  }
  for (const [x,z,width,heading,depth] of harunaRunoffSamples()) {
    if (datum.near(x,z).d<track.width+7.6) continue;
    stamp(x,z,4.0,width*.96,heading,.54+.06*depth,3);
    stamp(x,z,2.8,width*.62,heading,.38+.07*depth,1);
    stamp(x,z,4.0,width*.77,heading,.34+.07*depth,2);
  }
  for (const [s, d] of debrisPockets) {
    const [x, z, yaw] = at(track, s, d);
    stamp(x, z, 4.5, 7.1, yaw, .66, 2);
  }
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const k = 4 * (x + y * size);
      if (!data[k + 3]) continue;
      const px = floorBounds.x + (x + .5) / scale, pz = floorBounds.z + (y + .5) / scale;
      const d = datum.near(px, pz).d - track.width;
      // Protection widens beyond a texel at low quality, so interpolation
      // cannot extend the new material into the road or its sealed apron.
      data[k + 3] = Math.round(data[k + 3] * smooth(low ? 3.8 : 2.6, 8.6, d));
    }
  }
  return { size, data };
}

export function paintHarunaFloor(T, material, field, wet=false) {
  const map = new T.DataTexture(field.data, field.size, field.size, T.RGBAFormat);
  map.name = 'Haruna / root cover, wet hollows and exposed cuts';
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  const previous = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  const bounds = new T.Vector3(floorBounds.x, floorBounds.z, 1 / floorBounds.span);
  material.customProgramCacheKey = () => key + '|haruna-floor-anchored-stone-' + wet;
  material.onBeforeCompile = function(shader, renderer) {
    previous.call(this, shader, renderer);
    const marker = 'diffuseColor.rgb=terrainBase*';
    if (!shader.fragmentShader.includes(marker)) return;
    shader.uniforms.harunaFloorMap = { value: map };
    shader.uniforms.harunaFloorRect = { value: bounds };
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
uniform highp sampler2D harunaFloorMap;
uniform vec3 harunaFloorRect;
${parentRock}
`).replace(marker, `
    // One continuous parent-lava exposure from the chipped toe to the
    // scanned cliff. The survey's fall lines and rooted patches determine
    // which pockets retain damp ash and organic matter.
    vec4 hm=texture2D(harunaFloorMap,(wp.xz-harunaFloorRect.xy)*harunaFloorRect.z);
    float hRange=length(vViewPosition);
    float hDetail=1.-smoothstep(120.,325.,hRange);
    float hBank=hm.a*hDetail;
    float hWall=smoothstep(.068,.39,angleProxy)*hDetail;
    float hWet=${wet?'1.':'.0'};
    vec3 hFace=harunaParent(clA,wp,terrainAxis);
    float hPores=dot(hFace,vec3(.213,.715,.072));
    float hJoint=rgNoise(vec2(.086*wp.x-.071*wp.z,.23*wp.y+.024*wp.z)+.62*fall);
    float hGravel=smoothstep(.087,.31,db);
    float hFibre=smoothstep(.083,.42,da);
    float hSoil=clamp(.67*hm.g+.43*hm.r+.39*moss+.15*hGravel-.26*hm.b,0.,1.);
    float hExposure=smoothstep(.15,.49,angleProxy+.11*hJoint-.23*hSoil+.13*rockPocket);
    float hPocket=clamp(.54*hm.r+.58*hSoil+.31*(1.-hJoint)+.18*hWet,0.,1.);
    float hBreak=smoothstep(.20,.77,.64*hJoint+.24*fall+.12*hGravel);
    float hCrust=smoothstep(.23,.66,hPocket-.32*hExposure+.12*hBreak);
    vec3 hLitter=mix(vec3(.029,.018,.011),vec3(.114,.084,.043),.56*hFibre+.44*duff);
    vec3 hMoss=mix(vec3(.019,.037,.012),vec3(.074,.101,.032),.66*moss+.34*hGravel);
    vec3 hDuff=mix(hLitter,hMoss,hCrust)*clamp(da*3.3,.45,1.65);
    vec3 hFine=mix(hDuff,bb*vec3(.47,.45,.38),hm.b*(1.-.60*hSoil));
    float hSeep=smoothstep(.29,.74,.32*ashJoint+.22*fall+.27*seepage+.34*hm.g+.10*hWet);
    vec3 hIntact=hFace*clamp(.55+1.59*detailLuma,.53,1.58);
    vec3 hTuft=hMoss*(.40+4.8*hPores);
    vec3 hStone=mix(hIntact,hTuft,.41*hCrust+.36*hSeep);
    hStone*=mix(vec3(.91,.92,.91),vec3(1.14,1.06,.89),hBreak);
    vec3 hLayer=mix(hFine,hStone,hExposure);
    // Steep banks retain the vertical photograph under the foliage, even
    // where the nearest terrain triangle has no root cover stamped into it.
    hLayer=mix(hLayer,hStone,hWall*.64);
    hLayer*=(1.-.19*hPocket*hWet)*(1.-.16*hm.r)*(1.-.28*hSeep);
    float hCover=max(hBank,hWall);
    terrainBase*=mix(1.,clamp(.32+2.78*da,.45,1.54),hDetail*(1.-hCover));
    terrainBase=mix(terrainBase,hLayer,.92*hCover);
    float hRough=.95-.14*hWet-.12*hPocket-.07*hBreak-.11*hWet*hSeep;
    float hGrain=mix(.017*hFibre+.018*hGravel,.14*hPores+.023*hJoint+.049*detailLuma,hExposure);
    hGrain*=hCover*(1.-smoothstep(32.,86.,hRange));
    diffuseColor.rgb=terrainBase*`)
     // Run after regional triplanar roughness and normal assignment.
     // Mutating the include itself would be overwritten by those stages.
     .replace('#include <lights_physical_fragment>', `
    roughnessFactor=mix(roughnessFactor,hRough,hCover*.74);
    vec3 hDx=dFdx(-vViewPosition),hDy=dFdy(-vViewPosition);
    vec3 hU=cross(hDy,normal),hV=cross(normal,hDx);
    float hDet=dot(hDx,hU);
    vec3 hGrad=sign(hDet)*(hU*dFdx(hGrain)+hV*dFdy(hGrain));
    normal=normalize(max(1.e-7,abs(hDet))*normal-hGrad);
    #include <lights_physical_fragment>
    `).replace('#include <aomap_fragment>', `
    #include <aomap_fragment>
    // The damp root pocket absorbs indirect light. Direct headlights still
    // pick out stones and roots in shaded cuts.
    reflectedLight.indirectDiffuse*=1.-.20*hBank*hm.r;
    reflectedLight.indirectSpecular*=1.-.23*hBank*hm.r;`);
  };
  material.needsUpdate = true;
  return map;
}

export function harunaRockSites(track, ground, datum) {
  const sites=[];
  let seed=136509;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let station=24;station<track.length;station+=23+random()*29){
    const side=Math.sin(.014*station+.5)>.15?1:-1;
    const reach=track.width+8.6+13*random()**1.37;
    for(let i=0;i<3;i++){
      const s=station+(random()-.5)*9;
      const [x,z,yaw]=at(track,s,side*(reach+(random()-.5)*8));
      // Leave the east timber and concrete bays visible. The rock runs
      // alternate with retained soil and grouped saplings on both sides.
      if(s>=3204&&s<=3305&&side<0&&reach<31)continue;
      const dx=(ground(x+1,z)-ground(x-1,z))*.5,dz=(ground(x,z+1)-ground(x,z-1))*.5;
      const grade=Math.hypot(dx,dz),w=i===0?1.4+random()*1.04:.31+random()*.83;
      if (!clearHarunaPlanting(s,track.project(x,z).lateral,w)) continue;
      if(grade<.085||grade>1.18||datum.near(x,z).d<track.width+4.6+w*1.9)continue;
      sites.push({x,z,s,dx,dz,w,yaw:yaw+.38+(random()-.5)*1.72,model:(i+Math.floor(13*random()))%3});
    }
  }
  // Detached andesite comes off a few locally steep source shoulders.
  // Larger slabs stay on the bank; the blocks which reach the ditch
  // follow each site's measured fall line and are considerably smaller.
  for(const [s,side,reach,run,spread] of [
    [103,-1,23,14,8],[402,-1,21,13,8],[470,-1,25,17,9],[806,1,22,14,7],
    [1114,-1,24,19,9],[1168,-1,26,17,8],[1488,1,22,14,7],[1797,-1,23,16,9],
    [2260,-1,29,23,10],[2465,-1,25,16,9],
    [2527,1,27,14,9],[2560,1,32,16,10],[2592,1,27,18,8],
    [2907,1,21,12,6],[3366,-1,24,15,9],[3681,-1,27,18,11],
    [3927,1,24,13,8],[3972,1,32,14,8],[4022,1,36,18,9],[4079,1,27,15,7],
  ]){
    let [cx,cz]=at(track,s,side*reach);
    for(let band=0;band<4;band++){
      const dx=(ground(cx+2.5,cz)-ground(cx-2.5,cz))*.20;
      const dz=(ground(cx,cz+2.5)-ground(cx,cz-2.5))*.20;
      const g=Math.hypot(dx,dz);
      if(g<.18||g>1.64)break;
      const ux=dx/g,uz=dz/g;
      const source = band===0&&ground(cx+ux*6,cz+uz*6)>ground(cx,cz)+1.25;
      for(let j=0;j<(source?5:4);j++){
        const u=(random()+random()-1)*spread*(.58+.31*band);
        const v=(random()-.52)*4.6;
        const x=cx+ux*v+uz*u,z=cz+uz*v-ux*u;
        const w=source&&j<2?2.35+random()**1.6*2.4:.47+random()**2*(2.15-.40*band);
        if(datum.near(x,z).d<=track.width+4.6+w*1.9)continue;
        sites.push({x,z,s,dx,dz,w,yaw:Math.atan2(-ux,-uz)+(random()-.5)*(j<2?.7:2.1),
          model:Math.floor(random()*3),shale:source&&j<2});
      }
      const step=run*.24;
      if(ground(cx-step*ux,cz-step*uz)>ground(cx,cz)-.12)break;
      cx-=step*ux;
      cz-=step*uz;
    }
  }
  // Angular debris is trapped at the lower outlet of each gully, where
  // its spread follows the cross-section of the adjoining colluvium.
  for(const [x,z,width,a,depth] of harunaRunoffSamples()){
    const datumY=datum.near(x,z);
    if(datumY.d<track.width+9.3||datumY.d>track.width+28||depth>3.8) continue;
    if(random()>.47) continue;
    for(let i=0;i<3;i++){
      const u=width*(random()-.5)*1.5,v=(random()-.5)*2.8;
      const px=x-Math.sin(a)*u+Math.cos(a)*v,pz=z+Math.cos(a)*u+Math.sin(a)*v;
      const w=.51+.90*random()**1.58;
      if(datum.near(px,pz).d<track.width+6.25+w*1.5) continue;
      const dx=(ground(px+1,pz)-ground(px-1,pz))*.5;
      const dz=(ground(px,pz+1)-ground(px,pz-1))*.5;
      if(Math.hypot(dx,dz)>1.32)continue;
      const s=track.project(px,pz).s;
      sites.push({x:px,z:pz,s,dx,dz,w,yaw:a+6.283*random(),model:Math.floor(random()*3)});
    }
  }
  const rooted=sites.filter(site=>watershedReach(site.x,site.z)<.57);
  for(const [mark,width, ,dip] of watershedChannels){
    for(let i=0;i<24;i++){
      const z=19.5+random()**1.43*13.3;
      const across=(random()+random()-1)*width*(1.58-.046*(z-20));
      const x=mark+dip*(z-29)+across;
      const d=datum.near(x,z).d;
      if(d<track.width+6.4||d>track.width+35)continue;
      const dx=(ground(x+.85,z)-ground(x-.85,z))/1.7,dz=(ground(x,z+.85)-ground(x,z-.85))/1.7;
      if(Math.hypot(dx,dz)>1.16)continue;
      const w=.33+.77*random()**1.8;
      const {s}=track.project(x,z);
      rooted.push({x,z,s,dx,dz,w,yaw:random()*tau,model:Math.floor(random()*3)});
    }
  }
  // The fresh joint and its fan share a source. Largest fragments stop
  // just below it, while chips fan sideways across the lower bench.
  for(const {s,d,width,phase,upper} of harunaToeProfiles(track,ground)){
    if(upper)continue;
    const side=Math.sign(d);
    for(let j=0;j<13;j++){
      const portion=Math.sqrt((j+.6)/13),drop=portion*Math.min(9.2,Math.abs(d)-13.1);
      const span=width*(.26+.34*portion);
      const station=s+.35*drop*Math.sin(phase)+span*(random()+random()-1);
      const reach=d-side*(drop+random()*1.75);
      const fragment=j<3?2.31+1.48*random():.55+2.75*(1.-portion)*random();
      const [x,z,angle]=at(track,station,reach),y=ground(x,z);
      const w=Math.min(fragment,(datum.near(x,z).d-track.width-4.7)/1.9);
      if(w<.49||y<track.sample(station).y-1.30||!harunaDrainageClear(station,reach,w)||
        !clearHarunaPlanting(station,reach,w))continue;
      const dx=(ground(x+.72,z)-ground(x-.72,z))/1.44,dz=(ground(x,z+.72)-ground(x,z-.72))/1.44;
      const grade=Math.hypot(dx,dz);
      if(grade<.18||grade>1.87)continue;
      rooted.push({x,z,s:station,dx,dz,w,yaw:angle+.67*Math.cos(phase)+.8*(random()-.5),
        model:Math.floor(3*random()),shale:j<3});
    }
  }
  return rooted;
}

// A talus block cannot occupy the same piece of bank as an established
// bole. The gap at the uphill edge is larger than the trunk itself.
export function harunaRootClearance(stems){
  const roots=new Map();
  const cell=v=>Math.floor(v/6);
  for(const [x,,z,h] of stems){
    if(h<3)continue;
    const key=cell(x)+cell(z)*1024;
    if(!roots.has(key))roots.set(key,[]);
    roots.get(key).push([x,z,.13+h*.031]);
  }
  return ({x,z,w})=>{
    for(let u=cell(x)-1;u<=cell(x)+1;u++)for(let v=cell(z)-1;v<=cell(z)+1;v++){
      const row=roots.get(u+1024*v);
      if(row)for(const [a,b,r] of row)if((x-a)**2+(z-b)**2<(r+.54*w)**2)return false;
    }
    return true;
  };
}

function mountHarunaRock(T,root,track,ground,datum,low,surfaces,wet,canopy){
  const pack=[
    './regions/akina-moss-a.geo','./regions/akina-moss-b.geo','./regions/akina-moss-c.geo'
  ];
  const sites=harunaRockSites(track,ground,datum).filter(harunaRootClearance(canopy));
  return Promise.all([
    surfaces,harunaStonePhoto(T,root.parent),
    ...pack.map(file=>fetch(new URL(file,import.meta.url),{signal:AbortSignal.timeout(18000)})
      .then(r=>r.ok?r.arrayBuffer():Promise.reject(Error('Haruna rock scan HTTP '+r.status))))
  ]).then(([[map,normalMap],photo,...parts])=>{
    const material=harunaTalusMaterial(new T.MeshStandardMaterial({
      map,normalMap,normalScale:new T.Vector2(.66,.66),roughness:.95,
      color:0x8c8d85,envMapIntensity:.18
    }),photo,wet);
    const o=new T.Object3D(),p=new T.Vector3(),up=new T.Vector3(0,1,0);
    const normal=new T.Vector3(),yaw=new T.Quaternion();
    const tiles=new Map();
    const geometry=parts.map(raw=>decodeCoastalGeometry(T,raw));
    for(const site of sites){
      const {x,z,dx,dz,w,model}=site;
      if(low&&w<.76)continue;
      o.position.set(x,0,z);
      normal.set(-dx,1,-dz).normalize();
      o.quaternion.setFromUnitVectors(up,normal).multiply(yaw.setFromAxisAngle(up,site.yaw));
      o.scale.set(w*.73,w*(site.shale?.51:.79),w*(site.shale?.56:.60));
      o.updateMatrix();
      const pos=geometry[model].getAttribute('position'),support=[];
      let valid=true;
      for(let i=0;i<pos.count;i++){
        p.fromBufferAttribute(pos,i).applyMatrix4(o.matrix);
        if(i%4===0&&datum.near(p.x,p.z).d<track.width+3.3){valid=false;break;}
        support.push(ground(p.x,p.z)-p.y);
      }
      if(!valid||!support.length)continue;
      support.sort((a,b)=>a-b);
      // Each scan has a genuinely buried base, including its uphill edge.
      // The median terrain-relative height varies with the individual scan.
      o.position.y=support[Math.floor(support.length*.415)]-.018;
      if(o.position.y-support[0]<w*.075)continue;
      o.updateMatrix();
      const key=Math.floor(site.s/154)*3+model;
      if(!tiles.has(key))tiles.set(key,{model,poses:[]});
      tiles.get(key).poses.push(o.matrix.clone());
    }
    for(const {model,poses} of tiles.values()){
      const mesh=new T.InstancedMesh(geometry[model],material,poses.length);
      mesh.name='Haruna slopes / rooted moss-covered rock scans';
      poses.forEach((m,i)=>mesh.setMatrixAt(i,m));
      mesh.computeBoundingSphere();mesh.receiveShadow=true;
      root.add(mesh);
    }
  });
}

export function planHarunaDebris(track, surface, datum) {
  const logs = windthrows.flatMap(([station, d, len, offset], i) => {
    if (!clearHarunaPlanting(station,d,len*.5)) return [];
    const [x, z, yaw] = at(track, station, d);
    const a = yaw + Math.PI * .48 + offset, radius = .25 + (i % 3) * .060;
    const points = [], grades = [];
    for (let j = 0; j <= 7; j++) {
      const t = j / 7, dist = len * (t - .5), steer = .26 * Math.sin(t * Math.PI);
      const px = x + dist * Math.cos(a) - steer * Math.sin(a);
      const pz = z + dist * Math.sin(a) + steer * Math.cos(a);
      if (datum.near(px, pz).d < track.width + 4 + radius) return [];
      const y = surface(px, pz), wing = radius + .16;
      const lo = Math.min(y, surface(px - wing * Math.sin(a), pz + wing * Math.cos(a)),
        surface(px + wing * Math.sin(a), pz - wing * Math.cos(a)));
      if (y - lo > wing * .65) return [];
      if (j && Math.abs(y - grades[j - 1]) > len * .51 / 7) return [];
      grades.push(y);
      points.push([px, lo + (.71 - .35 * t) * radius, pz]);
    }
    if (Math.max(...grades) - Math.min(...grades) > len * .34) return [];
    return [{ station, points, radius }];
  });
  // Closed stones use a buried footing on the gently sloped toe only. A
  // tall leaf of geometry draped across a steep embankment can cut in and
  // out of the triangles, leaving apparently suspended, pale fragments.
  const rocks = [];
  for (const [pocket, [station, d]] of debrisPockets.entries()) {
    for (let j = 0; j < 4; j++) {
      const s = station + [-3.8, -.6, 1.5, 4.1][j], w = 1.03 + (1 + Math.sin(pocket * 1.3 + j * 2.32)) * 1.07;
      const [x, z, yaw] = at(track, s, d + Math.cos(pocket + j * 2.61) * 1.3);
      if (!clearHarunaPlanting(s,d,w)) continue;
      const height = .43 + .58 * w, length = w * (.66 + .29 * Math.sin(j * .92 + pocket) ** 2);
      const azimuth = yaw + .73 * Math.sin(s * .43);
      const c = Math.cos(azimuth), sn = Math.sin(azimuth);
      let low = surface(x, z), high = low, safe = true;
      for (let k = 0; k < 12; k++) {
        const a = k * tau / 12, u = w * .61 * Math.cos(a), v = length * .61 * Math.sin(a);
        const px = x + u * c + v * sn, pz = z + v * c - u * sn, h = surface(px, pz);
        low = Math.min(low, h);
        high = Math.max(high, h);
        safe &&= datum.near(px, pz).d > track.width + 3.15;
      }
      if (safe && high - low < .47 * height) rocks.push({ x, z, y: low + .047 * height, w, length, height, azimuth });
    }
  }
  return { logs, rocks };
}

function logGeometry(T, plan, low) {
  const positions = [], colors = [], uv = [], indices = [];
  function add(path, r0, r1, sides, shade, cap) {
    const first = positions.length / 3;
    let u = 0;
    for (const [j, p] of path.entries()) {
      const begin = path[Math.max(0, j - 1)], end = path[Math.min(path.length - 1, j + 1)];
      const dir = end.clone().sub(begin).normalize();
      const side = new T.Vector3(dir.z, 0, -dir.x).normalize(), bin = dir.clone().cross(side).normalize();
      if (j) u += p.distanceTo(begin);
      const radius = mix(r0, r1, j / (path.length - 1));
      for (let k = 0; k <= sides; k++) {
        const angle = k * tau / sides;
        const bark = 1 + .11 * Math.cos(5 * angle + j * .14);
        const q = p.clone().addScaledVector(side, radius * bark * Math.cos(angle)).addScaledVector(bin, radius * bark * Math.sin(angle));
        if (cap && j === 0) q.addScaledVector(dir, .071 * (1 + Math.cos(3 * angle + .2)));
        positions.push(q.x, q.y, q.z);
        uv.push(k / sides, u * .61);
        const lichen = Math.max(0, .50 * Math.sin(k * 7.0 + q.x * 2) + .50 * Math.sin(q.z * 2.1 - q.y));
        const tint = shade * (.82 + .14 * Math.cos(angle) + .21 * lichen);
        colors.push(tint, tint * (.80 + lichen * .14), tint * .65);
        if (k && j) {
          const v = first + j * (sides + 1) + k;
          indices.push(v - sides - 2, v - 1, v, v - sides - 2, v, v - sides - 1);
        }
      }
    }
    if (cap) {
      const center = positions.length / 3;
      positions.push(...path[0]);
      colors.push(.49, .31, .17);
      uv.push(.49, .49);
      for (let j = 0; j < sides; j++) indices.push(center, first + j + 1, first + j);
    }
  }
  const points = plan.points.map(p => new T.Vector3(...p));
  add(points, plan.radius, plan.radius * .47, low ? 7 : 11, .73, true);
  const dir = points[6].clone().sub(points[1]).normalize();
  const side = new T.Vector3(dir.z, 0, -dir.x);
  for (let j = 0; j < (low ? 3 : 6); j++) {
    const root = points[0].clone();
    const a = j * tau / (low ? 3 : 6);
    root.y += .15 * Math.sin(a);
    const end = root.clone().addScaledVector(side, .48 * Math.cos(a)).addScaledVector(dir, -.27);
    end.y += .43 * Math.sin(a) - .08;
    const hip = root.clone().lerp(end, .66);
    hip.y += .12;
    add([root, hip, end], plan.radius * .32, .017, low ? 4 : 6, .75, false);
  }
  for (let j = 1; j < 7; j += 2) {
    const a = points[j];
    const b = a.clone().addScaledVector(side, (j % 3 - 1) * (.20 + .041 * j));
    b.y += .20 + plan.radius * .48;
    add([a, b], plan.radius * .35, .024, low ? 4 : 6, .61, true);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export function installHarunaFloor(T, parent, { track, groundY, datum, stems, groundMaterial, low = false, wet = false }) {
  const ground = groundY.rendered || groundY;
  const root = new T.Group();
  root.name = 'Haruna / weathered bank and fallen cedar';
  parent.add(root);
  const plan = planHarunaDebris(track, ground, datum);
  const rock = new T.MeshStandardMaterial({ color: 0x928e7d, roughness: .94, vertexColors: true });
  const wood = new T.MeshStandardMaterial({ color: 0xbba28a, roughness: .94, vertexColors: true, side: T.DoubleSide });
  const rockForms = Array.from({ length: 4 }, (_, i) => vergeStoneGeometry(T, i + 7, !low));
  const bins = new Map(), pose = new T.Object3D();
  for (const [i, spec] of plan.rocks.entries()) {
    const form = i % rockForms.length, key = form + (spec.x > 0 ? rockForms.length : 0);
    if (!bins.has(key)) bins.set(key, { form, items: [] });
    bins.get(key).items.push(spec);
  }
  for (const { form, items } of bins.values()) {
    const mesh = new T.InstancedMesh(rockForms[form], rock, items.length);
    for (const [i, spec] of items.entries()) {
      pose.position.set(spec.x, spec.y, spec.z);
      pose.scale.set(spec.w, spec.height, spec.length);
      pose.rotation.y = spec.azimuth;
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
    }
    mesh.computeBoundingSphere();
    mesh.name = 'Haruna bank / rooted andesite toe stone';
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  for (const log of plan.logs) {
    const mesh = new T.Mesh(logGeometry(T, log, low), wood);
    mesh.name = 'Haruna bank / snapped bole and root plate';
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  const biome = installHarunaBiomes(T, parent, track, ground, datum, low);
  const oldGrowth=installHarunaWoodlandCloses(T,parent,{track,ground,datum,stems,low,wet});
  const canopy=[...(stems??[]),...oldGrowth.canopy];
  const drainage = installHarunaDrainage(T,parent,{
    track,ground,datum,aggregate:groundMaterial.userData.vergeScan?.map,low,wet,
  });
  const reach = installHarunaReach(T,parent,{ground,low,wet,aggregate:groundMaterial.userData.vergeScan?.map});
  root.userData.litterPockets = mountHarunaDuff(T, root, track, ground, datum, canopy, low);
  const field = harunaFloorField(track, ground, datum, canopy, low);
  const map = paintHarunaFloor(T, groundMaterial, field, wet);
  const textures = canLoadCoastal() ? Promise.all([
    harunaStonePhoto(T,parent),
    coastalTexture(T, 'regions/bedrock-normal.webp', false, true),
    coastalTexture(T, 'pine-bark.webp', true, true),
    coastalTexture(T, 'pine-bark-height.webp', false, true),
  ]).then(([stone, normal, bark, barkRelief]) => {
    drainage.stone.map=stone;
    if(!low)drainage.stone.normalMap=normal;
    drainage.stone.needsUpdate=true;
    rock.map = stone;
    rock.normalMap = normal;
    rock.normalScale.set(.75, .75);
    rock.color.setRGB(.86, .83, .75);
    rock.needsUpdate = true;
    wood.map = bark;
    wood.bumpMap = barkRelief;
    wood.bumpScale = .032;
    wood.color.setRGB(1.1, .94, .89);
    wood.needsUpdate = true;
  }).catch(error => console.warn('Haruna forest floor textures unavailable', error)) : Promise.resolve();
  const mossScans=canLoadCoastal()?Promise.all([
    coastalTexture(T,'regions/akina-moss-color.webp'),
    coastalTexture(T,'regions/akina-moss-normal.webp',false),
  ]):null;
  const updateWeirs=installHarunaWeirs(T,parent,ground,low,wet,mossScans);
  const ready = mossScans?Promise.all([
    textures,biome.ready,oldGrowth.ready,mossScans.then(surfaces=>installHarunaStrata(T,root,ground,surfaces,low,wet)).catch(
      error=>console.warn('Haruna shaped strata unavailable',error)),
    mountHarunaRock(T,root,track,ground,datum,low,mossScans,wet,canopy).catch(
      error=>console.warn('Haruna bedrock scans unavailable',error))
  ]):textures;
  function update(camera) {
    if (!camera?.position) return;
    updateWeirs(camera);
    biome.update(camera);
    oldGrowth.update(camera);
    drainage.update(camera);
    reach.update(camera);
    const p = camera.position;
    for (const mesh of root.children) {
      const { center, radius } = mesh.boundingSphere ?? mesh.geometry.boundingSphere;
      const range = mesh.userData.range ?? (mesh.isInstancedMesh ? 113 : low ? 71 : 98);
      mesh.visible = Math.hypot(p.x - center.x, p.z - center.z) < range + radius;
    }
  }
  return { root, plan, map, update, ready };
}
