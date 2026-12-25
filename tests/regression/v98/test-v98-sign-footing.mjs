import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from '../../../vendor/three/build/three.module.js';
import {grandRoute} from '../../../assets/track/grand-routes.mjs';
import {GAME_CATALOG} from '../../../src/catalog/game-catalog.mjs';
import {createTrack} from '../../../src/world/track.mjs';

function instances(root,name){
 const rows=[],matrix=new T.Matrix4(),point=new T.Vector3(),size=new T.Vector3();
 root.traverse(mesh=>{
  if(!mesh.isInstancedMesh||mesh.name!==name)return;
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,matrix);
   matrix.premultiply(mesh.matrixWorld);
   point.setFromMatrixPosition(matrix);
   size.setFromMatrixScale(matrix);
   rows.push({x:point.x,z:point.z,low:point.y-size.y*.5,high:point.y+size.y*.5});
  }
 });
 return rows;
}

const sameFoot=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)<.002;

test('regional sign shafts reach a footing embedded in the visible road shoulder',async()=>{
 let bayinEastWall=0;
 for(const {id:circuitId} of GAME_CATALOG.circuits){
  for(const layout of ['classic','grand']){
   if(layout==='grand'&&!grandRoute(circuitId))continue;
   const scene=new T.Scene(),track=createTrack(T,scene,{circuitId,layout,quickArt:true});
   await track.furnitureReady;
   scene.updateMatrixWorld(true);
   const posts=instances(track.root,'Road sign posts').filter(item=>item.high-item.low>1);
   const bases=instances(track.furnitureRoot,'Cast concrete footings');
   const sockets=instances(track.furnitureRoot,'Sign mounting U-bars');
   const verge=track.root.children.filter(mesh=>mesh.userData.vergeSector);
   const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0);
   assert(posts.length>10&&posts.length===bases.length,`${circuitId}/${layout}: each post has a concrete base`);
   for(const post of posts){
    const s=track.project(post.x,post.z).s;
    const where=`${circuitId}/${layout} at ${s.toFixed(1)} m`;
    const base=bases.find(item=>sameFoot(post,item));
    assert(base,`${where}: base is centered on its shaft`);
    ray.set(new T.Vector3(post.x,post.low+6,post.z),down);
    const hits=ray.intersectObjects(verge,false);
    assert(hits.length,`${where}: shaft is above the rendered shoulder`);
    const bed=hits[0].point.y;
    assert(base.high>bed+.01&&base.high<bed+.12&&base.low<bed-.12,`${where}: top ${base.high}, bed ${bed}, bottom ${base.low}`);
    if(post.low>base.high-.005){
     const socket=sockets.find(item=>sameFoot(item,post));
     assert(socket&&socket.low<base.high-.015&&socket.high>post.low+.015,`${where}: steel bridges shaft ${post.low} to concrete ${base.high}`);
     if(circuitId==='bayin'&&layout==='grand'&&Math.abs(s-5612)<45)bayinEastWall++;
    }
    const contacts=track.postContactsIn({minX:post.x,maxX:post.x,minZ:post.z,maxZ:post.z});
    assert(contacts.some(item=>item.kind==='sign'&&sameFoot(item,post)&&item.radius===.038),`${where}: preserves original narrow collision shaft`);
   }
  }
 }
 assert(bayinEastWall>0,'the exposed steel connection at the photographed east wall is exercised');
});
