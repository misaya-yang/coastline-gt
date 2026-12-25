import {assembly} from './port-industrial/geometry.mjs';

const TAU=2*Math.PI;
const sizes=[
  {x:-8,z:0,r:3.26,yaw:.46,wall:1.61,rise:1.39,cover:0xc0b39b,door:0x805643,open:true},
  {x:6.7,z:5.8,r:3.05,yaw:-.39,wall:1.65,rise:1.18,cover:0xb5ad96,door:0x556864},
  {x:5,z:-7,r:2.77,yaw:.29,wall:1.52,rise:1.10,cover:0xc2ae8e,door:0x90704d},
];
const soot=0x514a40,willow=0x77654c,rope=0x695748;

function woolTexture(T,low){
  const n=low?32:96,data=new Uint8Array(n*n*4);
  let seed=421531;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const random=(seed>>>24)/255,u=x/n,v=y/n;
    const weave=5*Math.sin(TAU*(21*u+3*v))+3*Math.sin(TAU*(3*u-25*v));
    const fleece=8*Math.sin(TAU*(2*u+5*v))*Math.cos(TAU*(v+3*u));
    const val=Math.round(224+weave+fleece+20*(random-.5)),i=4*(y*n+x);
    data.set([val,val,val-1,255],i);
  }
  const texture=new T.DataTexture(data,n,n);
  texture.name='Original wool/burlap grain';texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;
  texture.colorSpace=T.SRGBColorSpace;texture.generateMipmaps=true;texture.needsUpdate=true;
  return texture;
}

