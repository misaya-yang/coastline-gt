// Fitted to the donor lens openings in metres. Positive z is forward.
const center=[.646,.6395,1.756];
const rise=.924,tilt=-.394;
const frame=(side,u,v,d)=>[side*(center[0]+u),center[1]+rise*v,center[2]+tilt*v+d];
const sectors=56;

function builder(T){
 const rows=new Map();
 function face(name,points,coords){
  if(!rows.has(name))rows.set(name,{positions:[],uv:[]});
  const {positions,uv}=rows.get(name);
  for(let i=1;i+1<points.length;i++)for(const j of [0,i,i+1]){
   const q=points[j];
   positions.push(...q);
   if(coords)uv.push(...coords[j]);
   else uv.push(.5+(Math.abs(q[0])-center[0])/.205,.5+(q[1]-center[1])/(rise*.205));
  }
 }
 function turn(name,side,profile,{x=0,y=0,steps=sectors}={}){
  const angle=(n)=>2*Math.PI*n/steps;
  const at=([r,d],j)=>frame(side,x+Math.cos(angle(j))*r,y+Math.sin(angle(j))*r,d);
  for(let i=1;i<profile.length;i++)for(let j=0;j<steps;j++){
   const a=at(profile[i-1],j),b=at(profile[i-1],j+1),c=at(profile[i],j+1),d=at(profile[i],j);
   const polygon=profile[i][0]===0?[a,b,c]:profile[i-1][0]===0?[a,c,d]:[a,b,c,d];
   // Unwrap the spun shell around its axis. Preserve the seam at 2π
   // rather than flattening lip walls onto a front-view projection.
   const v=(i-1)/(profile.length-1),w=i/(profile.length-1),u=j/steps,t=(j+1)/steps;
   const coords=[[u,v],[t,v],[t,w],[u,w]];
   if(profile[i][0]===0)coords.pop();
   else if(profile[i-1][0]===0)coords.splice(1,1);
   if(side<0){polygon.reverse();coords.reverse();}
   face(name,polygon,coords);
  }
 }
 function finish(){
  return [...rows].map(([name,{positions,uv}])=>{
   const geometry=new T.BufferGeometry();
   geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
   geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
   geometry.computeVertexNormals();
   if(name==='polished reflector bowl'){
    // The spun bowl curves continuously from ring to ring. Preserve the
    // mesh profile while shading the metal as a continuous reflector.
    const normal=geometry.attributes.normal,axis=new T.Vector3();
    for(let vertex=0;vertex<normal.count;vertex++){
     const x=positions[vertex*3],u=Math.abs(x)-center[0];
     const v=(positions[vertex*3+1]-center[1])/rise;
     axis.set(-Math.sign(x)*u*21.5,-(tilt+21.5*v)/rise,1).normalize();
     normal.setXYZ(vertex,axis.x,axis.y,axis.z);
    }
   }
   geometry.computeBoundingSphere();
   return [name,geometry];
  });
 }
 return {face,turn,finish};
}

function flutes(kit,side){
 // Moulded bars cover selected sectors of the inner glass. A wider clear
 // window and a shallow counter-rake below it keep the bulb identifiable.
 for(let i=-13;i<=13;i++){
  const x=i*.0067,h=Math.sqrt(.0925**2-x*x);
  const width=i%3===0?.00178:.00127;
  const upper=i<3?h*.89:h*.80;
  const split=.012+.18*x;
  function bar(first,last,shift,depth){
   const point=(dx,y,h)=>frame(side,x+dx+(y-first)*shift,y,depth+h-.09*x*x);
   kit.face('inner optical flutes',[
    point(-width,first,0),point(0,first,.0021),point(0,last,.0021),point(-width,last,0)
   ]);
   kit.face('inner optical flutes',[
    point(0,first,.0021),point(width,first,0),point(width,last,0),point(0,last,.0021)
   ]);
  }
  if(upper>split+.012)bar(split,upper,.011,.0170);
  const lower=-h*.91;
  if(lower<split-.035)bar(lower,split-.026,-.03,.0177);
 }
}

