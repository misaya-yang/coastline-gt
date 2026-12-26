import {alpineBedProjection,alpineFootProjection} from '../alpine-schist/projection.mjs';
import {canLoadCoastal} from '../coastal-scans.mjs';

// A 128 m tile can have at most 128 x 128 one-metre cells and a shared rim.
const tileSide=128;
const vertexStride=new Map([[0x41435233,14],[0x41435234,15],[0x41435235,16],[0x41435236,17]]);

export function decodeAlpineCirques(T, buffer, ground){
  if(buffer.byteLength<8)throw new Error('Incomplete Alpine cirques');
  const view=new DataView(buffer);
  const version=view.getUint32(0),tileCount=view.getUint32(4,true);
  const stride=vertexStride.get(version);
  if(!stride||!tileCount||tileCount>529)throw new Error('Invalid Alpine cirque header');
  const tiles=[];
  let offset=8;
  for(let tile=0;tile<tileCount;tile++){
    if(offset+6>view.byteLength)throw new Error('Incomplete Alpine cirque tile');
    const count=view.getUint16(offset,true),indexCount=view.getUint32(offset+2,true);
    offset+=6;
    if(count<3||count>(tileSide+1)**2||!indexCount||indexCount>tileSide*tileSide*6||indexCount%3||offset+count*stride+indexCount*2>view.byteLength){
      throw new Error('Invalid Alpine cirque tile dimensions');
    }
    const positions=new Float32Array(count*3),depth=new Float32Array(count);
    const cirqueSkyAccess=new Uint8Array(count),channels=new Uint8Array(count*4),normals=new Int8Array(count*3),bedwork=new Uint8Array(count*3);
    let distantValley=false;
    for(let i=0;i<count;i++,offset+=stride){
      const x=view.getInt16(offset,true)/16,z=view.getInt16(offset+2,true)/16;
      positions[i*3]=x;
      depth[i]=view.getInt16(offset+4,true)/512;
      positions[i*3+1]=ground(x,z)+depth[i];
      positions[i*3+2]=z;
      for(let k=0;k<4;k++)channels[i*4+k]=view.getUint8(offset+6+k);
      bedwork[i*3]=view.getUint8(offset+10);
      if(stride>=15)bedwork[i*3+1]=view.getUint8(offset+11);
      cirqueSkyAccess[i]=stride===17?view.getUint8(offset+13):255;
      if(stride>=16){
        const glacialDeposit=view.getUint8(offset+12);
        bedwork[i*3+2]=glacialDeposit;
        distantValley||=glacialDeposit>18&&(z>0||x< -315&&z> -570);
      }
      for(let k=0;k<3;k++)normals[i*3+k]=view.getInt8(offset+stride-3+k);
    }
    const indices=new Uint16Array(indexCount);
    for(let i=0;i<indexCount;i++,offset+=2){
      const index=view.getUint16(offset,true);
      if(index>=count)throw new Error('Invalid Alpine cirque vertex index');
      indices[i]=index;
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(positions,3));
    geometry.setAttribute('alpineSediment',new T.BufferAttribute(channels,4,true));
    geometry.setAttribute('alpineBedwork',new T.BufferAttribute(bedwork,3,true));
    geometry.setAttribute('alpineSkyAccess',new T.BufferAttribute(cirqueSkyAccess,1,true));
    geometry.setAttribute('alpineMantleDepth',new T.BufferAttribute(depth,1));
    geometry.setAttribute('normal',new T.BufferAttribute(normals,3,true));
    geometry.setIndex(new T.BufferAttribute(indices,1));
    geometry.computeBoundingSphere();
    geometry.userData.distantValley=distantValley;
    tiles.push(geometry);
  }
  if(offset!==view.byteLength)throw new Error('Unexpected data after Alpine cirques');
  return tiles;
}

