import {alderBridge} from '../grand-crossings.mjs';

// Actual millimetre-to-decimetre pieces at the drainage lip. They sit on the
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
const sizes=[.022,.034,.057,.084];
const formsURL=new URL('./gravel-shapes.bin',import.meta.url);

export function surveyedFragments(buffer){
 if(buffer.byteLength!==16*13*3)throw Error('Incomplete verge survey');
 const raw=new Int8Array(buffer);
 return Array.from({length:16},(_,shape)=>Array.from({length:13},(_,i)=>{
  const k=(shape*13+i)*3;
  return [raw[k]/84,raw[k+1]/84,raw[k+2]/120];
 }));
}
// Coordinates stay local to a 60 m block. Even the ends of the block plus
// the full cross section fit in 48 m, for a 1.47 mm quantisation interval.
const tick=60,extent=48,quantize=32767/extent;

function sequence(seed){
 return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

export async function installShoulderGrit(T,track,shoulder){
 const profile=districts[track.circuitId];
 if(!profile||!shoulder||typeof requestAnimationFrame!=='function')return;
 const growth=track.circuitId==='forest'
  ?import('./swale.mjs').then(m=>m.bankPlants(T,track)).catch(()=>null):null;
 let forms;
 try{
  const response=await fetch(formsURL);
  if(!response.ok)return;
  forms=surveyedFragments(await response.arrayBuffer());
 }catch{return;}
 // Clusters extend past the barrier, onto the shaped fill. Never sample
 // the menu's provisional bank before the terrain seating pass completes.
 await track.shoulderReady;
 const plants=growth?await growth:null;
 if(!track.root.parent)return;
 const root=new T.Group();
 root.name='Shoulder / stone fragments at the swept verge';
 track.root.add(root);
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.92,metalness:0,envMapIntensity:.44,
  map:shoulder.material.map});
 // Centimetre fragments sit well below a static sky-map texel. Their
 // sculpted toes still receive the near contact and shadow passes.
 material.userData.subpixelShadow=true;
 material.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   vec3 chipPosition=(modelMatrix*vec4(position,1.)).xyz;
   #ifdef USE_MAP
    vMapUv=chipPosition.xz*.56;
   #endif
   // Settle into the photographed grit before the sector switches LOD.
   float bury=smoothstep(23.,35.,distance(cameraPosition,chipPosition));
   transformed.y-=${(.15/extent).toFixed(6)}*bury;`);
 };
 material.customProgramCacheKey=()=>'seated-bank-fragments';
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
 let gradeX=0,gradeZ=0;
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
   if(u>=0&&v>=0&&u+v<=1){
    const y0=pos[i+1],ya=pos[j+1]-y0,yb=pos[l+1]-y0,h=y0+u*ya+v*yb;
    if(h>height){
     height=h;gradeX=(ya*bz-yb*az)/det;gradeZ=(yb*ax-ya*bx)/det;
    }
   }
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
   for(let station=s0+.2;station<s1;station+=.58+.75*rand()){
    const drift=rand(),gather=.83+.35*Math.sin(station*.107+hand*1.38)+.28*Math.sin(station*.361-hand);
    if(drift>profile.rate*gather)continue;
    if(track.circuitId==='bayin'&&Math.abs(station-.171*track.length)<22)continue;
    if(track.circuitId==='forest'&&track.layout==='grand'&&Math.abs(station-alderBridge.centre)<alderBridge.halfSpan+6)continue;
    if(track.gutterAt?.(station))continue;
    // Material accumulates in the lee of the rail, then fans into thinner
    // fragments towards the swept edge. Each patch has its own centre.
    const talus=track.circuitId!=='city'&&rand()<.44*gather;
    const line=talus?1.18+1.38*rand():.31+1.37*rand()**.82;
    const chipCount=(talus?5:2)+Math.floor(rand()*5);
    const fan=(rand()-.5)*.89;
    for(let i=0;i<chipCount;i++){
     const spread=rand()-.5;
     const s=Math.max(.05,Math.min(track.length-.05,station+spread*(talus?1.65:.66)));
     const p=track.sample(s);
     const rim=Math.max(.24,line+spread*fan+(rand()-.5)*(talus?.98:.64));
     const lateral=hand*(track.width+rim);
     const x=p.x+Math.cos(p.yaw)*lateral,z=p.z-Math.sin(p.yaw)*lateral;
     const size=talus&&i===0?.093+.055*rand():sizes[Math.floor(rand()**1.52*sizes.length)];
     const r=Math.min(.17,size*profile.size*(.79+rand()*.48)*(.82+.24*rim));
     const y=heightAt(s,hand,x,z);
     if(!Number.isFinite(y)||gradeX*gradeX+gradeZ*gradeZ>.94)continue;
     const tone=palette[Math.floor(rand()*palette.length)],angle=rand()*Math.PI*2;
     const height=r*(.27+.34*rand()),peak=positions.length/3;
     const form=forms[Math.floor(rand()*forms.length)],full=r>.035;
     const c=r*Math.cos(angle),t=r*Math.sin(angle);
     for(let j=0;j<form.length;j++){
      if(!full&&j%2===1)continue;
      const [a,b,h]=form[j],dx=c*a-t*b,dz=t*a+c*b;
      // Keep every toe on the neighbouring tilted shoulder triangle.
      positions.push(Math.round((x-centre.x+dx)*quantize),
       Math.round((y-centre.y+gradeX*dx+gradeZ*dz+height*h-.035*r)*quantize),
       Math.round((z-centre.z+dz)*quantize));
      const shade=Math.max(0,.61+.97*h)*255;
      colors.push(Math.round(tone.r*shade),Math.round(tone.g*shade),Math.round(tone.b*shade));
     }
     for(let k=0;k<6;k++){
      const a=peak+1+k*(full?2:1),b=peak+1+(k+1)%6*(full?2:1);
      indices.push(peak,b,a);
      if(full)indices.push(a,b+1,a+1,a,b,b+1);
     }
    }
   }
  }
  plants?.(root,s0,s1,centre,heightAt);
  if(!indices.length)return;
  geom.setIndex(indices);
  geom.setAttribute('position',new T.Int16BufferAttribute(positions,3,true));
  geom.setAttribute('color',new T.Uint8BufferAttribute(colors,3,true));
  geom.computeVertexNormals();geom.computeBoundingSphere();
  const normal=geom.attributes.normal.array,packed=new Int8Array(normal.length);
  for(let i=0;i<packed.length;i++)packed[i]=Math.round(normal[i]*127);
  geom.setAttribute('normal',new T.BufferAttribute(packed,3,true));
  const chips=new T.Mesh(geom,material);
  chips.scale.setScalar(extent);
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
