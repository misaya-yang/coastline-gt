import {canLoadCoastal,coastalTexture} from '../terrain/coastal-scans.mjs';

const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x));
const tone=[0x7c7c72,0xaaa195,0x8b877c,0x777c72,0x9c9282,0x8e8980,0xa29785,0x747268];
const darkStone=0x6b6a5e;
let mineralScan;

export function stoneBuffer(){return {p:[],c:[],u:[],i:[],cells:[]};}

export function stoneMaterial(T){
 const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.91,side:T.DoubleSide,envMapIntensity:.46});
 if(canLoadCoastal()){
  mineralScan??=Promise.all([coastalTexture(T,'regions/bedrock-albedo.webp',true,true),
   coastalTexture(T,'regions/bedrock-normal.webp',false,true)]).catch(()=>null);
  mineralScan.then(scan=>{if(!scan)return;[mat.map,mat.normalMap]=scan;mat.normalScale.setScalar(.66);mat.needsUpdate=true;});
 }
 return mat;
}

export function sealMasonry(T,group,name,data,material,{shadow=false}={}){
 if(!data.i.length)return null;
 const geometry=new T.BufferGeometry();
 for(const [key,values,size] of [['position',data.p,3],['color',data.c,3],['uv',data.u,2]])
  geometry.setAttribute(key,new T.Float32BufferAttribute(values,size));
 geometry.setIndex(data.i);geometry.computeVertexNormals();geometry.computeBoundingSphere();
 geometry.userData.rubbleCells=data.cells;
 if(data.wallFaces)geometry.userData.wallFaces=new Uint32Array(data.wallFaces);
 const mesh=new T.Mesh(geometry,material);mesh.name=name;mesh.receiveShadow=true;mesh.castShadow=shadow;group.add(mesh);
 return mesh;
}

function randomAt(seed){return()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};}

// Clip in wall station/height space before mapping to the winding road.
function clip(poly,nx,ny,limit){
 const next=[];let a=poly.at(-1),fa=a[0]*nx+a[1]*ny-limit;
 for(const b of poly){
  const fb=b[0]*nx+b[1]*ny-limit;
  if((fa<0)!==(fb<0)){const t=fa/(fa-fb);next.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}
  if(fb<=0)next.push(b);
  a=b;fa=fb;
 }
 return next;
}

function entry(data,point,s,h,c,w,seed){
 const i=data.p.length/3;data.p.push(...point);data.c.push(c.r*w,c.g*w,c.b*w);
 data.u.push(s*.83+seed*7,h*.72+seed*3.1);return i;
}

