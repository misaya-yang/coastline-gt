import {cabinMeshKit} from '../cabin-mesh-kit.mjs';

const start=-.19*Math.PI,sweep=1.38*Math.PI;
const codes=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'];
const strokes={a:[[0,1],[1,1]],b:[[1,1],[1,.5]],c:[[1,.5],[1,0]],d:[[0,0],[1,0]],
 e:[[0,0],[0,.5]],f:[[0,.5],[0,1]],g:[[0,.5],[1,.5]],h:[[0,1],[1,0]],i:[[.42,.5],[1,0]]};

function stroke(x,y,z,w,h,bold,line){
 const [[a,b],[c,d]]=strokes[line];
 const ax=x-a*w,ay=y+b*h,bx=x-c*w,by=y+d*h;
 const dx=a===c?bold:b===d?0:bold*.65,dy=b===d?bold:a===c?0:bold*.55;
 return [ax-dx,ay-dy,z,ax+dx,ay+dy,z,bx-dx,by-dy,z,bx+dx,by+dy,z];
}

export function digits(kit,tag,label,x,y,z,h){
 const w=h*.54;
 [...label].forEach((digit,i)=>{
  const px=x+(label.length*.5-i)*w*1.35;
  for(const line of codes[Number(digit)])kit.append(tag,stroke(px,y,z,w,h,h*.070,line),[0,1,2,1,3,2]);
 });
}

export function gauge(T,kit,{x,y,z,r,range,step,kind,silver=false,redline,aux=false}){
 const n=r>.040?40:26;
 kit.solid('gauge',new T.CylinderGeometry(r*1.06,r*1.12,.009,n).rotateX(Math.PI/2),x,y,z+.003);
 kit.solid('face',new T.CircleGeometry(r,n),x,y,z-.004);
 kit.solid(silver?'silver':'rim',new T.TorusGeometry(r,.0023,5,n),x,y,z-.003);
 const counts=range&&step?Math.round(range/step):5,divisions=counts*5;
 for(let i=0;i<=divisions;i++){
  const a=start+sweep*i/divisions,major=i%5===0;
  const c=Math.cos(a),s=Math.sin(a),w=major?.00063:.00036;
  const points=[];
  for(const d of [r*(major?.81:.865),r*.937])for(const k of [-1,1]){
   points.push(x+c*d+s*k*w,y+s*d-c*k*w,z-.005);
  }
  kit.append(redline&&i>=divisions*(redline/range)?'warning':'marks',points,[0,1,2,1,3,2]);
  if(major&&range&&step){
   const number=kind==='tachometer'?Math.round(i*step/5000):Math.round(i*step/5);
   digits(kit,'marks',String(number),x+c*r*.68,y+s*r*.68-r*.046,z-.006,r*.092);
  }
 }
 kit.solid('gauge',new T.SphereGeometry(1,14,7).scale(.0045,.0045,.0022),x,y,z-.008);
 if(aux||kind){
  const angle=aux?1.73:start,dx=Math.cos(angle),dy=Math.sin(angle);
  const bx=-dy*.0013,by=dx*.0013;
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([-bx,-by,0,bx,by,0,dx*r*.77,dy*r*.77,0],3));
  g.setIndex([0,1,2]);g.computeVertexNormals();
  return {g,x,y,z:z-.011,range,sweep,name:kind?`driver-${kind}-needle`:`Auxiliary pointer ${x}`};
 }
 return null;
}

function convexSection(kit,tag,xy,z,depth){
 const points=[...xy.flatMap(([x,y])=>[x,y,z]),...xy.flatMap(([x,y])=>[x*.96,y*.96,z+depth])],idx=[],n=xy.length;
 for(let j=1;j<n-1;j++)idx.push(0,j,j+1,n,j+1+n,j+n);
 for(let j=0;j<n;j++){const k=(j+1)%n;idx.push(j,k,n+j,k,n+k,n+j);}
 kit.append(tag,points,idx);
}

