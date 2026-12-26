import {loadAerialTerrain} from './aerial-terrain.mjs';

// The local DEM ends on the low floodplain in several directions. Continue
// the watershed in 3-D, retaining measured passes and successive ridge lines.
// Angular pitch is denser than radial pitch. The low mesh shares the same
// observations, with the crest of each two-by-two footprint preserved.
export function decodeWatershed(buffer){
  const file=new DataView(buffer),n=file.getUint16(4,true),rows=file.getUint16(6,true);
  if(file.getUint32(0)!==0x42595231 || n!==1536 || rows!==48 ||
    file.byteLength!==8+2*n*(rows+1))throw Error('Invalid Bayin outer range');
  const height=new Int16Array(n*(rows+1));
  for(let j=0;j<=rows;j++){
    let v=0;
    for(let i=0;i<n;i++){
      const k=j*n+i;
      v+=2*file.getInt16(8+2*k,true);
      if(v < -2000 || v>3300)throw Error('Invalid outer range elevation');
      height[k]=v;
    }
  }
  return {n,rows,height};
}

const clamp=x=>Math.max(0,Math.min(1,x));
function ease(lo,hi,x){
  const t=clamp((x-lo)/(hi-lo));
  return t*t*(3-2*t);
}

export function buildWatershed(T,field,low,slope=null,rockScan=null){
  const step=low?2:1,columns=field.n/step,rows=field.rows/step;
  const count=columns*(rows+1);
  const pos=new Float32Array(count*3),colors=new Float32Array(count*3),geo=new T.BufferGeometry();
  const uv=new Float32Array(2*count),climate=new Uint8Array(3*count);
  const tau=2*Math.PI/columns;
  const at=(i,j)=>field.height[Math.max(0,Math.min(j,field.rows))*field.n+(i+field.n)%field.n];
  for(let j=0;j<=rows;j++){
    const t=j/rows;
    // The valley is already horizontally compressed. Continue that change
    // of scale gradually, fitting the outer divides behind the local DEM.
    // The height field spans a 2040 m square half-width. Seat the first
    // visible divide behind that measured ground. The old inner radius put a
    // coarse continuation in front of the near survey on the return pass.
    const radius=1710+820*t;
    for(let i=0;i<columns;i++){
      const u=i*step,v=j*step,k=3*(j*columns+i),a=tau*i;
      const center=at(u,v),east=at(u+1,v),west=at(u-1,v);
      const next=at(u,v+1),prior=at(u,v-1);
      const peak=Math.max(center,east,west,next,prior);
      // Moderate the effect of a single high point across a wide trough.
      const rangeMean=(east+west+at(u+2,v)+at(u-2,v)+2*center)/6;
      const slopeMean=(east+west+at(u+4,v)+at(u-4,v)+at(u-7,v)+at(u+7,v)+2*center)/8;
      const rib=center-slopeMean;
      const gully=(at(u-2,v-1)+at(u+2,v+1)+at(u-1,v+1)+at(u+1,v-1))*.25-center;
      // Keep the bearing of measured crests, but restore the broad divide
      // around them. Isolated 1-sample radial peaks otherwise become cones.
      const spine=(at(u-9,v)+at(u+9,v)+at(u-14,v)+at(u+14,v)+2*rangeMean)/6;
      const height=.22*rangeMean+.27*center+.31*slopeMean+.20*spine+
        Math.min(42,Math.max(-49,rib*.28-gully*.17))+(low?.22*(peak-center):0);
      // Keep the apparent height angle of a mountain at measured range.
      // Use the actual Earth-curvature drop after the first catchment.
      const distance=21600+68400*t;
      const vertical=2.94*radius/distance;
      const curvatureDrop=(distance*distance-21600**2)/(2*6371000);
      const actual=24+(height-.63*curvatureDrop)*vertical;
      uv[2*(j*columns+i)]=.5+distance*Math.sin(a)/184000;
      uv[2*(j*columns+i)+1]=.5+distance*Math.cos(a)/184000;
      pos[k]=radius*Math.sin(a);
      pos[k+1]=-62+(actual+62)*ease(.028,.302,t);
      pos[k+2]=radius*Math.cos(a);
      const curvature=(center-(east+west+next+prior)*.25);
      const shelter=ease(-18,95,-curvature);
      const high=ease(130,660,height);
      const relief=(east+west-next-prior)*.25;
      const rawGrade=Math.hypot((west-east)/(distance*4*Math.PI/field.n),(prior-next)/(2*68400/field.rows));
      const snow=ease(1080,1460,center+183*shelter-88*Math.cos(a)+.61*relief)*
        (1-.77*ease(.14,.66,rawGrade));
      const luminance=(1-.34*shelter)*(.79+.21*ease(-34,110,curvature));
      // Retain real elevation above the basin datum and grade. Snow
      // belongs to the source mountain, independent of radial compression.
      climate[k]=255*clamp(center/2240);
      climate[k+1]=255*clamp(rawGrade*1.55);
      climate[k+2]=255*clamp(.5+curvature/215);
      colors[k]=luminance*(.178-high*.047+snow*.49);
      colors[k+1]=luminance*(.166-high*.025+snow*.52);
      colors[k+2]=luminance*(.102+high*.057+snow*.56);
    }
  }
  // A 68 km radial transect occupies 820 game metres. Extend the
  // descending faces of steep crests over several rings. Keep the sampled
  // links to neighbouring ridges and the elevations of the summits.
  const run=820/rows;
  for(let i=0;i<columns;i++){
    let apron=-62;
    for(let j=rows;j>=0;j--){
      const k=3*(j*columns+i);
      const fall=.84+.53*(climate[k+1]/255);
      apron=Math.max(pos[k+1],apron-run*fall);
      pos[k+1]+=(apron-pos[k+1])*.78*ease(.008,.26,j/rows);
    }
  }
  const tris=[];
  // Index the seam directly. All sectors subsequently share these buffers,
  // including their smooth normals. No gaps or sector-edge colour seams.
  const sectors=12;
  for(let i=0;i<columns;i++){
    const right=(i+1)%columns;
    for(let j=0;j<rows;j++){
      const a=j*columns+i,b=j*columns+right;
      tris.push(a,a+columns,b,b,a+columns,b+columns);
    }
  }
  geo.setAttribute('uv',new T.BufferAttribute(uv,2));
  geo.setAttribute('highDivide',new T.BufferAttribute(climate,3,true));
  geo.setAttribute('position',new T.BufferAttribute(pos,3));
  geo.setAttribute('color',new T.BufferAttribute(colors,3));
  geo.setIndex(tris);
  geo.computeVertexNormals();
  const group=new T.Group(),stride=tris.length/sectors;
  group.name='Bayanbulak / outer watershed';
  const rock=new T.MeshStandardMaterial({vertexColors:true,roughness:.90,envMapIntensity:.55});
  rock.name='Tian Shan / high scree, snowfields and basin haze';
  if(slope||rockScan){
    rock.map=slope;
    rock.customProgramCacheKey=()=>rockScan?'tianshan-outer-displaced-beds':'tianshan-outer-measured-normal';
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
          #ifdef USE_MAP
          vec3 outerSlope=(texture2D(map,vMapUv).rgb*255.-128.)/126.;
          #else
          vec3 outerSlope=vec3(divideN.xz*.47,0.);
          #endif
          float screeVein=clamp(.92+.58*outerSlope.z-.36*length(outerSlope.xy),.43,1.34);
          float grain=0.,rockHeight=0.;
          ${rockScan?`
          // Same licensed oblique capture as the foreground, planar on
          // each facet. Select mineral and snow by grade, altitude and
          // measured channel curvature, independently of solar lighting.
          vec3 q=divideP/81.;
          #ifdef USE_MAP
          vec3 weights=pow(abs(normalize(divideN)),vec3(3.));
          weights/=max(.001,dot(weights,vec3(1.)));
          vec4 stone=texture2D(divideRock,mat2(.71,.704,-.704,.71)*q.zy)*weights.x+
            texture2D(divideRock,mat2(.93,-.367,.367,.93)*q.xz+vec2(.25,.67))*weights.y+
            texture2D(divideRock,mat2(.86,.51,-.51,.86)*q.xy+vec2(.83,.38))*weights.z;
          rockHeight=stone.a-.775;
          #else
          // One oblique plane collapses to vertical streaks on ridges
          // parallel to that plane. Keep two cross-slope views on low.
          float side=abs(divideN.x)/(abs(divideN.x)+abs(divideN.z)+.001);
          vec4 stone=mix(texture2D(divideRock,mat2(.86,.51,-.51,.86)*q.xy+vec2(.83,.38)),
            texture2D(divideRock,mat2(.71,.704,-.704,.71)*q.zy),side);
          #endif
          grain=clamp((dot(stone.rgb,vec3(.213,.715,.072))-.108)*6.1,-.56,.84);
          #ifndef USE_MAP
          grain*=.59;
          #endif
          `:''}
          float highSnow=divideClimate.x*2240.-230.*divideClimate.y
            -256.*(divideClimate.z-.5)-307.*outerSlope.z-130.*divideN.z+563.*grain-280.*rockHeight;
          float settled=smoothstep(1170.,1480.,highSnow)
            *(1.-.64*smoothstep(.36,.89,divideClimate.y+.22*length(outerSlope.xy)));
          vec3 limestone=mix(vec3(.071,.065,.059),vec3(.20,.153,.110),.5+.5*outerSlope.z);
          float fluting=smoothstep(-.61,.53,outerSlope.z+.42*grain);
          vec3 highBed=mix(vec3(.041,.044,.039),limestone*(.96+grain),fluting);
          vec3 exposed=mix(highBed,vec3(.49,.54,.58)*(.93+.24*grain),settled);
        `)
        .replace('#include <normal_fragment_maps>',`
          #include <normal_fragment_maps>
          vec3 slopeVector=mat3(viewMatrix)*vec3(outerSlope.x,.32,outerSlope.y);
          normal=normalize(normal+.93*(slopeVector-normal*dot(slopeVector,normal)));
          #ifdef USE_MAP
          // Reconstruct the scanned gradient in the frame of the actual
          // compressed polar surface. Snow fills the small interstices.
          vec3 du=dFdx(-vViewPosition),dv=dFdy(-vViewPosition);
          vec3 u=cross(dv,normal),v=cross(normal,du);
          float area=dot(du,u);
          vec3 detail=(dFdx(rockHeight)*u+dFdy(rockHeight)*v)*sign(area)/max(.001,abs(area));
          normal=normalize(normal-(1.-.66*settled)*detail*inversesqrt(.078+6.*dot(detail,detail)));
          #endif
          diffuseColor.rgb=mix(diffuseColor.rgb,exposed,.84)*screeVein;
        `);
    };
  }
  const q=new T.Vector3();
  for(let i=0;i<sectors;i++){
    const part=new T.BufferGeometry(),bounds=new T.Box3();
    for(const [key,value] of Object.entries(geo.attributes))part.setAttribute(key,value);
    const index=tris.slice(i*stride,(i+1)*stride);
    part.setIndex(index);
    for(const k of index)bounds.expandByPoint(q.fromArray(pos,k*3));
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
  if(slope){slope.flipY=false;slope.colorSpace=T.NoColorSpace;slope.anisotropy=4;}
  const group=buildWatershed(T,field,low,slope,rockScan);
  parent.add(group);
  return group;
}
