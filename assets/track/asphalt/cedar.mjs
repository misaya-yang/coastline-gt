import {alderBridge} from '../grand-crossings.mjs';

// Keep the road prism wide enough for the loaded log trucks to pass.
// Set out the paint and wheel paths independently of the clear, graded
// run-out alongside it. Dimensions in metres.
export const cedarLane=3.54;
export const cedarTraffic=[.97,2.57];

// The soil apron is still consolidated over the asphalt base. A buried
// edge between different lifts, abraded tar and lashings of organic
// fines break up the join. The bridge has a uniform sealed deck instead.
export const cedarBed=/* glsl */`
 float alderStation=regionalLocal.y;
 float shoulderMetres=abs(regionalLocal.x)-${cedarLane};
 float trussBed=regionalLength>4200.?1.-smoothstep(${alderBridge.halfSpan}.,${alderBridge.halfSpan+7}.,abs(alderStation-${alderBridge.centre}.)):0.;
 float growth=asphaltNoise(regionalWorld*.074+vec2(49.3,33.7));
 float breach=asphaltNoise(regionalWorld*.977+9.54);
 float granularEdge=(regionalClose.b-.5)*regionalScanNear;
 float desiccation=asphaltNoise(regionalWorld*vec2(.71,.39)+regionalWeathering);
 float finger=shoulderMetres+.83*(edgeNoise-.5)+.41*(breach-.5)+.42*granularEdge;
 float harvest=smoothstep(.32,.76,asphaltNoise(regionalWorld*.031+vec2(28.1,3.12)));
 float seat=shoulderMetres-.232-.44*(regionalWeathering-.5)-.12*(regionalPatch-.5);
 float seamBreak=asphaltLine(seat,.013+.015*breach,regionalPixel.x)*regionalNear;
 float berm=smoothstep(-.015,.52,seat+.22*(breach-.5));
 float gravelWash=smoothstep(.02,.62,finger+.57*(growth-.53)+.16*(breach-.5))*(1.-trussBed);
 float humus=smoothstep(1.01,1.51,finger+1.74*(growth-.5)+.74*(liftedStone-.5)+.55*(breach-.5))*(1.-trussBed);
 float wheelGroove=smoothstep(.44,.91,regionalWeathering*.51+.49*regionalPatch);
 float gritValue=clamp(.84+2.32*granularEdge+.29*breach+1.4*(regionalBinderLuma-.074),.38,1.72);
 vec3 gravelBed=mix(vec3(.096,.089,.078),vec3(.195,.165,.136),wheelGroove);
 vec3 needleLayer=mix(vec3(.051,.037,.019),vec3(.134,.104,.063),breach);
 needleLayer=mix(needleLayer,vec3(.058,.060,.026),smoothstep(.34,.84,growth+.48*(breach-.5)));
 vec3 cedarBase=diffuseColor.rgb*vec3(.90,1.032,1.17)*(1.-.43*seamBreak);
 cedarBase*=1.+.20*berm+.084*regionalRepair.w-.063*actualRubber;
 float wetsoil=clamp(.47+.28*humus+.53*(desiccation-.5)-.50*harvest,.04,1.);
 vec3 gravelAndLitter=mix(gravelBed,needleLayer,humus*(.76+.23*growth))*gritValue;
 gravelAndLitter*=1.-.49*wetsoil;
 gravelAndLitter=mix(gravelAndLitter,cedarBase,.21+.19*desiccation);
 diffuseColor.rgb=mix(cedarBase,gravelAndLitter,gravelWash*.93);
`;
