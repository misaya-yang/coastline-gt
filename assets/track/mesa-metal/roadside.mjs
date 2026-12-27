import {installUtahRouteMarker} from './route-marker.mjs';
import {hinge} from '../../../src/world/roadside-posts.mjs';

// Highway-edge details for the Fruita survey scene. All dimensions are metres.
// They are attached to the rendered verge, outside the running surface.
const installed=new WeakMap();
const TAU=Math.PI*2;
const mix=(a,b,t)=>a+(b-a)*t;
function limit(x,a=0,b=1){return Math.min(b,Math.max(a,x));}
function smooth(a,b,x){
 const t=limit((x-a)/(b-a));
 return t*t*(3-2*t);
}
function random(seed){
 return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
}
const washes=[
 {s:164,side:-1,length:32,reach:4.67,width:1.82,pitch:-1,iron:true},
 {s:582,side:1,length:43,reach:4.94,width:1.74,pitch:-1,iron:false},
 {s:1153,side:-1,length:35,reach:4.75,width:1.26,pitch:1,iron:true},
 {s:1902,side:-1,length:38,reach:4.75,width:1.69,pitch:1,iron:false,bankFacing:true},
 {s:2247,side:1,length:38,reach:4.68,width:1.58,pitch:-1,iron:true},
];
// Low benches beneath exposed talus gather debris in discontinuous fans.
const screeFans=[
 [93,-1,4.6,.42],[127,1,5.2,.35],[246,-1,4.0,.56],
 [521,1,5.7,.52],[572,1,3.8,.60],[739,-1,4.1,.42],
 [1059,-1,5.1,.54],[1197,1,3.8,.44],[1532,-1,4.4,.41],
 [1831,-1,4.5,.53],[1884,-1,3.8,.45],[2145,1,4.8,.52],[2262,1,4.3,.44],
];

function pavementAnchor(track,field){
 return (s,d)=>{
  const p=track.sample(s),co=Math.cos(p.yaw),si=Math.sin(p.yaw);
  const x=p.x+co*d,z=p.z-si*d,base=field.ground(x,z);
  const edge=Math.abs(d)-track.width,side=Math.sign(d);
  if(edge<=1.95)return [x,Math.max(track.surfaceY(s,d),base),z];
  // The original edge foundation blends to the surveyed terrain at the toe.
  const a=TAU*s/track.length;
  const drift=.55*Math.sin(a*9+side*.7)+.31*Math.sin(a*23+side*1.8)+.14*Math.cos(a*47-side);
  const toe=4.20+.24*drift,remainder=limit((edge-1.95)/(toe-1.95));
  if(remainder>=1)return [x,base,z];
  const outer=(track.width+toe)*side;
  const blend=remainder*(.69+.31*remainder);
  const foot=field.ground(p.x+co*outer,p.z-si*outer)-.048;
  return [x,Math.max(base,mix(track.surfaceY(s,side*(track.width+1.95)),foot,blend)),z];
 };
}

function anchorRoadPosts(T,track,anchor){
 const world=new T.Vector3(),position=new T.Vector3(),scale=new T.Vector3(),rotation=new T.Quaternion();
 const matrix=new T.Matrix4(),sites=[];
 track.root.updateWorldMatrix(true,true);
 track.root.traverse(mesh=>{
  if(!mesh.isInstancedMesh||mesh.name!=='Rolled C-section guardrail post')return;
  const bb=mesh.geometry.boundingBox??(mesh.geometry.computeBoundingBox(),mesh.geometry.boundingBox);
  const geoHeight=bb.max.y-bb.min.y;
  if(geoHeight<=0)return;
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,matrix);
   matrix.decompose(position,rotation,scale);
   world.copy(position).applyMatrix4(mesh.matrixWorld);
   const at=track.project(world.x,world.z),floor=anchor(at.s,at.lateral)[1];
   const top=world.y+bb.max.y*scale.y,oldFoot=world.y+bb.min.y*scale.y;
   const foot=Math.min(oldFoot,floor-.13);
   if(oldFoot>foot && top>floor+.16){
    const nextScale=(top-foot)/geoHeight;
    position.y-=oldFoot-foot+(nextScale-scale.y)*bb.min.y;
    scale.y=nextScale;
    matrix.compose(position,rotation,scale);
    mesh.setMatrixAt(i,matrix);
   }
   sites.push({s:at.s,d:at.lateral,y:floor,x:world.x,z:world.z,originalGap:oldFoot-floor});
  }
  mesh.instanceMatrix.needsUpdate=true;
  mesh.computeBoundingSphere();
 });
 return sites;
}

