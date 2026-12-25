// Recessed reverse lamps. The flat source quads floated in front of the
// outboard end of the lens. Project a fluted insert onto both actual
// curved brake housings once at decode time, retaining the reverse circuit.
export function seatReverseOptics(T,parts){
 const back=parts.find(([,name])=>name==='reverse');
 const lens=parts.find(([,name])=>name==='stop');
 if(!back||!lens)return;
 const target=new T.Mesh(lens[0],new T.MeshBasicMaterial({side:T.DoubleSide}));
 const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,0,1));
 const positions=[],faces=[];
 const rim=[[-.005,-.003],[-.004,.0018],[-.003,.0026],[.003,.0026],[.004,.0018],[.005,-.003]];
 for(const sign of [-1,1]){
  for(let i=0;i<=32;i++){
   const x=.447+.226*i/32,start=positions.length/3;
   for(const [j,[rise,depth]] of rim.entries()){
    const y=.704-.075*(x-.48)+rise;
    ray.ray.origin.set(x*sign,y,-3);
    const hit=ray.intersectObject(target,false)[0];
    if(!hit||hit.point.z> -1.6)throw Error('Reverse lens mount is outside the R8 tail');
    positions.push(x*sign,y,hit.point.z-depth+(i%2?.00038:0));
    if(i&&j){
     const a=start+j,b=a-rim.length;
     if(sign===1)faces.push(b-1,b,a-1,b,a,a-1);
     else faces.push(b-1,a-1,b,b,a-1,a);
    }
   }
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setIndex(faces);g.computeVertexNormals();g.computeBoundingSphere();
 back[0]=g;
 target.material.dispose();
}
