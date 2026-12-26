import {loadAerialTerrain} from './aerial-terrain.mjs';

// The same log-polar observations supply both routes. A sample records
// height relative to the real basin datum, before any artistic compression.
export function decodeWatershed(buffer){
  if(buffer.byteLength<16)throw Error('Incomplete Bayin outer range');
  const file=new DataView(buffer),n=file.getUint16(4,true),rows=file.getUint16(6,true);
  const near=file.getUint32(8,true),far=file.getUint32(12,true);
  if(file.getUint32(0)!==0x42595232 || n!==2304 || rows!==64 ||
    near!==15800 || far!==82600 || file.byteLength!==16+2*n*(rows+1)){
    throw Error('Invalid Bayin outer range');
  }
  const height=new Int16Array(n*(rows+1));
  for(let j=0;j<=rows;j++){
    let v=0;
    for(let i=0;i<n;i++){
      const k=j*n+i;
      v+=2*file.getInt16(16+2*k,true);
      if(v < -2200 || v>3300)throw Error('Invalid outer range elevation');
      height[k]=v;
    }
  }
  return {n,rows,height,near,far};
}

const clamp=x=>Math.max(0,Math.min(1,x));
function ease(lo,hi,x){
  const t=clamp((x-lo)/(hi-lo));
  return t*t*(3-2*t);
}

function highScree(T,slope,rockScan){
  const rock=new T.MeshStandardMaterial({vertexColors:true,roughness:.94,envMapIntensity:.44});
  rock.name='Tian Shan / high scree, snowfields and basin haze';
  if(!slope&&!rockScan)return rock;
  rock.map=slope;
  rock.customProgramCacheKey=()=>rockScan?'tianshan-cirques-rock':'tianshan-cirques';
  rock.onBeforeCompile=shader=>{
    if(rockScan)shader.uniforms.divideRock={value:rockScan};
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec3 divideP,divideN,divideClimate;attribute vec3 highDivide;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\ndivideP=position;divideN=normal;divideClimate=highDivide;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
        varying vec3 divideP,divideN,divideClimate;
        ${rockScan?'uniform sampler2D divideRock;':''}`)
      .replace('#include <map_fragment>',`
        float grain=0.,ledge=0.;
        ${rockScan?`
        // Two independent strikes of the local capture break up narrow
        // exposed rock bands. Neither determines the altitude of the snow.
        vec3 q=divideP/103.;
        float side=abs(divideN.x)/(abs(divideN.x)+abs(divideN.z)+.001);
        vec4 stone=mix(texture2D(divideRock,mat2(.86,.51,-.51,.86)*q.xy+vec2(.83,.38)),
          texture2D(divideRock,mat2(.71,.704,-.704,.71)*q.zy),side);
        grain=clamp((dot(stone.rgb,vec3(.213,.715,.072))-.108)*6.4,-.57,.76);
        ledge=clamp((stone.a-.775)*3.85,-.69,.66);
        `:''}
        float snowMass=divideClimate.y,shelter=divideClimate.z;
        vec3 facet=normalize(divideN);
        #ifdef USE_MAP
          // Normals are measured on uncompressed ground. A great deal of
          // distance is folded into the far rings. Using only the normals
          // of those triangles lit every peak like a near-vertical cone.
          vec4 slopeSample=texture2D(map,vMapUv);
          vec3 source=(slopeSample.rgb*255.-128.)/126.;
          shelter=mix(shelter,(slopeSample.a-.2)*1.25,.81);
          vec3 trueSlope=normalize(vec3(source.x,sqrt(max(.016,1.-dot(source.xy,source.xy))),source.y));
          facet=normalize(mix(facet,trueSlope,.85));
          snowMass=mix(snowMass,.5+.5*source.z,.81);
        #endif
        // Outcrops interrupt the snow mantle. Recessed surfaces retain a
        // softer, deeper cover even when a neighbouring rib is exposed.
        float steep=smoothstep(.36,.83,length(facet.xz));
        float ice=smoothstep(.20,.84,snowMass+.44*grain-.54*ledge-.13*steep-.41*(shelter-.5));
        ice*=smoothstep(.06,.39,snowMass);
        float highland=smoothstep(.16,.51,divideClimate.x);
        vec3 limestone=mix(vec3(.090,.106,.062),vec3(.103,.091,.077),highland);
        vec3 bed=limestone*clamp(1.+.76*grain+.48*ledge,.30,1.59)*(.36+1.18*shelter);
        vec3 pack=vec3(.55,.61,.68)*(.57+.52*shelter+.24*grain-.09*ledge);
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(.89+.07*grain-.12*ice,.59,.985);
      `)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        normal=normalize(mat3(viewMatrix)*facet);
        #ifdef USE_MAP
          vec3 du=dFdx(-vViewPosition),dv=dFdy(-vViewPosition);
          vec3 u=cross(dv,normal),v=cross(normal,du);
          float area=dot(du,u);
          vec3 chips=(dFdx(ledge)*u+dFdy(ledge)*v)*sign(area)/max(.001,abs(area));
          normal=normalize(normal-(1.-.71*ice)*chips*inversesqrt(.56+3.7*dot(chips,chips)));
        #endif
        diffuseColor.rgb=mix(bed,pack,ice);
      `);
  };
  return rock;
}

