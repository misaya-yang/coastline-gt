// The survey sample uses Utah SR-24. Keep the fictional route art in the
// base circuit and replace only the freestanding launch marker in this scene.
function removeBaseMarker(T,track,x,z){
 const plaque=track.root.getObjectByName('Direction plaques and curve chevrons');
 const index=plaque?.geometry.index,position=plaque?.geometry.attributes.position;
 if(!index||!position)return false;
 const {array}=index;
 let old=-1;
 // The base atlas emits one indexed quad per plaque.
 for(let i=0;i<array.length;i+=6){
  const a=array[i],b=array[i+2];
  const midpointX=(position.getX(a)+position.getX(b))*.5;
  const midpointZ=(position.getZ(a)+position.getZ(b))*.5;
  if(Math.hypot(midpointX-x,midpointZ-z)<.06){old=i;break;}
 }
 if(old<0)return false;
 const remaining=new array.constructor(array.length-6);
 remaining.set(array.subarray(0,old));
 remaining.set(array.subarray(old+6),old);
 plaque.geometry.setIndex(new T.BufferAttribute(remaining,1));
 const components=new Set(['Road sign posts','Back folded sign plates','Sign mount clips',
  'Sign face hardware','Fold edges of traffic signs','Cast concrete footings','Sign mounting U-bars']);
 const m=new T.Matrix4(),p=new T.Vector3(),ink=new T.Color();
 track.root.updateWorldMatrix(true,true);
 track.root.traverse(mesh=>{
  if(!mesh.isInstancedMesh||!components.has(mesh.name))return;
  const initial=mesh.count;
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,m);
   p.setFromMatrixPosition(m).applyMatrix4(mesh.matrixWorld);
   if(Math.hypot(p.x-x,p.z-z)>1.12)continue;
   const last=--mesh.count;
   if(last===i)break;
   mesh.getMatrixAt(last,m);
   mesh.setMatrixAt(i,m);
   if(mesh.instanceColor){mesh.getColorAt(last,ink);mesh.setColorAt(i,ink);}
   i--;
  }
  if(mesh.count===initial)return;
  mesh.instanceMatrix.needsUpdate=true;
  if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  mesh.computeBoundingSphere();
 });
 return true;
}

function sheeting(T,wet){
 const c=typeof OffscreenCanvas==='function'?new OffscreenCanvas(384,384):
  typeof document!=='undefined'?document.createElement('canvas'):null;
 if(!c)return null;
 c.width=384;c.height=384;
 const g=c.getContext('2d');
 if(!g)return null;
 g.fillStyle='#242625';g.fillRect(0,0,384,384);
 // Original tracing of the two-digit UDOT beehive legend.
 g.fillStyle='#e9e5d4';
 g.beginPath();g.moveTo(31,332);
 g.quadraticCurveTo(26,320,46,302);g.quadraticCurveTo(38,290,60,270);
 g.quadraticCurveTo(52,257,74,239);g.quadraticCurveTo(66,221,90,202);
 g.quadraticCurveTo(85,181,109,163);g.quadraticCurveTo(105,145,128,125);
 g.quadraticCurveTo(125,104,147,87);g.quadraticCurveTo(144,68,166,49);
 g.quadraticCurveTo(172,38,192,38);
 g.quadraticCurveTo(212,38,218,49);g.quadraticCurveTo(240,68,237,87);
 g.quadraticCurveTo(259,104,256,125);g.quadraticCurveTo(279,145,275,163);
 g.quadraticCurveTo(299,181,294,202);g.quadraticCurveTo(318,221,310,239);
 g.quadraticCurveTo(332,257,324,270);g.quadraticCurveTo(346,290,338,302);
 g.quadraticCurveTo(358,320,353,332);g.closePath();g.fill();
 g.fillStyle='#242625';g.textAlign='center';g.textBaseline='alphabetic';
 g.font='bold 151px sans-serif';g.fillText('24',192,265,170);
 const soil=g.createLinearGradient(0,205,0,384);
 soil.addColorStop(0,'rgba(117,86,58,0)');
 soil.addColorStop(1,wet?'rgba(109,79,58,.36)':'rgba(147,106,72,.24)');
 g.fillStyle=soil;g.fillRect(0,205,384,179);
 let seed=331;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(let i=0;i<420;i++){
  const x=3+random()*378,y=6+random()*372;
  g.fillStyle=i%3?'rgba(68,56,41,.13)':'rgba(241,229,196,.11)';
  g.fillRect(x,y,.55+random()*1.6,.6+random()*1.85);
 }
 for(const [x,y,length] of [[68,83,65],[130,228,78],[214,87,105],[276,168,71],[324,284,42]]){
  const streak=g.createLinearGradient(0,y,0,y+length);
  streak.addColorStop(0,'rgba(120,100,76,.17)');
  streak.addColorStop(1,'rgba(120,100,76,0)');
  g.fillStyle=streak;g.fillRect(x,y,wet?2.7:1.5,length);
 }
 const map=new T.CanvasTexture(c);
 map.name='Utah SR-24 / weathered retroreflective sheeting';
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 return map;
}

