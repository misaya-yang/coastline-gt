// The mesh in the Alpine scene follows the signed displacement from the editable
// Blender grade. RGBA carries rock exposure, lingering snow, gravel and lithology.
import {terrainTile} from '../coastal-scans.mjs';

const signature = 0x41475331;

export function decodeGalibierGrade(buffer) {
  const data = new DataView(buffer);
  if (data.byteLength < 16 || data.getUint32(0,false) !== signature) {
    throw new Error('Invalid Alpine Blender grade');
  }
  const x0=data.getInt16(4,true), z0=data.getInt16(6,true);
  const width=data.getUint16(8,true), height=data.getUint16(10,true), step=data.getFloat32(12,true);
  const count=width*height;
  if (x0!==-744 || z0!==-840 || !(step===4||step===8) ||
      (width-1)*step!==1344 || (height-1)*step!==1456 || data.byteLength!==16+count*6) {
    throw new Error('Invalid Alpine Blender grade dimensions');
  }
  const samples=new Int16Array(count);
  for (let i=0;i<count;i++) samples[i]=data.getInt16(16+i*2,true);
  function elevation(x,z) {
    const u=(x-x0)/step, v=(z-z0)/step;
    if (u<=0||v<=0||u>=width-1||v>=height-1)return 0;
    const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=j*width+i;
    return ((1-b)*((1-a)*samples[k]+a*samples[k+1])+
      b*((1-a)*samples[k+width]+a*samples[k+width+1])) / 2048;
  }
  return {width,height,elevation,channels:new Uint8Array(buffer,16+count*2,count*4)};
}