export function steering(T,model,materials){
 const classic=model==='930',radius=classic?.169:.168;
 const carrier=new T.Group(),wheel=new T.Group();
 carrier.name='driver-steering-column';
 if(classic)carrier.position.set(.338,.738,.120);
 else carrier.position.set(.337,.789,.251);
 carrier.rotation.x=classic?.47:.43;
 wheel.name='driver-steering-wheel';wheel.userData.gripRadius=radius;
 carrier.add(wheel);
 const kit=cabinMeshKit(T);
 const rim=new T.TorusGeometry(radius,classic?.0125:.014,10,64);
 if(!classic){
  const position=rim.attributes.position;
  for(let i=0;i<position.count;i++){
   const y=position.getY(i);
   if(y<-.122)position.setY(i,-.122+(y+.122)*.83);
  }
 }
 kit.solid('grip',rim,0,0,0);
 const fastener=classic?'rim':'silver';
 for(const sign of [-1,1]){
  const side=values=>values.map(([x,y])=>[sign*x,y]);
  if(classic){
   convexSection(kit,fastener,side([[.031,.036],[.146,.042],[.166,.016],[.152,-.020],[.027,-.026]]),.018,.008);
   convexSection(kit,'grip',side([[.054,.033],[.126,.038],[.132,.002],[.058,-.015]]),.014,.008);
  }else{
   convexSection(kit,'silver',side([[.031,.036],[.152,.046],[.166,.028],[.033,.021]]),.018,.008);
   convexSection(kit,'silver',side([[.037,-.027],[.153,-.022],[.163,.021],[.149,.017],[.032,-.013]]),.018,.008);
   convexSection(kit,'rim',side([[.107,.053],[.132,.074],[.140,.041],[.113,.019]]),.048,.005);
  }
 }
 convexSection(kit,fastener,classic?
  [[-.032,-.033],[.031,-.033],[.022,-.153],[.008,-.169],[-.012,-.164],[-.022,-.15]]:
  [[-.048,-.038],[.050,-.038],[.027,-.157],[.013,-.166],[-.015,-.166],[-.029,-.147]],.018,.009);
 kit.solid('grip',new T.SphereGeometry(1,28,12).scale(classic?.059:.052,classic?.052:.049,.020),0,0,.011);
 kit.solid(classic?'rim':'silver',new T.TorusGeometry(classic?.027:.031,.0016,6,32),0,0,-.009);
 // Stamped metal insert in the real hub. The generic shield has no raster badge.
 convexSection(kit,'badge',[[0,-.017],[-.012,-.010],[-.014,.014],[.014,.014],[.012,-.010]],-.012,.001);
 for(const m of kit.build(materials,classic?'930 wheel':'GT3 wheel'))wheel.add(m);
 for(const [side,sign] of [['left',1],['right',-1]]){
  const grip=new T.Group();grip.name='steering-grip-'+side;grip.position.x=radius*sign;wheel.add(grip);
 }
 const housing=new T.Mesh(new T.CylinderGeometry(.034,.045,.17,20).rotateX(Math.PI/2),materials.rim);
 housing.position.z=.094;housing.name='Stationary steering column';carrier.add(housing);
 return carrier;
}

export function gt3Display(T,materials){
 const position=[],all=[],bits=[];
 for(const [i,{x,y,size}] of [
  {x:.268,y:.812,size:.009},{x:.255,y:.812,size:.009},{x:.242,y:.812,size:.009},{x:.254,y:.834,size:.012}
 ].entries()){
  const digit={};
  for(const line of Object.keys(strokes)){
   const a=position.length/3;
   position.push(...stroke(x,y,.419,size*.54,size,size*.081,line));
   digit[line]=[a,a+1,a+2,a+1,a+3,a+2];
  }
  bits[i]=digit;
 }
 const geometry=new T.BufferGeometry(),index=new T.Uint16BufferAttribute(new Uint16Array(216),1);
 index.setUsage(T.DynamicDrawUsage);
 geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));geometry.setIndex(index);
 geometry.setAttribute('normal',new T.Float32BufferAttribute(position.map((_,i)=>i%3===2?-1:0),3));
 const mesh=new T.Mesh(geometry,materials.lcd);
 mesh.name='GT3 / TFT road speed and gear';mesh.frustumCulled=false;
 let previous;
 function update(state){
  const kph=Number.isFinite(state.speed)?Math.min(999,Math.round(Math.abs(state.speed)*3.6)):0;
  const gear=state.gear<0?'R':state.gear>0?String(Math.min(9,state.gear)):'N';
  const value=String(kph).padStart(3,' ')+gear;
  if(value===previous)return;
  previous=value;all.length=0;
  for(let i=0;i<value.length;i++){
   const c=value[i],segments=c==='R'?'abefgi':c==='N'?'bcefh':codes[Number(c)];
   if(c===' '||!segments)continue;
   for(const line of segments)all.push(...bits[i][line]);
  }
  index.array.set(all);index.array.fill(0,all.length);
  index.needsUpdate=true;geometry.setDrawRange(0,all.length);
 }
 update({speed:0,gear:0});
 return {mesh,update};
}