export function alpineCirqueSurface(tiles,ground,step){
  const vertices=new Map(),refined=new Map();
  const key=(x,z)=>(x+2048)*2048+z;
  for(const tile of tiles){
    const p=tile.attributes.position,idx=tile.index.array;
    let detailed=false;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i)/step,z=p.getZ(i)/step;
      if(Number.isInteger(x)&&Number.isInteger(z))vertices.set(key(x,z),p.getY(i));
      else detailed=true;
    }
    if(!detailed)continue;
    // Blender emits the fine triangles of one coarse cell together. Save
    // the range only for those cells. Keep the fast path on open ground.
    for(let k=0;k<idx.length;k+=3){
      const a=idx[k],b=idx[k+1],c=idx[k+2];
      const x=p.getX(a),z=p.getZ(a),u=p.getX(b),v=p.getZ(b),r=p.getX(c),t=p.getZ(c);
      if(!(x%step||z%step||u%step||v%step||r%step||t%step))continue;
      const id=key(Math.floor((x+u+r)/(3*step)),Math.floor((z+v+t)/(3*step)));
      const patch=refined.get(id);
      if(patch)patch.end=k+3;
      else refined.set(id,{p,idx,begin:k,end:k+3});
    }
  }
  return (x,z)=>{
    const base=ground(x,z),i=Math.floor(x/step),j=Math.floor(z/step),u=x/step-i,v=z/step-j;
    const refinedCell=refined.get(key(i,j));
    if(refinedCell){
      // The stitched edge is irregular. Place roots, clasts and rock
      // windows on the actual visible triangle, not its old 4 m chord.
      const {p,idx,begin,end}=refinedCell;
      for(let k=begin;k<end;k+=3){
        const a=idx[k],b=idx[k+1],c=idx[k+2];
        const ax=p.getX(a),az=p.getZ(a);
        const bx=p.getX(b)-ax,bz=p.getZ(b)-az,cx=p.getX(c)-ax,cz=p.getZ(c)-az;
        const det=bx*cz-bz*cx;
        const m=((x-ax)*cz-(z-az)*cx)/det,n=((z-az)*bx-(x-ax)*bz)/det;
        if(m>=-1e-7&&n>=-1e-7&&m+n<=1.0000001)
          return Math.max(base,p.getY(a)*(1-m-n)+p.getY(b)*m+p.getY(c)*n);
      }
    }
    const b=vertices.get(key(i+1,j)),c=vertices.get(key(i,j+1));
    if(b===undefined||c===undefined)return base;
    if(u+v<=1){
      const a=vertices.get(key(i,j));
      return a===undefined?base:Math.max(base,a+(b-a)*u+(c-a)*v);
    }
    const d=vertices.get(key(i+1,j+1));
    return d===undefined?base:Math.max(base,d+(c-d)*(1-u)+(b-d)*(1-v));
  };
}