function shell(T,style,ground,materials,steps){
  const {r,wall,rise}=style,positions=[],uv=[],color=[],index=[],tone=new T.Color(style.cover);
  const opening=Math.asin(.56/r),edge=(a)=>r+.037*Math.sin(a*5)+.022*Math.cos(9*a);
  function surface(rings,start,end,roof){
    const base=positions.length/3;
    for(const [row,[radius,height,shade]] of rings.entries())for(let i=0;i<=steps;i++){
      const theta=start+(end-start)*i/steps,rad=edge(theta)+radius-r;
      const x=Math.sin(theta)*rad,z=-Math.cos(theta)*rad;
      const y=row===0&&!roof?ground(x,z)-.075:height+.023*Math.sin(6*theta+row*.21);
      const stain=roof?1-.23*Math.exp(-((x+.64)**2+(z-.38)**2)/.31)
        :1-.12*Math.max(0,Math.sin(9*theta+.34))*(1-row/(rings.length-1));
      const value=shade*stain*(.974+.026*Math.cos(theta*(roof?11:7)));
      positions.push(x,y,z);uv.push((theta-start)*r*.8,roof?radius*.82:height*.8);
      color.push(tone.r*value,tone.g*value,tone.b*value);
      if(i&&row){
        const a=base+row*(steps+1)+i-1,b=a-steps-1;
        index.push(b,a,b+1,b+1,a,a+1);
      }
    }
  }
  surface([[r-.018,0,.45],[r+.016,.22,.75],[r+.028,.75,.91],[r+.029,wall-.060,.98],[r,wall,.88]],opening,TAU-opening,false);
  surface([[r+.105,wall-.105,.72],[r+.113,wall-.020,.92],[r-.063,wall+.075,1.05],
    [r*.69,wall+rise*.43,1.05],[r*.41,wall+rise*.72,1.03],[.53,wall+rise,1.04]],0,TAU,true);
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(color,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(index);g.computeVertexNormals();g.computeBoundingSphere();
  const mesh=new T.Mesh(g,materials.felt);mesh.name='Bayin / terrain-seated felt and stitched roof panels';mesh.receiveShadow=true;
  return mesh;
}

function yurtDetails(k,style,ground,low){
  const {r,wall,rise,door,open}=style,cut=Math.asin(.56/r),n=low?15:28;
  const point=(a,rad,y)=>[Math.sin(a)*rad,y,-Math.cos(a)*rad];
  // Tension belts terminate at the frame; their slight height variation follows the felt.
  for(const [y,tint] of [[.28,willow],[.76,rope],[wall-.13,0x857052]])for(let i=0;i<n;i++){
    const a=cut+(TAU-2*cut)*i/n,b=cut+(TAU-2*cut)*(i+1)/n;
    const pt=(t)=>point(t,r+.045+.037*Math.sin(t*5)+.022*Math.cos(9*t),y+.020*Math.sin(t*3+y));
    k.beam('hardware',tint,pt(a),pt(b),.050,.055);
  }
  for(let i=0;i<(low?4:6);i++){
    const a=.43+i*(low?1.55:1.017);
    const points=[point(a,r+.11,wall+.015),point(a+.09,r*.69,wall+rise*.43+.03),
      point(a+.14,r*.41,wall+rise*.72+.044),point(a+.22,.55,wall+rise+.035)];
    for(let j=1;j<points.length;j++)k.beam('hardware',i%2?0x8d7861:rope,points[j-1],points[j],.041,.035);
  }
  const z=-Math.sqrt(r*r-.56*.56)-.018,sill=Math.max(ground(0,z),ground(.47,z),ground(-.47,z))+.07;
  k.slab('hardware',soot,[0,sill+.665,z+.19],[1.11,1.31,.067]);
  k.slab('hardware',willow,[0,sill-.054,z-.063],[1.28,.13,.43]);
  for(const side of [-1,1])k.slab('hardware',door,[side*.555,sill+.72,z],[.119,1.45,.22]);
  k.slab('hardware',door,[0,sill+1.43,z],[1.21,.145,.22]);
  const panelYaw=open?.93:0,across=Math.cos(panelYaw),swing=Math.sin(panelYaw);
  const panel=(u,y,out)=>[-.51+u*across-out*swing,sill+y,z-.082-u*swing-out*across];
  k.slab('hardware',door,panel(.51,.70,0),[1.02,1.29,.11],[0,panelYaw,0]);
  for(const h of [.38,.99])k.slab('hardware',0xaa885f,panel(.51,h,.064),[.87,.067,.052],[0,panelYaw,0]);
  if(!low)for(const a of [.2,.51,.82])k.slab('hardware',0x69513c,panel(a,.70,.062),[.021,.96,.020],[0,panelYaw,0]);
  if(open){
    k.slab('hardware',0x837156,panel(.91,.60,.082),[.054,.15,.044],[0,panelYaw,0]);
    for(const a of [-.82,.82])k.beam('hardware',willow,[a*.81,sill+.18,z+.14],[a,sill+.92,z+.32],.049);
  }
  const crown=wall+rise;
  k.round('hardware',0x8c7654,[0,crown-.075,0],[0,crown+.11,0],.538);
  k.round('hardware',0x615c53,[0,crown+.105,0],[0,crown+.134,0],.389);
  k.round('hardware',0x4c514c,[-.64,crown-.26,.38],[-.64,crown+.59,.38],.066);
  k.round('hardware',soot,[-.64,crown+.50,.38],[-.64,crown+.57,.38],.115);
}

function groundWear(T,ground,patches,low){
  const p=[],colors=[],indices=[],c=new T.Color();
  const n=low?13:20;
  for(const [cx,cz,a,b,kind] of patches){
    const start=p.length/3;
    for(let j=0;j<4;j++)for(let i=0;i<n;i++){
      const angle=i*TAU/n,rx=(j+.02)/3*(1+.11*Math.sin(angle*5+cx)),
        x=cx+a*rx*Math.cos(angle),z=cz+b*rx*Math.sin(angle);
      p.push(x,ground(x,z)+.027,z);
      c.setHex(kind==='skirt'?0x61573f:0x9b8d6c);
      c.multiplyScalar(.86+.14*Math.sin(angle*9+cz)**2);
      colors.push(c.r,c.g,c.b,[.59,.51,.33,0][j]);
      if(j){
        const u=start+(j-1)*n+i,v=start+(j-1)*n+(i+1)%n;
        indices.push(u,u+n,v,v,u+n,v+n);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,4));
  g.setIndex(indices);g.computeVertexNormals();
  const m=new T.Mesh(g,new T.MeshStandardMaterial({roughness:.98,vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide}));
  m.name='Bayin / occupied ground and worn threshold';m.receiveShadow=true;
  return m;
}

function stockade(k,ground,low){
  const rail=[[-11.1,9.5],[-7.4,10.8],[-4.28,12.5],[-1.1,12.1],[1.45,9.90],[2.16,6.7]];
  for(const [i,[x,z]] of rail.entries()){
    const y=ground(x,z);k.beam('hardware',willow,[x,y-.20,z],[x+.075,y+1.09,z-.04],.136,.095);
    if(i===0||i===4)continue;
    const [u,v]=rail[i-1],top=ground(u,v);
    for(const level of [.48,.91])k.beam('hardware',i%2?0x8d795c:0xa18a68,[u,top+level,v],[x,y+level,z],.091,.10);
    if(!low)k.beam('hardware',rope,[x-.18,y+.82,z],[x+.18,y+.94,z],.036);
  }
  const [x,z]=[-5.5,8.5],y=ground(x,z);
  k.slab('hardware',0x877959,[x,y+.22,z],[2.21,.25,.49],[0,.18,0]);
  for(const a of [-.92,.92])k.slab('hardware',willow,[x+a,y+.13,z],[.12,.31,.43]);
}

export function buildBayinYurtCamp(T,camp,{groundY,low=false}){
  const root=new T.Group(),texture=woolTexture(T,low);
  root.name='Bayin / seasonal herders’ camp';root.position.set(camp.x,camp.y,camp.z);root.rotation.y=camp.yaw;
  const materials={
    felt:new T.MeshStandardMaterial({vertexColors:true,roughness:.98,map:texture,bumpMap:low?null:texture,bumpScale:.065,side:T.DoubleSide}),
    hardware:new T.MeshStandardMaterial({vertexColors:true,roughness:.92}),
  };
  const k=assembly(T,materials,{segments:low?6:8});
  const ground=(x,z)=>groundY(camp.x+Math.cos(camp.yaw)*x+Math.sin(camp.yaw)*z,camp.z-Math.sin(camp.yaw)*x+Math.cos(camp.yaw)*z)-camp.y;
  const patches=[];
  for(const style of sizes){
    const {x,z,r,yaw}=style,y=ground(x,z),node=new T.Group();
    const cos=Math.cos(yaw),sin=Math.sin(yaw);
    const local=(u,v)=>ground(x+cos*u+sin*v,z-sin*u+cos*v)-y;
    node.name='Bayin / '+(style.open?'working ger with wood threshold':'pasture ger');
    node.position.set(x,y,z);node.rotation.y=yaw;
    node.add(shell(T,style,local,materials,low?20:40));
    const move=(p)=>[x+cos*p[0]+sin*p[2],y+p[1],z-sin*p[0]+cos*p[2]];
    const rotated={
      slab(mat,c,p,d,a){k.slab(mat,c,move(p),d,[0,yaw+(a?.[1]||0),0]);},
      round(mat,c,a,b,r){k.round(mat,c,move(a),move(b),r);},
      beam(mat,c,a,b,w,d){k.beam(mat,c,move(a),move(b),w,d);},
    };
    yurtDetails(rotated,style,local,low);root.add(node);
    patches.push([x,z,r+1.12,r+1.02,'skirt'],[x-Math.sin(yaw)*(r+1.28),z-Math.cos(yaw)*(r+1.28),1.49,2.52,'walk']);
  }
  stockade(k,ground,low);patches.push([-6.6,9.85,5.1,2.6,'walk']);
  const hardware=k.finish('Bayin / paired belts, wood frames, chimney caps and stock enclosure');
  if(!low)hardware.children[0].castShadow=true;
  root.add(hardware);
  root.add(groundWear(T,ground,patches,low));
  return root;
}