export async function loadGalibierGrade(T,low) {
  const asset=low ? new URL('./galibier-grading-compact.bin.gz',import.meta.url) :
    new URL('./galibier-grading-full.bin.gz',import.meta.url);
  const response=await fetch(asset,{signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw new Error('Alpine Blender grade HTTP '+response.status);
  let buffer=await response.arrayBuffer();
  const magic=new Uint8Array(buffer,0,2);
  if(magic[0]===31&&magic[1]===139){
    const stream=new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
    buffer=await new Response(stream).arrayBuffer();
  }
  const grade=decodeGalibierGrade(buffer);
  const map=new T.DataTexture(grade.channels,grade.width,grade.height,T.RGBAFormat);
  map.name='Galibier / Blender geological cover';
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.generateMipmaps=true;
  map.anisotropy=low?2:4;
  map.needsUpdate=true;
  return {elevation:grade.elevation,map};
}

export async function loadGalibierSchist(T,low){
  const [map,relief]=await Promise.all([
    terrainTile(T,low?'alpine-schist/schist-color-low.webp':'alpine-schist/schist-color.webp',true),
    terrainTile(T,low?'alpine-schist/schist-relief-low.webp':'alpine-schist/schist-relief.webp',false),
  ]);
  map.anisotropy=relief.anisotropy=low?4:8;
  return {map,relief};
}

export const galibierGradeFragment = `
 // Grade channels follow the physical raised beds and recessed couloirs. RGB
 // comes from separately lit rock, understorey and aggregate PBR samples.
 vec4 hillside=texture2D(galibierGrade,(wp.xz+vec2(744.,840.))/vec2(1344.,1456.));
 float cutBed=smoothstep(.065,.66,hillside.r);
 float brokenRock=smoothstep(.08,.63,hillside.b);
 float bedDip=wp.y*.19+.064*wp.x-.031*wp.z;
 float localFlakes=rgNoise(vec2(wp.x*.099-wp.z*.072,bedDip)*1.22+vec2(swale96,veins96)*.79);
 float broadRock=rgNoise(vec2(wp.x*.048+wp.z*.010,wp.y*.044-wp.z*.032));
 float stoneGrain=smoothstep(.041,.246,dot(slabs,vec3(.213,.715,.072)));
 vec3 shale=mix(vec3(.078,.094,.096),vec3(.312,.278,.226),
    smoothstep(.14,.79,.32*localFlakes+.46*stoneGrain+.22*broadRock));
 vec3 limestone=mix(vec3(.125,.128,.112),vec3(.368,.332,.274),
    smoothstep(.08,.79,.38*stoneGrain+.34*.7*broadRock+.28*localFlakes+.10));
 vec3 bed=mix(shale,limestone,smoothstep(.14,.68,hillside.a));
 bed*=mix(.84,1.22,smoothstep(.15,.85,stoneGrain));
 float dirt=clamp(.51*sharpTalus+.31*broadRock+.18*localFlakes,0.,1.);
 vec3 screeBed=mix(vec3(.117,.118,.103),vec3(.283,.242,.182),smoothstep(.09,.82,dirt));
 float wetFloor=hillside.a*(1.-smoothstep(13.,35.,wp.y));
 screeBed=mix(screeBed,vec3(.056,.093,.075)*(.68+.62*dirt),smoothstep(.16,.72,wetFloor)*.88);
 terrainBase=mix(terrainBase,screeBed,brokenRock*(1.-.74*cutBed)*.9);
 terrainBase=mix(terrainBase,bed,cutBed*.98);
 float snowRemnant=smoothstep(.078,.30,hillside.g+.22*(localFlakes-.53));
 snowRemnant*=smoothstep(.015,.11,hillside.g)*(1.-.60*smoothstep(.16,.63,angleProxy));
 vec3 firn=mix(vec3(.269,.330,.351),vec3(.686,.715,.704),
    .32+.40*snowLight96+.28*stoneGrain);
 terrainBase=mix(terrainBase,firn,snowRemnant*.91);
`;

export const galibierSchistFragment = `
 // Metric 2.7m tile near the wheels. Broader bands preserve the exposure's
 // large-scale fractures after the metric tile has filtered to its median.
 vec2 ledgeX,ledgeY,ledgeZ;
 vec3 foldRelief=alpineBed(wp,ledgeX,ledgeY,ledgeZ);
 mat2 beddingAngle=mat2(.971,.238,-.238,.971);
 vec3 shX=texture2D(alpineSchist,beddingAngle*bx*1.92).rgb;
 vec3 shY=texture2D(alpineSchist,by*1.92+vec2(.23,.69)).rgb;
 vec3 shZ=texture2D(alpineSchist,beddingAngle*bz*1.92+vec2(.57,.04)).rgb;
 vec3 measured=shX*basisW.x+shY*basisW.y+shZ*basisW.z;
 vec3 seamX=texture2D(alpineSchist,ledgeX).rgb;
 vec3 seamY=texture2D(alpineSchist,ledgeY).rgb;
 vec3 seamZ=texture2D(alpineSchist,ledgeZ).rgb;
 vec3 stoneBands=seamX*basisW.x+seamY*basisW.y+seamZ*basisW.z;
 float fractures=smoothstep(.025,.259,dot(stoneBands,vec3(.213,.715,.072)));
 float reflected=clamp(dot(measured,vec3(.213,.715,.072))/.16,.33,2.38);
 float timeWorn=.49+1.11*smoothstep(.049,.85,fractures);
 vec3 stained=mix(vec3(.79,.89,.98),vec3(1.20,1.10,.86),
   smoothstep(.16,.86,.53*fractures+.25*localFlakes+.22*broadRock));
 vec4 mineralX=texture2D(alpineSchistRelief,ledgeX);
 vec4 mineralY=texture2D(alpineSchistRelief,ledgeY);
 vec4 mineralZ=texture2D(alpineSchistRelief,ledgeZ);
 float occlusion=dot(vec3(mineralX.a,mineralY.a,mineralZ.a),basisW);
 // Preserve the same angular bedding where the lower exposed apron
 // leaves the overlay, including classic roads without the raised field.
 float mountainLedge=smoothstep(.055,.34,angleProxy)*(1.-smoothstep(132.,362.,length(vViewPosition)));
 float freshlyExposed=max(cutBed*max(.46,smoothstep(.065,.44,angleProxy)),.89*mountainLedge);
 freshlyExposed*=1.-.84*max(snowHold*galibierWeight,snowTaper*alpineHead);
 vec3 exposedBed=bed*stained*timeWorn*mix(.69,1.22,occlusion)*mix(.63,1.45,smoothstep(.36,1.69,reflected));
 float veinTone=smoothstep(.28,.77,.42*foldRelief.x+.58*foldRelief.z);
 vec3 seamTint=mix(vec3(.119,.143,.158),vec3(.243,.219,.184),veinTone);
 float seamValue=clamp(.14+.89*dot(stoneBands,vec3(.2126,.7152,.0722))/.164,.36,1.91);
 exposedBed=mix(exposedBed,seamTint*seamValue*(.72+.28*reflected),mountainLedge*.76);
 terrainBase=mix(terrainBase,exposedBed,freshlyExposed*(1.-.94*snowRemnant));
 // Discontinuous gravel streaks carry the same fragments into raised fans.
 vec3 seatedFragments=vec3(.82,.79,.75)*screeBed*(.66+.48*reflected+.44*fractures);
 terrainBase=mix(terrainBase,seatedFragments,brokenRock*(1.-cutBed)*(1.-.65*wetFloor)*.66);
`;

export const galibierSchistNormal = `
 vec3 shaleNormal=normal;
 float surfaceStrength=1.18*(1.-smoothstep(145.,430.,length(vViewPosition)));
 vec3 nX=rgBasis(shaleNormal,-vViewPosition,ledgeX)*rgNorm(mineralX.rg,surfaceStrength);
 vec3 nY=rgBasis(shaleNormal,-vViewPosition,ledgeY)*rgNorm(mineralY.rg,surfaceStrength);
 vec3 nZ=rgBasis(shaleNormal,-vViewPosition,ledgeZ)*rgNorm(mineralZ.rg,surfaceStrength);
 normal=normalize(mix(shaleNormal,nX*basisW.x+nY*basisW.y+nZ*basisW.z,
   freshlyExposed*(1.-.88*snowRemnant)));
`;
