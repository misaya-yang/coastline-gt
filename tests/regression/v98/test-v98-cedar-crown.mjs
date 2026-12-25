import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {saplingGeometry,saplingMaterial} from '../../../assets/terrain/woodland-verge.mjs';

const crown=saplingGeometry(T),parts=crown.attributes.saplingPart,index=crown.index;
const interior=[],partsCounts=[0,0,0];
for(let i=0;i<index.count;i+=3){
 const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2),h=parts.getX(a);
 assert.equal(parts.getX(b),h);assert.equal(parts.getX(c),h);
 partsCounts[h]++;
 if(h===1)interior.push(a,b,c);
}
assert.ok(partsCounts.every(n=>n>=24),'bole, opaque canopy and alpha-tested photos all have actual geometry');
assert.ok(index.count/3<180,'the one-draw sapling uses fewer than 180 triangles');
const g=crown.clone();g.setIndex(interior);
const shape=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}));
const ray=new T.Raycaster(),origin=new T.Vector3(),dir=new T.Vector3();
const silhouettes=[];
for(let i=0;i<8;i++){
 const a=i*Math.PI/4,cs=Math.cos(a),sn=Math.sin(a);
 dir.set(-cs,0,-sn);
 let cover=0;
 for(let y=.20;y<=.90;y+=.035){
  origin.set(4*cs,y,4*sn);
  ray.set(origin,dir);
  assert.ok(ray.intersectObject(shape).length,'tree keeps an opaque crown from any bearing at y='+y);
  for(let x=-.30;x<=.30;x+=.04){
   origin.set(4*cs-x*sn,y,4*sn+x*cs);
   ray.set(origin,dir);
   if(ray.intersectObject(shape).length)cover++;
  }
 }
 assert.ok(cover>126,'full inner silhouette persists when the photo mips lose tips');
 silhouettes.push(cover);
}

const material=saplingMaterial(T,new T.Texture());
const shader={
 vertexShader:T.ShaderLib.lambert.vertexShader,
 fragmentShader:T.ShaderLib.lambert.fragmentShader
};
material.onBeforeCompile(shader);
assert.match(shader.fragmentShader,/if\(youngPart>1\.5\)diffuseColor\.a\*=spruce\.a/);
assert.ok(!shader.fragmentShader.includes('#include <map_fragment>'));
assert.match(shader.fragmentShader,/#include <alphatest_fragment>/);
assert.equal(material.alphaToCoverage,false,'small crowns use a single explicit alpha cutoff');
console.log('PASS opaque juvenile crowns at eight bearings, bounded triangles and independent photo alpha', {partsCounts,silhouettes});