// Each clipped cell is an uneven six-or-so-sided stone with a relief facet.
// Squat pieces, long bond stones and small packing stones share the same bed.
export function rubbleFace(T,data,{start,end,pitch=.59,height=1,rows=3,seed,point,keep=()=>true,backed=false,heightAt=()=>height}){
 const random=randomAt(seed),count=Math.ceil((end-start)/pitch),spacing=(end-start)/count;
 const columns=Array.from({length:count},(_,i)=>{
  const split=random(),n=Math.max(2,rows+(split<.17?-1:split>.88?1:0));
  const drift=.20*Math.sin(i*.61+seed)+.14*Math.sin(i*.27-seed);
  return Array.from({length:n},(_,j)=>[start+(i+.50+drift+(.5-random())*.79)*spacing,
   (j+.50+(.5-random())*.66)/n]);
 });
 const c=new T.Color(),patina=new T.Color(0x5c6551),grout=new T.Color(backed?0x514f44:0x716c61);
 const scale=(height*(backed?1.86:1.72))**2;
 const range=(poly,axis)=>Math.max(...poly.map(p=>p[axis]))-Math.min(...poly.map(p=>p[axis]));
 function emitStone(poly,y,f,v,chip){
  const mid=poly.reduce(([s,h],[u,w])=>[s+u/poly.length,h+w/poly.length],[0,0]);
  const actualHeight=heightAt(mid[0]),width=range(poly,0),tall=range(poly,1)*actualHeight;
  const gap=backed?.008+.013*f:.006+.008*f;
  const sScale=clamp(1-gap*2/width,.69,.976),hScale=clamp(1-gap*2/tall,.68,.971);
  const relief=.017+.047*chip,lip=.001+.012*v;
  const wetStreak=.5+.5*Math.sin(mid[0]*.057+seed*.5+1.2*Math.sin(mid[0]*.092));
  const damp=wetStreak*.31+(1-y)*.21;
  c.setHex(tone[Math.floor(f*tone.length)]).lerp(patina,damp*(.48+.61*v)).multiplyScalar(.84+.23*v);
  const first=data.p.length/3;
  const beveled=tall>.23&&width>.27&&chip>(backed?.87:.60);
  for(let layer=0;layer<(beveled?2:1);layer++){
   for(const [u,w] of poly){
    const f0=layer?.80+.09*v:1;
    const s=mid[0]+(u-mid[0])*sScale*f0,h=mid[1]+(w-mid[1])*hScale*f0;
    const nick=.007*Math.sin(s*23.7+h*12.6+f),rise=layer?relief*.75+.13*(h-mid[1]):lip;
    const edgeWeight=layer?.94+.11*Math.sin(h*6.28+v):.63+.18*Math.cos(h*8.1+f*3.7);
    entry(data,point(s,h,rise+nick),s,h,c,edgeWeight,f);
   }
  }
  const peak=entry(data,point(mid[0]+(v-.5)*width*.23,mid[1]+(f-.5)*tall*.15/actualHeight,relief),
   mid[0],mid[1],c,1.01+.05*v,f);
  const face=beveled?first+poly.length:first;
  for(let j=0;j<poly.length;j++){
   const k=(j+1)%poly.length;
   data.i.push(face+j,face+k,peak);
   if(beveled)data.i.push(first+j,first+k,face+j,first+k,face+k,face+j);
  }
  data.cells.push({first,vertices:peak-first+1,width:width*sScale,height:tall*hScale});
 }
 for(let i=0;i<count;i++)for(const [x,y] of columns[i]){
  const f=random(),v=random(),chip=random(),reach=spacing*2.33;
  if(!keep(x))continue;
  const l=Math.max(start,x-reach),r=Math.min(end,x+reach);
  let poly=[[l,0],[r,0],[r,1],[l,1]];
  for(let k=Math.max(0,i-3);k<Math.min(count,i+4);k++)for(const [a,b] of columns[k]){
   if(!poly.length||a===x&&b===y)continue;
   poly=clip(poly,a-x,(b-y)*scale,((a*a-x*x)+(b*b-y*y)*scale)/2);
  }
  if(poly.length<3)continue;
  // Knock the most exposed corner off selected stones; the recess continues into the adjacent joint.
  if(chip>.58&&poly.length>3){
   const k=Math.floor(v*poly.length),p=poly[k],a=poly[(k+poly.length-1)%poly.length],b=poly[(k+1)%poly.length],cut=.11+.16*chip;
   poly.splice(k,1,[p[0]+cut*(a[0]-p[0]),p[1]+cut*(a[1]-p[1])],[p[0]+cut*(b[0]-p[0]),p[1]+cut*(b[1]-p[1])]);
  }
  const heightM=heightAt(x),span=range(poly,1),tall=span*heightM;
  if(tall>.61||v<.18&&tall>.24){
   const bottom=Math.min(...poly.map(p=>p[1])),slope=(chip-.5)*.13;
   const seam=bottom+span*(tall>.61?.49:.20)+slope*x;
   const a=clip(poly,slope,1,seam),b=clip(poly,-slope,-1,-seam);
   if([a,b].every(half=>half.length>=3&&range(half,1)*heightM>.073)){
    emitStone(a,y,f,v,chip);emitStone(b,y,(f+.29)%1,1-v,1-chip);continue;
   }
  }
  emitStone(poly,y,f,v,chip);
 }

 // A recessed continuous fill between the polygons. Use soil-coloured chinking
 // on terrace walls and pale lime on road parapets. Interrupt the strip at gates.
 const bedStep=backed?1.28:.98,n=Math.ceil((end-start)/bedStep);
 for(let i=0;i<n;i++){
  const a=start+(end-start)*i/n,b=start+(end-start)*(i+1)/n;
  if(!keep((a+b)/2))continue;
  const j=data.p.length/3,depth=backed?-.041:-.015;
  // The chinking strip already follows the live field gates. Road parapets
  // have a separate continuous barrier model and must not be counted twice.
  if(backed)(data.wallFaces??=[]).push(j,j+1,j+2,j+3);
  for(const [s,h] of [[a,0],[b,0],[a,1],[b,1]])entry(data,point(s,h,depth),s,h,grout,.68,.33);
  data.i.push(j,j+1,j+2,j+1,j+3,j+2);
 }
 if(backed){
  for(let a=start;a<end;){
   const f=random(),b=Math.min(end,a+.51+.68*f),m=(a+b)/2;
   if(keep(m)){
    const n=data.p.length/3;
    c.setHex(tone[Math.floor(f*tone.length)]).multiplyScalar(.84+.17*random());
    for(const [s,h,d] of [[a+.018,.989,.031],[b-.012,.986,.028],[a+.08,.925,-.38],[b-.054,.945,-.44],[m,1.014,-.13]])
     entry(data,point(s,h,d),s,h,c,.88,f);
    data.i.push(n,n+1,n+4,n+1,n+3,n+4,n+3,n+2,n+4,n+2,n,n+4);
   }
   a=b;
  }
 }
}

