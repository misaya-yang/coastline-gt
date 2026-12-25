// Each barrel has two exposed rings and a dark joint behind the projecting
// stones. The cut beds are elliptical, including the underside of the span.
import {seeded} from './fabrication.mjs';
import {terrainTile,canLoadCoastal} from '../coastal-scans.mjs';

export function buildBarrels({T,low,wet,root},F,{radius,rise,soffit,depth,width,yaw}){
 const rnd=seeded(19865),positions=[],uv=[],colours=[],triangles=[];
 function quad(a,b,c,d,k,room,orient=0){
  const start=positions.length/3;
  for(const [x,y,z] of [a,b,c,d]){
   positions.push(x,y,z);
   const shade=k*(.57+.43*Math.min(1,Math.abs(z)/1.66));
   colours.push(shade,shade*.973,shade*.906);
   const tx=orient===1?z:x,ty=orient===2?z:y;
   uv.push(tx*.49+room,ty*.49+room*1.53);
  }
  triangles.push(start,start+1,start+2,start,start+2,start+3);
 }
 for(let i=-2;i<=2;i++){
  const n=low?37:57,centre=i*width;
  const joint=Array.from({length:n+1},(_,j)=>Math.PI*(j+(j>0&&j<n?.43*(rnd()-.5):0))/n);
  const point=(angle,dr,z)=>[centre+(radius+dr)*Math.cos(angle),soffit+(rise+dr)*Math.sin(angle),z];
  for(let j=0;j<n;j++){
   const a=joint[j]+.00054,b=joint[j+1]-.00054;
   const key=j===(n-1)/2;
   const inner=-.07-.048*rnd(),outer=key?.90:.44+.14*rnd();
   const lip=key?.146:.064+.04*rnd(),u=rnd()*5,c=.84+.48*rnd();
   for(const side of [-1,1]){
    const cut=side*(depth*.5-.125),reveal=side*(depth*.5+lip);
    const ring=(start,end,r,R,z)=>[point(start,r,z),point(start,R,z),point(end,R,z),point(end,r,z)];
    const front=ring(a+.0017,b-.0017,inner+.015,outer-.021,reveal);
    const bevel=ring(a,b,inner,outer,reveal-side*.024);
    const back=ring(a,b,inner,outer,cut);
    const skin=side<0?front.slice().reverse():front;
    quad(...skin,c,u);
    for(let e=0;e<4;e++){
     const f=(e+1)%4;
     // Winding is reversed on the forward portal.
     const strip=(x,y,k)=>quad(...(side<0?[x[e],x[f],y[f],y[e]]:[x[e],y[e],y[f],x[f]]),
       k,u,Math.abs(x[e][1]-x[f][1])>.34?1:2);
     if(!low)strip(front,bevel,c*.81);
     strip(low?front:bevel,back,c*(e===1?.87:.54));
    }
    // Intrados blocks are actual surfaces recessed between the rings.
    const mid=side*(depth*.5-.122),r=inner+.014;
    const arch=[point(a,r,0),point(b,r,0),point(b,r,mid),point(a,r,mid)];
    if(side<0)arch.reverse();
    quad(...arch,c*.58,u,Math.abs(Math.cos(a))>.65?1:2);
   }
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colours,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex(triangles);g.computeVertexNormals();g.computeBoundingSphere();
 const m=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:wet?.72:.92,envMapIntensity:.55});
 const mesh=new T.Mesh(g,m);
 mesh.name='Acquedotto / beveled voussoirs and intrados';
 mesh.position.fromArray(F(0,0,0));mesh.rotation.y=yaw;
 mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);
 if(!canLoadCoastal())return;
 return Promise.all([terrainTile(T,'regions/bedrock-albedo.webp'),
  low?null:terrainTile(T,'regions/bedrock-normal.webp',false)]).then(([map,norm])=>{
   m.map=map;m.normalMap=norm;m.normalScale.setScalar(.51);m.needsUpdate=true;
  }).catch(()=>console.warn('Weathered vault surface unavailable'));
}
