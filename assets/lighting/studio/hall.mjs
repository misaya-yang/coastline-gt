// Dimensions are metres. The camera can orbit the staged car without seeing
// an open back, a cyclorama edge or exterior light entering behind the rig.
const depth=16.0,width=15.2,height=8.1;
// This slab is world-aligned. Both wall sets rotate by 0.27 rad, putting
// the two deepest inside corners 19.48 m from the centre on the Z axis.
// Extend the same two triangles under the wall footings (up to 19.91 m).
export const STUDIO_FLOOR_SIZE=[40,40];

export function buildStudioHall(T,scene,probe,{light=false}={}) {
 const room=new T.Group(),capture=new T.Group();
 room.name='Showroom / automotive photography hall';
 const concrete=new T.MeshStandardMaterial({color:light?0x777a78:0x394248,roughness:.87,envMapIntensity:.37});
 concrete.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 hallPoint;')
   .replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
    vec4 studioWall=vec4(transformed,1.);
    #ifdef USE_INSTANCING
    studioWall=instanceMatrix*studioWall;
    #endif
    hallPoint=(modelMatrix*studioWall).xyz;`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 hallPoint;')
   .replace('#include <color_fragment>',`#include <color_fragment>
    float wallHeight=(hallPoint.y-1.65)*.48;
    float sideways=(hallPoint.x+hallPoint.z*.3+3.)*.061;
    float graze=exp(-wallHeight*wallHeight);
    float side=exp(-sideways*sideways);
    diffuseColor.rgb*=.67+.47*side*graze;
    diffuseColor.rgb+=vec3(.022,.016,.010)*graze*side;`);
 };
 const frame=new T.MeshStandardMaterial({color:light?0x454a4c:0x20282c,roughness:.77,metalness:.23,envMapIntensity:.29});
 const recess=new T.MeshBasicMaterial({color:light?0x3b4041:0x181f24});
 const canvas=new T.MeshBasicMaterial({color:light?0x9ea4a0:0x7b898d});
 const subsurface=new T.MeshBasicMaterial({color:light?0xb7bdb9:0xb8c5c8});
 const trim=new T.MeshBasicMaterial({color:0x4d5557});
 const brass=new T.MeshBasicMaterial({color:0x614e35});
 const window=new T.ShaderMaterial({
  uniforms:{level:{value:light?.42:.30}},
  vertexShader:`varying vec2 banner;
    void main(){banner=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 banner;
    uniform float level;
    void main(){
      float lip=smoothstep(0.,.14,banner.y)*(1.-smoothstep(.85,1.,banner.y));
      float spread=.45+.54*smoothstep(0.,.14,banner.x)*(1.-smoothstep(.86,1.,banner.x));
      gl_FragColor=vec4(vec3(.88,.93,.94)*level*(.46+.54*lip)*spread,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
 });

 function box(target,material,x,y,z,w,h,d) {
  const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),material);
  mesh.userData.studioBox=true;
  mesh.position.set(x,y,z);target.add(mesh);return mesh;
 }
 function wall(x,z,yaw,length,side) {
  const wall=new T.Group();wall.position.set(x,0,z);wall.rotation.y=yaw;
  room.add(wall);
  box(wall,concrete,0,height*.5,-.18,length,height,.34);
  box(wall,frame,0,.16,.024,length,.31,.07);
  box(wall,recess,0,height-1.21,.016,length,2.29,.032);
  const opening=side?16.2:18.5;
  const y=side?3.54:2.74;
  const setback=side?1.36:-1.14;
  box(wall,recess,setback,y,.031,opening+.36,.98,.09);
  const panel=new T.Mesh(new T.PlaneGeometry(opening,.63),window);
  panel.position.set(setback,y,.083);wall.add(panel);
  box(wall,frame,setback,y-.39,.117,opening+.08,.084,.17);
  box(wall,side?brass:trim,setback,y+.39,.093,opening+.11,.032,.08);
  for(const end of [-1,1]){
   const edge=(length*.5-1.15)*end;
   box(wall,frame,edge,height*.5,.032,.25,height,.24);
   box(wall,frame,setback+opening*.5*end,y,.081,.074,.9,.12);
  }
  // Flush service access stands behind the set and gives the cladding scale.
  if(side){
   const entry=length*.5-4.2;
   box(wall,recess,entry,1.36,.042,2.58,2.71,.12);
   box(wall,frame,entry,1.35,.115,2.40,2.64,.07);
   box(wall,trim,entry-.86,1.13,.155,.13,.033,.024);
  }else{
   for(const [i,seam] of [-7.8,-2.65,2.61,8.03].entries()){
    box(wall,recess,seam,y*.4,.004,.014,y*.79,.004);
    if(i===0||i===3)box(wall,frame,seam,height-1.48,.22,.18,2.12,.12);
   }
  }
  const proxy=new T.Group();proxy.position.set(x,0,z);proxy.rotation.y=yaw;
  capture.add(proxy);
  box(proxy,canvas,0,height*.5,-.18,length,height,.34);
  box(proxy,recess,0,.18,.026,length,.35,.041);
  box(proxy,subsurface,setback,y,.056,opening,.68,.08);
 }
 wall(0,-depth,0,width*2,false);wall(0,depth,Math.PI,width*2,true);
 wall(-width,0,Math.PI*.5,depth*2,true);wall(width,0,-Math.PI*.5,depth*2,false);
 for(const z of [-8.9,-3.2,3.4,9.7])box(room,frame,0,height-.37,z,width*2,.49,.32);
 box(room,frame,0,height+.22,0,width*2,.14,depth*2);
 // The measured HDR supplies restrained high-frequency light variation above
 // the modeled room. Most specular shape is authored by the actual rig below.
 box(capture,new T.MeshBasicMaterial({color:light?0x555653:0x363835}),0,-.095,0,width*2,.15,depth*2);
 // Walls, open joints and structural timbers share four material batches.
 // Their camera reflection can then reuse the same actual scene cheaply.
 for(const target of [room,capture]){
  target.updateMatrixWorld();
  const batches=new Map();
  target.traverse(object=>{
   if(!object.userData.studioBox)return;
   if(!batches.has(object.material))batches.set(object.material,[]);
   batches.get(object.material).push(object);
  });
  const cube=new T.BoxGeometry();
  for(const [material,objects] of batches){
   const batch=new T.InstancedMesh(cube,material,objects.length);
   for(const [i,object] of objects.entries()){
    const {width,height,depth}=object.geometry.parameters;
    object.matrixWorld.scale(new T.Vector3(width,height,depth));
    batch.setMatrixAt(i,object.matrixWorld);
    object.removeFromParent();object.geometry.dispose();
   }
   batch.computeBoundingSphere();target.add(batch);
  }
  target.rotation.y=.27;
 }
 scene.add(room);probe.add(capture);
 return room;
}
