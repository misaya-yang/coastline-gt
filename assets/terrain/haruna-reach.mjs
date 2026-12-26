// Forest park buildings and turnout surfaces. Ground geometry comes from the
// existing relief, graded only within the original trailhead clearings.
import {harunaReachSites,reachPoint,reachLocal} from './haruna-reach-plan.mjs';

const tone=(x,z)=>.5+.5*Math.sin(.67*x+.53*z+.78*Math.sin(.24*x-.38*z));
const rise=(lo,hi,t)=>lo+(hi-lo)*t;
function batchKit(T,site){
 const groups=new Map(),color=new T.Color();
 function write(kind,verts,face,shades,triangles){
  if(!groups.has(kind))groups.set(kind,{p:[],c:[],ix:[],uv:[]});
  const b=groups.get(kind),offset=b.p.length/3;
  color.setHex(face);
  for(const [i,[u,y,v]] of verts.entries()){
   const [x,z]=reachPoint(site,u,v),k=shades[i]??1;
   b.p.push(x,y,z);b.c.push(color.r*k,color.g*k,color.b*k);
   b.uv.push(.31*u+.21*v,.34*v+.31*y);
  }
  for(const i of triangles)b.ix.push(i+offset);
 }
 const tri=(kind,a,b,c,color,shades=[])=>write(kind,[a,b,c],color,shades,[0,1,2]);
 const quad=(kind,a,b,c,d,color,shades=[])=>write(kind,[a,b,c,d],color,shades,[0,1,2,0,2,3]);
 function cuboid(kind,u,y,v,w,h,l,c){
  const a=u-w*.5,b=u+w*.5,f=v-l*.5,q=v+l*.5,z=y+h;
  quad(kind,[a,y,f],[b,y,f],[b,z,f],[a,z,f],c,[.75,.71,.99,1.04]);
  quad(kind,[b,y,f],[b,y,q],[b,z,q],[b,z,f],c,[.71,.74,.93,.94]);
  quad(kind,[b,y,q],[a,y,q],[a,z,q],[b,z,q],c,[.81,.80,1.02,.98]);
  quad(kind,[a,y,q],[a,y,f],[a,z,f],[a,z,q],c,[.75,.78,.97,1.0]);
  quad(kind,[a,z,f],[b,z,f],[b,z,q],[a,z,q],c,[1.1,1.02,1.06,1.1]);
 }
 function geometry(){return [...groups].map(([kind,b])=>{
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(b.p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(b.c,3));g.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));
  g.setIndex(b.ix);g.computeVertexNormals();g.computeBoundingSphere();return {kind,g};
 });}
 return {tri,quad,cuboid,geometry};
}

// A rectangular grid resampled from the terrain still bridges its creases.
// Clip the footprint to the actual triangle edges instead. Every rendered
// gravel facet then belongs to exactly one terrain facet, even on low.
function siteFacets(parent,site){
 const triangles=[];
 const r=site.halfRun+26;
 parent.traverse(o=>{
  const g=o.geometry;
  if(!g?.attributes.survey95||!g.index||!g.boundingBox)return;
  const {min,max}=g.boundingBox;
  if(max.x<site.x-r||min.x>site.x+r||max.z<site.z-r||min.z>site.z+r)return;
  const pos=g.attributes.position,ix=g.index.array;
  for(let i=0;i<ix.length;i+=3){
   const v=ix[i];
   if(Math.abs(pos.getX(v)-site.x)>r+14||Math.abs(pos.getZ(v)-site.z)>r+14)continue;
   triangles.push([v,ix[i+1],ix[i+2]].map(k=>reachLocal(site,pos.getX(k),pos.getZ(k))));
  }
 });
 return triangles;
}

function clipEdge(poly,from,to){
 const side=([u,v])=>(to[0]-from[0])*(v-from[1])-(to[1]-from[1])*(u-from[0]);
 const result=[];
 let a=poly.at(-1);
 for(const b of poly){
  const x=side(a),y=side(b);
  if((x<0)!==(y<0)){
   const t=x/(x-y);
   result.push([rise(a[0],b[0],t),rise(a[1],b[1],t)]);
  }
  if(y>=0)result.push(b);
  a=b;
 }
 return result;
}

