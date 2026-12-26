import {ASPHALT_DETAIL_GLSL,withAsphaltCoordinates} from './detail.mjs';
import {BAYIN_JOIN_GLSL,gravelBoundary} from './regional-course.mjs';
import {roadEdgeGLSL} from './road-edge.mjs';

// On loose aggregate regular traffic sweeps fine material out of the wheel
// paths and leaves the central ridge and shoulders untrodden. Coordinates are
// the same as the driven cross section, with metres along the actual bends.
export function installUnsealedFinish(T,material,track,compact){
 const tile=2.1;
 const metres=new T.Vector2(tile,track.length/Math.round(track.length/tile));
 const ends=new T.Vector2(...(gravelBoundary(track)??[-1,-1]));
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
   float trackWander=(asphaltNoise(vec2(chainage.y*.039,inLane*1.45))-.5)*.86;
   vec2 paths=vec2(1.74+trackWander,4.04+trackWander*.65);
   float wheelDistance=min(abs(lateral-paths.x),abs(lateral-paths.y));
   float disturbed=asphaltNoise(loosePoint.xy*vec2(1.50,.92)+vec2(13.44,-1.46));
   float coarseWash=asphaltNoise(loosePoint.xy*vec2(.16,.065)+vec2(-1.1,4.4));
   float wheelPath=(1.-smoothstep(.11,.53+.33*looseFootprint.x,wheelDistance+.16*(disturbed-.5)))*
     (.57+.43*traffic)*(1.-smoothstep(.21,1.17,looseFootprint.x));
   float washboard=asphaltNoise(chainage*vec2(.91,2.24));
   float fines=smoothstep(.20,.73,.60*coarseWash+.30*disturbed+.10*washboard);
   float centreWindrow=(1.-smoothstep(.15,.7,abs(lateral-2.90+trackWander*.85)))*(.42+.58*traffic);
   float windrow=max(centreWindrow,smoothstep(looseHalfWidth-1.5,looseHalfWidth,lateral+.48*(disturbed-.5)));
   vec3 swept=vec3(.66,.68,.69);
   float gravelScatter=asphaltNoise(loosePoint.xy*vec2(.81,1.21)+5.1);
   vec3 dust=mix(vec3(.84,.845,.819),vec3(1.12,1.082,.987),fines);
   float chaff=smoothstep(.39,.83,.68*gravelScatter+.32*disturbed)
     *(1.-smoothstep(.066,.35,looseFootprint.x));
   float gravelBank=windrow*fines*(.54+.46*chaff);
   float fromSeal=min(abs(chainage.y-looseEnds.x),abs(chainage.y-looseEnds.y));
   float boundBinder=(1.-smoothstep(.25,4.9,fromSeal+.43*(disturbed-.5)))*(.21+.76*wheelPath);
   diffuseColor.rgb*=mix(dust,swept,wheelPath*${compact?'.86':'.91'})*
    (1.+.15*gravelBank)*mix(vec3(1.),vec3(.52,.54,.56),boundBinder*.91);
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
    float seep=.095*fines+.08*coarseWash+.30*pocket+.065*washboard+.31*drainage+.15*hollow;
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
