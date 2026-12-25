import {bayinPools,bayinPoolSpan} from './bayin-alluvium.mjs';

// Shoreline tint and roughness follow the depth above the rendered bed.
export function buildBayinPools(T,group,track,datum,surface,low){
 const pos=[],depths=[],index=[],step=low?4:2.5;
 for(const pool of bayinPools){
  const size=Math.ceil(Math.hypot(pool.rx,pool.rz)/step)*2+2;
  const offset=pos.length/3;
  for(let j=0;j<=size;j++)for(let i=0;i<=size;i++){
   const x=pool.x+(i-size/2)*step,z=pool.z+(j-size/2)*step;
   pos.push(x,pool.y,z);
   const setback=datum.near(x,z).d;
   const margin=.98-bayinPoolSpan(pool,x,z);
   depths.push(setback>track.width+18?Math.min(margin*8,pool.y-surface(x,z)):-1);
   if(j&&i){
    const b=offset+j*(size+1)+i,a=b-size-2;
    if(depths[a]>-.19||depths[b]>-.19||depths[b-1]>-.19||depths[a+1]>-.19){
     index.push(a,b-1,a+1,a+1,b-1,b);
    }
   }
  }
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 geometry.setAttribute('bayinWaterDepth',new T.Float32BufferAttribute(depths,1));
 geometry.setIndex(index);
 geometry.computeVertexNormals();
 geometry.computeBoundingSphere();
 const clock={value:0};
 const material=new T.MeshStandardMaterial({
  name:'Bayanbulak / still abandoned channels',color:0xffffff,roughness:.28,metalness:0,envMapIntensity:.81,
 });
 material.customProgramCacheKey=()=>'bayin-silt-bottomed-pools';
 material.onBeforeCompile=shader=>{
  shader.uniforms.bayinPoolClock=clock;
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>',`#include <common>
    attribute float bayinWaterDepth;varying vec3 poolLocation;varying float poolDepth;`)
   .replace('#include <begin_vertex>',`#include <begin_vertex>
    poolLocation=(modelMatrix*vec4(position,1.)).xyz;poolDepth=bayinWaterDepth;`);
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>',`#include <common>
    uniform float bayinPoolClock;varying vec3 poolLocation;varying float poolDepth;`)
   .replace('#include <color_fragment>',`#include <color_fragment>
    if(poolDepth<.038)discard;
    float bed=1.-exp(-2.5*max(0.,poolDepth-.036));
    float streak=.62*sin(.24*poolLocation.x+.13*poolLocation.z+.8*sin(poolLocation.z*.37))
                 +.38*sin(.74*poolLocation.x-.27*poolLocation.z);
    vec3 shallows=mix(vec3(.069,.058,.031),vec3(.139,.119,.063),.5+.5*streak);
    diffuseColor.rgb=mix(shallows,vec3(.027,.045,.036),bed);`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=mix(.55,.28,smoothstep(.15,.92,poolDepth));`)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    float phase=dot(poolLocation.xz,vec2(1.13,.89))-bayinPoolClock*.84;
    float chop=dot(poolLocation.xz,vec2(-.18,2.31))+bayinPoolClock*1.51;
    float ripple=.047*(1.-smoothstep(110.,320.,length(vViewPosition)))*bed;
    normal=normalize(mat3(viewMatrix)*vec3(ripple*(sin(phase)+.44*sin(chop)),1.,
      ripple*(.51*sin(phase)-.72*cos(chop))));`);
 };
 const mesh=new T.Mesh(geometry,material);
 mesh.name='Bayanbulak lakes / shallow oxbows';
 mesh.receiveShadow=true;
 group.add(mesh);
 return {
  update(time,camera){
   clock.value=time;
   if(!camera?.position)return;
   const bounds=geometry.boundingSphere;
   mesh.visible=(bounds.center.x-camera.position.x)**2+(bounds.center.z-camera.position.z)**2<
     ((low?350:550)+bounds.radius)**2;
  },
  dispose(){mesh.removeFromParent();geometry.dispose();material.dispose();},
 };
}
