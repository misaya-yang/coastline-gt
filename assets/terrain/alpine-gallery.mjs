// Original cast concrete protection gallery. Source references live in
// alpine-schist/CREDITS.md. The structural shell follows the authored grade.
const START=.24, LENGTH=78;
const underside=5.61;
const slab=[[-11.1,5.95],[-11.1,6.83],[-10.6,7.10],[-6,6.96],[3.4,6.74],[10.65,6.65],
  [10.84,6.46],[10.64,5.97],[10.20,5.69],[-10.3,underside]];

function castConcrete(T,color) {
  const material=new T.MeshStandardMaterial({color,roughness:.91,metalness:0,envMapIntensity:.52,side:T.DoubleSide});
  material.customProgramCacheKey=()=> 'alpine-cast-gallery';
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 galleryPoint;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
      vec4 galleryWorld=vec4(position,1.);
      #ifdef USE_INSTANCING
       galleryWorld=instanceMatrix*galleryWorld;
      #endif
      galleryPoint=(modelMatrix*galleryWorld).xyz;
      `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 galleryPoint;
      float galleryHash(vec3 r){r=fract(.1031*r);r+=dot(r,r.yxz+33.33);return fract((r.x+r.z)*r.y);}
      float galleryNoise(vec3 p){
       vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
       vec2 d=vec2(0,1);
       float a=mix(mix(galleryHash(i),galleryHash(i+d.yxx),f.x),mix(galleryHash(i+d.xyx),galleryHash(i+d.yyx),f.x),f.y);
       float b=mix(mix(galleryHash(i+d.xxy),galleryHash(i+d.yxy),f.x),mix(galleryHash(i+d.xyy),galleryHash(i+d.yyy),f.x),f.y);
       return mix(a,b,f.z);
      }`)
      .replace('#include <color_fragment>',`#include <color_fragment>
      vec3 p=galleryPoint;
      float cement=galleryNoise(p*.88);
      float grit=galleryNoise(p*17.0);
      float coarse=galleryNoise(p*.31+vec3(2.4,4.,3.5));
      float sheet=abs(fract((p.y+.050*galleryNoise(p*.55))*1.81+.034)-.5);
      float shutter=1.-smoothstep(.010,.029+fwidth(p.y*1.81),sheet);
      float streak=galleryNoise(p*vec3(2.34,.081,2.67));
      float rainWash=smoothstep(.59,.89,streak)*smoothstep(.36,.82,coarse);
      float pores=smoothstep(.64,.85,grit);
      diffuseColor.rgb*=.69+.31*cement+.14*coarse+.12*grit-.13*shutter-.18*rainWash-.13*pores;
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.73,.83,.67),rainWash*.52);
      `);
  };
  return material;
}

