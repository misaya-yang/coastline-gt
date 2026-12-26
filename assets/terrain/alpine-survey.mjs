import {alpineBedProjection,alpineFootProjection} from './alpine-schist/projection.mjs';
import {coastalTexture} from './coastal-scans.mjs';
import {alpineSouthernRidges} from './landform-surface.mjs';
import {alpineReturnCut} from './alpine-return-cut.mjs';
import {galibierGradeFragment,galibierSchistFragment,galibierSchistNormal} from './alpine-schist/loader.mjs';
import {outerGalibier} from './alpine-range-data.mjs';

const limit = 1824;
const stride = 8;
const precision = 8;
const cubic = (a,b,x) => {
  const t=Math.min(1,Math.max(0,(x-a)/(b-a)));
  return t*t*(3-2*t);
};

// The outer watershed lives in the same vertex buffer as the road-facing
// survey. Only the Galibier entry loads the additional IGN survey window.
const outerHeights=new Uint8Array(337*337);
for(let j=0,k=0;j<337;j++)for(let i=0;i<337;i++){
  const x=(i-168)*16,z=(j-168)*16;
  if(Math.max(Math.abs(x),Math.abs(z))>=1168&&x*x+z*z<3220**2)
    outerHeights[i+j*337]=outerGalibier.charCodeAt(k++);
}

function outerWatershed(x,z,y,clearance){
  const edge=Math.max(Math.abs(x),Math.abs(z));
  if(edge<1200||edge>2680||clearance<=85)return 0;
  const radius=Math.hypot(x,z);
  if(radius>=3160)return 0;
  const u=x/16+168,v=z/16+168,i=Math.floor(u),j=Math.floor(v),k=i+j*337;
  const a=u-i,b=v-j;
  const summit=2*((1-b)*((1-a)*outerHeights[k]+a*outerHeights[k+1])+
   b*((1-a)*outerHeights[k+337]+a*outerHeights[k+338]));
  const support=cubic(1200,1790,edge)*cubic(85,136,clearance);
  const rim=(1-cubic(2360,2660,edge))*(1-cubic(2780,3160,radius));
  return support*(summit*rim-y);
}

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

// Cross sections between the stacked Grand road arms. A nearest-road height
// alone steps abruptly from one pavement elevation to the other. Here a single
// colluvial slope joins their cut benches, while both road margins stay flush.
const ascentSections=[
  [[-262,468,97,624,139],[-232,508,101,621,140],[-208,518,103,619,140],
   [-189,515,105,588,138],[-170,508,106,572,136],[-156,500,107,564,135],
   [-132,486,109,555,133],[-108,472,111,546,132],[-82,458,113,538,130],[-63,449,114,533,128]],
  [[-126,552,133,643,144],[-108,547,132,636,144],[-84,539,130,628,145],
   [-60,532,128,621,146],[-36,523,126,613,147],[-12,516,124,610,148],
   [12,496,122,615,149],[32,504,123,621,149],[56,509,125,639,150]],
];

function alpineAscentCut(x,z,elevation,clearance){
  if(x<=-262||x>=56||z<446||z>641||clearance<=15.8||clearance>=88)return 0;
  let delta=0;
  for(const sections of ascentSections){
    const first=sections[0][0],last=sections.at(-1)[0];
    if(x<=first||x>=last)continue;
    const next=sections.findIndex(row=>row[0]>=x),left=sections[next-1],right=sections[next];
    const u=(x-left[0])/(right[0]-left[0]);
    const [lowZ,lowY,highZ,highY]=left.slice(1).map((height,i)=>height+(right[i+1]-height)*u);
    if(z<=lowZ+9||z>=highZ-9)continue;
    const t=cubic(lowZ+14,highZ-14,z);
    const fall=t*(1-t)*4;
    const flute=(.60*Math.sin(.183*x+.084*z)+.32*Math.sin(.104*x-.156*z))**2;
    const layers=.66*Math.sin(.077*x+.164*z+.62*Math.sin(x*.10));
    const slope=lowY-.8+(highY-lowY)*t+fall*(layers-1.71*flute);
    const joined=cubic(first,first+31,x)*(1-cubic(last-24,last,x))*
      cubic(lowZ+9,lowZ+22,z)*(1-cubic(highZ-22,highZ-9,z));
    delta+=joined*Math.max(-27,Math.min(17,slope-elevation));
  }
  return delta*cubic(15.8,24,clearance)*(1-cubic(69,88,clearance));
}