function yard(kit,site,surface,low,facets){
 const sample=(u,v,h=0)=>{
  const [x,z]=reachPoint(site,u,v);
  return [u,surface(x,z)+h,v];
 };
 function overlay(kind,outline,color,lift){
  const us=outline.map(p=>p[0]),vs=outline.map(p=>p[1]);
  const a=Math.min(...us),b=Math.max(...us),first=Math.min(...vs),last=Math.max(...vs);
  const m=(u,v)=>.80+.20*tone(u+site.station,v)+.07*Math.sin(v*.31+u*.4);
  for(const tri of facets.length?facets:[outline]){
    if(tri.every(([u])=>u<a)||tri.every(([u])=>u>b)||
       tri.every(([,v])=>v<first)||tri.every(([,v])=>v>last))continue;
    let poly=tri;
    for(let i=0;i<outline.length&&poly.length;i++)
     poly=clipEdge(poly,outline.at(i-1),outline[i]);
    for(let j=1;j<poly.length-1;j++){
     const set=[poly[0],poly[j],poly[j+1]];
     kit.tri(kind,...set.map(([u,v])=>sample(u,v,lift)),color,set.map(([u,v])=>m(u,v)));
    }
  }
 }
 function strip(kind,first,last,a,b,color,lift){
  overlay(kind,[[a,first],[b,first],[b,last],[a,last]],color,lift);
 }
 const {id}=site,main=id==='gate',trail=id==='trail';
 const grit=main?0x63605a:trail?0x736c61:0x615f54;
 strip('gravel',-site.halfRun+.85,site.halfRun-1.65,-site.halfWidth+.98,site.halfWidth-.62,grit,.032);
 if(main){
  strip('gravel',-31.3,28.7,-8.33,7.4,0x484a49,.050);
  strip('gravel',-3.85,6.7,-17.20,-11.7,0x63605b,.046);
  // Painted stalls are limited to the authority's hardstand. Stone kerbing
  // and a different gravel pitch indicate the later pedestrian service band.
  for(let i=0;i<10;i++){
   const v=-31.3+i*3.16;
   strip('mark',v,v+.10,1.4,7.0,0xc8c6b4,.059);
  }
  strip('mark',-31.3,-2.76,1.36,1.48,0xbabbb0,.059);
  strip('gravel',-35,38,8.4,10.45,0x96928a,.063);
 }else if(trail){
  strip('gravel',-23.8,16.7,-5.3,6.65,0x535452,.050);
  for(let i=0;i<7;i++){
   const v=-22.8+i*3.54;
   strip('mark',v,v+.10,.55,6.1,0xc0c0ac,.058);
  }
 }
 const end=site.halfRun-1.5;
 // A gravel footpath leaves the visitor area and bends out of sight uphill.
 if(main||trail)for(let i=0;i<(low?5:10);i++){
  const n=low?5:10,t0=i/n,t1=(i+1)/n;
  const pt=(t,isFar)=>{
   const u=7.3+10.6*t+3.4*t*t,v=end+(12+3*Math.sin(3.14*t))*t;
   return [u+(isFar?1.05:-1.05),v];
  };
  overlay('gravel',[pt(t0,false),pt(t0,true),pt(t1,true),pt(t1,false)],0x827663,.044);
 }
 return sample;
}

