import {coastalTexture} from './coastal-scans.mjs';
import {alpineSouthernRidges} from './landform-surface.mjs';
import {galibierGradeFragment,galibierSchistFragment,galibierSchistNormal} from './alpine-schist/loader.mjs';

const limit = 1824;
const stride = 8;
const precision = 8;
const cubic = (a,b,x) => {
  const t=Math.min(1,Math.max(0,(x-a)/(b-a)));
  return t*t*(3-2*t);
};

export function decodeAlpineSurvey(buffer) {
  const data = new DataView(buffer);
  const size = limit * 2 / stride + 1;
  const count = size * size;
  if (data.byteLength !== 12 + 2 * count || data.getUint32(0, false) !== 0x414c5031 ||
      data.getUint16(4, true) !== size || data.getInt16(6, true) !== -limit ||
      data.getInt16(8, true) !== -limit || data.getUint8(10) !== stride ||
      data.getUint8(11) !== precision) {
    throw new Error('Invalid Galibier terrain survey');
  }
  const heights = new Int16Array(count);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const prediction = x > 0 ? heights[i - 1] : y > 0 ? heights[i - size] : 0;
      heights[i] = prediction + data.getInt16(12 + 2 * i, true);
    }
  }
  return function sample(x, z) {
    const u = Math.max(0, Math.min(size - 1.000001, (x + limit) / stride));
    const v = Math.max(0, Math.min(size - 1.000001, (z + limit) / stride));
    const i = Math.floor(u), j = Math.floor(v);
    const a = u - i, b = v - j, k = j * size + i;
    return ((1 - b) * ((1 - a) * heights[k] + a * heights[k + 1]) +
      b * ((1 - a) * heights[k + size] + a * heights[k + size + 1])) / precision;
  };
}

// The authored road grades the foot of the scanned mountain. Reapply the
// survey's local ridges and cuts after grading so it does not create a bare,
// perfectly smooth apron. Symmetric offsets keep a linearly inclined face
// unchanged. Only the cut slope outside the road envelope may receive relief.
export function alpineCuts(sample,x,z,elevation,clearance) {
  const weight=cubic(23,48,clearance)*(1-cubic(111,167,clearance))*cubic(17,38,elevation);
  if(weight<.0001)return 0;
  const a=sample(x-17,z-6),b=sample(x+17,z+6);
  const c=sample(x+9,z-19),d=sample(x-9,z+19);
  const local=sample(x,z);
  const curvature=local-.25*(a+b+c+d);
  const graded=curvature>0?Math.min(5.4,1.80*curvature):Math.max(-8.2,2.14*curvature);
  return graded*weight;
}

export function alpineHeadwall(sample,x,z,elevation,clearance) {
  const weight=cubic(122,235,clearance)*cubic(56,160,elevation);
  if(weight<.0001)return 0;
  const centre=sample(x,z);
  const wide=(sample(x-20,z)+sample(x+20,z)+sample(x,z-20)+sample(x,z+20))*.25;
  const narrow=(sample(x-9,z-4)+sample(x+9,z+4)+sample(x+4,z-9)+sample(x-4,z+9))*.25;
  const narrowRib=centre-narrow;
  const ridge=centre-wide;
  // Preserve the hard aretes between two chutes instead of averaging the
  // whole escarpment together. Leave the approach and planar slopes intact.
  return weight*Math.min(9.6,Math.max(-11.8,ridge*.86+narrowRib*1.12));
}