function roadsideSigns(T,mirror){
 const canvas=typeof OffscreenCanvas==='function'?new OffscreenCanvas(1024,256):
  typeof document!=='undefined'?document.createElement('canvas'):null;
 if(!canvas)return null;
 canvas.width=1024;canvas.height=256;
 const g=canvas.getContext('2d');
 if(!g)return null;
 const amber=slot=>{
  g.translate(slot*256,0);
  g.fillStyle='#dca933';g.fillRect(0,0,256,256);
  g.beginPath();g.moveTo(128,8);g.lineTo(248,128);g.lineTo(128,248);
  g.lineTo(8,128);g.closePath();g.lineWidth=3.2;g.strokeStyle='#383020';g.stroke();
  g.fillStyle='#28241d';g.textAlign='center';
 };
 for(const [i,mile] of [[0,65],[1,66]]){
  g.save();g.translate(i*256,0);g.fillStyle='#2c654e';g.fillRect(0,0,256,256);
  g.strokeStyle='#e6e4d3';g.lineWidth=5.5;g.strokeRect(9,9,238,238);
  g.fillStyle='#eae8dc';g.textAlign='center';g.font='bold 43px sans-serif';g.fillText('MILE',128,55);
  g.font='bold 115px sans-serif';g.fillText(String(mile),128,175);
  g.restore();
 }
 g.save();amber(2);g.font='bold 30px sans-serif';g.fillText('FALLEN',128,118);g.fillText('ROCKS',128,156);g.restore();
 g.save();amber(3);
 if(mirror){g.translate(256,0);g.scale(-1,1);}
 g.strokeStyle='#28241d';g.lineCap='square';g.lineJoin='round';g.lineWidth=19;
 g.beginPath();g.moveTo(108,189);g.bezierCurveTo(74,124,186,137,140,81);
 g.stroke();
 g.beginPath();g.moveTo(102,92);g.lineTo(120,55);g.lineTo(168,72);g.lineTo(144,96);g.closePath();g.fill();
 g.restore();
 const map=new T.CanvasTexture(canvas);
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;map.name='Fruita / roadside legends';
 return map;
}

function channelGeometry(T){
 const out=new T.Shape();
 out.moveTo(-.81,-.12);out.lineTo(-.76,.87);out.lineTo(.76,.87);
 out.lineTo(.81,-.12);out.closePath();
 const hole=new T.Path();
 hole.absellipse(0,.36,.39,.36,0,TAU,true);
 out.holes.push(hole);
 return new T.ExtrudeGeometry(out,{depth:.22,bevelEnabled:false,curveSegments:14});
}

function wingGeometry(T){
 const silhouette=new T.Shape();
 silhouette.moveTo(-.02,-.17);silhouette.lineTo(.83,-.16);
 silhouette.lineTo(.83,.105);silhouette.lineTo(.39,.27);
 silhouette.lineTo(-.05,.53);silhouette.closePath();
 const g=new T.ExtrudeGeometry(silhouette,{depth:.18,bevelEnabled:false});
 g.rotateY(-Math.PI*.5);
 g.translate(.09,0,0);
 return g;
}

function chipGeometry(T,low){
 const g=low?new T.IcosahedronGeometry(1,0):new T.DodecahedronGeometry(1,0),p=g.attributes.position;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
  const fac=1+.21*Math.sin(x*23+y*11+z*34);
  const top=.50+.22*x-.13*z;
  p.setXYZ(i,x*fac+.11*y,Math.min(top,y*fac),z*fac);
 }
 g.computeVertexNormals();
 return g;
}