function lodge(kit,sample,u,v,{w,l,h,open=false,red=false,low=false}){
 // Rest the wooden frame on a continuous plinth above the highest
 // corner. On the descending approach the uphill wall used to be buried.
 const supports=[-1,0,1].flatMap(x=>[-1,0,1].map(z=>sample(u+x*w*.50,v+z*l*.50)[1]));
 const base=Math.max(...supports)+.055;
 const ground=Math.min(...supports);
 const roof=red?0x4c5354:0x485854,face=red?0x9d825d:0x8f7857,sill=0xbfb298;
 const B=(kind,x,y,z,a,b,c,tint)=>kit.cuboid(kind,u+x,base+y,v+z,a,b,c,tint);
 B('masonry',0,ground-base-.14,0,w+.48,base-ground+.32,l+.55,0x929487);
 const wd=w*.5,ld=l*.5,ridge=h+w*.235,front=-ld;
 if(!open){
  // Closed side walls. At the front use deep lintels, window recesses and an
  // actual recessed entry rather than a painted facade on one plane.
  B('timber',-wd+.085,.14,0,.20,h-.04,l,face);
  B('timber',wd-.085,.14,0,.20,h-.04,l,face);
  B('timber',0,.14,ld-.1,w-.16,h-.04,.21,face);
  const f=front+.17;
  B('timber',0,.16,f,w-.12,.69,.25,face);
  B('timber',0,2.28,f,w-.10,h-2.11,.24,face);
  for(const x of [-wd+.15,-w*.25,w*.11,w*.34,wd-.14])B('timber',x,.78,f,.29,1.49,.25,face);
  for(const [x,n] of [[-w*.355,w*.18],[-w*.068,w*.30],[w*.225,w*.19],[w*.412,w*.119]]){
   B('glass',x,.87,f+.017,n,1.33,.044,0x40565a);
   B('trim',x,.83,f-.15,n+.085,.088,.07,sill);
   B('trim',x,2.19,f-.15,n+.085,.062,.07,sill);
   for(const q of [x-n*.5,x+n*.5])B('trim',q,.885,f-.145,.062,1.29,.072,sill);
   if(!low)B('trim',x,1.49,f-.144,n,.036,.068,0x95897a);
  }
  B('trim',w*.226,.14,front+.03,w*.18,.31,.057,0xa09685);
  B('masonry',w*.226,ground-base-.02,front-.43,w*.21,base-ground+.15,.82,0xaaa999);
  if(!low)for(let i=0;i<Math.floor(l/.49);i++){
   const z=-ld+(i+.5)*.49;
   for(const side of [-1,1])B('trim',wd*side,.24,z,.025,h-.28,.052,0x564a39);
  }
 }
 const stretched=ld+(open?.83:1.28),reach=wd+.72;
 const core=(x,y,z)=>[u+x,base+y,v+z];
 for(const side of [-1,1]){
  const x=reach*side;
  const shadow=side>0?.83:.97;
  kit.quad('roof',core(0,ridge,-stretched),core(x,h-.10,-stretched),
   core(x,h-.10,ld+.58),core(0,ridge,ld+.58),roof,[1.20,shadow,shadow*.90,1.16]);
  kit.quad('trim',core(x,h-.19,-stretched),core(x,h-.19,ld+.58),
   core(x,h-.086,ld+.58),core(x,h-.086,-stretched),0x6a6558);
  // Exposed gable fascia, soffit and the ends of the purlins give the
  // thin metal cover a real timber roof section at all three buildings.
  kit.quad('timber',core(0,ridge,-stretched),core(x,h-.10,-stretched),
   core(x,h-.28,-stretched),core(0,ridge-.19,-stretched),0x5e4635,[1.05,.78,.59,.85]);
  kit.quad('timber',core(0,ridge-.19,-stretched),core(x,h-.28,-stretched),
   core(x,h-.28,ld+.58),core(0,ridge-.19,ld+.58),0x51382d,[.84,.73,.62,.59]);
  if(!low)for(let k=1;k<=4;k++){
   const t=k/4.36;
   B('timber',x*t,rise(ridge-.335,h-.38,t),front-.59,.14,.16,1.53,0x49392e);
  }
  if(!low)for(let i=1;i<=11;i++){
   const z=rise(-stretched,ld+.58,i/12);
   kit.quad('roof',core(0,ridge+.017,z),core(x,h-.084,z),core(x,h-.084,z+.025),core(0,ridge+.017,z+.025),0x59625c,[1.03,.89,.91,1.1]);
  }
 }
 kit.tri('trim',core(-wd,h,front),core(wd,h,front),core(0,ridge-.033,front),red?0xbdb9a3:face,[.88,.88,1.08]);
 kit.tri('timber',core(wd,h,ld),core(-wd,h,ld),core(0,ridge-.033,ld),face,[.85,.87,1.0]);
 B('trim',0,ridge-.023,-.36,.23,.15,l+1.91,0x57615b);
 B('timber',0,h-.21,front-.70,w+.38,.22,.26,0x584234);
 B('timber',0,h-.04,front-.07,.21,ridge-h-.031,.18,0x583f30);
 for(const sign of [-1,1]){
  const roofX=wd*sign;
  kit.quad('timber',core(0,ridge-.23,front-.13),core(roofX,h-.12,front-.13),
   core(roofX,h+.008,front-.13),core(0,ridge-.05,front-.13),0x654639);
  if(!open){
   // Lapped boards and a recessed shuttered bay on the long elevation.
   const x=sign*(wd+.05);
   B('timber',x,h-.24,0,.18,.23,l+.22,0x554130);
   B('trim',x,.45,0,.08,.10,l,0x584334);
   for(const z of [-.41*l,0,.41*l])B('timber',x,.19,z,.17,h-.26,.17,0x584031);
   for(const z of [-.20*l,.20*l]){
    B('trim',x,.79,z,.17,1.36,l*.32,0x4a3529);
    B('glass',x+.09*sign,.88,z,.029,1.15,l*.29,0x28383f);
    B('timber',x+.125*sign,.87,z,.043,1.18,.074,0xac9071);
    if(!low)B('timber',x+.13*sign,1.69,z,.06,.066,l*.285,0xae946e);
   }
  }
 }
 if(!low&&!open){
  const barWidth=.088;
  for(let j=-4;j<=4;j++){
   const x=j*w/11,top=ridge-Math.abs(j)*.19*w/5;
   B('timber',x,h+.022,front-.055,barWidth,Math.max(.04,top-h-.11),.07,0x714f39);
  }
 }
 for(const x of [-wd+.38,wd-.38]){
  B('timber',x,.12,front-.71,.23,h,.22,0x795c42);
  if(!low)kit.quad('trim',core(x,h-.48,front-.72),core(x,h-.81,front-.72),core(x,h-.12,front+.14),core(x,h-.12,front-.18),0x655644);
  if(open)B('timber',x,.12,ld-.4,.24,h,.23,0x604e3b);
 }
 if(open){
  B('timber',0,.24,.55,w-1,.26,.36,0x9c8154);
  for(const x of [-w*.30,w*.30]) B('timber',x,.13,.55,.20,.49,.21,0x6b583d);
 }else{
  B('trim',0,h-.36,front-.20,w*.61,.13,.24,0xbca789);
  B('trim',0,h-.50,front-.29,w*.61,.15,.07,0x595449);
 }
 return {u,v,base,w,l,h};
}

