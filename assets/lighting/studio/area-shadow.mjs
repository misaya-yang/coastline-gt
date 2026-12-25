// The car and the studio lights stand still while the camera orbits. Project
// the visible model from stratified points on each diffusion panel once per
// selection. The weighted union of projected triangles gives floor visibility
// without per-frame shadow passes or hand-drawn vehicle silhouettes.
export const STUDIO_SHADOW_SPAN=[10,12];

export function studioShadowSamples(panels,small=false) {
  const count=small?10:22;
  return panels.flatMap((panel,index)=>{
    const n=index===0?count-4:4;
    const b=index===0?.80:.20;
    return Array.from({length:n},(_,j)=>{
      const u=(j+.5)/n-.5;
      const v=((.61803398875*j+.241+index*.156)%1)-.5;
      const [x,y,z]=panel.center;
      return {position:[x+panel.width*u,y+panel.tilt*u,z+panel.length*v],weight:b/n};
    });
  });
}

export function createStudioAreaShadow(T,renderer,panels,small=false) {
  const size=small?224:384;
  const target=()=>new T.WebGLRenderTarget(size,size,{
    minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:false,stencilBuffer:false
  });
  const silhouette=target(),visibility=target();
  const light={value:new T.Vector3()};
  const span={value:new T.Vector2(...STUDIO_SHADOW_SPAN)};
  const caster=new T.ShaderMaterial({
    name:'Showroom / project actual vehicles onto the studio floor',
    uniforms:{light,span},toneMapped:false,side:T.DoubleSide,forceSinglePass:true,
    depthWrite:false,depthTest:false,blending:T.NoBlending,
    vertexShader:`
     uniform vec3 light;
     uniform vec2 span;
     void main(){
       vec4 p=vec4(position,1.);
       #ifdef USE_INSTANCING
         p=instanceMatrix*p;
       #endif
       p=modelMatrix*p;
       float r=light.y/max(.25,light.y-p.y);
       vec2 projected=light.xz+(p.xz-light.xz)*r;
       gl_Position=vec4(projected*2./span,0.,1.);
     }
    `,
    fragmentShader:'void main(){gl_FragColor=vec4(1.);}'
  });
  const amount={value:0};
  const composite=new T.ShaderMaterial({
    uniforms:{silhouette:{value:silhouette.texture},amount},
    depthWrite:false,depthTest:false,transparent:true,blending:T.AdditiveBlending,toneMapped:false,
    vertexShader:'varying vec2 vStudioUv; void main(){vStudioUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`varying vec2 vStudioUv;uniform sampler2D silhouette;uniform float amount;
      void main(){gl_FragColor=vec4(texture2D(silhouette,vStudioUv).rrr,amount);}`
  });
  const casterScene=new T.Scene(),composeScene=new T.Scene(),cam=new T.Camera();
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),composite);
  quad.frustumCulled=false;composeScene.add(quad);
  const points=studioShadowSamples(panels,small);
  const tmpColor=new T.Color();
  const active={value:0};
  const contact={value:Array.from({length:4},()=>new T.Vector4(0,0,0,0))};

  function bake(root) {
    active.value=0;
    if (!root) return;
    root.updateWorldMatrix(true,true);
    contact.value.forEach((q,i)=>q.fromArray(root.userData?.studioPatches?.[i]??[0,0,0,0]));
    root.traverseVisible(mesh=>{
      if(!mesh.isMesh || mesh.isSkinnedMesh) return;
      const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
      if(!materials.some(m=>m?.visible&&!m.transparent&&m.opacity>.3&&m.depthWrite))return;
      const proxy=mesh.isInstancedMesh?new T.InstancedMesh(mesh.geometry,caster,mesh.count):new T.Mesh(mesh.geometry,caster);
      if (mesh.isInstancedMesh) proxy.instanceMatrix=mesh.instanceMatrix;
      proxy.matrixAutoUpdate=false;proxy.matrix.copy(mesh.matrixWorld);
      proxy.frustumCulled=false;casterScene.add(proxy);
    });
    const previous=renderer.getRenderTarget();
    const previousAlpha=renderer.getClearAlpha();
    renderer.getClearColor(tmpColor);
    const auto=renderer.autoClear,shadows=renderer.shadowMap.enabled;
    try {
      renderer.autoClear=false;
      renderer.shadowMap.enabled=false;
      renderer.setClearColor(0,0);
      renderer.setRenderTarget(visibility);renderer.clear();
      for(const {position,weight} of points) {
        light.value.fromArray(position);amount.value=weight;
        renderer.setRenderTarget(silhouette);renderer.clear();
        renderer.render(casterScene,cam);
        renderer.setRenderTarget(visibility);
        renderer.render(composeScene,cam);
      }
      active.value=1;
    } finally {
      renderer.setRenderTarget(previous);renderer.autoClear=auto;renderer.shadowMap.enabled=shadows;
      renderer.setClearColor(tmpColor,previousAlpha);
      casterScene.clear();
    }
  }

  function dispose() {
    visibility.dispose();silhouette.dispose();quad.geometry.dispose();
    caster.dispose();composite.dispose();
  }
  return {texture:visibility.texture,bake,active,contact,dispose};
}
