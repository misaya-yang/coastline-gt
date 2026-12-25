// Offline alignment reference for the Blender artists. All coordinates
// are in the selected game's frame. No browser or runtime path uses this file.
import * as T from '../../vendor/three/build/three.module.js';
import {writeFileSync,readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {field,source,track,sun} from './game-surface.mjs';
import {mountScarps} from '../../src/world/mesa/scarps.mjs';
import {decodeScarps} from '../../assets/terrain/mesa-survey/scarps.mjs';
import {placeUpperLedges,decodeUpperLedges} from '../../src/world/mesa/upper-ledges.mjs';
import {mountSouthernBeds,decodeBeds} from '../../src/world/mesa/southern-beds.mjs';
const dest=process.argv[2];
if(!dest)throw new Error('Specify an intermediate workspace file');
function load(path){
 const raw=gunzipSync(readFileSync(new URL(path,source)));
 return raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength);
}
const blocks=[],objects=[],marker=[];
const trackPos=(s)=>{
 const p=track.sample(s),a=track.sample(s+1),b=track.sample(s-1);
 return {s,x:p.x,y:track.surfaceY(s,0),z:p.z,yaw:p.yaw,grade:Math.atan((a.y-b.y)*.5),bank:Math.atan((track.surfaceY(s,1)-track.surfaceY(s,-1))*.5)};
};
for(let i=0;i<track.length;i+=4)marker.push(trackPos(i));
const lineup=[33,98,213,292,380,500,728,921,1185,1480,1640,1790,1880,2050,2140,2290].map(trackPos);
function add(g,group,name,paint){
 const v=g.attributes.position.array,t=g.index.array;
 objects.push({name,group,paint,points:v.length/3,triangles:t.length/3});
 blocks.push(Buffer.from(v.buffer,v.byteOffset,v.byteLength),Buffer.from(new Uint32Array(t).buffer));
}
function append(title,make,paint){
 const group=new T.Group();
 make(group,new T.MeshStandardMaterial());
 group.traverse(o=>{if(o.isMesh)add(o.geometry,title,o.name,paint);});
}
append('01  Graded 3DEP field',(g,m)=>field.mount(g,m),'slope');
append('02  Vertical survey returns',(g,m)=>mountScarps(T,g,m,field,decodeScarps(load('mesa-survey/fruita-scarps.bin.gz'))),'cliff');
append('03  Upper outcrops',(g,m)=>placeUpperLedges(T,g,m,field,decodeUpperLedges(load('mesa-upper/upper-ledges.bin.gz'))),'bed');
append('04  Southern strata',(g,m)=>mountSouthernBeds(T,g,m,field,decodeBeds(load('mesa-survey/southern-beds.bin.gz'))),'bed');
track.conformShoulderToGround?.(field.ground,{groundY:field.ground,groundVertexAt(x,z,site){site.y=field.ground(x,z);}});
const colours=[['Worn basalt','tarmac'],['Sealed road shoulder /','verge'],['US red-mesa passing zones','stripe'],['Reflective gypsum','white'],['W-beam','rail'],['Graphite cells','tarmac'],['Hand stencilled','white']];
for(const o of track.root.children){
 const colour=colours.find(([key])=>o.name.startsWith(key));
 if(!colour||!o.isMesh||!o.geometry.index)continue;
 add(o.geometry,'05  Road and safety rail',o.name,colour[1]);
}
const header=Buffer.from(JSON.stringify({objects,marker,lineup,sun:sun.toArray(),length:track.length}));
const size=Buffer.alloc(4);size.writeUInt32LE(header.length);
writeFileSync(dest,Buffer.concat([size,header,...blocks]));
console.log(objects.length,'survey and road meshes',objects.reduce((n,o)=>n+o.triangles,0),'triangles');