function railing(kit,sample,u,from,to,color,low){
 const n=Math.ceil((to-from)/2.12);
 for(let i=0;i<=n;i++){
  const v=rise(from,to,i/n),p=sample(u,v);
  kit.cuboid('timber',u,p[1]-.08,v,.15,.98,.18,color);
  if(i){
   const v0=rise(from,to,(i-1)/n),a=sample(u,v0);
   for(const h of low?[.74]:[.36,.77]){
    kit.quad('timber',[u-.05,a[1]+h-.056,v0],[u-.05,p[1]+h-.056,v],
     [u-.05,p[1]+h+.056,v],[u-.05,a[1]+h+.056,v0],color,[.74,.78,.91,.98]);
   }
  }
 }
}

function vehicle(kit,sample,u,v,color,van,low){
 const y=sample(u,v)[1],w=van?1.78:1.60,l=van?4.05:3.72;
 const p=(x,h,z)=>[u+x*w,y+h,v+z*l];
 const profiles=van?[
  [-.50,.433,.17,.75],[-.42,.495,.15,.88],[-.26,.5,.14,.96],[.28,.498,.14,.96],[.46,.48,.17,.90],[.5,.432,.21,.81]
 ]:[[-.50,.430,.18,.61],[-.41,.489,.15,.69],[-.20,.50,.13,.81],[.24,.50,.13,.81],[.44,.47,.17,.77],[.50,.405,.20,.65]];
 const shell=profiles.map(([z,a,s,h])=>[p(-a*.83,s,z),p(-a,.38,z),p(-a*.955,h*.77,z),p(-a*.78,h,z),
  p(a*.78,h,z),p(a*.955,h*.77,z),p(a,.38,z),p(a*.83,s,z)]);
 for(let i=1;i<shell.length;i++)for(let j=1;j<shell[0].length;j++){
  const a=shell[i-1],b=shell[i];
  kit.quad('car',a[j-1],b[j-1],b[j],a[j],color,j===4?[.99,1.07,1.05,.99]:[.76,.83,.94,.94]);
 }
 for(const i of [0,shell.length-1]){
  const r=shell[i];kit.quad('car',r[0],r[7],r[4],r[3],color,[.68,.68,.94,.94]);
 }
 const glassTop=van?1.66:1.32,base=van?.94:.79;
 const a=van?-.416:-.31,b=van?-.20:-.145,c=van?.38:.218,d=van?.46:.412;
 for(const side of [-1,1]){
  const q=(x,h,z)=>p(x*side,h,z);
  kit.quad('glass',q(.405,base,a),q(.405,base,d),q(.327,glassTop-.07,c),q(.329,glassTop-.07,b),0x35494d);
  for(const f of [.34,.70]){
   const lowZ=rise(a,d,f),highZ=rise(b,c,f);
   kit.quad('trim',q(.409,base,lowZ-.008),q(.409,base,lowZ+.008),
    q(.332,glassTop-.067,highZ+.007),q(.332,glassTop-.067,highZ-.007),0x4b5354);
  }
 }
 kit.quad('glass',p(-.406,base,a),p(.406,base,a),p(.327,glassTop-.069,b),p(-.327,glassTop-.069,b),0x43555a);
 kit.quad('glass',p(-.406,base,d),p(.406,base,d),p(.327,glassTop-.069,c),p(-.327,glassTop-.069,c),0x39484c);
 kit.quad('car',p(-.327,glassTop,b),p(.327,glassTop,b),p(.327,glassTop,c),p(-.327,glassTop,c),color,[.99,1.04,1.08,1.04]);
 for(const side of [-1,1])for(const axle of [-.294,.302]){
  const n=low?7:12;
  const wheel=(i,r,x)=>p(side*x,.27+r*Math.sin(2*Math.PI*i/n),axle+r*Math.cos(2*Math.PI*i/n)/l);
  for(let i=0;i<n;i++){
   kit.quad('glass',wheel(i,.272,.448),wheel(i+1,.272,.448),wheel(i+1,.272,.497),wheel(i,.272,.497),0x23292a);
   kit.quad('glass',wheel(i,.272,.497),wheel(i+1,.272,.497),wheel(i+1,.161,.502),wheel(i,.161,.502),0x313735);
   kit.tri('trim',wheel(i,.161,.502),wheel(i+1,.161,.502),p(side*.502,.27,axle),0x9b9e94,[.72,.83,.85]);
  }
 }
 for(const x of [-w*.35,w*.35]){
  kit.cuboid('trim',u+x,y+.39,v-l*.51,.32,.11,.035,0xcbc6aa);
  kit.cuboid('lamp',u+x,y+.43,v+l*.507,.28,.115,.032,0x9c3b2b);
 }
 kit.cuboid('trim',u,y+.32,v+l*.505,.27,.105,.034,0xd1c3a6);
}

