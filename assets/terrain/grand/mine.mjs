// An abandoned hard-rock headframe, an ore bin and its timber trestle.
// Long cable stays, sheaves and a sloping feed are read in silhouette.
import {station,frame,seeded} from './fabrication.mjs';
export function mine({T,root,track,ground,block,beam,pad,low}){
 const location=3872,p=station(track,location,-38),yaw=track.sample(location).yaw+.19;
 p[1]=ground(p[0],p[2]);
 const F=frame(p,yaw),rand=seeded(657214);
 const rust=0x85462a,iron=0x67412e,cream=0xc4aa84,wood=0x8d6745;
 const sh=F(0,0,40),floor=ground(sh[0],sh[2])-p[1];
 const run=(a,b,w,col=iron)=>beam('steel',col,F(...a),F(...b),w,w);
 const post=(u,z,t,w,d,col)=>{
  const f=F(u,0,z),base=ground(f[0],f[2])-p[1];
  pad(F(u,base+.53,z),w+.68,d+.63,yaw);
  block('wood',col,F(u,(t+base)/2,z),w,Math.max(.2,t-base),d,yaw);
 };
 // Hoisting sheaves share a horizontal spindle. Their dark rims read
 // separately from the toothed flanges when seen edge on.
 for(const u of [-1.14,1.14]){
  const hoop=new T.Mesh(new T.TorusGeometry(2.41,.17,6,low?28:54),new T.MeshStandardMaterial({color:iron,metalness:.38,roughness:.62}));
  hoop.rotation.y=yaw+Math.PI*.5;hoop.position.fromArray(F(u,24.6,0));hoop.castShadow=true;hoop.name='Hoist / grooved rim';root.add(hoop);
  for(let j=0;j<7;j++){
   const dy=Math.sin(j*Math.PI/7)*2.39,dz=Math.cos(j*Math.PI/7)*2.39;
   run([u,24.6-dy,-dz],[u,24.6+dy,dz],.108,rust);
  }
  run([u,26.87,1.00],[u,floor+4.9,35],.085,0x37312d);
  run([u,24.6,-2.41],[u,.3,-2.41],.069,0x37312d);
 }
 run([-2.7,24.6,0],[2.7,24.6,0],.48);
 for(const side of [-1,1]){
  for(const face of [-1,1]){
   const step=i=>[side*(4-i*.38),.22+4.86*i,face*(3.61-.39*i)];
   pad(F(...step(0)),1.7,1.7,yaw);
   run(step(0),step(5),.55,rust);
   for(let i=0;i<5;i++){
    const a=step(i),b=step(i+1);
    if(face===-1){
     run(a,[a[0],a[1],-a[2]],.25);
     run(a,[b[0],b[1],-b[2]],.19,rust);
     run([a[0],a[1],-a[2]],b,.19,rust);
    }
    if(side===1){
     run(a,[-a[0],a[1],a[2]],.26);
     run(a,[-b[0],b[1],b[2]],.19);
     run([-a[0],a[1],a[2]],b,.19);
    }
   }
  }
  pad(F(side*4,.42,15),2,2,yaw);
  run([side*4,0,15],[side*2,24,1.4],.57,rust);
  for(let j=1;j<5;j++)run([side*(4-.4*j),j*4.8,3.58-.4*j],[side*(4-.4*j),j*4.8,15-2.72*j],.22);
  run([side*4,0,15],[-side*2,24,1.4],.14);
 }
 for(const y of [10.1,19.92,23.94]){
  block('steel',iron,F(0,y,0),7.3,.32,6.12,yaw);
  for(const side of [-1,1]){
   for(let i=-3;i<=3;i+=1.5)run([3.57*side,y,i],[3.57*side,y+1.22,i],.07);
   for(const h of [.6,1.22])run([3.57*side,y+h,-3],[3.57*side,y+h,3],.061);
  }
 }
 // Ventilated ore storage siding. End-grain posts and diagonal rigging
 // carry the elevated bins independently of the height of the spoil heap.
 for(let z=-27;z<=-12;z+=5){
  for(const side of [-1,1]){
   const x=side*3.7+4;
   post(x,z,13,.52,.55,wood);
   if(z< -12){
    beam('wood',wood,F(x,1,z),F(x,8.22,z+5),.23,.27);
    beam('wood',wood,F(x,1,z+5),F(x,8.22,z),.23,.27);
   }
  }
  block('wood',wood,F(4,7.96,z),9.15,.73,.51,yaw);
 }
 for(let j=0;j<14;j++){
  const y=8.3+.337*j;
  for(const side of [-1,1]){
   block('wood',rand()<.57?wood:0x75563c,F(4+side*3.51,y,-19.5),.29,.323,15,yaw);
   block('wood',rand()<.63?0x806144:0x926d48,F(4,y,-19.5+side*7.53),7.54,.32,.33,yaw);
  }
 }
 for(let z=-27.7;z< -11.2;z+=.84){
  block('steel',rand()<.52?0xa88661:0x8c593d,F(4,13.19,z),8.91,.16,.85,yaw,.11);
 }
 for(const side of [-1,1]){
  run([side*1.08,17.6,0],[4+side*1.08,13.13,-14],.49,rust);
  run([side*1.08,18.85,0],[4+side*1.08,14.38,-14],.077);
 }
 for(let i=0;i<=13;i++)run([-1.08+4*i/13,17.9-4.47*i/13,-14*i/13],[1.08+4*i/13,17.9-4.47*i/13,-14*i/13],.39,cream);
 pad(F(0,floor+.33,40),12,13,yaw);
 block('wood',0x8f7155,F(0,floor+3.28,40),11.5,6.1,12.7,yaw);
 for(const side of [-1,1])block('steel',0x81523b,F(3.04*side,floor+7.03,40),6.34,.19,13.9,yaw,-side*.27);
 // The gables are boarded up to the rake. The pulleys feed into
 // metal collars over the shutter doors on the near end.
 for(const side of [-1,1]){
  const z=40+side*6.36;
  for(let j=0;j<30;j++){
   const x=(j-14.5)*.38,h=1.53-.27*Math.abs(x);
   block('wood',rand()<.48?0x77513b:0x87644a,F(x,floor+6.31+h/2,z),.37,h,.14,yaw);
  }
  for(const g of [-1,1]){
   block('wood',0x59432f,F(g*3,floor+7.04,z+side*.49),6.29,.21,.14,yaw,-g*.27);
   block('wood',0x654930,F(g*5.65,floor+3.26,z),.22,6.26,.29,yaw);
  }
  block('wood',0x59432f,F(0,floor+6.28,z),11.65,.19,.31,yaw);
  block('wood',0x63503c,F(0,floor+2.38,z),4.32,4.11,.13,yaw);
  for(let i=0;i<18;i++){
   block('steel',rand()<.54?iron:rust,F((i-8.5)*.225,floor+2.38,z+side*.083),.215,4.06,.08,yaw);
  }
  for(const x of [-1.14,1.14])block('steel',0x26211f,F(x,floor+5.61,z),.84,.93,.23,yaw);
 }
 for(let i=0;i<7;i++)block('glass',0x3c3a32,F(5.81,floor+4.31,35.4+i*1.53),.12,1.44,1.17,yaw);
}