// Incised paths tie the new Blender runout fans to the surveyed bed. The
// terminal flood slopes emerge beyond the road shoulder and its retaining rail.
const alpineWatershedCuts=[
 [[-345,-252,413,478], [[-324,467],[-311,454],[-296,447],[-279,443],[-265,433]], 10.9, 5.25],
 [[-337,-240,467,540], [[-312,530],[-297,513],[-283,500],[-266,492],[-252,487]], 9.1, 4.27],
 [[368,596,-1168,-980], [[392,-1008],[420,-1041],[449,-1065],[482,-1084],[513,-1105],[549,-1121],[579,-1141]], 19.0, 8.45],
 [[434,585,-1234,-995], [[469,-1018],[482,-1055],[501,-1080],[519,-1110],[535,-1144],[550,-1196]], 12.6, 6.3],
 [[425,571,-1109,-949], [[455,-1075],[472,-1055],[481,-1033],[496,-1015],[508,-998],[519,-981],[532,-966]], 19.6, 9.9],
 [[196,379,-933,-772], [[211,-884],[228,-859],[231,-839],[235,-817],[245,-802]], 10.9, 5.1],
];

function alpineWatershedCut(x,z,clearance){
  if(clearance<20||clearance>360||z>0&&clearance>112)return 0;
  let deepest=0;
  for(const [[x0,x1,z0,z1],path,width,depth] of alpineWatershedCuts){
    if(x<x0||x>x1||z<z0||z>z1)continue;
    let nearest=Infinity,position=0;
    for(let i=1;i<path.length;i++){
      const [ax,az]=path[i-1],[bx,bz]=path[i],dx=bx-ax,dz=bz-az;
      const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
      const distance=Math.hypot(x-ax-t*dx,z-az-t*dz);
      if(distance<nearest){nearest=distance;position=(i-1+t)/(path.length-1);}
    }
    const worn=width*(.68+.64*position),floor=1-cubic(.14*worn,worn,nearest);
    const longitudinal=cubic(.01,.22,position)*(1-cubic(.78,.99,position));
    deepest=Math.max(deepest,depth*floor*longitudinal);
  }
  return -deepest*cubic(20,34,clearance)*(1-cubic(z>0?94:301,z>0?112:360,clearance));
}

// The authored road grades the foot of the scanned mountain. Reapply the
// survey's local ridges and cuts after grading so it does not create a bare,
// perfectly smooth apron. Symmetric offsets keep a linearly inclined face
// unchanged. Only the cut slope outside the road envelope may receive relief.
export function alpineCuts(sample,x,z,elevation,clearance,includeOuter=true) {
  const weight=cubic(23,48,clearance)*(1-cubic(111,167,clearance))*cubic(17,38,elevation);
  const groundCut=alpineAscentCut(x,z,elevation,clearance)+alpineWatershedCut(x,z,clearance)+alpineReturnCut(x,z,elevation,clearance)+
    (includeOuter?outerWatershed(x,z,elevation,clearance):0);
  if(weight<.0001)return groundCut;
  const a=sample(x-17,z-6),b=sample(x+17,z+6);
  const c=sample(x+9,z-19),d=sample(x-9,z+19);
  const local=sample(x,z);
  const curvature=local-.25*(a+b+c+d);
  const graded=curvature>0?Math.min(5.4,1.80*curvature):Math.max(-8.2,2.14*curvature);
  return graded*weight+groundCut;
}