function chipCoping(T,data,edge,start,end,seed){
 const random=randomAt(seed),c=new T.Color();
 for(let a=start;a<end;){
  const b=Math.min(end,a+.39+random()*.87),gap=.004+random()*.008;
  const lift=.016+.036*random(),f=random(),ledge=.013+random()*.016;
  const j=data.p.length/3;
  c.setHex(0xa4a194).multiplyScalar(.77+.19*random());
  const tip=Math.min((b-a)*.26,.029+random()*.12);
  const rim=[[a+gap,-1,0],[a+tip,-1,ledge],[b-tip*.46,-1,ledge],[b-gap,-1,0],
   [b-gap,1,0],[b-tip,1,ledge],[a+tip*.48,1,ledge],[a+gap,1,0]];
  for(const [s,side,height] of rim)entry(data,edge(s,side,height),s,side*.5+.5,c,.82,f);
  const mid=(a+b)*.5,peak=entry(data,edge(mid,0,lift+.016),mid,.5,c,1,f);
  for(let k=0;k<8;k++)data.i.push(j+k,j+(k+1)%8,peak);
  a=b;
 }
}

export function buildLigurianParapets(T,group,sample,parapets){
 const face=stoneBuffer(),cap=stoneBuffer(),foot=stoneBuffer(),material=stoneMaterial(T);
 const fill=new T.MeshStandardMaterial({vertexColors:true,roughness:.97,side:T.DoubleSide});
 const c=new T.Color(darkStone);
 for(const [i,[start,end,d,low,high,width]] of parapets.entries()){
  const envelope=(s)=>.77+.23*clamp(Math.min(s-start,end-s)/4.4);
  const span=width*.5+.041;
  const local=(s,lat,h)=>{const p=sample(s);return [p.x+Math.cos(p.yaw)*(d+lat),p.y+h,p.z-Math.sin(p.yaw)*(d+lat)];};
  const body=(s,h)=>low+envelope(s)*(high-low-.079)*h;
  const flat=(s,side,lift)=>local(s,side*(span+.014)+.012*Math.sin(s*.61),body(s,1)+lift);
  for(const side of [-1,1])rubbleFace(T,face,{start,end,pitch:.53,height:high-low,rows:4,seed:371141+i*238+side,
   heightAt:s=>envelope(s)*(high-low-.079),
   point:(s,h,relief)=>local(s,side*(span+(relief-.030)*.68),body(s,h))});
  chipCoping(T,cap,flat,start,end,37102+i*9961);
  const steps=Math.ceil((end-start)/1.75);
  for(let n=0;n<=steps;n++){
   const s=start+(end-start)*n/steps,k=foot.p.length/3;
   for(const [lat,y] of [[-span+.019,low],[span-.019,low],[-span+.019,body(s,1)-.039],[span-.019,body(s,1)-.039]])
    entry(foot,local(s,lat,y),s,0,c,.91,.25);
   if(n){const j=k-4;for(const [a,b] of [[0,2],[1,3],[2,3],[0,1]])foot.i.push(j+a,k+a,j+b,j+b,k+a,k+b);}
   if(n===0||n===steps)foot.i.push(k,k+1,k+2,k+1,k+3,k+2);
  }
 }
 sealMasonry(T,group,'Clifftop parapet / dry-stacked Ligurian limestone joints',face,material,{shadow:true});
 sealMasonry(T,group,'Rounded rain-stained coping stones',cap,material,{shadow:true});
 sealMasonry(T,group,'Recessed lime mortar behind cut stonework',foot,fill);
}
