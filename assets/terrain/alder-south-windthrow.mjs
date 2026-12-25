// Bounded 5120–5280 m east-bank windthrow. The district is fictional; the
// boles, glacial erratics and sword ferns reuse Alder Mill's attributed assets.
import {alderWindfallGeometry} from './alder-windfall.mjs';
import {alderLitter} from './alder-ground.mjs';

const lower = [
  [5169, 16.9, 7.5, 3.2], [5180, 23.7, 8.3, 4.7],
  [5193, 28.8, 6.2, 3.8], [5207, 33.0, 9.3, 5.2],
  [5219, 32.0, 7.3, 4.7], [5242, 32.0, 9.4, 5.1],
  [5262, 30.0, 8.5, 3.4],
];
const upper = [
  [5185, 36, 5.6, 4.2], [5196, 47, 6.1, 4.7], [5178, 48, 7.5, 8.5], [5188, 59, 8.5, 8.8], [5197, 75, 9.5, 9.8],
  [5213, 57, 11.0, 8.1], [5230, 68, 10.6, 9.9], [5247, 55, 9.5, 8.7],
  [5269, 63, 11.0, 9.5],
];
// Tip bearings follow an easterly blow across slope rather than a roadside
// staking pattern. Their lengths and root dimensions are independent.
const uproots = [
  [5176, 25.8, 1.19, 1.40, 9.8], [5189, 34.2, .92, 2.12, 13.4],
  [5206, 51.0, .77, 2.25, 12.7], [5221, 37.5, 1.24, 1.53, 10.1],
  [5251, 38.5, 1.13, 1.50, 9.2], [5266, 63.0, .76, 1.91, 13.7],
];
const boles = [
  [5176, 20.8, -.17, 0, 1.90], [5187, 29.7, -.73, 0, 2.47],
  [5197, 41.0, -.58, 1, 1.33], [5205, 32.2, .31, 1, 1.08],
  [5219, 54.0, -.71, 0, 2.22], [5235, 37.0, -.26, 0, 1.95],
  [5259, 37.8, -.88, 1, 1.18], [5273, 45.7, -.37, 0, 2.05],
];
const leaf = [0xaebf90, 0x9bae7d, 0x9fb296, 0xb4c188, 0x8d9e80];
const sandstone = [0xa49b86, 0xb9aba0, 0xaaae97, 0x908a78];
const sprouts = [0xaebca0, 0xc4c9ad, 0xaeb9a2, 0xb7c29b];
const rng = seed => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const mix = (a,b,t) => a+(b-a)*t;
const radius = Math.PI * 2;