export function buildWatershed(T,field,low,slope=null,rockScan=null){
  const step=low?2:1,columns=field.n/step,rows=field.rows/step;
  // Duplicate the last bearing for the UV seam. Its elevation, climate and
  // normal are shared with the first bearing, including the low path.
  const stride=columns+1,count=stride*(rows+1);
  const pos=new Float32Array(count*3),colors=new Float32Array(count*3),geo=new T.BufferGeometry();
  const uv=new Float32Array(2*count),climate=new Uint8Array(3*count);
  const tau=2*Math.PI/columns;
  const at=(i,j)=>field.height[Math.max(0,Math.min(j,field.rows))*field.n+(i+field.n)%field.n];
  const logDepth=Math.log(field.far/field.near);
  for(let j=0;j<=rows;j++){
    const t=j/rows,distance=field.near*Math.exp(logDepth*t);
    const radius=1700+815*t;
    const curvatureDrop=(distance*distance-field.near**2)/(2*6371000);
    const radialPitch=distance*logDepth/field.rows;
    const lateralPitch=distance*2*Math.PI/field.n;
    for(let i=0;i<=columns;i++){
      const u=i*step,v=j*step,k=3*(j*stride+i),a=tau*(i%columns);
      const sin=Math.sin(a),cos=Math.cos(a);
      const center=at(u,v),east=at(u+1,v),west=at(u-1,v);
      const next=at(u,v+1),prior=at(u,v-1);
      // Exaggerate only the broad shoulder of a range. The same angular
      // gain applied to every isolated arête leaves a picket of spikes.
      const rib=(east+west+at(u+3,v)+at(u-3,v)+2*center)/6;
      const divide=(at(u-7,v)+at(u+7,v)+at(u-15,v)+at(u+15,v)+2*rib)/6;
      const peak=Math.max(center,east,west,next,prior);
      const relief=(2.55+.84*ease(26400,39800,distance))*(divide-.42*curvatureDrop)+2.28*(rib-divide)+1.83*(center-rib);
      const actual=24+(relief+(low?.60*(peak-center):0))*radius/distance;
      pos[k]=radius*sin;
      pos[k+1]=-62+(actual+62)*ease(.048,.389,t);
      pos[k+2]=radius*cos;
      uv[2*(j*stride+i)]=i/columns+.5/4096;
      uv[2*(j*stride+i)+1]=t;
      const across=(west-east)/(2*lateralPitch),outward=(prior-next)/(2*radialPitch);
      const grade=Math.hypot(across,outward);
      const north=.653*(cos*across+sin*outward)-.757*(cos*outward-sin*across);
      const basin=clamp(.5+(center-divide)/417);
      const snow=ease(969,1423,center+280*north-305*(basin-.5)-510*Math.max(0,grade-.32))*
        (1-.85*ease(.55,1.07,grade));
      climate[k]=255*clamp(center/2240);
      climate[k+1]=255*snow;
      climate[k+2]=255*basin;
      // A texture failure keeps both the silhouette and a usable material.
      const light=.64+.50*basin;
      colors[k]=light*(.081+snow*.63);
      colors[k+1]=light*(.079+snow*.68);
      colors[k+2]=light*(.076+snow*.70);
    }
  }
  // Carry each scree apron down to the nearer benches. Where the survey
  // has a low saddle, leave that opening intact between the two spurs.
  const run=815/rows;
  for(let i=0;i<=columns;i++){
    let apron=-62;
    for(let j=rows;j>=0;j--){
      const k=3*(j*stride+i);
      apron=Math.max(pos[k+1],apron-run*(.66+.36*climate[k+2]/255));
      pos[k+1]+=(apron-pos[k+1])*.83*ease(.048,.37,j/rows);
    }
  }
  // Match the rise-plus-depth coordinate of the measured slope atlas.
  // This is an object-space surface parameter, independent of the car.
  for(let k=0;k<count;k++){
    const rise=(pos[3*k+1]-24)/Math.hypot(pos[3*k],pos[3*k+2]);
    uv[2*k+1]=(.5+512*clamp((rise+.038*uv[2*k+1]+.048)/.306))/513;
  }
  const tris=new Uint32Array(columns*rows*6);
  let offset=0;
  for(let i=0;i<columns;i++){
    for(let j=0;j<rows;j++){
      const a=j*stride+i,b=a+1;
      // Keep the diagonal with the smaller height difference. On folded
      // terrain a fixed diagonal produces a repeated row of saw teeth.
      if(Math.abs(pos[3*(a+stride)+1]-pos[3*b+1])<Math.abs(pos[3*a+1]-pos[3*(b+stride)+1])){
        tris[offset++]=a;tris[offset++]=a+stride;tris[offset++]=b;
        tris[offset++]=b;tris[offset++]=a+stride;tris[offset++]=b+stride;
      }else{
        tris[offset++]=a;tris[offset++]=a+stride;tris[offset++]=b+stride;
        tris[offset++]=a;tris[offset++]=b+stride;tris[offset++]=b;
      }
    }
  }
  geo.setAttribute('uv',new T.BufferAttribute(uv,2));
  geo.setAttribute('highDivide',new T.BufferAttribute(climate,3,true));
  geo.setAttribute('position',new T.BufferAttribute(pos,3));
  geo.setAttribute('color',new T.BufferAttribute(colors,3));
  geo.setIndex(new T.BufferAttribute(tris,1));
  geo.computeVertexNormals();
  const normal=geo.attributes.normal,first=new T.Vector3(),last=new T.Vector3();
  for(let j=0;j<=rows;j++){
    const k=j*stride;
    first.fromBufferAttribute(normal,k).add(last.fromBufferAttribute(normal,k+columns)).normalize();
    normal.setXYZ(k,first.x,first.y,first.z);
    normal.setXYZ(k+columns,first.x,first.y,first.z);
  }
  const group=new T.Group(),sectors=12,sectorSize=tris.length/sectors;
  group.name='Bayanbulak / outer watershed';
  const rock=highScree(T,slope,rockScan),q=new T.Vector3();
  for(let i=0;i<sectors;i++){
    const part=new T.BufferGeometry(),bounds=new T.Box3();
    for(const [key,value] of Object.entries(geo.attributes))part.setAttribute(key,value);
    part.setIndex(new T.BufferAttribute(tris.subarray(i*sectorSize,(i+1)*sectorSize),1));
    for(let j=0;j<=rows;j++){
      const start=j*stride+i*columns/sectors;
      for(let k=start;k<=start+columns/sectors;k++)bounds.expandByPoint(q.fromArray(pos,k*3));
    }
    part.boundingBox=bounds;
    part.boundingSphere=bounds.getBoundingSphere(new T.Sphere());
    const mesh=new T.Mesh(part,rock);
    mesh.name=group.name+' / sector '+i;
    group.add(mesh);
  }
  return group;
}

export async function installOuterRange(T,parent,low){
  const response=await fetch(new URL('./bayin/outer-range.bin.gz',import.meta.url),{signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error('Outer watershed HTTP '+response.status);
  let data=await response.arrayBuffer();
  if(new DataView(data).getUint16(0)===0x1f8b){
    data=await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  const field=decodeWatershed(data);
  // The regional shader already owns this scan on both tiers. Low keeps
  // its quarter-resolution mesh and skips the additional slope image.
  const [slope,rockScan]=await Promise.all([
    low?null:new T.TextureLoader().loadAsync(new URL('./bayin/outer-slope.webp',import.meta.url).href).catch(()=>null),
    loadAerialTerrain(T,'bayin').catch(()=>null),
  ]);
  if(slope){
    slope.flipY=false;
    slope.wrapS=T.RepeatWrapping;
    slope.colorSpace=T.NoColorSpace;
    slope.anisotropy=4;
  }
  const group=buildWatershed(T,field,low,slope,rockScan);
  parent.add(group);
  return group;
}