// Two joint sets cut across the measured ribs. The signed distance to a
// break is interpolated in world metres, never in station or texture space.
// Piecewise-linear interpolation keeps a foothill from inflating into an
// ellipsoid when the outer grid is decimated.
function fractureBand(x,z,seed) {
  const i=Math.floor(x),j=Math.floor(z),u=x-i,v=z-j;
  function h(a,b){
    let n=Math.imul(a,0x19c9b5)^Math.imul(b,0x2b7ba1)^seed;
    n=Math.imul(n^(n>>>16),0x7feb352d);
    n=Math.imul(n^(n>>>15),0x846ca68b);
    return ((n^(n>>>16))>>>0)/4294967296;
  }
  const a=h(i,j),d=h(i+1,j+1);
  return u>v?a*(1-u)+h(i+1,j)*(u-v)+d*v:a*(1-v)+h(i,j+1)*(v-u)+d*u;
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
  const patch=1-cubic(.34,1,((x-919)/136)**2+((z+751)/174)**2);
  const strike=.82*x+.57*z,down=.82*z-.57*x;
  const plate=fractureBand(strike/85,down/123,1717);
  const joint=fractureBand((strike+24*plate)/26,down/61,613);
  const crack=fractureBand((down-.38*strike)/34,(strike+down*.11)/12,451);
  const rib=Math.abs(joint-.48);
  const cleft=1-cubic(.005,.153,rib);
  const lateIce=patch*(14.8*(.48-cleft)+8.7*(crack-.47)+5.4*(plate-.5));
  // The outer survey is decimated to 8–40 m. Sample across and then
  // along the actual fall line before that decimation erases a tributary.
  // A saddle drains into asymmetric incisions, while the higher shoulders
  // keep a connected skyline. Both terms vanish on a planar grade.
  const east=sample(x+15,z)-sample(x-15,z);
  const south=sample(x,z+15)-sample(x,z-15);
  const length=Math.max(1,Math.hypot(east,south));
  const u=east/length,v=south/length;
  const upper=sample(x+u*32,z+v*32),lower=sample(x-u*32,z-v*32);
  const westLip=sample(x+v*34,z-u*34),eastLip=sample(x-v*34,z+u*34);
  const bed=.5*(westLip+eastLip)-centre;
  const shoulder=.5*(upper+lower)-centre;
  const channel=cubic(1.2,9,bed)*(1-cubic(2,28,shoulder));
  const cliff=cubic(8,24,length)*(1-cubic(3,15,bed));
  const cap=cubic(3,24,-shoulder);
  const flank=sample(x+v*13-u*8,z-u*13-v*8)+sample(x-v*13+u*8,z+u*13+v*8)-2*centre;
  const erosion=cliff*Math.max(-9,Math.min(6,-.68*flank-.29*bed))
       -channel*(7.2+5.8*cubic(2,21,bed))-cap*(2.3+7.9*cubic(7,26,-bed));
  const detail=cubic(182,346,clearance)*cubic(70,156,elevation);
  const breaks=cubic(1.2,6.8,Math.abs(shoulder)+Math.abs(bed)+Math.abs(flank));
  const exposure=cubic(4,19,length);
  const mass=breaks*exposure*(1-.76*patch)*(.51+.49*cliff);
  const notch=1-cubic(.005,.18,Math.abs(.59*joint+.41*crack-.47));
  // Drainage notches incise the uplifted blocks, without moving planar
  // grades or the graded road shoulders. Retain the large IGN drainage.
  const fault=mass*(22*(plate-.48)+19*(.32-cleft)+9*(.31-notch)+12*(crack-.5));
  // A convex summit supported on both sides of the strike is an arête.
  // A summit falling away in *both* directions is an isolated tooth. The
  // residual-sharpening pass used to raise both equally at the coarsest
  // sampling interval. Cut back the tooth, retain the attached shoulder,
  // and carry the lee-side chutes down towards the open valley.
  const tooth=cubic(2,17,Math.min(-shoulder,-bed));
  const sharp=cubic(5,22,Math.max(Math.abs(ridge),Math.abs(narrowRib)));
  const uplift=Math.min(9.6,Math.max(-11.8,ridge*.86+narrowRib*1.12));
  const notchWear=Math.min(24,Math.max(-23,-.50*ridge-.29*narrowRib));
  const blend=detail*Math.max(tooth,.84*sharp);
  const cut=uplift+detail*(erosion+fault);
  return weight*(cut+blend*(notchWear-cut)+lateIce);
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
    shader.fragmentShader = `${schist?alpineBedProjection+alpineFootProjection:''}
${grade?'uniform sampler2D galibierGrade;':''}${schist?'uniform sampler2D alpineSchist,alpineSchistRelief;':''}uniform sampler2D galibierCover,galibierRelief;varying float galibierWeight;\n` +
      shader.fragmentShader.replace('diffuseColor.rgb=terrainBase*', `
        vec4 colCover=texture2D(galibierCover,wp.xz/3648.+.5);
        float bedSlope=smoothstep(.055,.43,angleProxy);
        float alpineGrass=clamp(.88*colCover.r+(.24-.19*bedSlope)*sod96,0.,1.);
        float gravels=clamp(.18+.86*colCover.b-.29*alpineGrass,0.,1.);
        vec3 dust=mix(vec3(.116,.127,.123),vec3(.276,.246,.192),gravels);
        vec3 shortGrass=mix(vec3(.143,.146,.066),vec3(.069,.105,.040),sod96);
        vec3 realLand=mix(dust,shortGrass,alpineGrass*(1.-.89*bedSlope));
        float photoSnow=smoothstep(.034,.48,colCover.g);
        vec2 newHeadwall=vec2((wp.x-919.)/136.,(wp.z+751.)/174.);
        float headwallPatch=1.-smoothstep(.34,1.,dot(newHeadwall,newHeadwall));
        vec2 ribAxis=mat2(.82,-.57,.57,.82)*wp.xz;
        float exposedRib=rgNoise(ribAxis*vec2(.038,.016)+vec2(.37*veins96,.12*swale96));
        float abradedWall=smoothstep(.08,.41,abs(exposedRib-.48)+.15*(rough96-.5));
        float snowHold=clamp(photoSnow*(1.-.83*smoothstep(.39,.71,angleProxy))+
          snow96*(.16+.39*photoSnow),0.,1.);
        snowHold*=1.-headwallPatch*(.42+.43*abradedWall);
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
        float alpineHead=smoothstep(38.,128.,wp.y)*smoothstep(151.,415.,length(vViewPosition))*
          (1.-smoothstep(1790.,1910.,max(abs(wp.x),abs(wp.z))));
        float cutRock=smoothstep(.21,.94,.57*erosion.a+.43*smoothstep(.052,.41,angleProxy));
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
        float snowTaper=smoothstep(.33,.62,deposition+.48*(upperCover.a-.5)+.31*(driftEdge-.5))*(1.-.87*cutRock);
        float protectedGully=smoothstep(.57,.85,erosion.b)*smoothstep(117.,186.,wp.y)*
          (1.-smoothstep(.52,.98,erosion.a))*mix(.64,1.,shelter);
        // Funnel residual snow into broken lee-side ribbons. Thin tongues
        // expose lithology first along the sun-facing high edges.
        float melt=rgNoise(vec2(.068*wp.x-.044*wp.z,.14*wp.y+.043*wp.x)+vec2(swale96,veins96));
        float packEdge=smoothstep(.28,.69,.71*melt+.29*rough96);
        protectedGully*=.63+.37*packEdge;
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
        float parting=smoothstep(.15,.85,.36*rough96+.35*oxide+.29*melt);
        headRock*=mix(.72,1.28,parting);
        snowTaper*=1.-.56*smoothstep(.63,.82,parting)*cutRock;
        float windScoured=smoothstep(.35,.78,.28*divide+.41*sharpTalus+.44*cutRock);
        snowTaper*=1.-.89*windScoured;
        snowTaper*=1.-headwallPatch*(.38+.49*abradedWall);
        // The foothills lose stone quite differently on convex dry ribs and
        // sheltered turf. Keep the blue-white high ridge behind this separate band.
        float lowerTurf=(1.-smoothstep(99.,185.,wp.y))*(1.-smoothstep(.30,.67,erosion.a))*
          smoothstep(.12,.62,upperCover.r+.32*couloir);
        vec3 summerSod=mix(vec3(.063,.107,.062),vec3(.189,.161,.083),
          smoothstep(.30,.74,.48*slab+.38*divide+.14*warmFace96));
        headRock=mix(headRock,summerSod*(.56+.46*upperCover.a+.26*sharpTalus),lowerTurf*.89);
        vec3 drift=mix(vec3(.34,.442,.526),vec3(.73,.741,.688),clamp(.77-parallaxSun*.21-.27*shelter,0.,1.));
        // Split the upper walls at their measured subsidiary valleys.
        // Snow retreats from protruding ribs, survives on the lee slope
        // and runs into the tributaries rather than coating every summit.
        float highRim=smoothstep(91.,174.,wp.y);
        float channel=smoothstep(.32,.72,.43*couloir+.28*hollow96+.22*erosion.b+.19*shelter);
        float windward=smoothstep(.20,.67,angleProxy+.13*divide+.085*nose96);
        float rupture=smoothstep(.27,.69,.62*sharpTalus+.19*slab+.19*oxide);
        float avalanche=wp.y+57.*channel+39.*shelter+48.*(melt-.5)+37.*(rupture-.48);
        float driftLine=smoothstep(204.,239.,avalanche-98.*windward-46.*divide);
        float fretted=(1.-smoothstep(.36,.67,angleProxy+.21*divide+.08*rupture));
        float oldFirn=driftLine*fretted*(.57+.43*channel);
        snowTaper=max(snowTaper,oldFirn*(1.-.66*smoothstep(.79,.94,parting)));
        float striae=smoothstep(.18,.74,.38*slab+.29*oxide+.33*rupture);
        vec3 carbonates=mix(vec3(.056,.074,.084),vec3(.319,.282,.257),striae);
        vec3 chips=mix(vec3(.084,.047,.038),vec3(.298,.164,.095),striae);
        float ochre=smoothstep(.31,.68,.47*melt+.28*warmFace96+.25*fracture);
        vec3 exposedSlate=mix(carbonates,chips,ochre*.67*(1.-highRim*.47));
        exposedSlate*=mix(.71,1.24,rupture)*mix(.73,1.14,smoothstep(.14,.78,parting));
        headRock=mix(headRock,exposedSlate,smoothstep(.08,.54,cutRock+.4*highRim)*.68);
        drift*=.74+.36*upperCover.a+.11*couloir;
        terrainBase=mix(terrainBase,mix(headRock,drift,snowTaper),alpineHead*.98);
        // Below the measured cliff rim, rockfall accumulates on flatter
        // ground. Carry the exposed lithology into those tongues; turf breaks
        // up the finer toe instead of ending at a uniform elevation stripe.
        float valleyShoulder=galibierWeight*(1.-alpineHead)*smoothstep(11.,63.,wp.y);
        float spill=clamp((.55+.45*fracture)*.65*couloir+.35*cutRock+.23*sharpTalus,0.,1.);
        float deposited=smoothstep(.31,.75,spill)*(1.-.94*smoothstep(.30,.75,angleProxy));
        float matrixValue=smoothstep(.17,.83,.49*sharpTalus+.32*planeMix+.19*divide);
        vec3 depositedRock=mix(vec3(.105,.124,.119),vec3(.316,.272,.192),matrixValue);
        float lowTurf=smoothstep(.32,.72,upperCover.r+.28*swale96-.36*matrixValue);
        depositedRock=mix(depositedRock,summerSod*(.77+.29*matrixValue),lowTurf*.74);
        terrainBase=mix(terrainBase,depositedRock,valleyShoulder*deposited*.83);
        // The exposed east shoulder carries rust-stained pockets of till between
        // the drainage runs. Drier windward faces lose vegetation and expose
        // gray schist, tying the scanned blocks to the ground below them.
        vec2 east=vec2((wp.x-742.)/265.,(wp.z-158.)/251.);
        float eastApron=(1.-smoothstep(.54,1.,dot(east,east)))*(1.-smoothstep(89.,136.,wp.y));
        if(eastApron>0.){
          float rill=rgNoise(vec2(.088*wp.x-.039*wp.z,.021*wp.y+.033*wp.z)+vec2(swale96,.71*veins96));
          float moisture=smoothstep(.45,.79,.35*colCover.r+.37*hollow96+.19*rill+.26*swale96);
          float rockSlide=smoothstep(.23,.70,.34*cutRock+.25*couloir+.31*matrixValue+.33*rill);
          vec3 ironTill=mix(vec3(.115,.102,.062),vec3(.242,.153,.088),clamp(.49*rill+.51*matrixValue,0.,1.));
          vec3 eastTurf=mix(ironTill,summerSod*(.76+.49*slab),moisture*.93);
          vec3 apron=mix(eastTurf,depositedRock,smoothstep(.22,.82,rockSlide));
          terrainBase=mix(terrainBase,apron,eastApron*(.29+.53*rockSlide)*(1.-snowTaper));
        }
        ${grade ? galibierGradeFragment : ''}
        ${schist ? galibierSchistFragment : ''}
        ${schist?`float meltZone=(1.-smoothstep(.055,.255,angleProxy))*
          (1.-smoothstep(41.,192.,length(vViewPosition)))*(1.-alpineHead);
        float outerRange=smoothstep(1300.,1730.,max(abs(wp.x),abs(wp.z)));
        // The extended divide is outside the original orthophoto. Let
        // the new bed normal and channel curvature control firn retention.
        float aspect=clamp(.5-.48*terrainAxis.x+.26*terrainAxis.z,0.,1.);
        float trough=smoothstep(.18,.65,hollow96+.19*fractures+.34*foldRelief.z);
        float hold=smoothstep(305.,414.,wp.y+37.*aspect+32.*trough+15.*foldRelief.z)*
          (1.-smoothstep(.12,.46,angleProxy))*(.38+.62*trough);
        vec4 massif=alpineMassif(wp,terrainAxis,foldRelief,.55*fractures+.45*sharpTalus,
          mix(max(snowTaper*alpineHead,snowRemnant),hold,outerRange),
          mix(upperCover.r,aspect,outerRange),mix(max(couloir,hollow96),trough,outerRange));
        float massBlend=mix(galibierWeight*(.50+.31*alpineHead+.12*bedSlope),.96,outerRange);
        terrainBase=mix(terrainBase,massif.rgb*mix(.78,1.19,sharpTalus),massBlend);
        snowTaper=max(snowTaper,massif.a);
        vec3 contactGround=alpineFoot(wp,angleProxy,foldRelief,fractures);
        terrainBase=mix(terrainBase,contactGround*(.76+.24*chip96),meltZone*.87);`:''}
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
           max(alpineHead*(1.48-.98*snowTaper),valleyShoulder*cutRock*.77));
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