export function cirqueMaterial(T, low, photos, schist){
  const material=new T.MeshStandardMaterial({roughness:.91,envMapIntensity:.72,
    map:schist?.map??photos?.map??null,normalMap:low?null:(schist?.relief??photos?.normalMap??null)});
  material.name='Alpine / bedrock, colluvium and residual firn';
  // The base terrain owns the Rock Face 03 textures. Reusing its linear
  // normal, roughness and AO channels avoids a second decode and GPU copy.
  const mineral=!!schist?.map;
  const grainMap=mineral&&photos?.map&&!low?photos.map:null;
  material.customProgramCacheKey=()=>`alpine-cirques:${low?'coarse':'fine'}:${+mineral}:${+!!grainMap}`;
  material.onBeforeCompile=shader=>{
    if(grainMap)shader.uniforms.cirqueGrain={value:grainMap};
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      attribute float alpineSkyAccess; attribute vec4 alpineSediment; attribute float alpineMantleDepth; attribute vec3 alpineBedwork;
      varying vec4 sediment; varying vec3 cirquePosition,cirqueNormal; varying float cirqueDepth,cirqueSkyAccess; varying vec3 bedwork;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        cirqueSkyAccess=alpineSkyAccess;sediment=alpineSediment;cirquePosition=position;cirqueNormal=normal;cirqueDepth=alpineMantleDepth;bedwork=alpineBedwork;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec4 sediment; varying vec3 cirquePosition,cirqueNormal; varying float cirqueDepth,cirqueSkyAccess; varying vec3 bedwork;
      ${grainMap?'uniform sampler2D cirqueGrain;':''}
      ${alpineBedProjection}
      ${alpineFootProjection}
      vec3 cirqueBump(vec4 sampleNR) {
        // Rock Face 03 packs normal XY, roughness and AO. Its blue
        // channel cannot be used as Z in a tangent-space normal.
        vec2 xy=sampleNR.rg*2.-1.;
        return vec3(xy,sqrt(max(.016,1.-dot(xy,xy))));
      }
      mat3 cirqueFrame(vec3 n, vec3 p, vec2 tex){
        vec3 pa=dFdx(p),pb=dFdy(p);
        vec2 u=dFdx(tex),v=dFdy(tex);
        vec3 t=cross(pb,n)*u.x+cross(n,pa)*v.x;
        vec3 b=cross(pb,n)*u.y+cross(n,pa)*v.y;
        float inv=inversesqrt(max(1e-9,max(dot(t,t),dot(b,b))));
        return mat3(t*inv,b*inv,n);
      }`)
    .replace('#include <map_fragment>',`
      vec3 wp=cirquePosition,n=normalize(cirqueNormal);
      vec3 weights=pow(abs(n),vec3(4.));weights/=max(.001,dot(weights,vec3(1.)));
      // Follow the dip of the escarpment instead of stretching a top view
      // down a wall. These are world metres, shared with the underlying bed.
      vec2 tx,ty,tz;
      vec3 folded=alpineBed(wp,tx,ty,tz);
      float coarse=folded.x,stratum=folded.y,strike=folded.z;
      float grain=alpineNoise(wp.xz*.43+wp.y*.34);
      float weathering=smoothstep(.21,.73,.6*strike+.4*coarse);
      float measured=.49;
      vec3 triplane=vec3(.17);
      float micro=1.;
      #ifdef USE_MAP
        triplane=texture2D(map,tx).rgb*weights.x+texture2D(map,ty).rgb*weights.y+texture2D(map,tz).rgb*weights.z;
        ${grainMap?`
        // Keep the two scales decorrelated through broken contacts. The
        // second projection is finer and rotated across the bedding plane.
        mat2 cleavage=mat2(.79,.613,-.613,.79)*1.94;
        vec3 plates=texture2D(map,cleavage*tx).rgb*weights.x+
          texture2D(map,cleavage*ty).rgb*weights.y+texture2D(map,cleavage*tz).rgb*weights.z;
        triplane=mix(triplane,plates,.73*weathering);`:''}
        measured=smoothstep(.048,${mineral?'.282':'.49'},dot(triplane,vec3(.21,.71,.08)));
        ${grainMap?`
        vec3 p=wp;
        vec3 fineRock=texture2D(cirqueGrain,vec2(p.z-.91*p.y,p.y+.91*p.z)*.181).rgb*weights.x+
          texture2D(cirqueGrain,vec2(p.x+p.z*.74,p.z-p.x*.74)*.23).rgb*weights.y+
          texture2D(cirqueGrain,vec2(p.x*.84+p.y,p.y*.84-p.x)*.185).rgb*weights.z;
        micro=clamp(dot(fineRock,vec3(.21,.71,.08))/.313,.34,1.86);`:''}
      #endif
      float slope=smoothstep(.053,.46,1.-abs(n.y));
      float snowLip=sediment.g*(1.-.71*smoothstep(.30,.63,1.-abs(n.y)));
      float snow=smoothstep(.19,.34,snowLip+(grain-.51)*.147+(measured-.51)*.163+(coarse-.5)*.179);
      float exposures=clamp(sediment.r+.27*(stratum-.5)+slope*.58,0.,1.);
      float rockBlend=clamp(.43*measured+.19*coarse+.22*stratum+.14*grain,0.,1.);
      float seam=alpineNoise(vec2(wp.x*.13+wp.z*.061,wp.y*.31+wp.x*.093));
      rockBlend=clamp(rockBlend+(seam-.51)*.24,0.,1.);
      vec3 rock=mix(vec3(.057,.073,.086),vec3(.288,.279,.239),smoothstep(.20,.82,rockBlend));
      // Oblique bed backs break at clefts and brighten only where the
      // measured face shows freshly exposed stone.
      float bedding=wp.y*.106+wp.x*.039-wp.z*.041+.72*seam;
      float thickness=alpineNoise(vec2(wp.x*.042-wp.z*.024,bedding));
      float beddingEnds=alpineNoise(vec2(wp.z*.073+wp.x*.039,wp.y*.048));
      float slab=smoothstep(.40,.77,thickness)*smoothstep(.28,.71,beddingEnds+.27*slope);
      vec3 mineralTint=mix(vec3(.074,.088,.103),vec3(.279,.252,.209),.70*measured+.30*coarse);
      rock=mix(rock,mineralTint,bedwork.x*(.20+.33*slab));
      vec3 gravel=mix(vec3(.096,.099,.079),vec3(.268,.242,.177),.46*measured+.30*coarse+.24*grain);
      vec3 grass=mix(vec3(.089,.119,.062),vec3(.259,.247,.134),.53*coarse+.47*grain);
      grass=mix(grass,vec3(.063,.096,.066),smoothstep(.28,.94,sediment.a)*.51);
      vec3 deposit=mix(grass,gravel,smoothstep(.19,.65,sediment.b+.29*slope));
      gravel=mix(gravel,mix(vec3(.145,.151,.153),vec3(.332,.289,.222),.56*coarse+.44*measured),bedwork.x*.66);
      deposit=mix(deposit,gravel,smoothstep(.35,.78,sediment.b+.19*bedwork.x)*bedwork.x*.56);
      deposit=mix(deposit,rock,smoothstep(.18,.70,exposures));
      if(bedwork.y>.001){
        float lens=alpineNoise(vec2(wp.x*.048+wp.z*.026,wp.y*.080+wp.x*.031));
        float slips=alpineNoise(vec2((wp.z+.49*wp.x)*.15,wp.y*.43+wp.x*.082-wp.z*.152));
        float cleavage=smoothstep(.18,.78,measured*.52+stratum*.30+slips*.31);
        float lamina=smoothstep(.29,.72,.73*lens+.39*slips);
        vec3 grey=mix(vec3(.024,.038,.044),vec3(.154,.161,.148),cleavage);
        vec3 ochre=mix(vec3(.074,.051,.032),vec3(.246,.183,.103),cleavage);
        vec3 calcschist=mix(grey,ochre,lamina);
        vec3 chips=mix(vec3(.056,.046,.038),vec3(.222,.173,.098),.23*grain+.46*measured+.31*slips);
        float apron=smoothstep(.32,.70,sediment.b+.30*grain-.21*slope);
        vec3 contact=mix(calcschist,chips,apron);
        float turf=smoothstep(.29,.72,sediment.a*.63+lens*.48-slips*.18)*(1.-slope)*apron;
        contact=mix(contact,mix(vec3(.051,.071,.033),vec3(.126,.147,.063),coarse),turf*.92);
        deposit=mix(deposit,contact,smoothstep(.035,.58,bedwork.y)*.94);
        snow*=mix(1.,.61+.39*smoothstep(.19,.65,sediment.g),bedwork.y);
      }
      float channelWater=0.;
      if(wp.z>0.&&bedwork.z>.001){
        // The glacial valley floor contains raised gravel bars. Damp silt
        // settles into the gaps without turning the whole bed into a lake.
        float barTexture=smoothstep(.24,.79,.43*measured+.31*grain+.26*coarse);
        float silt=alpineNoise(vec2(wp.x*.084-wp.z*.05,wp.z*.133+wp.x*.031));
        float bar=smoothstep(.36,.71,sediment.b+.22*silt-.25*slope);
        channelWater=smoothstep(.52,.88,sediment.a+.18*silt)*(1.-.90*slope);
        vec3 glacialGravel=mix(vec3(.106,.104,.089),vec3(.292,.253,.198),barTexture);
        vec3 dampSilt=mix(vec3(.043,.057,.058),vec3(.118,.151,.143),barTexture);
        vec3 bed=mix(glacialGravel,dampSilt,channelWater*.92);
        deposit=mix(deposit,bed,bar*smoothstep(.05,.62,bedwork.z)*.87);
      }
      // Exposed schist above the first ascent is on the same measured
      // slope as the deposits below it. Scarps, turf and wet seams can meet
      // inside one rock bed without relying on the color of the base DEM.
      bool ascentBed=wp.x>-385.&&wp.x<155.&&wp.z>315.&&wp.z<615.;
      bool foreland=wp.x>-310.&&wp.x<71.&&wp.z>117.&&wp.z<410.;
      float ascentWeight=ascentBed?smoothstep(.08,.60,bedwork.y):0.;
      float forelandWeight=foreland?smoothstep(.085,.56,bedwork.x)*(1.-ascentWeight):0.;
      float mineral=max(ascentWeight,forelandWeight);
      if(mineral>.003){
        float joint=alpineNoise(vec2((wp.x-.56*wp.z)*.138,(wp.y+.21*wp.z+.11*wp.x)*.236));
        float fabric=alpineNoise(vec2((wp.x+.46*wp.z)*.074,wp.y*.38-wp.z*.067));
        float chip=smoothstep(.24,.74,.53*measured+.26*joint+.21*fabric);
        vec3 schist=mix(vec3(.052,.061,.065),vec3(.235,.214,.168),chip);
        vec3 shale=mix(vec3(.087,.079,.061),vec3(.208,.183,.128),.57*coarse+.43*measured);
        float cliff=smoothstep(.31,.74,exposures+.28*slope+.19*joint);
        float ledgeTurf=smoothstep(.22,.60,1.-sediment.b+.26*sediment.a)*(1.-cliff);
        vec3 contact=mix(shale,schist,cliff);
        contact=mix(contact,grass,ledgeTurf*.82);
        deposit=mix(deposit,contact,mineral*(.29+.48*cliff+.13*forelandWeight));
      }
      if(wp.z< -635.&&wp.x> -130.&&bedwork.z>.001){
        // The return outcrop follows the dip of the photographed rock. Its
        // narrow cleavage bands stop at the ravines and fade into scree.
        float contact=smoothstep(.015,.48,bedwork.z);
        float dip=(wp.y+.16*wp.x+.22*wp.z)*.138;
        float cross=wp.x*.046-wp.z*.067;
        float layer=alpineNoise(vec2(dip+.21*stratum,cross+.19*coarse));
        float joint=alpineNoise(vec2(cross*1.81,wp.y*.216+wp.z*.134));
        float plate=smoothstep(.23,.77,.51*measured+.19*layer+.30*joint);
        vec3 slate=mix(vec3(.022,.035,.043),vec3(.145,.142,.128),plate);
        vec3 schist=mix(vec3(.049,.056,.054),vec3(.191,.170,.123),plate);
        vec3 stone=mix(slate,schist,smoothstep(.43,.72,.77*layer+.23*coarse));
        float scree=smoothstep(.36,.81,sediment.b+.16*grain-.33*slope);
        float turf=(1.-slope)*smoothstep(.33,.74,.62*sediment.a+.38*coarse)*scree;
        vec3 foot=mix(vec3(.054,.069,.060),vec3(.147,.137,.100),.54*measured+.46*grain);
        foot=mix(foot,grass,turf*.92);
        float streak=smoothstep(.16,.58,sediment.a+.35*joint)*smoothstep(.24,.72,scree);
        foot=mix(foot,vec3(.047,.082,.054),.39*streak);
        float shadowedJoint=(1.-smoothstep(.087,.26,abs(layer-.35)))*slope;
        stone*=1.-.26*shadowedJoint;
        deposit=mix(deposit,mix(stone,foot,scree),contact*.96);
      }
      if(wp.x< -63.&&wp.z> -635.&&wp.z< -58.&&bedwork.z>.001){
        // The last bends are the transition from exposed valley wall to
        // gravel terraces. The scanned rock retains separate dip and strike
        // where it faces the road.
        float contact=smoothstep(.014,.57,bedwork.z);
        float dip=(.11*wp.y+.026*wp.x-.031*wp.z);
        float bed=alpineNoise(vec2(dip+.14*stratum, .082*wp.z+.045*wp.x));
        float joint=alpineNoise(vec2(.072*wp.x-.084*wp.z,.181*wp.y+.11*wp.z));
        float flakes=smoothstep(.20,.75,.49*measured+.27*bed+.24*joint);
        vec3 rockSlab=mix(vec3(.026,.037,.052),vec3(.156,.156,.138),flakes);
        vec3 sand=mix(vec3(.066,.059,.052),vec3(.219,.185,.130),.64*flakes+.36*grain);
        float rockWeight=smoothstep(.27,.76,sediment.r+.33*slope-.16*sediment.b);
        float wet=smoothstep(.44,.84,sediment.a+.13*joint);
        vec3 silt=mix(sand,vec3(.080,.122,.093),wet*.77);
        float tuft=smoothstep(.21,.69,1.-sediment.b+.17*coarse)*(1.-slope);
        vec3 terrace=mix(silt,grass,tuft*.83);
        deposit=mix(deposit,mix(terrace,rockSlab,rockWeight),contact*.93);
      }
      // Keep real reflectance and a strong tonal hierarchy. Dark fissile
      // surfaces, dry sediment and moss compete within each exposed bank.
      float cliff=smoothstep(.21,.76,.84*exposures+.47*slope+.21*slab-.21*sediment.b);
      float wet=smoothstep(.32,.74,.79*sediment.a+.26*coarse)*(1.-cliff);
      float soilCover=smoothstep(.26,.68,.75*(1.-sediment.b)+.29*coarse+.23*wet-.17*measured);
      float turfCover=(1.-cliff)*(1.-slope)*soilCover*(1.-.87*smoothstep(109.,158.,wp.y));
      vec3 sod=mix(vec3(.132,.124,.050),vec3(.041,.087,.035),clamp(.64*wet+.42*seam,0.,1.));
      deposit=mix(deposit,sod,turfCover*.85);
      float plane=smoothstep(.28,.77,.51*seam+.26*thickness+.41*beddingEnds-.18*sediment.a);
      vec3 mineralTone=mix(vec3(.119,.143,.158),vec3(.243,.219,.184),plane);
      deposit=mix(deposit,mineralTone,cliff*.40);
      // Schist strata and lighter fractured limestone have a shared dip.
      // Weathering stains discontinuous lenses, drainage washes out fines,
      // and a stony fan replaces the parent rock at the angle of repose.
      float fault=alpineNoise(wp.xz*.036+wp.y*.006);
      float dip=wp.y+.19*wp.x-.13*wp.z+1.42*strike+.26*stratum+
        4.6*fault+.89*alpineNoise(wp.xz*.095)+.42*seam;
      float lateral=wp.x*.62+wp.z*.78+7.*beddingEnds;
      float vein=alpineNoise(vec2(lateral*.117,dip*.39)+.41*seam);
      float ripple=alpineNoise(vec2(lateral*.243-dip*.11,dip*1.21)+.71*measured);
      float weathered=smoothstep(.36,.67,.49*thickness+.32*coarse+.19*strike);
      float fracture=smoothstep(.23,.74,.52*measured+.18*vein+.17*ripple+.13*grain);
      float cleft=smoothstep(.48,.88,1.04-abs(.49-ripple)*3.9)*smoothstep(.39,.74,vein);
      vec3 carbon=mix(vec3(.079,.097,.114),vec3(.334,.342,.334),fracture);
      vec3 oxidised=mix(vec3(.114,.079,.053),vec3(.362,.272,.168),fracture);
      vec3 bedrock=mix(carbon,oxidised,weathered*.76);
      bedrock*=mix(.79,1.19,vein)*(1.-.31*cleft);
      float talus=smoothstep(.28,.66,.84*sediment.b+.52*grain-.29*measured);
      float unstable=smoothstep(.07,.27,1.-n.y+.068*(ripple-.4));
      float intact=smoothstep(.22,.71,.34*cliff+.56*unstable+.29*vein-.22*talus);
      float turf=smoothstep(.19,.52,.62*sediment.a+.28*coarse+.30*strike-.47*sediment.b);
      turf*=1.-smoothstep(.09,.37,1.-n.y);
      intact*=1.-turf*.82;
      vec3 alpineSod=mix(vec3(.196,.128,.043),vec3(.052,.105,.043),.71*turf+.29*seam);
      vec3 apron=mix(vec3(.144,.108,.077),vec3(.376,.337,.270),fracture*.76+.24*coarse);
      vec3 broken=mix(apron,alpineSod,clamp(turf+.12*(1.-talus),0.,1.));
      deposit=mix(deposit,mix(broken,bedrock,intact),.79*smoothstep(.12,1.5,cirqueDepth));
      snow*=1.-smoothstep(.44,.87,unstable)*smoothstep(.36,.74,.64*measured+.36*vein)*.91;
      float reliefValue=dot(triplane,vec3(.2126,.7152,.0722))/${mineral?'.164':'.313'};
      vec3 chroma=clamp(triplane/max(.036,dot(triplane,vec3(.2126,.7152,.0722))),.61,1.48);
      float bedValue=clamp(.14+.89*reliefValue,.36,1.91);
      deposit*=mix(1.,bedValue,.42+.52*cliff)*(.58+.42*micro)*mix(vec3(1.),chroma,.12+.19*plane);
      deposit*=mix(.90,1.10,smoothstep(.19,.76,coarse+.20*strike-.24*wet));
      vec3 firn=mix(vec3(.354,.414,.466),vec3(.811,.829,.816),.59*coarse+.16*grain+.25*measured);
      firn=mix(firn,vec3(.35,.403,.42),smoothstep(.52,.89,sediment.a)*.29);
      firn*=.83+.17*micro;
      float seamDark=smoothstep(.56,1.04,1.-cirqueSkyAccess+.19*grain+.22*cleft);
      deposit*=1.-.38*seamDark;
      vec3 earth=mix(deposit,firn,snow);
      // At the back of a snowbank the buried triangles are steep, but
      // the snow itself rests on the gentler surveyed floor underneath.
      float meltLip=smoothstep(128.,146.,wp.y)*(1.-smoothstep(.14,1.42,cirqueDepth+.52*(grain-.5)));
      float boundary=max(meltLip,(1.-smoothstep(.02,1.28,cirqueDepth))*(1.-smoothstep(.10,.26,1.-n.y)));
      vec3 seamEarth=alpineFoot(wp,(1.-n.y)*(1.-meltLip),folded,measured);
      diffuseColor.rgb*=mix(earth,seamEarth,boundary*.89);
      #ifdef USE_NORMALMAP
        vec4 ax=texture2D(normalMap,tx);
        vec4 ay=texture2D(normalMap,ty);
        vec4 az=texture2D(normalMap,tz);
      #endif`)
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=mix(.94,.74,wet+channelWater*.36);
      ${mineral&&!low?`
      float roughStone=dot(vec3(ax.b,ay.b,az.b),weights);
      roughnessFactor=mix(roughnessFactor,roughStone,cliff*(1.-snow));`:''}
      roughnessFactor=mix(roughnessFactor,.83,snow);`)
    .replace('#include <normal_fragment_maps>',`
      #ifdef USE_NORMALMAP
        vec3 rocky=cirqueFrame(normal,-vViewPosition,tx)*cirqueBump(ax)*weights.x+
                   cirqueFrame(normal,-vViewPosition,ty)*cirqueBump(ay)*weights.y+
                   cirqueFrame(normal,-vViewPosition,tz)*cirqueBump(az)*weights.z;
        // GGX sees the same local frame as the color and occlusion channels.
        float sharpness=(.46+.53*cliff)*(1.-.21*weathering)*(1.-.81*snow)*(1.-smoothstep(156.,480.,length(vViewPosition)));
        normal=normalize(mix(normal,normalize(rocky),sharpness));
      #endif`)
    .replace('#include <aomap_fragment>',`#include <aomap_fragment>
      float valleyOcclusion=mix(1.,cirqueSkyAccess,.68*smoothstep(.02,.46,cirqueDepth));
      ${mineral&&!low?`
      float recess=dot(vec3(ax.a,ay.a,az.a),weights);
      valleyOcclusion*=mix(1.,recess,cliff*(1.-snow));`:''}
      reflectedLight.indirectDiffuse*=valleyOcclusion;
      reflectedLight.indirectSpecular*=valleyOcclusion;`);
  };
  return material;
}

