// Stone watercourse across the interior Ligurian valley. Each opening is
// a true barrel vault. The lining and tapered stones share the same ellipse.
import {growValley} from './groves.mjs';
import {terrace} from './terrace.mjs';
import {watercourseMasonry} from './masonry.mjs';
import {buildBarrels} from './vault.mjs';
import {station,frame,seeded} from './fabrication.mjs';
import {terrainTile,canLoadCoastal} from '../coastal-scans.mjs';

export async function arcade(kit){
 const {T,track,ground,root,low,wet,block,beam,pad}=kit;
 const centre=3816,yaw=track.sample(centre).yaw,F=frame(station(track,centre),yaw);
 const rand=seeded(74848),width=24.6,depth=3.18,soffit=4.9,rise=8.71,radius=10.79;
 const surroundings=Promise.all([growValley(kit),terrace(kit)]);
 const barrel=buildBarrels(kit,F,{radius,rise,soffit,depth,width,yaw});
 const stone=watercourseMasonry(T,{width,yaw,wet,origin:F(0,0,0)});
 function projectStone(g,axisOffset=0){
  const uv=g.attributes.uv,position=g.attributes.position,normal=g.attributes.normal;
  for(let j=0;j<uv.count;j++){
   const u=Math.abs(normal.getX(j))>.7?position.getZ(j):position.getX(j);
   const v=Math.abs(normal.getY(j))>.7?position.getZ(j):position.getY(j);
   uv.setXY(j,u*.4+.203*axisOffset,v*.4-.317*axisOffset);
  }
  const mesh=new T.Mesh(g,stone);
  mesh.rotation.y=yaw;mesh.castShadow=mesh.receiveShadow=true;
  root.add(mesh);
  return mesh;
 }
 const brown=0x928877,plinth=0x867d6c;
 // The main span carries a mortar backing, intrados, cornice, cap stones
 // and a narrow service walk, with the adjacent bays bedded into the banks.
 for(let i=-2;i<=2;i++){
  const x=i*width;
  const arch=new T.Shape();
  arch.moveTo(x-width/2,soffit);
  for(let n=0;n<=36;n++){
   const angle=Math.PI*(1-n/36);
   arch.lineTo(x+radius*Math.cos(angle),soffit+rise*Math.sin(angle));
  }
  arch.lineTo(x+width/2,soffit);arch.lineTo(x+width/2,15.15);
  arch.lineTo(x-width/2,15.15);arch.closePath();
  const g=new T.ExtrudeGeometry(arch,{depth,bevelEnabled:false});
  const mesh=projectStone(g,i);
  mesh.name='Acquedotto / vaulted spandrel '+i;
  mesh.position.fromArray(F(0,0,-depth/2));
  for(const face of [-1,1]){
   for(let j=0;j<9;j++){
    const u=x+((j+.5)/9-.5)*width;
    block('base',rand()<.5?brown:0xc0ad88,F(u,15.27,face*1.56),width/9-.013,.24,.66,yaw);
    block('masonry',plinth,F(u,15.79,face*1.42),width/9,.88,.41,yaw);
   }
   // Interrupt the cap courses with weather outlets and recessed block ties.
   for(let j=0;j<4;j++){
    const u=x+(j-1.5)*5.88;
    block('base',0x665f53,F(u,14.84,face*1.787),.39,.19,.61,yaw);
    block('zinc',0x332f28,F(u,14.82,face*2.103),.225,.086,.019,yaw);
   }
   block('base',0xa89d88,F(x,16.31,face*1.42),width,.17,.57,yaw);
   block('base',plinth,F(x,14.95,face*1.62),width,.14,.17,yaw);
  }
  block('masonry',0x8a8674,F(x,15.26,0),width,.24,2.65,yaw);
 }
 for(let i=-3;i<=2;i++){
  const x=(i+.5)*width;
  pad(F(x,soffit+.02,0),width-2*radius,depth,yaw,0x9a8d76);
  block('base',brown,F(x,soffit,0),3.84,.31,3.72,yaw);
  block('base',plinth,F(x,soffit-.24,0),3.5,.15,3.52,yaw);
  block('base',0xaaa390,F(x,soffit+.17,0),3.96,.106,3.9,yaw);
  const foot=F(x,0,0),base=ground(foot[0],foot[2])-foot[1];
  if(base<4.3){
   const h=4.77-base;
   const pier=projectStone(new T.BoxGeometry(3.1,h,3.27),i);
   pier.position.fromArray(F(x,base+h*.5,0));
   pier.name='Acquedotto / quarried pier '+i;
   // Spread the thrust across a battered plinth with its own drip course.
   const crest=Math.min(4.35,base+1.21);
   const footing=projectStone(new T.BoxGeometry(3.78,1.38,3.83),i+3);
   footing.position.fromArray(F(x,crest-.69,0));
   block('base',plinth,F(x,crest,0),3.88,.145,3.94,yaw);
   block('base',brown,F(x,crest+.115,0),3.56,.094,3.63,yaw);
   // Narrow raised pilasters interrupt the springer. Both sides are
   // stone-clad and continue up to the projecting cap of the arcade.
   const height=14.81-crest;
   const quoin=projectStone(new T.BoxGeometry(1.94,height,3.41),7+i);
   quoin.position.fromArray(F(x,crest+height*.5,0));
   block('base',plinth,F(x,14.81,0),2.1,.18,3.58,yaw);
  }
  if(i===-1||i===0){
   beam('zinc',0x574637,F(x,.1,-1.8),F(x,15.1,-1.8),.185,.185,true);
   for(let j=0;j<7;j++)block('zinc',0x3c3930,F(x,1+2*j,-1.79),.34,.088,.27,yaw);
  }
 }
 if(canLoadCoastal())try{
  const [map,bump,rough]=await Promise.all([
   terrainTile(T,'grand/liguria-diff.webp'),
   low?null:terrainTile(T,'grand/liguria-nor_gl.webp',false),
   low?null:terrainTile(T,'grand/liguria-rough.webp',false)
  ]);
  stone.map=map;stone.normalMap=bump;stone.roughnessMap=rough;
  stone.roughness=wet?.73:.98;stone.normalScale.setScalar(.66);
  stone.color.setHex(0xf2f6fa);stone.needsUpdate=true;
 }catch{console.warn('Ligurian arch face unavailable');}
 await Promise.all([barrel,surroundings]);
}
