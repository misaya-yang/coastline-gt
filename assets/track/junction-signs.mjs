// Original Coastline GT graphics and geometry, generated on the local machine.
// Regional enamel, shield and safety-stripe artwork by Coastline GT, under
// the repository licence. No copied sign photographs, logos or new fonts.
// One atlas and two draw calls for a network. Thin posts share the same
// independent contact and hinge implementation as the other regional signs.
import {hinge} from '../../src/world/roadside-posts.mjs';
import {junctions,MAIN_JOIN_LEAD} from './junction-guide.mjs';

// Route codes are the ones already carried by each region's kilometre signs.
// Short cartouche names leave room for an arrow at driving distance.
const districts={
 alpine:{code:'D 903',name:'ALPES',base:'#f0f1df',letter:'#122c47',accent:'#084993',band:'#ffd033',ink:'#172134'},
 desert:{code:'SR 66',name:'RED MESA',base:'#71381e',letter:'#fff6dc',accent:'#ffcd68',band:'#fff6dc',ink:'#4b2416'},
 city:{code:'09',name:'FREIGHT',base:'#172a3a',letter:'#faf5e2',accent:'#ffcf49',band:'#ffcf49',ink:'#132436'}
};
const cartouche={'alpine-kept-road':'旧石坎','alpine-melt-shelf':'融雪便道','bonded-scale':'地磅便道'};

function panels(track){
 const list=[];
 for(const node of junctions(track)){
  const {road,start,end,side,joinSide,deadEnd}=node;
  // Sign chainages are physical metres. A branch may have a much shorter
  // braking distance than its equivalent span on the main circuit.
  // Leave the timing gantry and its uprights clear at the Alpine climb
  // and North Terminal. Announce the gravel crest before the final bend.
  const local=districts[track.circuitId],lead=local?90:64;
  // On the shallow freight and mesa exits the two lines coincide well
  // past station zero. Keep the second arrow visible until they diverge.
  const fork=local&&node.decision>30?start+node.decision-21:start-10;
  list.push({road:track,at:start-lead,node,side,type:'advance'},
            {road:track,at:fork,node,side,type:'fork'});
  // Stay upstream of the cut where the two banks start to interleave.
  if(!deadEnd)list.push({road:track,at:end-(local?MAIN_JOIN_LEAD:60),node,side:joinSide,type:'join'});
  list.push({road,at:road.length-Math.max(68,(road.mouths[1]?.d??0)+20),
             node,side:deadEnd?-1:joinSide,type:deadEnd?'turn':'merge'});
 }
 return list;
}

function paint(g,{node,side,type,at},region){
 const locale=districts[region];
 const white=locale?.letter??'#f7f7eb',ink=locale?.accent??(node.deadEnd?'#ff9e83':'#91f5cd');
 const merge=type==='join'||type==='merge',turn=type==='turn';
 const title=merge?(type==='join'?'支路合流':'汇入主路'):turn?'前方不通':cartouche[node.id]??node.name;
 const info=node.deadEnd?(turn?'掉头返回':'不通  /  需折返'):merge?'减速让行':type==='advance'?'前方  '+Math.round(node.start-at)+' m':node.material+'  /  '+node.gain;
 g.fillStyle=locale?.base??(node.deadEnd?'#822e22':'#164940');g.fillRect(0,0,256,128);
 g.strokeStyle=white;g.lineWidth=3;g.strokeRect(5,5,246,118);
 g.textBaseline='middle';
 if(locale){
  // D-road yellow route tab, county shield or industrial dock sash, all on
  // the existing backed face so the sign remains one physical hinge.
  g.fillStyle=locale.band;g.textAlign='center';
  if(region==='city'){
   g.fillRect(9,9,60,25);
   for(let x=171;x<=229;x+=18){
    g.beginPath();g.moveTo(x,11);g.lineTo(x+11,11);g.lineTo(x+1,30);g.lineTo(x-10,30);g.fill();
   }
  }else if(region==='desert'){
   g.beginPath();g.moveTo(12,10);g.lineTo(79,10);g.lineTo(79,29);g.lineTo(45,38);g.lineTo(12,29);g.fill();
  }else{
   g.fillRect(12,11,66,25);
   g.strokeStyle=white;g.lineWidth=2;g.strokeRect(12,11,66,25);
  }
  g.fillStyle=locale.ink;g.font='bold 19px sans-serif';
  g.fillText(locale.code,region==='city'?39:45,23,57);
  g.fillStyle=white;g.textAlign='left';g.font='bold 16px sans-serif';
  g.fillText(locale.name,87,23,region==='city'?70:145);
 }
 g.textAlign='left';g.fillStyle=white;
 g.font='750 36px sans-serif';g.fillText(title,87,locale?59:46,154);
 g.font='650 21px sans-serif';g.fillStyle=ink;g.fillText(info,88,locale?98:91,151);
 g.save();g.translate(47,locale?24:0);g.scale(-side,locale ? .84 : 1);g.strokeStyle=white;
 g.lineWidth=8;g.lineCap='square';g.lineJoin='miter';
 function stroke(...pts){
  g.beginPath();g.moveTo(...pts[0]);for(const p of pts.slice(1))g.lineTo(...p);g.stroke();
 }
 if(turn){
  g.beginPath();g.moveTo(19,99);g.lineTo(19,50);g.arc(0,50,19,0,-Math.PI,true);g.lineTo(-19,89);g.stroke();
  stroke([-29,78],[-19,89],[-9,78]);
 }else{
  stroke([-13,102],[-13,28]);stroke([-25,39],[-13,27],[-1,39]);
  g.strokeStyle=ink;
  if(merge)stroke([22,101],[22,80],[-13,56]);
  else{
   stroke([-13,80],[20,57],[20,38]);
   if(node.deadEnd)stroke([8,36],[32,36]);
   else stroke([10,46],[20,35],[30,46]);
  }
 }
 g.restore();
}