// Keep the borrowed aggregate's local grain while bringing its mean reflectance
// into the range of the adjoining rock and packed silt.
function seatShoulder(material,wet){
 const compile=material.onBeforeCompile,key=material.customProgramCacheKey;
 material.onBeforeCompile=function(shader,renderer){
  compile.call(this,shader,renderer);
  if(!shader.fragmentShader.includes('varying vec2 vergeMix;'))return;
  const contact=shader.fragmentShader.includes('float mesaRailContact(')?'mesaRailContact(mesaRoadPoint.zw)':'0.';
  shader.fragmentShader=shader.fragmentShader.replace('#include <metalnessmap_fragment>',`
#include <metalnessmap_fragment>
float shoulderMetres=vergeMix.x;
if(shoulderMetres>.48&&shoulderMetres<4.36){
 vec2 at=vergePt.xz;
 float wash=vergeNoise(at*vec2(.16,.23)+vec2(6.8,12.7));
 float drift=vergeNoise(at*.83+vec2(8.3,-14.1));
 float fan=smoothstep(.36,.79,.65*wash+.35*drift);
 float brokenEdge=shoulderMetres+.18*(drift-.5)+.36*(wash-.5);
 float soilFeather=smoothstep(.50,1.65,brokenEdge)*(1.-smoothstep(3.17,4.31,brokenEdge));
 float scanValue=dot(diffuseColor.rgb,vec3(.213,.715,.072));
 vec3 denseSilt=${wet?'vec3(.075,.063,.051)':'vec3(.125,.111,.092)'};
 vec3 sortedGravel=${wet?'vec3(.131,.105,.081)':'vec3(.189,.147,.109)'};
 vec3 mixValue=mix(denseSilt,sortedGravel,.19+.66*fan);
 mixValue*=clamp(.80+scanValue*.97,.79,1.15)*(1.-.72*${contact});
 diffuseColor.rgb=mix(diffuseColor.rgb,mixValue,soilFeather*(.91+.085*fan));
}`);
 };
 material.customProgramCacheKey=function(){return key.call(this)+'|fruita-seated-shoulder-'+Number(wet);};
 material.needsUpdate=true;
}