function lamp(kit,side){
 kit.turn('lens retaining seal',side,[[.102,-.003],[.100,.005],[.0955,.009],[.092,.005],[.092,-.003]]);
 kit.turn('rolled retaining flange',side,[[.0955,.006],[.0935,.008],[.090,.004],[.089,-.004]]);
 // The cup uses a concave set of polished facets and an independent
 // rolled aperture. Its bore closes around the separate bulb socket.
 kit.turn('polished reflector bowl',side,[[.090,-.004],[.087,-.008],[.077,-.024],
  [.064,-.044],[.049,-.062],[.034,-.075],[.020,-.083],[.013,-.086]]);
 kit.turn('bulb socket and fasteners',side,[[.014,-.087],[.013,-.083],[.009,-.080],
  [.0083,-.074],[.0058,-.071],[0,-.071]],{steps:24});
 kit.turn('clear halogen capsule',side,[[.0059,-.074],[.0070,-.060],[.0071,-.040],
  [.0063,-.030],[.0039,-.024],[0,-.022]],{steps:24});
 kit.turn('bulb filament and shield',side,[[.0018,-.069],[.0028,-.051],[.0057,-.040],
  [.0050,-.035],[.0029,-.036],[0,-.038]],{steps:18});
 for(const u of [-.003,.003])kit.turn('bulb filament and shield',side,
  [[.0007,-.071],[.0008,-.052],[0,-.047]],{x:u,y:-.001,steps:7});
 for(const [x,y] of [[-.078,.044],[.075,.044],[0,-.089]]){
  kit.turn('bulb socket and fasteners',side,
   [[.0031,.000],[.0031,.0045],[.0021,.0053],[0,.0053]],{x,y,steps:10});
 }
 flutes(kit,side);
}

function keepIndices(geometry,indices){
 const copy=geometry.clone();copy.setIndex(indices);
 return copy;
}

export function refit930Headlamps(T,body){
 const covers=[];
 const shell=body.map(({g,m})=>{
  if(m!==5&&m!==9)return {g,m};
  const position=g.attributes.position,original=g.index.array,rest=[],round=[];
  for(let i=0;i<original.length;i+=3){
   const ids=[original[i],original[i+1],original[i+2]];
   const headlamp=ids.every(j=>Math.abs(position.getX(j))>.49&&Math.abs(position.getX(j))<.80&&
    position.getY(j)>.5&&position.getZ(j)>1.59);
   (headlamp?round:rest).push(...ids);
  }
  if(m===5&&round.length)covers.push(keepIndices(g,round));
  return {g:keepIndices(g,rest),m};
 });
 const kit=builder(T);
 if(covers.length){
  lamp(kit,1);lamp(kit,-1);
 }
 return {shell,covers,parts:kit.finish()};
}

export function make930Headlamps(T,{covers,parts}){
 const mount=new T.Group();mount.name='930 / recessed round headlamp optics';
 function steel(name,color,roughness,metalness,envMapIntensity){
  return new T.MeshStandardMaterial({name,color,roughness,metalness,envMapIntensity,side:T.DoubleSide});
 }
 function glass(name,color,opacity,roughness){
  return new T.MeshPhysicalMaterial({name,color,roughness,metalness:0,ior:1.50,
   clearcoat:.72,clearcoatRoughness:.12,envMapIntensity:.96,side:T.DoubleSide,
   transparent:true,opacity,depthWrite:false,forceSinglePass:true});
 }
 const surfaces={
  'lens retaining seal':steel('Moulded lens seal',0x1a1c1d,.83,.035,.48),
  'rolled retaining flange':steel('Satin rolled reflector flange',0x9ba3a1,.38,.68,.87),
  'polished reflector bowl':steel('Spun silver reflector',0xd0d9da,.278,.72,1.04),
  'bulb socket and fasteners':steel('Nickel and zinc bulb hardware',0xadb0aa,.39,.71,.76),
  'clear halogen capsule':glass('Clear halogen envelope',0xf0e6ce,.34,.18),
  'bulb filament and shield':steel('Tungsten and pressed bulb shield',0xa3977d,.35,.53,.88),
  'inner optical flutes':glass('Moulded optical prism facets',0xe8eeee,.24,.255)
 };
 const outer=glass('Raked clear headlamp cover',0xdbebed,.16,.18);
 for(const [name,geometry] of parts){
  const mesh=new T.Mesh(geometry,surfaces[name]);mesh.name='930 / '+name;
  if(mesh.material.transparent)mesh.renderOrder=1;
  mount.add(mesh);
 }
 for(const geometry of covers){
  const mesh=new T.Mesh(geometry,outer);mesh.name='930 / raked clear headlamp cover';mesh.renderOrder=2;
  mount.add(mesh);
 }
 return mount;
}
