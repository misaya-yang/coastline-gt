// Original, procedural opponents. Meters, positive Z forward.
// Five coachwork passes, one instanced wheel pass, one contact shadow per car.
const sat=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
const num=(n,f=0)=>Number.isFinite(n)?n:f;
const mix=(a,b,t)=>a+(b-a)*t;
const tau=Math.PI*2;
const paints=[0xa4372c,0x36705e,0x3f5982];
// Sections are [lengthwise station, half width, fender height, deck height].
// Proportions are intentionally distinct: rounded fastback, low wedge, touring coupe.
const styles=[
 {skin:[[-2.13,.70,.54,.61],[-2.03,.84,.61,.65],[-1.60,.94,.69,.67],[-1.08,.95,.73,.69],[-.37,.89,.66,.68],[.45,.87,.65,.68],[1.17,.92,.70,.65],[1.83,.82,.55,.58],[2.04,.72,.48,.53],[2.12,.62,.45,.49]],cab:[-1.52,-.57,.43,1.05,.69,.57,1.24,1.18],axles:[-1.13,1.17],radius:.322,spoiler:1},
 {skin:[[-2.04,.84,.58,.66],[-1.89,.94,.64,.69],[-1.29,.96,.65,.66],[-.72,.91,.58,.61],[.12,.87,.54,.59],[.95,.88,.60,.57],[1.52,.88,.52,.54],[2.02,.79,.42,.45],[2.16,.65,.38,.41]],cab:[-1.36,-.57,.25,.94,.67,.54,1.09,1.065],axles:[-1.22,1.22],radius:.324,spoiler:0},
 {skin:[[-2.26,.70,.52,.59],[-2.14,.87,.64,.69],[-1.64,.96,.69,.73],[-1.25,.97,.70,.72],[-.49,.92,.66,.71],[.48,.90,.68,.71],[1.23,.93,.72,.73],[1.90,.87,.58,.64],[2.18,.78,.51,.54],[2.26,.64,.48,.51]],cab:[-1.77,-.70,.46,1.19,.71,.58,1.31,1.25],axles:[-1.245,1.23],radius:.333,spoiler:2}
];
function section(rows,z){
 for(let k=1;k<rows.length;k++)if(z<=rows[k][0]){
  const a=rows[k-1],b=rows[k],u=sat((z-a[0])/(b[0]-a[0]));
  return [mix(a[1],b[1],u),mix(a[2],b[2],u),mix(a[3],b[3],u)];
 }
 return rows.at(-1).slice(1);
}
function geomBag(T){
 const ps=[],cs=[],indices=[];
 const white=new T.Color(0xffffff),color=new T.Color();
 function vertex(p,tint){
  if(tint===undefined)color.copy(white);else color.set(tint);
  ps.push(...p);cs.push(color.r,color.g,color.b);
 }
 function patch(f,nu,nv,tint,out){
  const i0=ps.length/3, du=f(.56,.48),dv=f(.48,.56),o=f(.48,.48);
  const ax=du[0]-o[0],ay=du[1]-o[1],az=du[2]-o[2],bx=dv[0]-o[0],by=dv[1]-o[1],bz=dv[2]-o[2];
  const reverse=out&&((ay*bz-az*by)*out[0]+(az*bx-ax*bz)*out[1]+(ax*by-ay*bx)*out[2])<0;
  for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++)vertex(f(i/nu,j/nv),tint);
  for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){
   const a=i0+j*(nu+1)+i,b=a+nu+1;
   if(reverse)indices.push(a,b,b+1,a,b+1,a+1);else indices.push(a,a+1,b+1,a,b+1,b);
  }
 }
 function quad(a,b,c,d,tint,out){
  patch((u,v)=>[0,1,2].map(i=>mix(mix(a[i],b[i],u),mix(d[i],c[i],u),v)),1,1,tint,out);
 }
 function box(x,y,z,w,h,l,tint){
  const p=(a,b,c)=>[x+a*w/2,y+b*h/2,z+c*l/2];
  for(const s of [-1,1]){
   quad(p(-1,-1,s),p(1,-1,s),p(1,1,s),p(-1,1,s),tint,[0,0,s]);
   quad(p(-1,s,-1),p(1,s,-1),p(1,s,1),p(-1,s,1),tint,[0,s,0]);
   quad(p(s,-1,-1),p(s,1,-1),p(s,1,1),p(s,-1,1),tint,[s,0,0]);
  }
 }
 function finish(){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(ps,3));
  g.setAttribute('color',new T.Float32BufferAttribute(cs,3));g.setIndex(indices);
  g.computeVertexNormals();g.computeBoundingSphere();return g;
 }
 return {vertex,indices,patch,quad,box,finish};
}
function coachwork(T,f,styleIndex){
 const paint=geomBag(T),trim=geomBag(T),glass=geomBag(T),lamp=geomBag(T),stop=geomBag(T);
 const [a,b,c,d,baseW,roofW,roofRear,roofFront]=f.cab;
 const zr=f.skin[0][0],zf=f.skin.at(-1)[0];
 const deck=(z,x)=>{
  const [w,edge,mid]=section(f.skin,z);
  return mix(mid,edge,sat(Math.abs(x/w))**2);
 };
 const herring=(z,w)=>{
  const v=Math.min(...f.axles.map(ax=>Math.abs(ax-z)));
  return w*.96+.031*Math.exp(-((v/.37)**2));
 };
 const rings=[];
 const archRange=f.radius+.073;
 const zs=[...f.skin.map(s=>s[0])];
 for(const axle of f.axles)for(let k=-5;k<=5;k++)zs.push(axle+k*archRange/5);
 for(const z of [...new Set(zs)].sort((u,v)=>u-v)){
  const [w,ed,mid]=section(f.skin,z),near=Math.min(...f.axles.map(ax=>Math.abs(ax-z)));
  const lower=.177+(2*f.radius-.108)*Math.sqrt(Math.max(0,1-(near/archRange)**2));
  const shoulder=Math.max(ed,lower+.042),fl=herring(z,w);
  const half=[[fl*.955,lower,z],[fl*1.018,mix(lower,shoulder,.40),z],
   [fl*1.029,mix(lower,shoulder,.78),z],[fl,shoulder,z],[fl*.87,mix(mid,shoulder,.79)+.010,z],
   [fl*.60,mix(mid,shoulder,.39)+.012,z],[fl*.29,mix(mid,shoulder,.09)+.006,z]];
  rings.push([...half,[0,mid,z],...half.slice().reverse().map(p=>[-p[0],p[1],p[2]])]);
 }
 const span=rings[0].length;
 for(let j=0;j<rings.length;j++){
  for(let i=0;i<span;i++){
   const [x,y,z]=rings[j][i];
   paint.vertex([x,y,z],0xffffff);
   if(j<rings.length-1&&i<span-1){const v=j*span+i;paint.indices.push(v,v+1,v+span+1,v,v+span+1,v+span);}
  }
  if(j<rings.length-1)for(const side of [0,span-1]){
   const p=rings[j][side],q=rings[j+1][side],sx=Math.sign(p[0]);
   trim.quad(p,q,[q[0]-sx*.038,q[1]-.017,q[2]],[p[0]-sx*.038,p[1]-.017,p[2]],0x191d1f,[sx,0,0]);
  }
 }
 // Body ends, short chamfered lips, air openings and subtly inset bump strips.
 for(const [ring,z,sign] of [[rings[0],zr,-1],[rings.at(-1),zf,1]]){
  for(let i=0;i<span-1;i++){
   const p=ring[i],q=ring[i+1],a=[p[0]*.94,.23,z],b=[q[0]*.94,.23,z];
   if((p[1]+q[1])*.5>.234)paint.quad(p,q,b,a,0xf4f4f4,[0,0,sign]);
  }
  const w=section(f.skin,z)[0];
  trim.box(0,.253,z+sign*.008,w*1.72,.120,.036,0x181b1b);
  trim.box(0,.197,z+sign*.017,w*1.60,.024,.044,0x38383a);
  if(sign===1){
   const vents=styleIndex===0?4:styleIndex===1?6:5;
   for(let k=0;k<vents;k++)trim.box(0,.232+k*.014,z+.032,w*(styleIndex===1?.99:1.16),.004,.012,0x494b4b);
  }
 }
 trim.box(0,.255,0,1.43,.142,(zf-zr)*.88,0x272724);
 // Arch skirts sit between the wheel openings rather than crossing the tyre.
 for(const s of [-1,1]){
  const span=Math.abs(f.axles[1]-f.axles[0])-2*archRange-.02;
  trim.box(s*.846,.209,(f.axles[0]+f.axles[1])/2,.052,.062,span,0x202323);
  // Bullet mirrors and their mounts, small enough not to read like handle blocks.
  trim.box(s*baseW,.775,c+.20,.15,.044,.064,0x202426);
  const x=s*(baseW+.132),z=c+.16,y=.813+(roofFront-1.065)*.33;
  paint.patch((u,v)=>{
    const p=u*tau,t=(v-.5)*Math.PI;return [x+Math.cos(p)*Math.cos(t)*.103,y+Math.sin(t)*.053,z+Math.sin(p)*Math.cos(t)*.076];
  },10,6,0xffffff,[-1,0,0]);
  trim.box(x,y,z-.070,.137,.061,.008,0x707c83);
 }
 const roof=(u,z)=>{
  const v=sat((z-b)/(c-b));return [u*roofW,mix(roofRear,roofFront,v)+.032*(1-u*u)+.033*Math.sin(v*Math.PI),z];
 };
 paint.patch((u,v)=>roof(2*u-1,mix(b,c,v)),8,7,0xffffff,[0,1,0]);
 const sill=(s,z,w=baseW)=>[s*w,deck(z,s*w)+.007,z];
 function window(which){
  const rear=which===-1,z0=rear?a:d,z1=rear?b:c,frame=(u,v)=>{
   const p=sill(u,z0),q=roof(u,z1),z=mix(z0,z1,v),x=mix(p[0],q[0],v);
   return [x,Math.max(deck(z,x)+.007,mix(p[1],q[1],v))+.025*(1-u*u)*Math.sin(Math.PI*v),z];
  };
  const glazing=rear?0x454f57:0x3e4a53;
  glass.patch((u,v)=>frame(mix(-.943,.943,u),mix(.065,.965,v)),8,5,glazing,[0,1,which]);
  for(const s of [-1,1])paint.patch((u,v)=>frame(s*mix(.94,1,u),v),1,5,0xffffff,[0,1,which]);
  for(const v of [0,.965])trim.patch((u,t)=>frame(mix(-.946,.946,u),mix(v,Math.min(v+.07,1),t)),8,1,0x202527,[0,1,which]);
 }
 window(-1);window(1);
 for(const s of [-1,1]){
  const rails=(z,t)=>{
   const low=sill(s,z),high=roof(s,z);
   return [mix(low[0],high[0],t)+s*.016*Math.sin(Math.PI*t),mix(low[1],high[1],t),z];
  };
  const pillar=styleIndex===2?.13:-.06;
  for(const [f0,f1] of [[0,.56-pillar],[.613-pillar,1]]){
   glass.patch((u,v)=>rails(mix(b,c,mix(f0,f1,u)),mix(.09,.957,v)),6,3,0x394b57,[s,0,0]);
  }
  paint.patch((u,v)=>rails(mix(b,c,mix(.55-pillar,.625-pillar,u)),v),2,4,0xffffff,[s,0,0]);
  trim.patch((u,v)=>rails(mix(b,c,u),mix(0,.107,v)),8,1,0x252829,[s,0,0]);
  trim.patch((u,v)=>rails(mix(b,c,u),mix(.938,1,v)),8,1,0x252829,[s,0,0]);
  for(const [z0,z1] of [[a,b],[d,c]])paint.patch((u,v)=>{
   const z=mix(z0,z1,u),p=sill(s,z),q=roof(s,z1);
   const x=mix(s*baseW,q[0],u),top=Math.max(deck(z,x)+.007,mix(sill(s,z0)[1],q[1],u));
   return [mix(p[0],x,v)+s*.016*u*Math.sin(Math.PI*v),mix(p[1],top,v),z];
  },6,4,0xffffff,[s,0,0]);
  // Recessed grip and a fine rocker line.
  const zh=mix(b,c,.19),[w,e]=section(f.skin,zh);
  trim.box(s*w*.977,e-.067,zh,.016,.019,.157,0x383b3b);
 }
 function badge(bag,x,y,z,w,h,tint,sign,slant=0){
  bag.quad([x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z+slant],[x-w/2,y+h/2,z+slant],tint,[0,0,sign]);
 }
 for(const s of [-1,1]){
  const lx=s*(styleIndex===0?.42:styleIndex===1?.465:.448);
  if(styleIndex===0){
   function disc(dst,r,z,tint){
    dst.patch((u,v)=>[lx+Math.cos(u*tau)*r*v,.431+Math.sin(u*tau)*r*.66*v,z-Math.sin(u*tau)*r*.39*v],16,1,tint,[0,0,1]);
   }
   disc(trim,.122,zf+.011,0x30373b);disc(lamp,.104,zf+.017,0xffe9c8);
  }else{
   badge(trim,lx,.397+(styleIndex===2?.060:0),zf+.009,.322,.102,0x22272e,1,-.028);
   badge(lamp,lx,.401+(styleIndex===2?.060:0),zf+.015,.290,.071,0xe6eff6,1,-.023);
   badge(lamp,lx,.377+(styleIndex===2?.060:0),zf+.019,.280,.012,0xffd990,1);
  }
  const ty=styleIndex===1?.465:.477,tw=styleIndex===2?.37:.33;
  badge(trim,s*.483,ty,zr-.012,tw+.06,.135,0x242327,-1);
  badge(lamp,s*.483,ty+.028,zr-.019,tw+.003,.038,0xb04429,-1);
  badge(stop,s*.483,ty-.022,zr-.022,tw,.052,0xe4937d,-1);
  badge(lamp,s*.502,ty+.052,zr-.025,tw*.83,.006,0xdf986e,-1);
  badge(lamp,s*.57,ty-.053,zr-.022,.080,.017,0xccd1c2,-1);
  if(styleIndex===0){
   paint.box(s*.65,.642,zr+.21,.102,.126,.37,0xd3d3d3);
   trim.box(s*.74,.738,zr+.11,.051,.026,.52,0x242428);
  }
  // Visible exhaust tips with dark throat and metallic circumference.
  const px=styleIndex===1?s*.57:s*.55,py=.205;
  for(const [r,z,tint] of [[.049,zr-.039,0x7d7e7e],[.036,zr-.043,0x151618]]){
   trim.patch((u,v)=>[px+Math.cos(tau*u)*r*v,py+Math.sin(tau*u)*r*v,z],12,1,tint,[0,0,-1]);
  }
 }
 trim.box(0,.437,zr-.022,.316,.126,.023,0x28282b);
 badge(lamp,0,.436,zr-.038,.277,.090,0xa2a599,-1);
 trim.box(0,.426,zr-.041,.188,.010,.006,0x616d71);
 if(f.spoiler===1){paint.box(0,.746,zr+.24,1.495,.046,.489,0xe8e8e8);trim.box(0,.741,zr+.025,1.47,.050,.069,0x222428);}
 if(f.spoiler===2){paint.box(0,.737,zr+.145,1.42,.058,.184,0xe7e7e7);trim.box(0,.698,zr+.188,1.31,.024,.095,0x292a2b);}
 return [paint.finish(),trim.finish(),glass.finish(),lamp.finish(),stop.finish()];
}
const resourceCache=new WeakMap();
function resources(T){
 if(resourceCache.has(T))return resourceCache.get(T);
 const wheel=geomBag(T),segments=24;
 // The visible crowns, tread shoulders, sidewall, rim face, inset web,
 // lug cover and five actual spokes are one indexed draw for four wheels.
 const tyre=[[-.136,.241],[-.137,.289],[-.112,.314],[-.080,.324],[.080,.324],[.112,.314],[.137,.289],[.136,.241]];
 function rings(rows,tint,flip=false){
  for(let j=0;j<rows.length-1;j++){
   const [xa,ra]=rows[flip?j+1:j],[xb,rb]=rows[flip?j:j+1];
   wheel.patch((u,v)=>[mix(xa,xb,v),Math.cos(tau*u)*mix(ra,rb,v),Math.sin(tau*u)*mix(ra,rb,v)],segments,1,tint);
  }
 }
 rings(tyre,0x28272c);
 for(const s of [-1,1]){
  rings([[s*.136,.247],[s*.143,.227],[s*.126,.214],[s*.108,.197]],0xb1bbc4,s<0);
  rings([[s*.104,.201],[s*.102,0]],0x363d41,s<0);
  rings([[s*.143,.068],[s*.150,.041],[s*.150,0]],0x8a969e,s<0);
  for(let n=0;n<5;n++){
   const angle=n*tau/5,u=Math.cos(angle),v=Math.sin(angle);
   const p=(r,h,x)=>[s*x,u*r-v*h,v*r+u*h];
   wheel.quad(p(.053,-.032,.147),p(.226,-.020,.149),p(.226,.038,.149),p(.053,.026,.147),0xa0a7a9,[s,0,0]);
   wheel.quad(p(.053,-.032,.147),p(.226,-.020,.149),p(.225,-.023,.131),p(.053,-.032,.130),0x616a72,[0,-v,u]);
  }
 }
 const rgba=new Uint8Array(48*64*4);
 for(let j=0;j<64;j++)for(let i=0;i<48;i++){
  const x=((i+.5)/48-.5)*2.9,z=((j+.5)/64-.5)*5.3;
  let q=.56*Math.exp(-1.4*((x/.85)**4+(z/1.97)**6));
  for(const iz of [-1.20,1.20])q+=.28*Math.exp(-((Math.abs(x)-.79)**2/.054+(z-iz)**2/.125));
  rgba[(j*48+i)*4+3]=Math.round(255*sat(q,0,.79));
 }
 const shadowMap=new T.DataTexture(rgba,48,64);
 shadowMap.minFilter=shadowMap.magFilter=T.LinearFilter;shadowMap.needsUpdate=true;
 const geo=new T.PlaneGeometry(2.9,5.3);geo.rotateX(-Math.PI/2);
 const res={
  bodies:styles.map((f,i)=>coachwork(T,f,i)),wheel:wheel.finish(),shadow:geo,
  trim:new T.MeshStandardMaterial({vertexColors:true,roughness:.57,metalness:.38}),
  glass:new T.MeshPhysicalMaterial({vertexColors:true,roughness:.22,metalness:.12,clearcoat:.82,clearcoatRoughness:.15,envMapIntensity:.93}),
  lens:new T.MeshStandardMaterial({vertexColors:true,roughness:.27,metalness:.08,envMapIntensity:1.1}),
  tyre:new T.MeshStandardMaterial({vertexColors:true,roughness:.68,metalness:.2}),
  contact:new T.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-3,toneMapped:false}),
 };
 resourceCache.set(T,res);return res;
}

