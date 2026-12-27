import {registerTrunks} from './solid-trunks.mjs';
import {noteCanopy} from '../render/ground-cover.mjs';
import {standTransitions} from './stand-transition.mjs';
import {harunaCedarAge,shadeHarunaCanopy} from '../../assets/terrain/haruna-cedar.mjs';
import {alderConifer,dressAlderNeedles,sugiConifer} from '../../assets/terrain/alder-conifers.mjs';
import {leafPreview} from '../../assets/terrain/leaf-preview.mjs';
import {canLoadCoastal,coastalTexture,decodeCoastalGeometry} from '../../assets/terrain/coastal-scans.mjs';
import {lightFoliage} from '../render/foliage-light.mjs';
/* Original Ligurian flora. Curved branching mesh + fixed, overlapping twig sprays
   with hand-drawn procedural needle/leaf cutouts. No camera-facing tree sprites,
   network dependencies, or GPU-only file formats. Locally bundled CC0 pine photography dresses the native skeleton. */
const TAU=2*Math.PI,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
function rng(a){return()=>{a|=0;a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)/4294967296;};}
const names=['pine','cypress','olive','scrub'];
const cells=4,tile=256,W=cells*tile;
const mix3=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];
function pixels(T,buf,w,h,srgb,label){const t=new T.DataTexture(buf,w,h,T.RGBAFormat,T.UnsignedByteType);t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.name=label;t.needsUpdate=true;return t;}
function leafAtlas(T){
  const rgba=new Uint8Array(W*W*4);
  // Paint leaves using the cross section of needles or lanceolate olive leaves.
  for(let type=0;type<4;type++)for(let which=0;which<4;which++){
    const rand=rng(7021+type*191+which*2527),rr=(a,b)=>mix(a,b,rand()),X=which*tile,Y=type*tile;
    const paint=(x,y,r,g,b,a)=>{
      if(x<3||x>252||y<3||y>252||a<.011)return;
      const k=((y+Y)*W+x+X)*4,old=rgba[k+3]/255,av=a+old*(1-a),t=a/av;
      rgba[k]=mix(rgba[k],r,t)|0;rgba[k+1]=mix(rgba[k+1],g,t)|0;rgba[k+2]=mix(rgba[k+2],b,t)|0;rgba[k+3]=Math.min(255,av*255+.5);
    };
    function stroke(x0,y0,x1,y1,width,c,d=c,leaf=0){
      const dx=x1-x0,dy=y1-y0,len=Math.hypot(dx,dy),ux=dx/(len||1),uy=dy/(len||1),b=width+1.5;
      const minX=Math.max(3,Math.floor(Math.min(x0,x1)-b)),maxX=Math.min(252,Math.ceil(Math.max(x0,x1)+b));
      const minY=Math.max(3,Math.floor(Math.min(y0,y1)-b)),maxY=Math.min(252,Math.ceil(Math.max(y0,y1)+b));
      const reach=width+.651; // Strictly greater than every possible anti-aliased radius.
      for(let y=minY;y<=maxY;y++){
       const py=y+.5-y0;
       // Bound the stroke's intersection with this scanline. End caps are also
       // contained in the infinite strip; the original per-pixel blend is kept.
       const intercept=py*ux;
       let left=minX,right=maxX;
       if(Math.abs(uy)>.0001){const a=(intercept-reach)/uy+x0-.5,bx=(intercept+reach)/uy+x0-.5;
        left=Math.max(left,Math.ceil(Math.min(a,bx)-.00001));right=Math.min(right,Math.floor(Math.max(a,bx)+.00001));}
       for(let x=left;x<=right;x++){
        const px=x+.5-x0,edge=Math.abs(px*uy-intercept);
        if(edge>reach)continue;
        const f=clamp((px*ux+py*uy)/(len||1)),ex=px-ux*len*f,ey=py-uy*len*f,dist2=ex*ex+ey*ey;
        if(dist2>reach*reach)continue;
        const dis=Math.sqrt(dist2);
        const w=leaf===1?width*(.14+.86*Math.sin(Math.PI*f)**.72):leaf===2?width*(1-.57*f):width;
        const a=clamp((w+.65-dis)*.97);if(a>.01){const vein=leaf===1&&edge<.36?.88:1;
          paint(x,y,mix(c[0],d[0],f)*vein,mix(c[1],d[1],f)*vein,mix(c[2],d[2],f)*vein,a);}
       }
      }
    }
    const woodA=[99,79,59],woodB=[113,105,67];
    const dark=[[35,56,39],[29,49,42],[55,69,52],[62,70,47]][type];
    const light=[[98,120,75],[78,112,82],[148,160,125],[123,133,74]][type];
    const endx=rr(-22,20);const stemAt=t=>[128+endx*t+7*Math.sin(t*3.0),12+224*t];
    for(let k=0;k<12;k++){const a=stemAt(k/12),b=stemAt((k+1)/12);stroke(...a,...b,2.12-.149*k,woodA,woodB);}
    // Staggered compound twig. Branch sides open toward the tip and hide most axes.
    const branches=type===0?15:type===1?19:12;
    for(let k=0;k<branches;k++){
      const side=k%2===0?-1:1,t=.10+.86*k/branches,stem=stemAt(t),reach=(30+65*Math.sin(Math.PI*t)**.62)*rr(.68,1.13),len=reach*(type===1?.75:1.0),dy=(20+38*(1-t))*rr(.72,1.09),hx=stem[0]+side*len,hy=stem[1]+dy;
      const twig=f=>[mix(stem[0],hx,f),mix(stem[1],hy,f)+10*Math.sin(Math.PI*f)];
      let last=stem;for(let j=1;j<=5;j++){const a=twig(j/5);stroke(...last,...a,mix(1.25,.55,j/5),woodA,woodB);last=a;}
      const c0=mix3(dark,light,rr(.03,.35)),c1=mix3(dark,light,rr(.59,1.0));
      if(type<2){
        const n=type===0?29:24;
        for(let j=1;j<=n;j++){
          const f=j/n,q=twig(f);const length=(type===0?rr(7,24):rr(6,17))*(.54+.55*Math.sin(Math.PI*(f*.84+.11)));
          for(const sg of [-1,1]){const theta=rr(.28,1.34)+(sg===1?.22:0),ndx=side*length*Math.cos(theta),ndy=sg*length*Math.sin(theta)+(type===1?4:2.7),c=mix3(c0,c1,rr(.27,.97)),d=mix3(c,light,rr(.24,.67));
            stroke(q[0],q[1],q[0]+ndx,q[1]+ndy,type===0?rr(.55,1.12):rr(.8,1.55),c,d,2);}
          if(j%3===0&&f>.38){const s=rr(-.7,.7),angle=rr(.7,1.4),dx=side*rr(10,24)*Math.cos(angle),y=rr(4,14);stroke(q[0],q[1],q[0]+dx+s*7,q[1]+y,rr(.65,1.15),c0,c1,2);}
        }
      }else{
        const n=type===2?17:15;
        for(let j=1;j<=n;j++){
          const f=j/n,q=twig(f),l=(type===2?rr(9,20):rr(6,14))*(.74+.46*Math.sin(f*Math.PI));
          const s=j%2===0?-1:1,ux=side*l*rr(.25,.91),uy=l*s*rr(.62,.94);
          const c=mix3(c0,c1,rr(.23,.82)),d=mix3(c,c1,rr(.28,.8));stroke(q[0],q[1],q[0]+ux,q[1]+uy,type===2?rr(1.25,2.58):rr(.90,1.7),c,d,1);
          if(type===3&&rand()<.17&&f>.59)stroke(q[0]+ux*.91,q[1]+uy*.88,q[0]+ux*1.1,q[1]+uy*1.1,rr(.85,1.65),[163,143,82],[190,163,101],1);
        }
      }
    }
    // Root twig of an adjacent year's flush. Break the regular edges with finer tails.
    for(let j=0;j<21;j++){
      const t=rr(.15,.91),p=stemAt(t),side=j%2?1:-1,dy=rr(8,28),dx=rr(3,12)*side;
      stroke(...p,p[0]+dx,p[1]+dy,rr(.66,1.3),dark,light,type>1?1:2);
    }
    // Preserve foliage hue through minification: extend colors outside the binary cutout.
    const fringe=[0,1,2].map(c=>Math.round(dark[c]*.48+light[c]*.52));
    for(let j=0;j<tile;j++)for(let i=0;i<tile;i++){const k=((Y+j)*W+X+i)*4;if(rgba[k+3]<4){rgba[k]=fringe[0];rgba[k+1]=fringe[1];rgba[k+2]=fringe[2];}}
  }
  return pixels(T,rgba,W,W,true,'Fine needles and live olive leaves • 16 seeded cutouts');
}
function barkMap(T){
  const w=192,h=384,data=new Uint8Array(w*h*4),height=new Uint8Array(w*h*4);const r=rng(27191);
  const S=32,N=16,f=new Float32Array(S*N);for(let i=0;i<f.length;i++)f[i]=r();
  const noise=(x,y)=>{const X=Math.floor(x),Y=Math.floor(y),a=x-X,b=y-Y;return mix(mix(f[(X&31)+(Y&15)*S],f[((X+1)&31)+(Y&15)*S],a),mix(f[(X&31)+((Y+1)&15)*S],f[((X+1)&31)+((Y+1)&15)*S],a),b);};
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=x/w,v=y/h,coarse=noise(u*32,v*10+1),macro=noise(u*16,v*3+2),a=u*28+.69*Math.sin(v*TAU+.33)+.81*coarse+macro*.7;
    const ridges=1-Math.pow(.5+.5*Math.sin(a*TAU),8),scales=Math.pow(.5+.5*Math.sin(v*252+coarse*5+u*TAU*5),13),fissure=.55*(1-ridges)+scales*.35;
    const ochre=clamp((macro-.31)*1.65),silvery=clamp((coarse-.74)*5.8)*(1-scales)*.44,value=.65+.28*coarse+.22*macro-.49*fissure+(r()-.5)*.12;
    const c=mix3([80,73,61],[124,98,81],ochre),k=(x+w*y)*4;
    for(let p=0;p<3;p++){data[k+p]=clamp(mix(c[p]*value,[136,135,117][p],silvery),0,255);height[k+p]=clamp((.15+.74*value)*255,0,255);}data[k+3]=height[k+3]=255;
  }
  const a=pixels(T,data,w,h,true,'Weathered pine bark plates and lichen'),b=pixels(T,height,w,h,false,'Bark relief');a.wrapS=a.wrapT=b.wrapS=b.wrapT=T.RepeatWrapping;return [a,b];
}
function assemble(T,kind,variant,lod,photoPine=false){
  const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),seed=9321+kind*2077+variant*259;
  // Topology skeleton is shared across LODs; changing only rings and leaf samples
  // makes switching almost imperceptible from the chase camera.
  const rnd=rng(seed),rr=(a,b)=>mix(a,b,rnd()),branches={p:[],i:[],u:[],c:[]},leaves={p:[],i:[],u:[],c:[]};
  const jv=(o,a,z,f,h)=>o.clone().add(vec(Math.cos(a)*z,h,Math.sin(a)*z*f));
  function tube(points,radii,root=false,sign=1){
    const M=lod?(root?6:3):(root?12:7),k=branches.p.length/3;let n0=null;let length=0;
    for(let i=0;i<points.length;i++){
      const p=points[i],n=points[Math.min(i+1,points.length-1)].clone().sub(points[Math.max(i-1,0)]).normalize();
      const q=n0?n0.clone():vec(.53,.09,1);q.addScaledVector(n,-q.dot(n)).normalize();if(q.lengthSq()<.1)q.set(0,0,1).cross(n).normalize();n0=q.clone();const v=q.clone().cross(n).normalize();
      if(i>0)length+=p.distanceTo(points[i-1]);
      for(let j=0;j<=M;j++){
        const a=j/M*TAU,t=1+.08*Math.cos(a*3+sign)+.071*Math.cos(a*5-i*.9);
        const rad=radii[i]*t*(1+(root&&i===0?.3*Math.cos(a*5+2):0));
        const p1=p.clone().addScaledVector(q,rad*Math.cos(a)).addScaledVector(v,rad*Math.sin(a));branches.p.push(p1.x,p1.y,p1.z);branches.u.push(j/M,length*(root?2.65:4.35)+sign*.041);
        const shade=(.68+.26*Math.min(1,i*.51)+.10*Math.cos(a+sign))*(root?.94:1.02);branches.c.push(shade,shade*.985,shade*.95);
        if(i+1<points.length&&j<M){const ix=k+i*(M+1)+j;branches.i.push(ix,ix+M+1,ix+1,ix+1,ix+M+1,ix+M+2);}
      }
    }
  }
  function rollAround(dir,angle){let vx=vec(-dir.z,.016,dir.x).normalize();if(vx.lengthSq()<.3)vx.set(0,0,1);vx.addScaledVector(dir,-vx.dot(dir)).normalize();return vx.applyAxisAngle(dir,angle);}
  function card(base,dr,len,width,roll,frame,shade){
    const x=rollAround(dr,roll),a=base.clone().addScaledVector(dr,-len*.067),b=base.clone().addScaledVector(dr,len);const hw=width*.5;
    const [A,B,C,D]=[a.clone().addScaledVector(x,-hw),a.clone().addScaledVector(x,hw),b.clone().addScaledVector(x,-hw),b.clone().addScaledVector(x,hw)];
    const U=(frame*tile+2.5)/W,U2=((frame+1)*tile-2.5)/W,V=photoPine?2.5/tile:(kind*tile+2.5)/W,V2=photoPine?(tile-2.5)/tile:((kind+1)*tile-2.5)/W;
    const i=leaves.p.length/3;for(const p of [A,B,C,D])leaves.p.push(p.x,p.y,p.z);leaves.u.push(U,V,U2,V,U,V2,U2,V2);leaves.i.push(i,i+1,i+2,i+1,i+3,i+2);
    const green=.978+(frame-.5)*.012,low=.81;leaves.c.push(shade*low,shade*green*.87,shade*.80,shade*.91,shade*green*.94,shade*.91,shade,shade*green,shade*.95,shade*.97,shade*green,shade*.95);
  }
  function cluster(base,yaw,pitch,size,N,spread=.63,shade=1,skip=false){
    for(let j=0;j<N;j++){
      const a=yaw+rr(-spread,spread),d=vec(Math.cos(a),Math.tan(pitch+rr(-.34,.32)),Math.sin(a)).normalize();
      const x=base.clone().addScaledVector(d,rr(-.055,.077)*size).add(vec(0,size*rr(-.10,.13),0));
      const l=size*rr(.78,1.23),w=size*rr(.59,.98),roll=rr(-.90,.92)+(j%3===0?.73:j%3===1?-.56:0),frame=rr(0,4)|0,k=shade*rr(.78,1.12);
      if(!skip&&(!lod||j===0)){card(x,d,l*(lod?1.46:1),w*(lod?1.34:1),roll,frame,k);if(!lod&&j%4===1)card(x,d,l*.92,w*.82,roll+1.13,(frame+2)%4,k*.94);}
    }
  }
  const wind=rr(0,TAU),lean=rr(.014,.045),windVec=vec(Math.cos(wind)*lean,0,Math.sin(wind)*lean);
  function stem(y){return vec(0,y,0).addScaledVector(windVec,(y*.93+y*y*.72)*(kind===2?1.75:1)).add(vec(Math.sin(y*8)*.011,0,Math.sin(y*9+.6)*.010*y));}
  function miniFork(base,a,l,h,r,N,kindShade=1){
    const one=jv(base,a,l*.37,1,h*.32),end=jv(base,a,l,1,h);
    if(!lod)tube([base,one,end],[r,r*.61,r*.09],false,a);
    cluster(end.clone().lerp(one,.29),a,.49,l*.79,N,.75,kindShade);
    for(const k of [-1,1]){const th=a+rr(.42,.99)*k,tip=jv(one,th,l*rr(.51,.85),1,h*rr(.35,.68));if(!lod)tube([one,tip],[r*.58,r*.12],false,th);
      cluster(tip.clone().lerp(one,.32),th,.28,l*rr(.63,.97),N-1,.69,kindShade*rr(.92,1.18));}
  }
  if(kind===0){
    const a=[-.034,.014,.096,.236,.41,.57,.71,.82,.9];const w=[.034,.047,.038,.027,.024,.018,.012,.008,.0017];tube(a.map(stem),w,true,seed);
    // Dark buttress roots, rain-smoothed bark, and remnants of thin lower limbs.
    for(let j=0;j<5;j++){const q=j*TAU/5+wind*.2,end=jv(stem(-.029),q,rr(.058,.094),1,rr(-.01,.014)),radius=rr(.010,.014);if(!lod)tube([stem(.074),jv(stem(.025),q,.040,1,.012),end],[radius,.008,.002],false,q);}
    for(let j=0;j<3;j++){const a=rr(0,TAU),p=stem(rr(.25,.46)),q=jv(p,a,rr(.062,.09),1,rr(.047,.08));if(!lod)tube([p,jv(p,a,.039,1,.028),q],[.009,.007,.0045],false,a);}
    for(let j=0;j<7;j++){
      const q=j*TAU/7+wind*.3+rr(-.29,.26),p=stem(.45+j*.030+rr(-.021,.026)),l=rr(.194,.291),h=rr(.147,.238);
      const u=jv(p,q,l*.29,1,h*.36+.052),v=jv(p,q+rr(-.16,.16),l*.70,1,h*.78),tip=jv(p,q,l,1,h);
      const wide=.0205-j*.0011;tube([p,u,v,tip],[wide,wide*.69,wide*.34,.0033],false,q);
      for(let k=0;k<3;k++){const theta=q+(k-1)*rr(.46,.85);const z=k===1?tip:v.clone().lerp(u,rr(.04,.22));miniFork(z,theta,rr(.112,.180),rr(.023,.048),rr(.004,.0065),7,.92+(.08*j/6));}
      cluster(u.clone().lerp(v,.66),q,.70,rr(.145,.23),7,1.16,.88);
      // Two crown shelves fill the umbrella horizontally without a convex green shell.
      for(let p=0;p<3;p++){
        const theta=q+rr(.45,.98)*(p%2?-1:1),z=tip.clone().add(vec(Math.cos(theta)*.045,.041+p*.010,Math.sin(theta)*.043));
        const span=rr(.113,.179);cluster(z,theta,.24+p*.19,span,8,.96,.92+rr(-.08,.18),lod&&p===1);
      }
    }
    cluster(stem(.84),wind,.74,.218,24,Math.PI,.95);
    for(let p=0;p<7;p++){const theta=p*TAU/7+wind*.43;cluster(jv(stem(.758),theta,.123,1,.037),theta,.54,.145,6,.66,1.03,lod&&p%2===0);}
  }else if(kind===1){
    const a=[-.028,.055,.16,.38,.63,.83,1.015],w=[.032,.032,.022,.015,.011,.005,.0016];tube(a.map(stem),w,true,seed);
    for(let j=0;j<17;j++){
      const y=.12+j*.0485,shape=Math.sin(Math.PI*clamp((y-.06)/.98))**.65;const h=rr(.036,.072)*(shape*.52+.37);
      for(let i=0;i<6;i++){
        const a=(i/6+j*.613)*TAU+rr(-.35,.24),p=stem(y),l=rr(.041,.094)*shape*(1-.37*y),k=jv(p,a,l,1,h),m=p.clone().lerp(k,.42);
        if(!lod||(j%6===0&&i===0))tube([p,m,k],[.0062*shape+.001,.0031*shape+.0007,.00065],false,a);
        const pitch=rr(.74,1.20),size=(.061+.035*shape)*rr(.72,1.08);
        cluster(m,a,pitch,size,5,.74,.86+shape*.1,lod&&j%2===1&&i%2===1);
        if(i%2===0)cluster(k,a,1.19,.096*shape+.025,3,.69,.92,lod&&j%2===0);
      }
    }
    cluster(stem(.946),wind,1.21,.055,13,Math.PI,1);
  }else if(kind===2){
    const a=[-.045,.023,.133,.265,.414,.52,.64],w=[.078,.076,.052,.046,.037,.029,.01];tube(a.map(stem),w,true,1.4);
    for(let k=0;k<7;k++){const q=k*TAU/7+.4,l=rr(.19,.337),p=stem(rr(.31,.50)),h=rr(.19,.30),u=jv(p,q,l*.41,1,h*.34),v=jv(p,q,l*.76,1,h*.71),m=jv(p,q,l,1,h);tube([p,u,v,m],[rr(.022,.027),.021,.012,.003],false,q);
      for(let j=-1;j<=1;j++){const z=j===0?m:v,theta=q+j*rr(.57,1.33);miniFork(z,theta,rr(.105,.183),rr(.04,.097),rr(.006,.01),7,rr(.88,1.17));}
      cluster(v,q,.30,.22,6,1.48,.9);
    }
    cluster(stem(.62),wind,1,.24,14,Math.PI,1.05);
  }else{
    for(let j=0;j<13;j++){
      const q=j*TAU/13+rr(-.28,.28),p=jv(vec(),q,rr(.021,.18),1,-.035),l=rr(.09,.34),h=rr(.46,.83);
      const u=jv(p,q,l*.47,1,h*.43),v=jv(p,q,l,1,h);
      if(!lod||j%3===0)tube([p,u,v],[.013,.007,.0016],false,q);cluster(u,q,.69,.35,6,1.05,.99);cluster(v,q,.90,.25,5,1.13,1.04);if(j%2===0)cluster(u,q+.9,.74,.26,4,1.20,.88);
    }
  }
  const make=o=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(o.p,3));g.setAttribute('color',new T.Float32BufferAttribute(o.c,3));g.setAttribute('uv',new T.Float32BufferAttribute(o.u,2));g.setIndex(o.i);g.computeVertexNormals();g.computeBoundingSphere();return g;};
  return [make(branches),make(leaves)];
}
export function createFoliage(T,group,{quickArt=false,woodland=false,coastal=false,sugi=false,day=false,low=false}={}){
  const stands=standTransitions(T);
  const atlas=quickArt?pixels(T,leafPreview(),96,96,true,'Foliage / indexed first-paint cutouts'):leafAtlas(T),[bark,bump]=barkMap(T);
  const barkMat=new T.MeshStandardMaterial({map:bark,bumpMap:bump,bumpScale:.069,color:0xffffff,vertexColors:true,roughness:.94,envMapIntensity:.26,side:T.DoubleSide});
  const leafMat=new T.MeshStandardMaterial({map:atlas,color:new T.Color(1.08,1.04,.99),vertexColors:true,roughness:.88,alphaTest:.28,alphaToCoverage:true,side:T.DoubleSide,envMapIntensity:.27});
  const distantMat=leafMat.clone();distantMat.alphaTest=.192;distantMat.alphaToCoverage=false;distantMat.name="Distant leaf constellations";
  const pineCrown=leafMat.clone(),farPine=distantMat.clone(),pineBark=barkMat.clone();
  let harunaModels,harunaMaterials;
  const nativeConifers=woodland||sugi;
  for(const m of [leafMat,distantMat])lightFoliage(T,m,{center:.44,spread:2.2,transmission:.38});
  if(!nativeConifers)for(const m of [pineCrown,farPine])lightFoliage(T,m,{center:coastal?.73:.44,spread:2.25});
  const photographed=canLoadCoastal();let photoReady=Promise.resolve(false),nativeReady=Promise.resolve();
  // Fallback pine uses the procedural atlas's original first row. Its UVs have a
  // dedicated full-height row only in the browser; this avoids material-copy work
  // if the bundled texture cannot be opened or when the Node test is headless.
  if(nativeConifers){
    const photos=[dressAlderNeedles(T,pineCrown,false,{sugi,day}),dressAlderNeedles(T,farPine,true,{sugi,day})];
    if(sugi){
      pineBark.color.setRGB(.73,.61,.52);
      pineBark.envMapIntensity=.16;
      for(const m of [barkMat,pineBark])shadeHarunaCanopy(T,m,true,day);
      for(const m of [leafMat,distantMat])shadeHarunaCanopy(T,m,false,day);
      if(photographed){
        harunaMaterials={
          leaf:leafMat.clone(),
          far:distantMat.clone(),
          wood:barkMat.clone(),
          needle:pineCrown.clone(),
          farNeedle:farPine.clone(),
        };
        for(const [lod, m] of [harunaMaterials.leaf,harunaMaterials.far].entries()){
          m.color.setRGB(1.12,1.12,.93);
          m.alphaTest=lod?.22:.31;
          m.alphaToCoverage=!lod;
          m.envMapIntensity=.21;
          lightFoliage(T,m,{center:.56,spread:1.78,transmission:.39});
          shadeHarunaCanopy(T,m,false,day);
        }
        for(const [lod,m] of [harunaMaterials.needle,harunaMaterials.farNeedle].entries()){
          m.color.setRGB(.94,.99,.83);
          m.alphaTest=lod?.18:.275;
          m.alphaToCoverage=!lod;
          m.envMapIntensity=.24;
          lightFoliage(T,m,{center:.51,spread:1.96,transmission:.29});
          shadeHarunaCanopy(T,m,false,day);
        }
        Object.assign(harunaMaterials.wood,{color:new T.Color(0xa19a8e),bumpMap:null,bumpScale:0});
        harunaModels=import('../../assets/terrain/haruna-flora/models.mjs')
          .then(({loadHarunaWoods})=>loadHarunaWoods(T,{low}));
      }
    }
    if(photographed)photos.push(Promise.all([coastalTexture(T,'pine-bark.webp',true,true),coastalTexture(T,'pine-bark-height.webp',false,true)]).then(([b,h])=>{pineBark.map=b;pineBark.bumpMap=h;pineBark.bumpScale=.105;pineBark.needsUpdate=true;return true;}).catch(()=>false));
    photoReady=Promise.all(photos).then(items=>items.every(Boolean));
  }else if(photographed){const row=atlas.clone();row.needsUpdate=true;row.repeat.set(1,.25);pineCrown.map=farPine.map=row;
    photoReady=Promise.all([coastalTexture(T,'tree-v95/dense-needles.webp'),coastalTexture(T,'pine-bark.webp',true,true),coastalTexture(T,'pine-bark-height.webp',false,true)]).then(([sprigs,bark,relief])=>{
      for(const [i,m] of [pineCrown,farPine].entries()){m.map=sprigs;m.alphaTest=i?.19:.29;m.name=i?'Far photographed pine sprigs':'Photographed pine needle sprays';m.needsUpdate=true;}
      pineBark.map=bark;pineBark.bumpMap=relief;pineBark.bumpScale=.105;pineBark.name='Photo bark / fractured plates';pineBark.needsUpdate=true;row.dispose();return true;
    }).catch(e=>{console.warn('Local photographic foliage unavailable',e);return false;});}
  if(photographed&&quickArt){
    const full=coastalTexture(T,'tree-v95/flora-atlas.webp').then(t=>{t.flipY=false;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true;for(const m of [leafMat,distantMat]){m.map=t;m.needsUpdate=true;}return true;}).catch(()=>false);
    photoReady=Promise.all([photoReady,full]).then(([a,b])=>a&&b);
  }
  const sets=Array.from({length:4},(_,k)=>Array.from({length:k===0&&sugi?6:k===2&&sugi?3:2},()=>({trees:[],bins:[]}))),pos=new T.Object3D(),stats={near:0,distant:0,tris:0};
  const before=new T.Vector3(Infinity,Infinity,Infinity),oldCam=new T.Quaternion(),sphere=new T.Sphere(),frustum=new T.Frustum(),m=new T.Matrix4();
  function plant(x,y,z,key,sx,sy,sz,yaw,color,variant,hero=false){
    noteCanopy(group,x,z,key,Math.max(sx,sz),sy);
    const k=Math.max(0,names.indexOf(key));
    const species=k===0&&sugi?(variant===5?4:variant===6?5:harunaCedarAge(x,z,sy)):k===2&&sugi?variant%3:variant&1;
    const set=sets[k][species];
    pos.position.set(x,y-.065,z);pos.rotation.set(0,yaw,0);pos.scale.set(sx,sy,sz);pos.updateMatrix();
    const split=k===3?Math.min(27,8+sy*12):Math.min(hero?58:49,27+sy*2.1+(hero?12:0));
    const blend=k===3?3:6;
    set.trees.push({x,y:y+.49*sy,z,r:Math.max(sx,sy,sz)*1.11+5.8,color,matrix:pos.matrix.clone(),
      start:split-blend,end:split+blend,reach:k===3?275:1330,slots:[-1,-1]});
  }
  function seal(){
    for(let k=0;k<4;k++)for(let v=0;v<sets[k].length;v++){
      const set=sets[k][v],N=set.trees.length;if(!N)continue;
      set.bins=[0,1].map(lod=>{
        const parts=k===0&&sugi?sugiConifer(T,v,!!lod||low):k===0&&woodland?alderConifer(T,v===0?0:3,!!lod):assemble(T,k,v&1,lod,k===0&&photographed);
        const draws=parts.map((geo,i)=>{
          const ob=new T.InstancedMesh(geo,k===0&&(nativeConifers||photographed)?(i?(lod?farPine:pineCrown):pineBark):(i?(lod?distantMat:leafMat):barkMat),N);
          const label=k===0?(sugi?(v===5?'hinoki':'sugi'):coastal?'stone pine':'pine'):k===2&&sugi?'Haruna broadleaf':names[k];
          // The sky pass needs the whole stand even when camera LOD bins are empty.
          if(lod&&!low&&k!==3){
            const matrices=set.skyMatrices??=set.trees.map(tree=>tree.matrix);
            ob.userData.skyOccluders=matrices;
          }
          ob.name=(lod?'Far ':'Detailed ')+label+(i?' branches & canopy sprays':' bark and root forks');
          ob.count=0;ob.visible=false;ob.frustumCulled=false;ob.castShadow=lod===0&&k<=2;ob.receiveShadow=lod===0;group.add(ob);return ob;
        });
        // Bark and leaves represent the same trees. Share their immutable instance
        // transforms/colors, so Three updates one GPU buffer per attribute, not two.
        const [driver,crown]=draws;driver.instanceMatrix.setUsage(T.DynamicDrawUsage);
        if(!lod&&k!==3)registerTrunks(driver,set.trees);
        driver.instanceColor=new T.InstancedBufferAttribute(new Float32Array(N*3).fill(1),3).setUsage(T.DynamicDrawUsage);
        crown.instanceMatrix=driver.instanceMatrix;crown.instanceColor=driver.instanceColor;
        return {draws,list:[],gpuSlots:new Array(N),lo:Infinity,hi:-1,triangles:(driver.geometry.index.count+crown.geometry.index.count)/3};
      });
    }
    if(harunaModels){
      nativeReady=harunaModels.then(({high,far,leafMap,barkTexture,needleMap})=>{
        const {leaf,far:farLeaf,wood,needle,farNeedle}=harunaMaterials;
        for(const mat of [leaf,farLeaf]){mat.map=leafMap;mat.needsUpdate=true;}
        for(const mat of [needle,farNeedle]){mat.map=needleMap;mat.needsUpdate=true;}
        wood.map=barkTexture;
        wood.needsUpdate=true;
        for(const [species,set] of [...sets[2],...sets[0].slice(4)].entries()){
          const conifer=species>=3;
          for(const [lod,bin] of set.bins.entries()){
            const parts=(lod?far:high)[species];
            bin.triangles=0;
            for(const [i,mesh] of bin.draws.entries()){
              mesh.geometry=parts[i];
              mesh.material=i?(conifer?(lod?farNeedle:needle):(lod?farLeaf:leaf)):(conifer?pineBark:wood);
              bin.triangles+=parts[i].index.count/3;
              mesh.castShadow=!low&&!lod&&!i;
            }
          }
        }
      }).catch(error=>console.warn('Haruna canopy meshes unavailable',error));
    }
    if(photographed&&!nativeConifers&&!coastal){
      const setsPine=sets[0].filter(set=>set.bins.length);
      if(setsPine.length){
        const models=['cedar-a','fir-b'];
        nativeReady=Promise.all(sets[0].map(async(set,v)=>{if(!set.bins.length)return;
          const name=models[v];const geos=await Promise.all(['','-far'].flatMap(lod=>['bark','leaf'].map(async k=>{
            const url=new URL('../../assets/terrain/tree-v95/'+name+lod+'-'+k+'.geo',import.meta.url),r=await fetch(url,{signal:AbortSignal.timeout(18000)});if(!r.ok)throw Error('Tree '+r.status);
            const g=decodeCoastalGeometry(T,await r.arrayBuffer());const n=g.attributes.position.count;const col=new Float32Array(n*3);
            for(let i=0;i<n;i++){const y=g.attributes.position.getY(i),x=.80+.18*Math.max(0,Math.min(1,y));col.set([x*.98,x,x*.91],i*3);}g.setAttribute('color',new T.BufferAttribute(col,3));return g;
          })));
          for(let lod=0;lod<2;lod++){const b=set.bins[lod];for(let j=0;j<2;j++){b.draws[j].geometry=geos[lod*2+j];b.draws[j].name=(lod?'Far ':'Detailed ')+'EZ-tree / '+name+' / '+(j?'needle sprays':'tapered woody branching');}b.triangles=(geos[lod*2].index.count+geos[lod*2+1].index.count)/3;}
        })).catch(e=>console.warn('Optional woody mesh:',e));
      }
    }
  }
  function membership(set,tr,lod,active){
    const i=tr.slots[lod];
    if(active===(i>=0))return;
    const b=set.bins[lod];
    if(i>=0){
      const last=b.list.pop();
      // Swap-remove: unaffected trees keep their slots, so an offscreen tree
      // departing the start of a bin no longer rewrites every remaining instance.
      if(i<b.list.length){b.list[i]=last;last.slots[lod]=i;b.lo=Math.min(b.lo,i);b.hi=Math.max(b.hi,i);}
      tr.slots[lod]=-1;
    }else{
      const slot=b.list.length;
      b.list.push(tr);tr.slots[lod]=slot;b.lo=Math.min(b.lo,slot);b.hi=Math.max(b.hi,slot);
    }
  }
  function pendingRange(attr,lo,hi){
    const stride=attr.itemSize,start=lo*stride,end=(hi+1)*stride,pend=attr.updateRanges[0];
    // The renderer may intentionally skip a frame or an empty bucket. Retain the
    // unsent span across updates, but never allocate an unbounded queue of ranges.
    if(pend){const first=Math.min(start,pend.start),last=Math.max(end,pend.start+pend.count);pend.start=first;pend.count=last-first;}
    else attr.addUpdateRange(start,end-start);
    attr.needsUpdate=true;
  }
  function sync(bin,lod){
    const n=bin.list.length,limit=Math.min(n-1,bin.hi),ob=bin.draws[0];let lo=Infinity,hi=-1;
    // Coast refinements and late native meshes can replace the source buffers.
    bin.bands=stands.bind(bin.draws,bin.bands);
    for(let i=bin.lo;i<=limit;i++){
      const tree=bin.list[i];if(bin.gpuSlots[i]===tree)continue;
      bin.gpuSlots[i]=tree;ob.setMatrixAt(i,tree.matrix);ob.setColorAt(i,tree.color);lo=Math.min(lo,i);hi=i;
      if(lod)bin.bands.setXYZW(i,tree.start,tree.end,.86*tree.reach,tree.reach);
      else bin.bands.setXYZW(i,0,0,tree.start,tree.end);
    }
    bin.lo=Infinity;bin.hi=-1;
    for(const draw of bin.draws){draw.count=n;draw.visible=n>0;}
    if(hi>=0){pendingRange(ob.instanceMatrix,lo,hi);pendingRange(ob.instanceColor,lo,hi);pendingRange(bin.bands,lo,hi);}
    if(lod)stats.distant+=n;else stats.near+=n;
    stats.tris+=bin.triangles*n;
  }
  function update(cam,force=false,pose){
    if(!cam?.position)return;const p=cam.position;
    stands.prepare(cam,pose);
    if(!force&&before.distanceToSquared(p)<2.25&&(!cam.quaternion||1-Math.abs(oldCam.dot(cam.quaternion))<.0013))return;
    before.copy(p);if(cam.quaternion)oldCam.copy(cam.quaternion);
    if(cam.isCamera){cam.updateMatrixWorld();frustum.setFromProjectionMatrix(m.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));}
    stats.near=stats.distant=stats.tris=0;
    for(let k=0;k<4;k++)for(let v=0;v<sets[k].length;v++){
      const set=sets[k][v];if(!set.bins.length)continue;
      for(const tr of set.trees){
        const dx=tr.x-p.x,dz=tr.z-p.z,d2=dx*dx+dz*dz;
        const prefetch=stands.ahead(tr.x,tr.z);
        sphere.center.set(tr.x,tr.y,tr.z);sphere.radius=tr.r+prefetch;
        const active=d2<=(tr.reach+prefetch+1.5)**2&&(!cam.isCamera||d2<=38**2||frustum.intersectsSphere(sphere));
        membership(set,tr,0,active&&d2<(tr.end+Math.max(1.5,prefetch))**2);
        membership(set,tr,1,active&&d2>(tr.start-1.5)**2);
      }
      sync(set.bins[0],0);sync(set.bins[1],1);
    }
  }
  return {plant,seal,update,get photoReady(){return Promise.all([photoReady,nativeReady]);},stats,atlas};
}