export function buildAlpineGallery(T,group,{track,ground,block,pole,local}) {
  const start=track.length*START, end=start+LENGTH, side=-1;
  const concrete=castConcrete(T,0xb1afa7);
  const rubber=new T.MeshStandardMaterial({color:0x4d4f48,roughness:.91,metalness:0});
  const steel=new T.MeshStandardMaterial({color:0x848887,roughness:.75,metalness:.48});
  const glass=new T.MeshStandardMaterial({color:0xdbd2b5,roughness:.42,emissive:0xffdb9b,emissiveIntensity:1.35});
  const paintedSteel=new T.MeshStandardMaterial({roughness:.84,metalness:.22,envMapIntensity:.46});
  const roadAt=(s,lift,d)=>{
    const {x,y,z,yaw}=track.sample(s);
    return [x+d*Math.cos(yaw),y+lift,z-d*Math.sin(yaw)];
  };
  const basisAt=s=>{const p=track.sample(s);return [p.x,p.y,p.z,p.yaw];};
  function ribbon(name,cross,material,lo=start,hi=end,closed=true) {
    const positions=[],indices=[];
    const segments=Math.ceil((hi-lo)/2.1);
    for(let edge=0;edge<cross.length-(closed?0:1);edge++){
      const a=cross[edge],b=cross[(edge+1)%cross.length], offset=positions.length/3;
      for(let n=0;n<=segments;n++){
        const station=lo+(hi-lo)*n/segments;
        positions.push(...roadAt(station,a[1],a[0]),...roadAt(station,b[1],b[0]));
        if(n>=segments)continue;
        const k=offset+n*2;
        indices.push(k,k+1,k+2,k+2,k+1,k+3);
      }
    }
    if(closed)for(const station of [lo,hi]){
      const k=positions.length/3;
      for(const [d,y] of cross)positions.push(...roadAt(station,y,d));
      for(let i=1;i<cross.length-1;i++)indices.push(k,k+i,k+i+1);
    }
    const geometry=new T.BufferGeometry();
    if(name==='Avalanche gallery / uphill retaining wall'){
      // First strip is the wall base; the next rises to the slab. Keep
      // both sides of the concrete in one footprint per curved section.
      const faces=[],front=(segments+1)*2+1;
      for(let i=0;i<segments*2;i+=2)faces.push(i,i+2,i+front,i+front+2);
      geometry.userData.wallFaces=new Uint32Array(faces);
    }
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh=new T.Mesh(geometry,material);mesh.name=name;mesh.castShadow=true;mesh.receiveShadow=true;
    group.add(mesh);
  }
  // A single pitched slab leads toward the downhill drip edge. Expansion
  // breaks are confined to the membrane and fascia over the reinforced shell.
  ribbon('Avalanche gallery / cast-in-place protective slab',slab,concrete);
  ribbon('Avalanche gallery / uphill retaining wall',[[-11.0,-2],[-9.78,-2],[-9.78,6.19],[-10.52,6.69],[-11.0,6.72]],concrete);
  ribbon('Avalanche gallery / downhill edge beam',[[9.56,5.62],[10.35,5.64],[10.66,5.18],[9.88,5.18]],concrete);
  ribbon('Avalanche gallery / stormwater gutter',[[10.54,6.68],[10.73,6.71],[10.92,6.59],[10.84,6.45]],steel);
  ribbon('Avalanche gallery / maintenance footway',[[-9.79,-.74],[-8.85,-.74],[-8.85,.10],[-9.78,.16]],concrete);
  ribbon('Avalanche gallery / wall drainage channel',[[-9.72,.10],[-9.42,.08],[-9.42,.105],[-9.71,.135]],rubber);
  ribbon('Avalanche gallery / protected cable tray',[[-9.73,3.86],[-9.46,3.86],[-9.46,3.95],[-9.73,3.95]],steel);
  for(let distance=2.5;distance<LENGTH-2;distance+=5.1){
    const o=basisAt(start+distance);
    block('Avalanche gallery / inspection tray brackets',steel,o,-9.55,3.85,0,.30,.13,.10,0x72766f);
    block('Avalanche gallery / casting joints',rubber,o,-9.77,2.00,0,.029,3.87,.022,0x726c60);
  }
  for(const distance of [7.8,69.4]){
    const o=basisAt(start+distance);
    block('Avalanche gallery / road maintenance cabinet',paintedSteel,o,-9.60,1.28,0,.29,.81,.57,0x77695a);
    block('Avalanche gallery / cabinet seam',rubber,o,-9.439,1.30,0,.022,.49,.42,0x535349);
    block('Avalanche gallery / high-visibility fire cabinet',paintedSteel,o,-9.415,1.30,0,.037,.46,.39,0xa0442d);
    block('Avalanche gallery / cabinet latch',steel,o,-9.384,1.28,.12,.031,.075,.041,0xc1bdb0);
    pole('Avalanche gallery / electrical conduit',steel,o,[-9.60,1.68,-.11],[-9.61,3.87,-.11],.052,0x9a9b8f);
  }
  for(const s of [start+14,start+38,start+63]){
    const o=basisAt(s);
    block('Avalanche gallery / shielded lamp housings',steel,o,-5.38,5.49,0,.38,.18,1.24,0x888782);
    block('Avalanche gallery / lamp diffusers',glass,o,-5.38,5.395,0,.29,.035,.96,0xffffff);
    const light=new T.PointLight(0xffecd1,6.4,15,2);
    light.position.fromArray(roadAt(s,5.24,-5.38));
    light.name='Avalanche gallery / interior luminaires';
    group.add(light);
  }
  for(let i=0;i<=15;i++){
    const s=start+.62+(LENGTH-1.24)*i/15, frame=basisAt(s);
    const [x,y,z]=roadAt(s,0,9.96);
    const pierFoot=Math.min(-.68,ground(x,z)-y-.25);
    const cap=5.4;
    pole('Avalanche gallery / exterior tapered supports',concrete,frame,
      [10.11,pierFoot,0],[9.82,cap,0],.67,0xe4e1da,.74);
    block('Avalanche gallery / bearing pads',rubber,frame,9.88,cap-.22,0,.48,.038,.57,0xbbbdb4);
    block('Avalanche gallery / widened pier heads',concrete,frame,9.89,5.27,0,.74,.43,.92,0xe3e3d9);
    block('Avalanche gallery / exterior pier footings',concrete,frame,10.14,pierFoot+.22,0,1.19,.52,1.21,0xd0d0c7);
    if(i%3===2){
      pole('Avalanche gallery / roof downpipes',steel,frame,[10.69,pierFoot-.65,.30],[10.62,6.50,.30],.122,0x969a92,.12);
      pole('Avalanche gallery / runoff elbows',steel,frame,[11.06,pierFoot-.61,.36],[10.69,pierFoot-.33,.30],.124,0x9ca197);
    }
    if(i>0&&i%4===0){
      block('Avalanche gallery / fascia expansion seals',rubber,frame,10.685,6.19,0,.035,.57,.028,0xb0aaa0);
      pole('Avalanche gallery / cross-slab expansion seals',rubber,frame,
        [-10.56,6.985,0],[10.55,6.695,0],.023,0xbab8af,.056);
    }
  }
  for(const station of [start,end]){
    const frame=basisAt(station);
    block('Avalanche gallery / reinforced portals',concrete,frame,-9.8,2.66,0,1.13,6.82,1.34,0xd4d0c6);
    block('Avalanche gallery / reinforced portals',concrete,frame,9.90,2.69,0,.94,6.74,1.31,0xd4d0c6);
    const sideStation=station===start?-1:1;
    pole('Avalanche gallery / uphill wing return',concrete,frame,
      [side*10.41,2.53,0],[side*17.5,.76,sideStation*7.2],1.18,0xbab6ad,3.95);
    const [x,y,z]=local(frame,10.52,1.94,sideStation*1.21);
    const plaque=new T.Mesh(new T.BoxGeometry(.05,.30,.46),steel);
    plaque.position.set(x,y,z);plaque.rotation.y=frame[3];
    plaque.name='Avalanche gallery / maintenance plaque';group.add(plaque);
  }
  const {x,y,z}=track.sample(start);
  return {x,y,z,start,end,clearance:underside};
}
