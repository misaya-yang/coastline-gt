// Original Blender hall, batched by finish. Neither the bake rig nor the
// vehicle's incident light uses these optional scenery meshes.
const master=new URL('./fabrication.bin.gz',import.meta.url);
const compact=new URL('./fabrication-low.bin.gz',import.meta.url);

export function decodeFabrication(T,buffer,{light=false}={}){
  const view=new DataView(buffer);
  if(view.byteLength<38||view.getUint32(0)!==0x43474648||view.getUint16(4,true)!==4)
    throw Error('Invalid studio fabrication archive');
  const batches=[];
  let offset=6;
  for(let m=0;m<4;m++){
    if(offset+8>view.byteLength)throw Error('Truncated studio batch');
    const n=view.getUint32(offset,true),f=view.getUint32(offset+4,true);
    offset+=8;
    if(!n||n>65535||!f||f%3||offset+n*13+f*2>view.byteLength)
      throw Error('Invalid studio batch counts');
    const xyz=new Float32Array(n*3),normal=new Int8Array(n*3);
    const color=new Uint8Array(n*(m===3?4:3)),indices=new Uint16Array(f);
    for(let i=0;i<n;i++,offset+=13){
      for(let k=0;k<3;k++){
        xyz[i*3+k]=view.getInt16(offset+2*k,true)/1024;
        normal[i*3+k]=view.getInt8(offset+6+k);
        color[i*(m===3?4:3)+k]=view.getUint8(offset+9+k);
      }
      if(m===3)color[i*4+3]=view.getUint8(offset+12);
    }
    for(let i=0;i<f;i++,offset+=2){
      indices[i]=view.getUint16(offset,true);
      if(indices[i]>=n)throw Error('Invalid studio mesh index');
    }
    batches.push({xyz,normal,color,indices});
  }
  if(offset!==view.byteLength)throw Error('Unexpected studio fabrication bytes');
  const hall=new T.Group();
  hall.name='Showroom / fabricated service hall';
  hall.rotation.y=.27;
  const materials=[
    new T.MeshStandardMaterial({name:'Concrete and enamel',color:light?0xffffff:0xaeb2b5,vertexColors:true,
      roughness:.87,envMapIntensity:.32}),
    new T.MeshStandardMaterial({name:'Galvanized steel and dark anodised trim',color:light?0xffffff:0xb9b9b6,
      vertexColors:true,roughness:.57,metalness:.27,envMapIntensity:.26}),
    new T.MeshBasicMaterial({name:'Etched glass and opal diffusers',color:light?0xffffff:0xd4dce1,vertexColors:true}),
    new T.MeshBasicMaterial({name:'Footprint occlusion',vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,
      polygonOffsetFactor:-1,polygonOffsetUnits:-1}),
  ];
  // Local falloff for the low-level service fixtures. This light lives
  // on the scenery surfaces and does not alter the photographic car rig.
  materials[0].onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>',
      '#include <common>\nvarying vec3 wallSurface;').replace('#include <begin_vertex>',
      '#include <begin_vertex>\nwallSurface=position;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',
      '#include <common>\nvarying vec3 wallSurface;').replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      float height=(wallSurface.y-1.85)*.61;
      float lowWall=exp(-height*height);
      float serviceBay=exp(-length((wallSurface.xz-vec2(-14.,-12.)))*.22);
      float deliveryBay=exp(-length((wallSurface.xz-vec2(12.,14.)))*.19);
      totalEmissiveRadiance+=diffuseColor.rgb*(.148+.19*lowWall+.38*max(serviceBay,deliveryBay)*lowWall);
    `).replace('#include <lights_fragment_end>',`
      #include <lights_fragment_end>
      float sill=smoothstep(0.,.54,wallSurface.y);
      reflectedLight.directDiffuse*=.56+.44*sill;
      reflectedLight.indirectDiffuse*=.38+.62*sill;
    `);
  };
  batches.forEach(({xyz,normal,color,indices},i)=>{
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(xyz,3));
    g.setAttribute('normal',new T.BufferAttribute(normal,3,true));
    g.setAttribute('color',new T.BufferAttribute(color,i===3?4:3,true));
    g.setIndex(new T.BufferAttribute(indices,1));
    g.computeBoundingSphere();
    const mesh=new T.Mesh(g,materials[i]);mesh.name=materials[i].name;hall.add(mesh);
  });
  return hall;
}

export async function loadFabrication(T,{small=false,light=false,signal}={}){
  const timeout=AbortSignal.timeout(10000);
  const response=await fetch(small?compact:master,{
    priority:'low',signal:signal?AbortSignal.any([signal,timeout]):timeout
  });
  if(!response.ok)throw Error('Studio fabrication '+response.status);
  const data=await response.arrayBuffer();
  const code=new Uint8Array(data,0,Math.min(data.byteLength,2));
  const buffer=code[0]===31&&code[1]===139
    ?await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    :data;
  if(signal?.aborted)return null;
  return decodeFabrication(T,buffer,{light});
}