export function planSouthWindthrow(track, ground, datum, stems, floor, low=false) {
  const sites = { uproots: [], boles: [], shrubs: [], conifers: [], footprints: [] };
  if (track.layout !== 'grand') return sites;
  const random = rng(5152769);
  function seat(s, d) {
    const p = track.sample(s);
    return { x: p.x - d*Math.cos(p.yaw), z: p.z + d*Math.sin(p.yaw) };
  }
  function grade(x,z,r=1) {
    const dx=(ground(x+r,z)-ground(x-r,z))/(2*r),dz=(ground(x,z+r)-ground(x,z-r))/(2*r);
    return {dx,dz,slope:Math.hypot(dx,dz)};
  }
  function patch(x,z,pad) {
    const route=datum.near(x,z);
    if(route.s<5120||route.s>5280||route.d<Math.max(14.2,track.width+4.1)+pad)return null;
    const y=ground(x,z);
    if(!Number.isFinite(y))return null;
    return {x,y,z,d:route.d,s:route.s,...grade(x,z,.55)};
  }
  function trunkFree(p,pad) {
    return !stems.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<pad+Math.min(2.1,.13*q.height));
  }
  function coreFree(p,pad) {
    return trunkFree(p,pad)&&!sites.uproots.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<pad+q.radius);
  }
  for (const [i,[s,d,yaw,root,length]] of uproots.entries()) {
    if(low&&i%3===2)continue;
    for(let j=0;j<17;j++){
      const origin=seat(s+(j?mix(-6,5,random()):0),d+(j?mix(-3.5,6.5,random()):0));
      const base=patch(origin.x,origin.z,root*1.43);
      if(!base||base.slope>1.24||!coreFree(base,root*.92))continue;
      const heading=yaw+(j?(random()-.5)*.49:0),ux=Math.sin(heading),uz=Math.cos(heading);
      let ok=true;
      const marks=[];
      for(let k=0;k<=6;k++){
        const p=patch(base.x+ux*length*k/6,base.z+uz*length*k/6,root*.35);
        if(!p||p.slope>1.48||!trunkFree(p,root*.43)){ok=false;break;}
        marks.push([p.x,p.z,root*(k===0?1.05:.30)]);
      }
      if(!ok)continue;
      sites.uproots.push({...base, s, yaw:heading, radius:root, length});
      sites.footprints.push(...marks);
      break;
    }
  }
  for (const [i,[s,d,bearing,type,scale]] of boles.entries()) {
    if(low&&i%3===2)continue;
    const length=[3.051,4.051][type]*scale,diameter=[.278,1.056][type]*scale;
    for(let n=0;n<20;n++){
      const origin=seat(s+(n?mix(-5.9,5.1,random()):0),d+(n?mix(-3.9,5.1,random()):0));
      const center=patch(origin.x,origin.z,diameter);
      if(!center||!coreFree(center,1.12)||sites.boles.some(q=>Math.hypot(q.x-center.x,q.z-center.z)<3.2))continue;
      const yaw=bearing+(n?(random()-.5)*.65:0),ux=Math.cos(yaw),uz=-Math.sin(yaw),marks=[];
      let good=true;
      for(let j=0;j<=6;j++){
        const t=(j/6-.5)*length,point=patch(center.x+t*ux,center.z+t*uz,diameter*.5);
        if(!point||point.slope>1.22||!coreFree(point,diameter*.74)){good=false;break;}
        marks.push(point);
      }
      if(!good)continue;
      const slope=(marks.at(-1).y-marks[0].y)/length;
      const dev=Math.max(...marks.map((q,i)=>Math.abs(q.y-mix(marks[0].y,marks.at(-1).y,i/6))));
      if(Math.abs(slope)>.77||dev>.54+diameter*.21)continue;
      sites.boles.push({...center, y:(marks[0].y+marks.at(-1).y)/2-diameter*.09,
        pitch:Math.atan(slope),yaw,scale,type,length,diameter,habitat:1,color:mix(.79,1.16,random())});
      sites.footprints.push(...marks.map(p=>[p.x,p.z,diameter*.67+.17]));
      break;
    }
  }

  for(const [i,[s,d,along,across]]of lower.entries()){
    const root=seat(s,d);
    for(let j=0;j<(low?13:24);j++){
      const angle=j*2.399963+(random()-.5)*.44;
      const t=Math.sqrt(random()),x=root.x+Math.sin(angle)*t*across;
      const z=root.z+Math.cos(angle)*t*along;
      const kind=j%7===2?'stone':j%7===5?'grass':'fern';
      const scale=kind==='stone'?mix(.48,j===2?2.8:1.23,random()**1.58):
        kind==='grass'?mix(.26,.76,random()):mix(.55,1.28,random()**.86);
      const p=patch(x,z,scale*.70);
      if(!p||p.slope>(kind==='stone'?1.43:.96)||!coreFree(p,.22))continue;
      const layer=floor[kind];
      if(layer.some(q=>Math.hypot(x-q.x,z-q.z)<(kind==='stone'?.70:.37)+scale*.27))continue;
      layer.push({...p,y:p.y-scale*(kind==='stone'?.31:.06),scale,yaw:random()*radius,
        tint:(kind==='stone'?sandstone:leaf)[(j+i)%4],type:(i+j)%3,shade:kind==='fern'?.48:.22,low:true});
    }
    if(i===1||i===4||i===5)continue;
    for(let j=0;j<(low?2:4);j++){
      const p=patch(root.x+mix(-across,across,random()),root.z+mix(-along,along,random()),1.8);
      if(!p||!coreFree(p,1.05)||p.slope>.85||sites.shrubs.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<2.6))continue;
      const height=mix(1.12,2.67,random());
      sites.shrubs.push({...p,y:p.y-.063,height,variant:(i+j)%3===0?0:1,
        yaw:random()*radius,tint:leaf[(i+j)%leaf.length],kind:i%2?'draw':'shade'});
    }
  }
  // Sorted fragments and patchy fern roots lie below each exposed face.
  // The scar shoulders keep discontinuities at different material scales.
  for(const [i,[x,z,ux,uz,length]]of banks.entries()){
    for(let j=0;j<(low?6:12);j++){
      const u=(random()-.5)*length*.92,v=mix(-5.8,-2.65,random());
      const kind=j%3===0?'fern':'stone';
      const scale=kind==='stone'?mix(.38,j<4?2.02:1.07,random()**1.21):
        mix(.49,1.26,random());
      const p=patch(x+ux*u-uz*v,z+uz*u+ux*v,scale*.78);
      if(!p||p.slope>1.34||!coreFree(p,scale*.48))continue;
      const layer=floor[kind];
      if(layer.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<.46+.39*scale))continue;
      layer.push({...p,y:p.y-scale*(kind==='stone'?.29:.064),scale,yaw:random()*radius,
        tint:(kind==='stone'?sandstone:leaf)[(i+j)%4],type:(i+j)%3,shade:.24,low:true});
    }
  }
  for(const [i,[s,d,along,across]]of upper.entries()){
    const root=seat(s,d);
    const n=i<2?(low?2:3):low?2:4;
    for(let j=0,placed=0;j<26&&placed<n;j++){
      // Tall survivors sit on hummocks. Smaller cohorts hang off the two
      // sheltered shoulders rather than fill the open blowdown itself.
      const center=placed===0;
      const p=patch(root.x+mix(-across,across,random()),root.z+mix(-along,along,random()),4.2);
      const height=center&&i>=2?mix(8.3,14.4,random()):mix(i<2?2.6:3.4,i<2?5.2:7.45,random()**1.44);
      if(!p||p.slope>(center?.98:1.21)||!coreFree(p,2.5+height*.17)||
         sites.conifers.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<2.4+.16*(q.height+height)))continue;
      const type=center?(i%3===1?0:2):1;
      sites.conifers.push({...p,height,type,width:height*mix(.56,.79,random()),
        y:Math.min(p.y,ground(p.x+.38,p.z),ground(p.x,p.z-.38))-.065,
        yaw:random()*radius,lateral:track.project(p.x,p.z).lateral,
        color:sprouts[(i+placed)%sprouts.length],community:2,young:!center||i<2});
      placed++;
    }
  }
  return sites;
}

