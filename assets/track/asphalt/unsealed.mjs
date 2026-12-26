import {ASPHALT_DETAIL_GLSL,withAsphaltCoordinates} from './detail.mjs';
import {BAYIN_JOIN_GLSL,gravelBoundary,gorgeBars} from './regional-course.mjs';
import {roadEdgeGLSL} from './road-edge.mjs';

// On loose aggregate regular traffic sweeps fine material out of the wheel
// paths and leaves the central ridge and shoulders untrodden. Coordinates are
// the same as the driven cross section, with metres along the actual bends.
export function installUnsealedFinish(T,material,track,compact){
 const tile=2.1;
 const metres=new T.Vector2(tile,track.length/Math.round(track.length/tile));
 const bands=gorgeBars(track);
 const range=bands?bands.slice(compact?0:2,compact?2:4):gravelBoundary(track);
 const ends=new T.Vector2(...(range??[-1,-1]));
 const compile=material.onBeforeCompile,key=material.customProgramCacheKey;
 material.onBeforeCompile=function(shader,renderer){
  compile.call(this,shader,renderer);
  Object.assign(shader.uniforms,{looseMetres:{value:metres},looseHalfWidth:{value:track.width},looseEnds:{value:ends}});
  withAsphaltCoordinates(shader,'loosePoint','looseMetres');
  shader.fragmentShader=shader.fragmentShader
   // The construction shader owns roughness and the scanned normal. Add the
   // wheel treatment after those stages, including in the packed gravel.
   .replace('#include <metalnessmap_fragment>',`
   vec2 chainage=loosePoint.zw;
   vec2 looseFootprint=fwidth(chainage);
   float inLane=sign(chainage.x),lateral=abs(chainage.x);
   float traffic=asphaltNoise(vec2(chainage.y*.058,inLane*2.65));
   float trackWander=(asphaltNoise(vec2(chainage.y*.039,inLane*1.45))-.5)*1.04;
   float approach=asphaltNoise(vec2(chainage.y*.017,inLane*.64));
   trackWander+=.93*(approach-.5)+.145*(traffic-.5);
   // Cars share the narrower tread of the paved approaches. The
   // passing path on loose stone wanders independently of the main rut.
   float outerDrift=asphaltNoise(vec2(chainage.y*.061,9.2+inLane))-.5;
   vec2 paths=vec2(1.29+trackWander,3.18+trackWander*.80+.47*outerDrift);
   float wheelDistance=min(abs(lateral-paths.x),abs(lateral-paths.y));
   float disturbed=asphaltNoise(loosePoint.xy*vec2(1.50,.92)+vec2(13.44,-1.46));
   float coarseWash=asphaltNoise(loosePoint.xy*vec2(.16,.065)+vec2(-1.1,4.4));
   float edgeBreak=asphaltNoise(chainage*vec2(3.71,.43)+vec2(17.37,4.32));
   float rut=wheelDistance+.28*(disturbed-.5)+.133*(edgeBreak-.5);
   float wheelPath=(1.-smoothstep(.064,.33+.23*traffic+.39*looseFootprint.x,rut))*
     (.31+.69*traffic)*(1.-smoothstep(.21,1.17,looseFootprint.x));
   // Loose bars are cut up by crossing traffic. Tread widths and the
   // amount of swept stone vary independently in the two directions.
   float runs=asphaltNoise(chainage*vec2(1.29,.18)+vec2(4.4,3.7));
   float crossFall=asphaltNoise(chainage*vec2(.42,.16)+vec2(6.4,.3*chainage.x));
   wheelPath*=smoothstep(.12,.60,.41*runs+.33*crossFall+.26*disturbed);
   float erased=smoothstep(.47,.79,.53*runs+.29*edgeBreak+.18*coarseWash);
   wheelPath*=1.-.58*erased;
   float washboard=asphaltNoise(chainage*vec2(.91,2.24));
   float fines=smoothstep(.20,.73,.60*coarseWash+.30*disturbed+.10*washboard);
   float centreWindrow=(1.-smoothstep(.15,.7,abs(lateral-2.24-trackWander*.85)))*(.42+.58*traffic);
   float windrow=max(centreWindrow,smoothstep(looseHalfWidth-1.5,looseHalfWidth,lateral+.48*(disturbed-.5)));
   vec3 swept=vec3(.60,.63,.67);
   float gravelScatter=asphaltNoise(loosePoint.xy*vec2(.81,1.21)+5.1);
   vec3 dust=mix(vec3(.70,.737,.775),vec3(1.03,.988,.883),fines);
   float chaff=smoothstep(.39,.83,.68*gravelScatter+.32*disturbed)
     *(1.-smoothstep(.066,.35,looseFootprint.x));
   float gravelBank=windrow*fines*(.54+.46*chaff);
   float fromSeal=min(abs(chainage.y-looseEnds.x),abs(chainage.y-looseEnds.y));
   float boundBinder=(1.-smoothstep(.25,4.9,fromSeal+.43*(disturbed-.5)))*(.21+.76*wheelPath);
   diffuseColor.rgb*=mix(dust,swept,wheelPath*${compact?'.86':'.91'})*
    (1.+.15*gravelBank)*mix(vec3(1.),vec3(.52,.54,.56),boundBinder*.91);
   float shoulderStone=smoothstep(3.56,5.87,lateral+.66*(coarseWash-.5)+.43*(disturbed-.5));
   float oxidised=smoothstep(.21,.79,.53*washboard+.24*disturbed+.23*gravelScatter);
   vec3 shale=mix(vec3(.44,.51,.62),vec3(1.41,1.42,1.33),oxidised);
   float strata=smoothstep(.24,.86,.39*crossFall+.43*coarseWash+.18*gravelScatter);
   vec3 sorted=mix(vec3(.63,.69,.72),vec3(1.027,1.03,.99),strata);
   diffuseColor.rgb*=mix(sorted,shale,.77*shoulderStone);
   float scatter=.41*(runs-.5)+.22*(disturbed-.5)+.18*(edgeBreak-.5);
   diffuseColor.rgb*=1.+scatter*(.52+.42*windrow)*(1.-smoothstep(.20,2.1,looseFootprint.y));
   roughnessFactor=clamp(roughnessFactor+.12*gravelBank-.14*wheelPath+.029*fines-.082*boundBinder,.64,1.);
   vec4 bayinBed=bayinSealJoin(chainage,loosePoint.xy,looseEnds);
   float wetSediment=1.-smoothstep(.76,.89,roughness);
   diffuseColor.rgb=mix(diffuseColor.rgb,bayinBed.rgb*(1.-.17*wetSediment),bayinBed.a);
   diffuseColor.rgb=gradedRoadEdge(diffuseColor.rgb,loosePoint.xy,lateral-looseHalfWidth,1.,dFdx(loosePoint.xy),dFdy(loosePoint.xy));
   roughnessFactor=mix(roughnessFactor,.88-.087*wetSediment,bayinBed.a);
   #include <metalnessmap_fragment>
   // Silt seals the compacted ruts first. The porous windrow sheds water
   // instead of reflecting the same strip of sky from edge to edge.
   float rutWater=0.;
   if(wetSediment>0.){
    float pocket=asphaltNoise(chainage*vec2(.65,.194)+vec2(13.6,6.3));
    float drainage=asphaltNoise(loosePoint.xy*vec2(.11,.145)+vec2(-5.3,19.1));
    // Small hollows can cross a track. A raised bar still drains even
    // in a wheel path. Use world-space fan contours for the pool edges.
    float hollow=asphaltNoise(loosePoint.xy*.738+vec2(8.2,-3.6));
    float seep=.095*fines+.08*coarseWash+.21*pocket+.065*washboard+.30*drainage+.15*hollow+.14*crossFall;
    float voids=.12*windrow+.11*chaff+.12*roughnessFactor;
    float level=seep-voids+${compact?'.204':'.174'}*wheelPath+.14*(disturbed-.5);
    float capillary=wetSediment*smoothstep(.11,.58,level);
    float resolution=1.-smoothstep(.45,3.2,looseFootprint.y);
    rutWater=wetSediment*smoothstep(.497,.705,level)*(.22+.78*resolution)*(1.-bayinBed.a);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.48,.43,.39),capillary*.93);
    roughnessFactor=mix(roughnessFactor,.61+.14*disturbed,capillary);
    roughnessFactor=mix(roughnessFactor,.337+.14*chaff,rutWater);
   }
   `).replace('#include <clearcoat_normal_fragment_begin>',`#include <clearcoat_normal_fragment_begin>
   float packedStone=${compact?'.44':'.31'}*wheelPath+.16*boundBinder;
   // Use chainage gradients to perturb the two banks of a shallow rut
   // in the local tangent frame. The crown and driving mesh stay intact.
   float lip=1.-smoothstep(.018,.12+.26*looseFootprint.x,abs(rut-.37));
   float height=(.009*lip-.026*wheelPath+.005*gravelBank+.003*washboard)
     *(1.-smoothstep(.09,.59,looseFootprint.y))*(1.-bayinBed.a);
   vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
   vec3 px=cross(dy,nonPerturbedNormal),py=cross(nonPerturbedNormal,dx);
   float det=dot(dx,px);
   vec3 slope=(px*dFdx(height)+py*dFdy(height))*sign(det)/max(abs(det),1.e-6);
   normal=normalize(normal-.89*slope);
   float packing=mix(packedStone,.56,bayinBed.a);
   normal=normalize(mix(normal,nonPerturbedNormal,mix(packing,.87,rutWater)));
   `);
  // Install the common edge response after the survey and packing code.
  // It reads edgeRelief immediately before the metalness chunk.
  const edge=roadEdgeGLSL(shader,track);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
   varying vec4 loosePoint;
   uniform float looseHalfWidth;
   uniform vec2 looseEnds;
   ${ASPHALT_DETAIL_GLSL}
   ${edge}
   ${BAYIN_JOIN_GLSL}`);
 };
 material.customProgramCacheKey=function(){return key.call(this)+'|swept-aggregate-6/'+Number(compact);};
 material.needsUpdate=true;
}