export function createRivalCars(T,scene,specs){
 const roster=specs??paints.map((color,i)=>({id:i,color}));
 const rig=new T.Group();rig.name='Opponents | exterior';rig.visible=false;scene.add(rig);
 if(!roster.length)return {setRaceCourse(){return Promise.resolve(false)},setVisible(){},setRallyCourse(){return Promise.resolve(false)},update(){}};
 const {bodies,wheel,shadow,lens,trim,glass,tyre,contact}=resources(T);
 const entries=new Map();
 for(const [i,spec] of roster.entries()){
  const id=spec.id??i,index=i%styles.length,f=styles[index],body=bodies[index];
  const root=new T.Group();root.name='Rival | '+id;root.visible=false;root.userData.rivalId=id;rig.add(root);
  const plane=new T.Group();root.add(plane);
  const shade=new T.Mesh(shadow,contact);shade.position.y=.010;shade.renderOrder=1;plane.add(shade);
  const shell=new T.Group();plane.add(shell);
  const color=spec.color??paints[index];
  const lacquer=new T.MeshPhysicalMaterial({color,vertexColors:true,roughness:.35,metalness:.57,clearcoat:.94,clearcoatRoughness:.096,envMapIntensity:1.20});
  const brakes=new T.MeshStandardMaterial({color:0xc82a21,vertexColors:true,roughness:.40,emissive:0xff1c09,emissiveIntensity:.16});
  for(const [j,mat] of [lacquer,trim,glass,lens,brakes].entries()){
   const o=new T.Mesh(body[j],mat);o.receiveShadow=j!==2;o.castShadow=j===0;shell.add(o);
  }
  const wheels=new T.InstancedMesh(wheel,tyre,4);wheels.name='Rival | four wheel instances';wheels.instanceMatrix.setUsage(T.DynamicDrawUsage);
  wheels.receiveShadow=true;plane.add(wheels);
  entries.set(id,{root,plane,shade,shell,lacquer,brakes,wheels,f,color,spin:0,bounded:false,lastX:NaN,lastZ:NaN,lastYaw:0});
 }
 let rallyRequested=false,pending=null,generation=0,highRequested=false;
 const showRally=(v,active)=>{
  const on=!!(active&&v.rally),hi=!!(!on&&highRequested&&v.near&&v.nearShown);
  v.shell.visible=v.wheels.visible=!on&&!hi;
  if(v.near)v.near.origin.visible=hi;
  if(v.rally)v.rally.origin.visible=on;
  v.shade.material=hi&&v.near.contact?v.near.contact:contact;
 };
 const pos=new T.Vector3(),scale=new T.Vector3(),matrix=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(0,0,0,'YXZ');
 return {
  setRallyCourse(id){
   generation++;highRequested=false;rallyRequested=id==='bayin';
   for(const v of entries.values())showRally(v,rallyRequested);
   if(!rallyRequested)return Promise.resolve(false);
   if(!pending)pending=import('../../assets/rally/loader.mjs').then(async mod=>{
    const kits=await mod.loadRallyKits(T);
    const mounted=Array.from(entries.values(),(v,i)=>[v,mod.buildRallyKit(T,kits[i%kits.length])]);
    for(const [v,kit] of mounted){v.rally=kit;v.plane.add(kit.origin);showRally(v,rallyRequested)}
    return true;
   }).catch(()=>{pending=null;return false}); // Original rivals stay drawable if any optional asset fails.
   return pending;
  },
  async setRaceCourse(id,player,{fidelity=true,day=false}={}){
   if(id==='bayin')return this.setRallyCourse(id);
   const ticket=++generation;rallyRequested=false;highRequested=false;
   for(const v of entries.values())showRally(v,false);
   let timer=0;const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('rival detail timed out')),10000)});
   try{
    const m=await Promise.race([import('../../assets/rivals/loader.mjs'),deadline]),ids=m.rosterFor(id,player);
    const night=id==='akina'&&!day;
    const finishes=fidelity?await Promise.race([import('../../assets/rivals/finish.mjs'),deadline]):null;
    const bundles=await Promise.race([Promise.all(Array.from(entries.values(),async(v,i)=>{
     const model=ids[i%ids.length],near=v.near;
     return [v,near?.id===model&&near.fidelity===fidelity&&near.night===night?null:await m.loadRival(T,model)];
    })),deadline]);
    if(ticket!==generation)return false;
    const pairs=bundles.map(([v,b])=>{
     if(!b)return [v,v.near];
     const kit=m.mountRival(T,b,{finish:finishes,night});
     if(finishes)kit.contact=finishes.rivalContactFinish(T,b.id,b.axle,contact);
     return [v,kit];
    });
    highRequested=true;
    for(const [v,kit] of pairs){
     if(v.near!==kit){
      if(v.near){v.plane.remove(v.near.origin);v.near.dispose();}
      v.near=kit;v.plane.add(kit.origin);
     }
     v.nearShown=true;showRally(v,false);
    }return true;
   }catch{return false;}finally{clearTimeout(timer)}
  },
  diagnostics(){
   return Array.from(entries,([id,v])=>({id,source:v.rally?.origin.visible?'rally':v.near?.origin.visible?v.near.id:'distance',
    fidelity:!!(v.near?.origin.visible&&v.near.fidelity)}));
  },
  cancelPending(){generation++;rallyRequested=false;highRequested=false;for(const v of entries.values())showRally(v,false);},
  setVisible(value){
   rig.visible=Boolean(value);
   if(!value)for(const v of entries.values()){v.lastX=NaN;v.root.visible=false;}
  },
  update(rivals,dt=0,eye){
   const frame=sat(num(dt),0,.15);
   for(const a of rivals){
    const entry=entries.get(a.id);if(!entry)continue;
    const p=a.state??a;
    if(![p.x,p.y,p.z,p.yaw].every(Number.isFinite)){entry.root.visible=false;entry.lastX=NaN;continue;}
    const {root,plane,shell,brakes,wheels,f}=entry;
    if(a.color!=null&&a.color!==entry.color){entry.lacquer.color.set(a.color);entry.color=a.color;}
    root.visible=p.visible!==false;root.position.set(p.x,p.y,p.z);root.rotation.y=p.yaw;
    plane.rotation.set(-sat(num(p.roadPitch,num(p.pitch)),-.45,.45),0,sat(num(p.roadBank,num(p.bank)),-.37,.37));
    shell.rotation.x=-sat(num(p.accel)*.0015,-.021,.021);
    shell.rotation.z=sat(num(p.roll,num(p.lateralAccel)*.0026),-.032,.032);
    brakes.emissiveIntensity=.16+2.25*sat(num(p.brake,num(p.braking)));
    // Roll from displacement, not a speed HUD value: pause visibly stops
    // the wheels and neither a handbrake slide nor a respawn fakes forward roll.
    const speed=num(p.speed);
    const dx=p.x-entry.lastX,dz=p.z-entry.lastZ;
    if(frame>0&&Number.isFinite(dx)&&Math.hypot(dx,dz)<.85+Math.abs(speed)*frame*2){
     const arc=Math.atan2(Math.sin(p.yaw-entry.lastYaw),Math.cos(p.yaw-entry.lastYaw)),heading=p.yaw-arc*.5;
     const ahead=dx*Math.sin(heading)+dz*Math.cos(heading);
     entry.spin=(entry.spin+ahead/f.radius)%tau;
    }else entry.spin=0;
    entry.lastX=p.x;entry.lastZ=p.z;entry.lastYaw=p.yaw;
    const turn=-sat(num(p.steer),-.6,.6);
    if(highRequested&&entry.near){
     if(eye&&Number.isFinite(eye.x)&&Number.isFinite(eye.z)){
      const d=(p.x-eye.x)**2+(p.z-eye.z)**2;const show=d<(entry.nearShown?76*76:61*61);
      if(show!==entry.nearShown){entry.nearShown=show;showRally(entry,false);}
     }
     if(entry.nearShown){entry.near.update(shell.rotation.x,shell.rotation.z,entry.spin*f.radius,turn,sat(num(p.brake,num(p.braking))));continue}
    }
    if(entry.rally?.origin.visible){entry.rally.update({roll:shell.rotation.z,pitch:shell.rotation.x,spin:entry.spin*f.radius/Math.max(.2,entry.rally.wheels[0].pivot.position.y),turn,brake:sat(num(p.brake,num(p.braking)))});continue}
    let i=0;
    for(const z of f.axles){
     const [width]=section(f.skin,z),x=width-.118;
     for(const side of [-1,1]){
      pos.set(side*x,f.radius,z);e.set(entry.spin,z>0?turn:0,0,'YXZ');q.setFromEuler(e);
      scale.set(1,f.radius/.324,f.radius/.324);matrix.compose(pos,q,scale);wheels.setMatrixAt(i++,matrix);
     }
    }
    wheels.instanceMatrix.needsUpdate=true;
    if(!entry.bounded){wheels.computeBoundingSphere();wheels.boundingSphere.radius+=.16;entry.bounded=true;}
   }
  },
 };
}