export function dressCanyonRoad(T,group,{track,field,low=false,wet=false}){
 if(track?.circuitId!=='desert'||!track.root||!field?.ground)return null;
 if(installed.has(track))return installed.get(track);
 const root=new T.Group();
 root.name='Fruita / road foundations and drainage';
 const anchor=pavementAnchor(track,field),sites=anchorRoadPosts(T,track,anchor);
 const stats={posts:sites.length,openGaps:sites.filter(p=>p.originalGap>0).length,drains:[],signs:[],chips:0};
 const pref=(name,color,roughness=.94,metalness=0)=>new T.MeshStandardMaterial({
  name,color,roughness,metalness,envMapIntensity:.42,
 });
 const dust=pref('Utah sandstone silt and road aggregate',0xffffff,wet?.95:1);
 dust.vertexColors=true;
 dust.alphaTest=low?.27:.13;
 dust.alphaToCoverage=!low;
 const concrete=pref('Mineral-stained headwall / concrete',wet?0x7e7870:0xa49a87,.94);
 const zinc=pref('Dull galvanized sleeve and U-post',0x8b8c80,.71,.60);
 const iron=pref('Corrugated drain liner',wet?0x5c605b:0x868575,.72,.63);
 const throat=pref('Sediment in the culvert interior',0x322b25,.96);
 const chip=pref('Road metal / sandstone, quartz and dark gravel',0xffffff,wet?.91:1);
 const chips=chipGeometry(T,low),box=new T.BoxGeometry(1,1,1);
 const headwall=channelGeometry(T),wing=wingGeometry(T);
 const rings=low?12:18;
 const ring=new T.TorusGeometry(.369,.024,5,rings);
 const mouth=new T.CylinderGeometry(.369,.353,.74,rings,1,true);
 mouth.rotateX(Math.PI/2);
 iron.side=T.DoubleSide;
 const plug=new T.CircleGeometry(.35,rings);
 throat.side=T.DoubleSide;
 const bolt=new T.CylinderGeometry(.012,.014,.016,6);
 bolt.rotateX(Math.PI/2);
 const groups=new Map();
 const transform=new T.Object3D(),color=new T.Color();
 function buffer(s){
  const key=Math.floor(s/150);
  if(!groups.has(key))groups.set(key,{p:[],col:[],uv:[],index:[],instances:new Map()});
  return groups.get(key);
 }
 function piece(s,type,geo,mat,position,dimensions,yaw,ink=null,joint=null){
  const bucket=buffer(s).instances;
  if(!bucket.has(type))bucket.set(type,{geo,mat,rows:[]});
  transform.position.fromArray(position);
  transform.scale.fromArray(dimensions);
  transform.rotation.set(0,yaw,0);
  transform.updateMatrix();
  bucket.get(type).rows.push([transform.matrix.clone(),ink,joint]);
 }
 function floorVertex(b,[x,y,z],shade,coverage=1){
  const idx=b.p.length/3;
  b.p.push(x,y,z);
  b.uv.push(x*.56,z*.56);
  b.col.push(shade.r,shade.g,shade.b,coverage);
  return idx;
 }
 function settleChips(s,d,spread,depth,num,seed,center=.014){
  const rn=random(seed);
  const side=Math.sign(d);
  for(let i=0;i<num;i++){
   const ds=(rn()-.5)*spread,dir=side*(rn()-.32)*depth;
   const sc=.031+Math.pow(rn(),2)*.188;
   if(Math.abs(d+dir)<track.width+1.79)continue;
   const p=anchor(s+ds,d+dir);
   p[1]+=center+.045*sc;
   const stone=rn(),tint=stone<.16?0xb4a082:stone<.48?0x6c6052:stone<.82?0x976d50:0x584e45;
   color.setHex(tint).multiplyScalar((wet?.67:.90)+rn()*.28);
   piece(s,'Chipped shoulder ballast',chips,chip,p,[sc*mix(.95,1.67,rn()),sc*.52,sc],TAU*rn(),color.clone());
   stats.chips++;
  }
 }
 function traceSilt(s,d,spread,reach,seed){
  const tile=buffer(s),base=tile.p.length/3,rn=random(seed);
  const center=anchor(s,d);
  center[1]+=.054;
  color.setHex(wet?0x695a49:0x937d64);
  floorVertex(tile,center,color,.88);
  const points=low?7:10;
  const shapes=Array.from({length:points},()=>.72+.39*rn());
  for(const extent of [.51,1]){
   for(let k=0;k<points;k++){
    const a=k*TAU/points,shape=shapes[k]*extent;
    const p=anchor(s+spread*Math.sin(a)*shape,d+reach*Math.cos(a)*shape);
    p[1]+=extent<1?.020+.017*rn():-.010;
    color.setHex(wet?0x766451:0x9d8469).multiplyScalar(.82+.25*rn());
    floorVertex(tile,p,color,extent<1?.55+.21*rn():.018);
   }
  }
  for(let k=0;k<points;k++){
   const a=base+1+k,b=base+1+(k+1)%points,o=a+points,p=b+points;
   tile.index.push(base,b,a,a,b,o,b,p,o);
  }
 }
 function ditch(profile,index){
  const rn=random(3119+index*482),s0=profile.s;
  const divisions=Math.ceil(profile.length/(low?2.3:1.24)),strata=low?5:7;
  const margins=low?[-1,-.54,0,.52,1]:[-1,-.72,-.38,0,.37,.70,1];
  const lip=track.width+profile.reach,drain=anchor(s0,profile.side*lip);
  const tile=buffer(s0),start=tile.p.length/3;
  const stain=new T.Color(wet?0x664f42:0x947057);
  const aggregate=new T.Color(wet?0x957e68:0xad9277);
  const terrain=new T.Color(wet?0x9a745c:0xa77d5c);
  for(let j=0;j<=divisions;j++){
   const t=j/divisions,s=s0+(t-.50)*profile.length;
   const end=smooth(0,.17,t)*(1-smooth(.80,1,t));
   const channel=lip+.42*Math.sin((s-s0)*.12+index)-.42*Math.sin(index);
   const widening=1+.20*Math.sin(t*14.2+index);
   for(let k=0;k<strata;k++){
    const v=margins[k],d=profile.side*(channel+v*profile.width*.50*widening);
    const p=anchor(s,d);
    const rim=(smooth(.08,.68,Math.abs(v))*(1-smooth(.78,1,Math.abs(v))));
    const lipHeight=profile.bankFacing?.068:.133;
    p[1]+=(.032+lipHeight*rim+rn()*.018)*end-.031*(1-end*rim);
    if(k===0||k===strata-1)p[1]-=.052;
    color.copy(stain).lerp(aggregate,rim*.81).lerp(terrain,smooth(.57,1,Math.abs(v)));
    color.multiplyScalar(.86+rn()*.26);
    const ragged=.043*Math.sin(s*.79+index)+.055*Math.sin(s*.31+v*2.1);
    const alpha=end*(1-smooth(.49,.93,Math.abs(v)+ragged));
    floorVertex(tile,p,color,alpha);
    if(j&&k){
     const v=start+j*strata+k,b=v-strata-1;
     if(profile.side>0)tile.index.push(b,b+strata,b+1,b+1,b+strata,v);
     else tile.index.push(b,b+1,b+strata,b+1,v,b+strata);
    }
   }
  }
  // The liner is open for the first 74 cm. Both wings stay embedded in the
  // shoulder, and their tops step down with the exposed apron.
  const trackYaw=track.sample(s0).yaw;
  // The cut at the south wall rises across the road, while the other
  // openings feed along the line of their local swale.
  const yaw=trackYaw+(profile.pitch<0?Math.PI:0)-(profile.bankFacing?profile.side*Math.PI*.465:0);
  const x=drain[0],z=drain[2],base=drain[1]+.043;
  const sideX=Math.cos(yaw),sideZ=-Math.sin(yaw),normalX=Math.sin(yaw),normalZ=Math.cos(yaw);
  const place=(a,b,c)=>[x+sideX*a+normalX*c,base+b,z+sideZ*a+normalZ*c];
  piece(s0,'Splayed culvert headwall',headwall,concrete,place(0,0,0),[1,1,1],yaw);
  for(const side of [-1,1]){
   piece(s0,'Tapered concrete wing walls',wing,concrete,place(side*.67,0,.17),[1,1,1],yaw+side*.43);
   piece(s0,'Setting strip at the culvert invert',box,concrete,place(side*.53,-.01,.52),[.21,.16,.74],yaw);
  }
  piece(s0,'Recessed pipe liner',mouth,profile.iron?iron:concrete,place(0,.361,-.117),[1,.96,1],yaw);
  piece(s0,'Occluded end of the visible pipe',plug,throat,place(0,.361,-.47),[1,.96,1],yaw);
  piece(s0,'Rolled lip of the pipe entrance',ring,profile.iron?iron:concrete,place(0,.36,.24),[1,.97,1],yaw);
  if(profile.iron&&!low)for(const t of [-.06,.075,.16]){
   piece(s0,'Visible liner corrugations',ring,iron,place(0,.365,t),[.99,.96,.77],yaw);
  }
  // Match the headwall to a filled bank behind it. The wing walls reveal
  // the cross section, while the crest settles back into the natural grade.
  const gridStart=tile.p.length/3,rows=low?4:8,columns=low?5:9;
  const outer=profile.bankFacing?0:profile.side*(profile.pitch<0?-1:1);
  for(let j=0;j<=rows;j++){
   const t=j/rows;
   for(let i=0;i<columns;i++){
    const u=i/(columns-1)*2-1;
    const spread=1+.51*t;
    const [px,,pz]=place(u*spread+outer*.92*t,0,-3.61*t+.02);
    const ground=field.ground(px,pz);
    const fill=((profile.bankFacing?.21:.53)+.09*rn())*(1-smooth(.07,1,t))*(1-smooth(.44,1,Math.abs(u)));
    color.copy(terrain).lerp(aggregate,.15+.44*rn());
    const footing=mix(base+.008,ground,t);
    const cover=(1-smooth(.73,1,t))*(1-smooth(.77,1,Math.abs(u)));
    floorVertex(tile,[px,Math.max(ground-.055,footing+fill-.055*smooth(.8,1,Math.abs(u))),pz],color,cover);
    if(i&&j){
     const v=gridStart+j*columns+i,b=v-columns-1;
     tile.index.push(b,b+1,b+columns,b+1,v,b+columns);
    }
   }
  }
  settleChips(s0+profile.pitch*1.22,profile.side*lip,3.6,1.91,low?10:21,8757+index*139,.025);
  stats.drains.push({s:s0,d:profile.side*lip,y:base});
 }
 // Leave the existing painted shoulders and gratings. The generic high
 // headwall kit is replaced at the scene level by the seated downslope works.
 const replaced=new Set(['Headwall concrete','Culvert dark throat','Cast-in-place pipe walls',
  'Galvanized rippled drainage pipe','Drain headwall grate bars','Headwall stenciled cap slab']);
 track.root.traverse(o=>{if(replaced.has(o.name))o.visible=false;});
 washes.forEach(ditch);
 for(const [s,side,spread,reach] of screeFans){
  const center=side*(track.width+2.40),seed=Math.round(s*149)+side*471;
  traceSilt(s,center,spread*.56,reach,seed);
  settleChips(s,center,spread,reach*1.74,low?7:16,seed+331,.016);
  if(!low)settleChips(s+spread*.73,center+side*.93,spread*.43,reach,8,seed+691,.013);
 }

 for(const site of sites){
  const side=Math.sign(site.d);
  const scarp=washes.some(q=>Math.abs(q.s-site.s)<q.length*.52&&side===q.side);
  const seed=Math.round(site.s*239)+side*7137,rn=random(seed);
  const fan=Math.sin(site.s*.024+side*.6)*.59+Math.sin(site.s*.067+side*4.7)*.41;
  if(!scarp&&rn()>(site.originalGap>.02?.65:fan>.33?.23:.055))continue;
  if(low&&rn()>.54)continue;
  const tile=buffer(site.s),base=tile.p.length/3;
  color.setHex(wet?0x554a3e:0x786857);
  floorVertex(tile,[site.x,site.y+.017,site.z],color);
  for(let m=0;m<7;m++){
   const a=m*TAU/7,r=.22+rn()*.18;
   const [x,y,z]=anchor(site.s+r*Math.sin(a),site.d+r*Math.cos(a));
   color.setHex(wet?0x7b6753:0x8d775e).multiplyScalar(.89+rn()*.18);
   floorVertex(tile,[x,y-.002,z],color,.08);
   tile.index.push(base,base+1+(m+1)%7,base+1+m);
  }
  if(!low||scarp){
   settleChips(site.s,site.d+side*.24,1.95,.94,low?2:5,seed+543,.009);
   if(fan>.42||scarp)traceSilt(site.s+.67,site.d+side*.32,.74+1.14*rn(),.31+.25*rn(),seed+851);
  }
 }
 const warning=track.practiceSections[1].apex-84;
 const firstTurn=track.sample(warning+28).yaw-track.sample(warning+6).yaw;
 const atlas=roadsideSigns(T,Math.atan2(Math.sin(firstTurn),Math.cos(firstTurn))<0);
 const face=pref('Retroreflective Utah-pattern legends',atlas?0xffffff:0xcda452,.55);
 if(atlas){face.map=atlas;face.needsUpdate=true;}
 function sign(s,d,index,wide,high,bottom){
  const [x,ground,z]=anchor(s,d);
  const yaw=track.sample(s).yaw+Math.PI-.095;
  const u=Math.sin(yaw),v=Math.cos(yaw);
  const body=index>=2;
  const centerY=ground+bottom+.5*high;
  const mount=.29*high;
  const stand=centerY+mount+.10-ground;
  const sx=x-u*.073,sz=z-v*.073;
  const joint=hinge(T,track,'fruita:panel:'+index,[sx,ground,sz],stand+.05,[[sx,sz,.026]],'sign');
  piece(s,'Ribbed U-channel signpost',box,zinc,[sx,ground+stand*.50-.025,sz],[.052,stand+.15,.046],yaw,null,joint);
  const plaque=body?[[0,-.50],[.50,0],[0,.50],[-.50,0]]:[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]];
  const pts=[],uv=[],indices=[0,1,2,0,2,3];
  for(const [a,b] of plaque){
   pts.push(a*wide,b*high,.021);
   uv.push((index+.004+(a+.5)*.992)*.25,.004+(b+.5)*.992);
  }
  const board=new T.BufferGeometry();
  board.setAttribute('position',new T.Float32BufferAttribute(pts,3));
  board.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  board.setIndex(indices);board.computeVertexNormals();
  const plate=new T.Mesh(board,face);
  plate.position.set(x,centerY,z);
  plate.rotation.y=yaw;
  plate.receiveShadow=true;
  plate.name='Fruita / ' + ['Mile 65','Mile 66','Fallen rocks','Winding road'][index];
  root.add(plate);
  const backing=new T.Shape();
  plaque.forEach(([a,b],i)=>i?backing.lineTo(a*wide,b*high):backing.moveTo(a*wide,b*high));
  backing.closePath();
  const folded=new T.Mesh(new T.ExtrudeGeometry(backing,{depth:.016,bevelEnabled:false}),zinc);
  folded.position.set(x,centerY,z);
  folded.rotation.y=yaw;
  folded.name='Fruita / folded sign back';
  folded.receiveShadow=true;
  root.add(folded);
  joint.object(plate);joint.object(folded);
  for(const hh of [-mount,mount])piece(s,'Backing mount clips',box,zinc,
   [x-u*.062,centerY+hh,z-v*.062],[.133,.076,.086],yaw,null,joint);
  for(const hh of [-mount,mount])piece(s,'Rounded sign face hardware',bolt,zinc,
   [x+u*.029,centerY+hh,z+v*.029],[1,1,1],yaw,null,joint);
  stats.signs.push({s,d,index,faceHeight:centerY-ground});
 }
 const firstMile=304;
 sign(firstMile,-(track.width+2.83),0,.361,.65,1.02);
 sign(firstMile+1609.344,-(track.width+2.83),1,.361,.65,1.02);
 sign(228,-(track.width+3.25),2,1.34,1.34,1.40);
 sign(warning,-(track.width+3.20),3,1.15,1.15,1.48);
 installUtahRouteMarker(T,root,track,anchor,wet);

 const verge=track.root.children.find(o=>o.name.startsWith('Sealed road shoulder /')&&o.material);
 if(verge)seatShoulder(verge.material,wet);
 track.scansReady?.then(()=>{
  if(!verge?.material.map)return;
  dust.map=verge.material.map;
  dust.color.setScalar(1.14);
  dust.needsUpdate=true;
  concrete.map=verge.material.map;
  concrete.color.multiplyScalar(1.32);
  concrete.needsUpdate=true;
 }).catch(()=>{});
 for(const tile of groups.values()){
  if(tile.index.length){
   const g=new T.BufferGeometry();
   for(const [key,values,size] of [['position',tile.p,3],['color',tile.col,4],['uv',tile.uv,2]])
    g.setAttribute(key,new T.Float32BufferAttribute(values,size));
   g.setIndex(tile.index);
   g.computeVertexNormals();g.computeBoundingSphere();
   const ground=new T.Mesh(g,dust);
   ground.name='Fruita / filled edge and graded rain channel';
   ground.receiveShadow=true;
   root.add(ground);
  }
  for(const [name,{geo,mat,rows}] of tile.instances){
   const draw=new T.InstancedMesh(geo,mat,rows.length);
   draw.name='Fruita / '+name;
   for(let j=0;j<rows.length;j++){
    draw.setMatrixAt(j,rows[j][0]);
    rows[j][2]?.mount(draw,j);
    if(rows[j][1])draw.setColorAt(j,rows[j][1]);
   }
   draw.receiveShadow=true;
   draw.computeBoundingSphere();
   root.add(draw);
  }
 }
 root.userData.canyonRoad=stats;
 group.add(root);
 const out={root,stats};
 installed.set(track,out);
 return out;
}