function siteGeometry(T,site,ground,low,facets){
 const kit=batchKit(T,site),sample=yard(kit,site,ground,low,facets);
 let label=null;
 if(site.id==='gate'){
  label=lodge(kit,sample,6.8,20.1,{w:10.9,l:8.0,h:3.12,red:true,low});
  lodge(kit,sample,8.8,34.0,{w:7.2,l:5.2,h:2.45,open:true,low});
  lodge(kit,sample,8.7,-22.9,{w:5.5,l:6.1,h:2.56,low});
  railing(kit,sample,-10.4,-40,-8.2,0x746851,low);
  railing(kit,sample,-10.4,10.0,31.0,0x746851,low);
  vehicle(kit,sample,3.95,-27.4,0xc5cdc1,true,low);
  vehicle(kit,sample,4.26,-14.1,0x55736b,false,low);
  vehicle(kit,sample,3.72,-6.38,0xbba385,false,low);
 }else if(site.id==='shelter'){
  label=lodge(kit,sample,1.98,2.9,{w:6.3,l:5.45,h:2.58,open:true,low});
  railing(kit,sample,-5.2,-11,9.8,0x78634a,low);
 }else{
  label=lodge(kit,sample,4.8,26.1,{w:9.1,l:6.72,h:2.85,open:true,low});
  railing(kit,sample,-10.5,-30,22.3,0x665846,low);
  vehicle(kit,sample,3.2,-16.35,0xafb9a7,true,low);
  vehicle(kit,sample,3.2,-5.65,0xaf835e,false,low);
 }
 return {parts:kit.geometry(),label};
}

function woodLabel(T,site,data){
 if(typeof document==='undefined'||!data)return null;
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;
 const ctx=canvas.getContext('2d');
 ctx.fillStyle='#453f33';ctx.fillRect(0,0,512,128);
 ctx.strokeStyle='#bfb895';ctx.lineWidth=3;ctx.strokeRect(12,10,488,108);
 ctx.fillStyle='#e2d7ae';ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.font='600 48px sans-serif';
 ctx.fillText(site.id==='gate'?'榛名 森林公園':site.id==='trail'?'二ッ岳 登山口':'森林歩道 休憩所',256,48);
 ctx.font='22px sans-serif';ctx.fillText(site.id==='gate'?'休憩室・公衆便所':site.id==='trail'?'登山者駐車場':'管理棟 ←',256,94);
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 const width=site.id==='gate'?3.65:2.51;
 const material=new T.MeshStandardMaterial({map,roughness:.85,side:T.DoubleSide});
 const label=new T.Mesh(new T.PlaneGeometry(width,width*.25),material);
 const [x,z]=reachPoint(site,data.u,data.v-data.l*.5-.325);
 label.position.set(x,data.base+data.h-.38,z);label.rotation.y=site.yaw+Math.PI;
 label.name='Haruna forest park / original local lettering';
 return label;
}