export function bakeAlpineHeadwall(T, sample, low) {
  const step = low ? 16 : 8, size = limit * 2 / step + 1, pixels = new Uint8Array(size * size * 4);
  const field = new Float32Array(size * size);
  const survey = (_id,x,z) => sample(x,z);
  const encode = (x) => Math.min(255,Math.max(0,Math.round(x * 255)));
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const x=i*step-limit,z=j*step-limit;
    field[j*size+i]=alpineSouthernRidges(x,z,sample(x,z),survey);
  }
  const read=(i,j)=>field[Math.max(0,Math.min(size-1,j))*size+Math.max(0,Math.min(size-1,i))];
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const h=read(i,j),d=low?2:3,k=(j*size+i)*4;
    const fx=(read(i+1,j)-read(i-1,j))/(2*step),fz=(read(i,j+1)-read(i,j-1))/(2*step);
    const bx=(read(i+d,j)-read(i-d,j))/(2*d*step),bz=(read(i,j+d)-read(i,j-d))/(2*d*step);
    const mean=(read(i-d,j)+read(i+d,j)+read(i,j-d)+read(i,j+d))*.25;
    pixels[k]=encode(.5+.81*(fx-bx));
    pixels[k+1]=encode(.5+.81*(fz-bz));
    pixels[k+2]=encode(.5+(mean-h)*.14);
    pixels[k+3]=encode(Math.hypot(fx,fz)*.88);
  }
  const texture = new T.DataTexture(pixels,size,size,T.RGBAFormat);
  texture.name='Galibier / measured gullies and residual slope';
  texture.magFilter=T.LinearFilter;
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return texture;
}