// The legacy pine belt and the terrain draw pass start independently.
// Share the decode for this particular ground instance, including fallback.
const fields=new WeakMap();
export function alpineCirqueField(T,track,ground,low){
  if(!ground||track.circuitId!=='alpine'||!canLoadCoastal())return null;
  if(!fields.has(ground))fields.set(ground,readField(T,track,ground,low));
  return fields.get(ground);
}

async function readField(T,track,ground,low){
  const name=track.layout==='grand'?(low?'cirques-low.geo.gz':'cirques-high.geo.gz'):
    (low?'classic-low.geo.gz':'classic-high.geo.gz');
  const source=fetch(new URL(name,import.meta.url),{signal:AbortSignal.timeout(14000)}).then(response=>{
    if(!response.ok||!response.body)throw new Error(`Alpine cirques ${response.status}`);
    return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  });
  const geometries=decodeAlpineCirques(T,await source,ground);
  return {geometries,surface:alpineCirqueSurface(geometries,ground,low?8:4)};
}

export async function installAlpineCirques(T,parent,{track,ground,low,rockPhotos,schist}){
  const [field,photos]=await Promise.all([alpineCirqueField(T,track,ground,low),Promise.resolve(rockPhotos).catch(()=>null)]);
  if(!field)return null;
  const group=new T.Group();group.name='Alpine / linked valley, moraine and firn terrain';
  const material=cirqueMaterial(T,low,photos,schist);
  const tiles=field.geometries.map(geometry=>{
    const mesh=new T.Mesh(geometry,material);
    mesh.name='Alpine cirques / surveyed tile';mesh.receiveShadow=true;
    mesh.visible=false;group.add(mesh);return mesh;
  });
  group.userData.cirqueQuality=low?'8m':'4m';
  parent.add(group);
  let x=Infinity,z=Infinity;
  return {group,surface:field.surface,update(camera){
    const p=camera.position;
    if(Math.hypot(p.x-x,p.z-z)<9)return;
    x=p.x;z=p.z;
    for(const tile of tiles){
      const {center,radius}=tile.geometry.boundingSphere;
      const range=tile.geometry.userData.distantValley?(low?680:1010):center.y>105?(low?285:560):(low?195:340);
      tile.visible=Math.hypot(center.x-x,center.z-z)<radius+range;
    }
  }};
}