function parkingSign(T,site,ground){
 if(typeof document==='undefined'||site.id==='shelter')return null;
 const canvas=document.createElement('canvas');canvas.width=160;canvas.height=192;
 const ctx=canvas.getContext('2d');
 ctx.fillStyle='#1f5175';ctx.fillRect(0,0,160,192);
 ctx.strokeStyle='#e7e9df';ctx.lineWidth=3;ctx.strokeRect(6,6,148,180);
 ctx.fillStyle='#f1f0df';ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.font='600 105px sans-serif';ctx.fillText('P',80,73);
 ctx.font='600 24px sans-serif';ctx.fillText('駐車場',80,148);
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
 const [x,z]=reachPoint(site,-9.7,-16.6),y=ground(x,z);
 const post=new T.Mesh(new T.CylinderGeometry(.055,.064,2.53,8),new T.MeshStandardMaterial({color:0x81847d,roughness:.79}));
 post.position.set(x,y+1.17,z);post.name='Haruna forest park / parking sign post';
 const panel=new T.Mesh(new T.PlaneGeometry(.92,1.10),new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:.81}));
 panel.position.set(0,.77,-.071);panel.name='Haruna forest park / parking wayfinding';
 post.rotation.y=site.yaw+Math.PI*.15;
 panel.rotation.y=Math.PI;
 post.add(panel);
 return post;
}

export function installHarunaReach(T,parent,{ground,low,wet,aggregate}){
 const root=new T.Group(),tiles=[];
 let plank=null;
 parent.traverse(o=>{if(!plank&&o.material?.name==='Worn grey timber planks'&&o.material.map)plank=o.material;});
 root.name='Haruna / forest park gate, resting shelter and lower trailhead';
 const material=(extra)=>new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,...extra});
 const surfaces={
  gravel:material({color:wet?0x989e95:0xd9d9c7,map:aggregate??null,roughness:wet?.82:.98}),
  timber:material({roughness:.92,map:plank?.map??null,normalMap:low?null:plank?.normalMap??null,normalScale:new T.Vector2(.42,.42)}),roof:material({roughness:wet?.62:.80,metalness:.25}),
  trim:material({roughness:.87}),glass:material({roughness:.28,metalness:.11,envMapIntensity:.63}),
  masonry:material({roughness:.94}),mark:material({roughness:.95}),car:material({roughness:.32,metalness:.34}),lamp:material({roughness:.47}),
 };
 if(plank)surfaces.timber.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
  #ifdef USE_MAP
    vec3 oldPlank=texture2D(map,vMapUv).rgb;
    diffuseColor.rgb*=.81+.35*smoothstep(.09,.58,dot(oldPlank,vec3(.213,.715,.072)));
  #endif`);
 };
 if(aggregate)surfaces.gravel.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
  #ifdef USE_MAP
    float parkStone = dot(texture2D(map,vMapUv).rgb,vec3(.213,.715,.072));
    diffuseColor.rgb *= .72 + .49*smoothstep(.061,.49,parkStone);
  #endif`);
 };
 for(const site of harunaReachSites){
  const {parts,label}=siteGeometry(T,site,ground,low,siteFacets(parent,site)),group=new T.Group();
  group.name='Haruna forest park / '+site.id;
  for(const {kind,g} of parts){
   const mesh=new T.Mesh(g,surfaces[kind]);
   mesh.name=group.name+' / '+kind;mesh.receiveShadow=true;
   mesh.castShadow=!low&&['roof','timber','masonry','car'].includes(kind);
   group.add(mesh);
  }
  const sign=woodLabel(T,site,label);
  if(sign)group.add(sign);
  const parking=parkingSign(T,site,ground);
  if(parking)group.add(parking);
  tiles.push({site,group});root.add(group);
 }
 parent.add(root);
 return {root,update(camera){
  const p=camera?.position;if(!p)return;
  for(const {site,group} of tiles)group.visible=Math.hypot(p.x-site.x,p.z-site.z)<(low?202:318);
 }};
}