export async function loadAlpineSurvey() {
  const response = await fetch(new URL('./alpine-galibier.elev.gz', import.meta.url), {
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error('Galibier survey HTTP ' + response.status);
  let buffer = await response.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (bytes[0] === 31 && bytes[1] === 139) {
    const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
    buffer = await new Response(stream).arrayBuffer();
  }
  return decodeAlpineSurvey(buffer);
}

export function loadAlpineCover(T, low) {
  return coastalTexture(T, low ? 'alpine-cover-low.webp' : 'alpine-cover.webp', false).then(map => {
    // The packed northing axis already follows increasing game Z.
    map.flipY = false;
    map.anisotropy = low ? 4 : 8;
    return map;
  });
}

export async function loadAlpineRelief(T,low){
  if(low)return null;
  const map=await coastalTexture(T,'alpine-headwall.webp',false);
  map.flipY=false;
  map.anisotropy=4;
  map.needsUpdate=true;
  return map;
}

export function applyAlpineCover(material, cover, headwall, grade, schist) {
  const previous = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey();
  material.customProgramCacheKey = () => previousKey + '|galibier-headwall' + (grade ? '|alpine-grading' : '') + (schist?'|schist':'');
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    shader.uniforms.galibierCover = {value: cover};
    shader.uniforms.galibierRelief = {value: headwall};
    if(grade)shader.uniforms.galibierGrade={value:grade};
    if(schist){
      shader.uniforms.alpineSchist={value:schist.map};
      shader.uniforms.alpineSchistRelief={value:schist.relief};
    }
    shader.vertexShader = 'attribute float alpineSurveyWeight;varying float galibierWeight;\n' +
      shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\ngalibierWeight=alpineSurveyWeight;');
    shader.fragmentShader = `${grade?'uniform sampler2D galibierGrade;':''}${schist?'uniform sampler2D alpineSchist,alpineSchistRelief;':''}uniform sampler2D galibierCover,galibierRelief;varying float galibierWeight;\n` +
      shader.fragmentShader.replace('diffuseColor.rgb=terrainBase*', `
        vec4 colCover=texture2D(galibierCover,wp.xz/3648.+.5);
        float bedSlope=smoothstep(.055,.43,angleProxy);
        float alpineGrass=clamp(.88*colCover.r+(.24-.19*bedSlope)*sod96,0.,1.);
        float gravels=clamp(.18+.86*colCover.b-.29*alpineGrass,0.,1.);
        vec3 dust=mix(vec3(.116,.127,.123),vec3(.276,.246,.192),gravels);
        vec3 shortGrass=mix(vec3(.143,.146,.066),vec3(.069,.105,.040),sod96);
        vec3 realLand=mix(dust,shortGrass,alpineGrass*(1.-.89*bedSlope));
        float photoSnow=smoothstep(.034,.48,colCover.g);
        float snowHold=clamp(photoSnow*(1.-.83*smoothstep(.39,.71,angleProxy))+
          snow96*(.16+.39*photoSnow),0.,1.);
        vec3 oldSnow=mix(vec3(.39,.445,.487),vec3(.715,.728,.686),.4+.6*snowLight96);
        float textureContrast=clamp(.61+.78*colCover.a,.70,1.26);
        float rift=abs(2.*rgNoise(vec2(.082*wp.x+.029*wp.z+veins96*.64,
                                      .021*wp.z-.018*wp.x+.014*wp.y)+swale96*.73)-1.);
        float weathering=smoothstep(.25,.61,.56*rough96+.29*swale96+.15*fragments97);
        float darkJoints=(1.-smoothstep(.045,.32,rift))*bedSlope*(.42+.58*hollow96);
        vec3 outcrop=mix(vec3(.067,.082,.091),vec3(.27,.243,.197),weathering);
        realLand=mix(realLand,outcrop,.83*bedSlope*(1.-.73*alpineGrass));
        float rockContrast=mix(.67,1.32,rough96)*mix(.79,1.13,swale96)*(1.-.29*darkJoints);
        realLand=mix(realLand*textureContrast*rockContrast,oldSnow*mix(.84,1.1,colCover.a),snowHold);
        terrainBase=mix(terrainBase,realLand,galibierWeight*(.62+.22*snowHold));
        // The medium-distance ridge is resolved from the same elevation grid.
        // Its high frequency slope is independent of the geometry's mesh LOD.
        vec4 erosion=texture2D(galibierRelief,wp.xz/3648.+.5);
        float alpineHead=smoothstep(38.,132.,wp.y)*smoothstep(185.,440.,length(vViewPosition))*
          (1.-smoothstep(1790.,1910.,max(abs(wp.x),abs(wp.z))));
        float cutRock=smoothstep(.21,.94,.61*erosion.a+.39*smoothstep(.052,.41,angleProxy));
        float couloir=smoothstep(.48,.79,erosion.b);
        float divide=1.-smoothstep(.22,.54,erosion.b);
        float parallaxSun=clamp(dot(erosion.rg-.5,vec2(.76,-.64))*2.4,-.56,.56);
        float shelter=smoothstep(-.45,.58,-sunAspect96+.42*couloir-.27*divide);
        vec2 slopeUV=wp.xz;
        if(wp.z< -835. && wp.x> -162. && wp.x<663.){
          vec2 front=vec2(.78*wp.x+743.,wp.z+435.);
          vec2 rear=vec2(.71*wp.x-418.,wp.z+554.);
          slopeUV=mix(slopeUV,mix(front,rear,smoothstep(1210.,1490.,-wp.z)),
            smoothstep(835.,960.,-wp.z)*(1.-smoothstep(1670.,1900.,-wp.z)));
        }
        vec4 upperCover=texture2D(galibierCover,slopeUV/3648.+.5);
        float actualSnow=smoothstep(.04,.42,upperCover.g);
        float perennial=smoothstep(147.,228.,wp.y+54.*couloir+49.*shelter-133.*cutRock);
        float driftEdge=rgNoise(vec2(wp.x*.141+wp.z*.069,wp.y*.088-wp.z*.041)+veins96);
        float shelterBowl=couloir*mix(.66,1.,shelter);
        float deposition=clamp(.95*actualSnow+.55*perennial+.36*shelterBowl-.35*cutRock-.43*divide,0.,1.);
        float snowTaper=smoothstep(.31,.63,deposition+.34*(upperCover.a-.5)+.23*(driftEdge-.5))*(1.-.87*cutRock);
        float protectedGully=smoothstep(.57,.85,erosion.b)*smoothstep(117.,186.,wp.y)*
          (1.-smoothstep(.52,.98,erosion.a))*mix(.64,1.,shelter);
        snowTaper=max(snowTaper,protectedGully);
        // Project the actual rock photograph obliquely at a second scale. Warped
        // only on long wavelengths, so the joints survive the distant mip levels.
        vec2 folded=vec2(swale96,veins96)*.59;
        vec3 slabs=texture2D(clA,bx*.19+folded).rgb*basisW.x+
          texture2D(clA,by*.19+folded.yx+vec2(.35,.27)).rgb*basisW.y+
          texture2D(clA,bz*.19-folded+vec2(.63,.79)).rgb*basisW.z;
        float slab=smoothstep(.032,.252,dot(slabs,vec3(.213,.715,.072)));
        // Long oblique schist beds on steep faces. Keep a distinct vertical
        // projection even on the narrow gullies where the ortho sees soil.
        vec2 dip=vec2(.032*wp.x-.021*wp.z,wp.y*.083+.029*wp.x-.016*wp.z);
        float fracture=rgNoise(dip+vec2(.86*swale96,.91*veins96));
        vec3 freshSeam=texture2D(clA,bx*.058+vec2(.28,.49)).rgb*basisW.x+
                       texture2D(clA,by*.064+vec2(.35,.11)).rgb*basisW.y+
                       texture2D(clA,bz*.052+vec2(.08,.69)).rgb*basisW.z;
        float oxide=smoothstep(.044,.211,dot(freshSeam,vec3(.213,.715,.072)));
        float planeMix=.41*oxide+.36*slab+.23*fracture;
        float sharpTalus=.5;
        #ifdef AERIAL_MOUNTAIN
         // Retain the 90 m scree survey through the snow-line blend. The
         // earlier headwall mix discarded almost all of this material.
         float metricScree=dot(aerialSample.rgb,vec3(.213,.715,.072))/terrainAerialInfo.y;
         // In the far mips the mean and the median of the same capture
         // differ. A hard threshold produced a fringe around every dark pit.
         float weatheredPatch=dot(aerialTriplanar(wp*.47+vec3(9.,27.,35.),basisW).rgb,
                                  vec3(.213,.715,.072))/terrainAerialInfo.y;
         float stoneValue=.59*metricScree+.41*weatheredPatch;
         sharpTalus=clamp(.56+.43*log2(max(.22,stoneValue)/1.29)+.52*(aerialSample.a-.66),.04,.96);
        #endif
        vec3 shadedStone=vec3(.041,.057,.074),freshStone=vec3(.378,.336,.302);
        float chipping=smoothstep(.135,.79,.13*upperCover.b+.28*planeMix+.20*divide+.39*sharpTalus);
        vec3 headRock=mix(shadedStone,freshStone,chipping);
        headRock*=clamp(.71+parallaxSun+.43*upperCover.a-.35*couloir+.33*fracture,.31,1.57);
        headRock*=mix(.75,1.29,smoothstep(.15,.73,planeMix));
        headRock*=mix(.47,1.41,sharpTalus);
        float windScoured=smoothstep(.35,.78,.28*divide+.41*sharpTalus+.44*cutRock);
        snowTaper*=1.-.89*windScoured;
        // The foothills lose stone quite differently on convex dry ribs and
        // sheltered turf. Keep the blue-white high ridge behind this separate band.
        float lowerTurf=(1.-smoothstep(99.,185.,wp.y))*(1.-smoothstep(.30,.67,erosion.a))*
          smoothstep(.12,.62,upperCover.r+.32*couloir);
        vec3 summerSod=mix(vec3(.063,.107,.062),vec3(.189,.161,.083),
          smoothstep(.30,.74,.48*slab+.38*divide+.14*warmFace96));
        headRock=mix(headRock,summerSod*(.56+.46*upperCover.a+.26*sharpTalus),lowerTurf*.89);
        vec3 drift=mix(vec3(.34,.442,.526),vec3(.73,.741,.688),clamp(.77-parallaxSun*.21-.27*shelter,0.,1.));
        drift*=.81+.35*upperCover.a+.11*couloir;
        terrainBase=mix(terrainBase,mix(headRock,drift,snowTaper),alpineHead*.98);
        ${grade ? galibierGradeFragment : ''}
        ${schist ? galibierSchistFragment : ''}
        diffuseColor.rgb=terrainBase*`)
      .replace('#include <metalnessmap_fragment>', `
        ${schist ? `roughnessFactor=mix(roughnessFactor,.56+.42*
          dot(vec3(mineralX.b,mineralY.b,mineralZ.b),basisW),freshlyExposed*(1.-snowRemnant));` : ''}
        #include <metalnessmap_fragment>
      `)
      .replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        vec3 peakSlope=vec3((erosion.r-.5)*-1.52,0.,(erosion.g-.5)*-1.52);
        vec3 fineSlope=mat3(viewMatrix)*peakSlope;
        normal=normalize(normal+(fineSlope-normal*dot(fineSlope,normal))*
           alpineHead*(1.48-.98*snowTaper));
        ${schist ? galibierSchistNormal : ''}
      `);
  };
  material.addEventListener('dispose',()=>{
    headwall.dispose();
    grade?.dispose();
    schist?.map.dispose();
    schist?.relief.dispose();
  });
  material.needsUpdate = true;
}
