// Timing transponders stand on the apron outside the white line. Their
// reflective sleeves pick up sun and headlights, and stay readable in mist.
export function makeTimingPosts(T,track){
 const gate=new T.Group();
 gate.name='Timing checkpoint';
 gate.visible=false;
 const black=new T.MeshStandardMaterial({color:0x302f2b,roughness:.70});
 const white=new T.MeshStandardMaterial({color:0xe1ded2,roughness:.51});
 const amber=new T.MeshStandardMaterial({color:0xff8726,roughness:.51,emissive:0x6a2805});
 const frame=new T.BoxGeometry(.13,2.28,.13);
 const foot=new T.BoxGeometry(.31,.22,.34);
 const band=new T.BoxGeometry(.146,.29,.145);
 for(const side of [-1,1]){
   const x=side*(track.width+.34);
   for(const [geo,material,y] of [[frame,black,1.05],[foot,black,.005],[band,white,1.39],[band,amber,1.68],[band,white,1.97]]){
     const part=new T.Mesh(geo,material);
     part.position.set(x,y,0);
     part.castShadow=geo===frame;
     part.receiveShadow=true;
     gate.add(part);
   }
 }
 return gate;
}
