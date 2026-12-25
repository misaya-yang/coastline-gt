// Actual millimetre-to-centimetre pieces at the drainage lip. They sit on the
// existing shoulder triangles and never make their own collidable surface.
const districts={
 ginestre:{rate:.68,palette:[0x747169,0x69685f,0x8b8574,0xa4977c,0x6e736a],size:.84},
 desert:{rate:.62,palette:[0x7e6957,0xa2836a,0x897662,0xa98e73,0x9b7b69],size:.87},
 alpine:{rate:.70,palette:[0x67696b,0x939694,0x8b8b81,0x9b9b8f,0x666156],size:1.12},
 city:{rate:.18,palette:[0x596064,0x7a7d75,0x837e70,0x696b61,0x66665f],size:.67},
 forest:{rate:.43,palette:[0x675e4d,0x747465,0x8f8a76,0x8a7962,0x555649],size:.88},
 akina:{rate:.37,palette:[0x56534b,0x6c6a59,0x87836d,0x767274,0x514f49],size:.75},
 bayin:{rate:.25,palette:[0x786857,0xa49478,0x8c8061,0x9f8f82,0xb2a387],size:.79}
};
const sizes=[.017,.029,.047,.081];
const tick=60;

function sequence(seed){
 return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

export function installShoulderGrit(T,track,shoulder){
 const profile=districts[track.circuitId];
 if(!profile||!shoulder||typeof requestAnimationFrame!=='function')return;
 const root=new T.Group();
 root.name='Shoulder / stone fragments at the swept verge';
 track.root.add(root);
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.92,metalness:0,envMapIntensity:.44});
 const palette=profile.palette.map(color=>new T.Color(color));
 const rand=sequence(78261+track.circuitId.charCodeAt(0)*71);
 // The full shoulder and the visible sectors share exact indexed triangles.
 // Project into the four neighbouring station rows without walking an entire
 // tile via Raycaster for each grain.
 const surface=shoulder.geometry;
 const pos=surface.attributes.position.array,index=surface.index.array;
 const sectors=track.root.children.filter(o=>o.userData.vergeSector);
 const rows=sectors.at(-1)?.userData.vergeSector.end;
 if(!rows)return;
 const bands=surface.attributes.position.count/(2*(rows+1));
 const stride=(bands-1)*6;
 function heightAt(s,hand,x,z){
  const guess=Math.floor(s*rows/track.length);
  const aRow=Math.max(0,guess-2),bRow=Math.min(rows-1,guess+2);
  const sideOffset=hand<0?0:rows*stride;
  const first=sideOffset+aRow*stride,last=sideOffset+(bRow+1)*stride;
  let height=-Infinity;
  for(let k=first;k<last;k+=3){
   const i=index[k]*3,j=index[k+1]*3,l=index[k+2]*3;
   const x0=pos[i],z0=pos[i+2],x1=pos[j],z1=pos[j+2],x2=pos[l],z2=pos[l+2];
   if(x<Math.min(x0,x1,x2)||x>Math.max(x0,x1,x2)||z<Math.min(z0,z1,z2)||z>Math.max(z0,z1,z2))continue;
   const ax=x1-x0,az=z1-z0,bx=x2-x0,bz=z2-z0,rx=x-x0,rz=z-z0;
   const det=ax*bz-bx*az;
   if(Math.abs(det)<1e-8)continue;
   const u=(rx*bz-bx*rz)/det,v=(ax*rz-rx*az)/det;
   if(u>=0&&v>=0&&u+v<=1)height=Math.max(height,pos[i+1]+u*(pos[j+1]-pos[i+1])+v*(pos[l+1]-pos[i+1]));
  }
  return height;
 }
 const radius=38;
 let chainage=0;
 function buildTile(s0){
  const geom=new T.BufferGeometry(),positions=[],colors=[],indices=[];
  const s1=Math.min(s0+tick,track.length);
  const centre=track.sample((s0+s1)*.5);
  for(const hand of [-1,1]){
   for(let station=s0+.2;station<s1;station+=.48+.67*rand()){
    const drift=rand(),gather=.70+.28*Math.sin(station*.096+hand*3.13)+.18*Math.sin(station*.361-hand);
    if(drift>profile.rate*gather)continue;
    if(track.circuitId==='bayin'&&Math.abs(station-.171*track.length)<22)continue;
    if(track.gutterAt?.(station))continue;
    const chipCount=2+Math.floor(rand()*5);
    for(let i=0;i<chipCount;i++){
     const s=Math.min(track.length-.05,station+(rand()-.5)*.29);
     const p=track.sample(s);
     const rim=.197+.73*rand()**1.64+.155*Math.sin(s*.27+hand);
     const lateral=hand*(track.width+Math.max(.16,rim));
     const x=p.x+Math.cos(p.yaw)*lateral,z=p.z-Math.sin(p.yaw)*lateral;
     const r=sizes[Math.floor(rand()**2.1*sizes.length)]*profile.size* (.78+rand()*.52);
     const y=heightAt(s,hand,x,z);
     if(!Number.isFinite(y))continue;
     const tone=palette[Math.floor(rand()*palette.length)],angle=rand()*Math.PI*2;
     const height=r*(.25+.30*rand()),stretch=.63+.65*rand(),peak=positions.length/3;
     positions.push(x-centre.x+r*(rand()-.5)*.6,y-centre.y+height,z-centre.z+r*(rand()-.5)*.6);
     colors.push(tone.r,tone.g,tone.b);
     for(let k=0;k<5;k++){
      const t=angle+k*(2*Math.PI/5),extent=r*(.71+.36*rand()),shade=.58+.29*rand();
      positions.push(x-centre.x+Math.cos(t)*extent*stretch,y-centre.y-height*.19,z-centre.z+Math.sin(t)*extent);
      colors.push(tone.r*shade,tone.g*shade,tone.b*shade);
     }
     for(let k=0;k<5;k++)indices.push(peak,peak+1+(k+1)%5,peak+1+k);
    }
   }
  }
  if(!indices.length)return;
  geom.setIndex(indices);
  geom.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geom.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geom.computeVertexNormals();geom.computeBoundingSphere();
  const chips=new T.Mesh(geom,material);
  chips.receiveShadow=true;
  const lod=new T.LOD();
  lod.position.set(centre.x,centre.y,centre.z);
  lod.addLevel(chips,0);lod.addLevel(new T.Group(),tick*.5+radius,.08);
  root.add(lod);
 }
 // Populate geographically bounded blocks between frames. The menu and
 // steering don't wait for tiny non-colliding fragments behind the guardrail.
 function schedule(){
  if(!track.root.parent)return;
  const start=performance.now();
  do{
   buildTile(chainage);
   chainage+=tick;
  }while(chainage<track.length&&performance.now()-start<2.0);
  if(chainage<track.length)queuePatch();
 }
 function queuePatch(){
  if(typeof requestIdleCallback==='function')requestIdleCallback(schedule,{timeout:120});
  else requestAnimationFrame(schedule);
 }
 queuePatch();
}