export function installUtahRouteMarker(T,root,track,anchor,wet){
 const station=track.length*.016,offset=-8.72;
 const [x,y,z]=anchor(station,offset);
 if(!removeBaseMarker(T,track,x,z))return null;
 const marker=new T.Group();
 marker.name='Fruita / SR-24 Utah beehive route marker';
 marker.position.set(x,y,z);
 marker.rotation.y=track.sample(station).yaw+Math.PI-.036;
 root.add(marker);
 const size=.6096,r=.019,h=size*.5,bottom=1.524,center=bottom+h;
 const plate=new T.Shape();
 plate.moveTo(-h+r,-h);plate.lineTo(h-r,-h);plate.quadraticCurveTo(h,-h,h,-h+r);
 plate.lineTo(h,h-r);plate.quadraticCurveTo(h,h,h-r,h);
 plate.lineTo(-h+r,h);plate.quadraticCurveTo(-h,h,-h,h-r);
 plate.lineTo(-h,-h+r);plate.quadraticCurveTo(-h,-h,-h+r,-h);
 const map=sheeting(T,wet);
 const series=(color,metalness,roughness)=>new T.MeshStandardMaterial({color,metalness,roughness,envMapIntensity:.55});
 const zinc=series(0x89918c,.70,.66),rim=series(0xb2b3a7,.76,.59);
 const face=series(map?0xffffff:0xd0c9ad,.025,wet?.66:.74);
 face.map=map;
 const panel=new T.ShapeGeometry(plate);
 const {position,uv}=panel.attributes;
 for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i)/size+.5,position.getY(i)/size+.5);
 const add=(geometry,material,name,y,z)=>{
  const mesh=new T.Mesh(geometry,material);
  mesh.name=name;mesh.position.set(0,y,z);mesh.receiveShadow=true;marker.add(mesh);
  return mesh;
 };
 add(panel,face,'Reflective GS1-4a sign sheet',center,.004);
 add(new T.ExtrudeGeometry(plate,{depth:.003,bevelSize:.0018,bevelThickness:.0016,
  bevelSegments:1,curveSegments:4}),rim,'Rounded aluminium panel edge',center,-.001);
 const post=new T.Shape();
 for(const [i,[xx,zz]] of [[-.035,-.045],[.035,-.045],[.035,-.014],[.020,-.014],
  [.020,-.033],[-.020,-.033],[-.020,-.014],[-.035,-.014]].entries()){
  i?post.lineTo(xx,-zz):post.moveTo(xx,-zz);
 }
 post.closePath();
 const g=new T.ExtrudeGeometry(post,{depth:center+.35,bevelEnabled:false});
 g.rotateX(-Math.PI/2);
 const upright=add(g,zinc,'Open galvanized U-channel post',-.077,-.018);
 upright.castShadow=true;
 const bolt=new T.CylinderGeometry(.012,.013,.007,7);
 bolt.rotateX(Math.PI/2);
 const clamp=new T.BoxGeometry(.090,.046,.033);
 for(const yy of [center-.235,center+.235]){
  add(bolt,zinc,'Exposed head of the carriage bolt',yy,.009);
  add(clamp,zinc,'Backing clamp and retaining nut',yy,-.017);
 }
 return marker;
}