// Local shelves are tessellated to the visible grade. Their uphill and
// lateral skirts are below ground; short faces expose broken subsoil
// between the rooted earth slabs left after the storm.
const banks=[
 [771.5,-437.8,.950,-.312,12.4,1.52,191],
 [785.6,-439.9,.938,-.346,19.8,2.24,263],
 [797.5,-453.5,.890,-.456,16.6,1.93,481],
 [815.2,-468.4,.934,-.357,17.7,2.18,744]
];
const stoneTone=[0x7a7368,0x8b8070,0x7b7266,0x8e8776,0x9c907c,0x776c61];
function buildBankFaces(T,ground,low){
 const positions=[],indices=[],colors=[],uv=[],color=new T.Color(),bankSkirt=new T.Color(0x7b7f72);
 const sections=low?12:20;
 const outline=[[-2.70,-.27],[-1.30,-.03],[-.62,.13],[-.31,.54],
  [-.17,.88],[.34,1.00],[1.05,.71],[1.72,.35],[2.95,-.39]];
 for(const [x,z,ux,uz,length,height,seed]of banks){
  const random=rng(seed);
  const first=positions.length/3;
  for(let i=0;i<=sections;i++){
   const t=i/sections,w=(t-.5)*length;
   const shoulder=Math.sin(Math.PI*t)**.69;
   const fissure=.65+.17*Math.sin(1.44*w+seed)+.13*Math.sin(3.31*w+seed*.32);
   const front=.77*Math.sin(w*.43+seed)+.42*Math.cos(w*1.17);
   for(const [row,[v,u]]of outline.entries()){
    const lateral=v+front+Math.sin(row*.82+w*.79)*.21*shoulder;
    const X=x+ux*w-uz*lateral,Z=z+uz*w+ux*lateral;
    const y=ground(X,Z)+(u<0?u:height*u*fissure*shoulder)-.23*(1-shoulder);
    positions.push(X,y,Z);
    const tone=stoneTone[(row+((7*random())|0))%stoneTone.length];
    const contrast=mix(.78,1.16,random())*(row>6?.63:row<3?.81:1.06);
    color.setHex(tone).lerp(bankSkirt,(1-shoulder)*.74+(row<2||row>6?.20:0))
      .multiplyScalar(contrast);
    colors.push(color.r,color.g,color.b);
    uv.push(.38*w+(seed%43)*.11,.64*y+.136*lateral);
   }
   if(!i)continue;
   for(let row=0;row+1<outline.length;row++){
    const a=first+(i-1)*outline.length+row,b=a+outline.length;
    indices.push(a,a+1,b,b,a+1,b+1);
   }
  }
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geometry.setIndex(indices);
 geometry.computeVertexNormals();
 geometry.computeBoundingSphere();
 return geometry;
}

export function mountSouthWindthrow(T,parent,sites,ground,low) {
  const litter=alderLitter(T);
  const material=new T.MeshStandardMaterial({vertexColors:true,color:0xe6d6bf,roughness:.95,
    side:T.DoubleSide,envMapIntensity:.27,forceSinglePass:true});
  const pieces=[];
 const earthen=new T.MeshStandardMaterial({vertexColors:true,color:0xfff3d9,
  roughness:.98,side:T.DoubleSide,envMapIntensity:.26,forceSinglePass:true});
 const banks=new T.Mesh(buildBankFaces(T,ground,low),earthen);
 banks.name='Alder 5152 / grounded torn soil shelves';
 banks.receiveShadow=true;
 parent.add(banks);
  for(const [i,site]of sites.entries()){
    const mesh=new T.Mesh(alderWindfallGeometry(T,site,ground,low),material);
    mesh.name='Alder 5152 / upturned root plate and broken timber';
    mesh.receiveShadow=true;
    mesh.castShadow=!low&&i<3;
    parent.add(mesh);pieces.push(mesh);
  }
  let gone=false;
  const ready=litter.ready.then(()=>{
    if(gone||!litter.maps.alderLitterColor.value)return;
    material.map=litter.maps.alderLitterColor.value;
  earthen.map=litter.maps.alderLitterColor.value;
  earthen.color.setRGB(1.08,1.15,1.24);
  earthen.needsUpdate=true;
    material.color.setRGB(1.20,1.13,1.01);
    material.needsUpdate=true;
  });
  return {ready,dispose(){
    gone=true;
    for(const mesh of pieces){mesh.removeFromParent();mesh.geometry.dispose();}
    banks.removeFromParent();banks.geometry.dispose();earthen.dispose();
  material.dispose();
  }};
}