function makeAtlas(T,list,columns,rows,region){
 if(typeof document==='undefined'||!document.createElement)return null;
 const c=document.createElement('canvas');
 c.width=columns*256;c.height=rows*128;
 const g=c.getContext?.('2d');
 if(!g)return null;
 list.forEach((sign,i)=>{
  g.save();g.translate(i%columns*256,Math.floor(i/columns)*128);
  paint(g,sign,region);g.restore();
 });
 const atlas=new T.CanvasTexture(c);
 atlas.colorSpace=T.SRGBColorSpace;atlas.anisotropy=4;
 atlas.name='Junctions / direction and merge atlas';
 return atlas;
}

export function addJunctionSigns(T,group,track){
 const list=panels(track);
 if(!list.length)return;
 const columns=4,rows=Math.ceil(list.length/columns);
 const region=track.circuitId,atlas=makeAtlas(T,list,columns,rows,region);
 const positions=[],texels=[],indices=[],joints=[];
 const metal=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({
  color:0xa5a79e,metalness:.62,roughness:.57}),list.length*5);
 const frame=new T.Object3D();
 let count=0;
 for(const [i,sign] of list.entries()){
  const {node,road,at,side,type}=sign;
  // The quay slip is carried on fill above the dock. Use a close-spaced
  // pair of piles through the shoulder, not two feet straddling its drop.
  const quayRamp=region==='city'&&road!==track;
  const span=quayRamp ? .09 : .24;
  const p=road.sample(at),d=side*((road.halfWidthAt?.(at)??track.width)+(quayRamp?2.24:3.21));
  const x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
  let yaw=p.yaw+Math.PI+side*.085;
  if(districts[region]){
   // A tangent-facing panel on a tight switchback points past the driver's
   // eyes. Aim it at the incoming lane, without swinging over the shoulder.
   const eye=road.sample(at-28);
   const turn=Math.atan2(eye.x-x,eye.z-z)-p.yaw-Math.PI;
   yaw=p.yaw+Math.PI+Math.max(-.44,Math.min(.44,Math.atan2(Math.sin(turn),Math.cos(turn))));
  }
  const tx=Math.cos(yaw),tz=-Math.sin(yaw),nx=Math.sin(yaw),nz=Math.cos(yaw);
  const width=type==='advance'?3.85:3.46,height=.5*width;
  const middle=p.y+2.58,feet=[];
  const point=(u,v)=>[x+u*tx+v*nx,z+u*tz+v*nz];
  const base=road.surfaceY(at,d)-(road===track ? .18 : .50);
  const bottom=base-(quayRamp?1.45:.64),top=middle+height*.34;
  for(const u of [-span,span])feet.push([...point(u*width,-.112),.046,bottom]);
  const joint=hinge(T,track,'junction:'+node.id+':'+type,[x,base,z],middle+height*.5-base,feet,'sign');
  joints.push(joint);
  function beam(u,cy,v,w,h,depth){
   const [a,b]=point(u,v);
   frame.position.set(a,cy,b);frame.rotation.set(0,yaw,0);frame.scale.set(w,h,depth);frame.updateMatrix();
   metal.setMatrixAt(count,frame.matrix);joint.mount(metal,count++);
  }
  for(const u of [-span,span]){
   beam(u*width,(bottom+top)*.5,-.112,.092,top-bottom,.092);
  }
  for(const y of [-.30,.30])beam(0,middle+height*y,-.052,width-.08,.064,.044);
  beam(0,middle,-.016,width,height,.03);
  for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
   const [a,b]=point((u-.5)*width,.006);
   positions.push(a,middle+(v-.5)*height,b);
   texels.push((i%columns+.008+.984*u)/columns,1-(Math.floor(i/columns)+.016+.968*(1-v))/rows);
  }
  const k=4*i;indices.push(k,k+1,k+2,k,k+2,k+3);
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geo.setAttribute('uv',new T.Float32BufferAttribute(texels,2));geo.setIndex(indices);geo.computeVertexNormals();
 joints.forEach((joint,i)=>joint.face(geo,4*i));
 const face=new T.Mesh(geo,new T.MeshStandardMaterial({color:atlas?0xffffff:0x416355,map:atlas,
  roughness:.64,metalness:.02,emissive:0xffffff,emissiveMap:atlas,emissiveIntensity:atlas?(region==='city' ? .32 : .13):0}));
 face.name='Junctions / approach, fork, merge and turnaround';
 metal.name='Junctions / galvanized posts and backed panels';
 face.receiveShadow=metal.receiveShadow=metal.castShadow=true;
 group.add(metal,face);
}
