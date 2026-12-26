// The regular Red Mesa course has a wide, continuously paved turnout.
// The separate Fruita sample has its own survey and its own resurfacer.
export const rimRock={edge:3.86,wheelPaths:[1.13,2.72]};

// The outside mat predates the last seal. Transverse cuts soak up water
// differently from the broken seam and soft, iron-rich wind deposits.
// All distances use the drivable surface's chainage and lateral metres.
export const rimSurface=`
   float rimX=abs(regionalLocal.x)-${rimRock.edge};
   float windRoll=asphaltNoise(vec2(regionalLocal.y*.017,11.*travelSide));
   float basinWash=asphaltNoise(vec2(regionalLocal.y*.091,regionalLocal.x*.46));
   float torn=rimX-.25+.089*(edgeNoise-.5)+.07*(basinWash-.5);
   float outerMat=smoothstep(-.017-regionalPixel.x,.031+regionalPixel.x,torn);
   float squeeze=asphaltLine(torn,.028+.039*regionalPatch,regionalPixel.x+.062*regionalPixel.y);
   float section=floor((regionalLocal.y+8.)/14.);
   float heave=asphaltHash(vec2(section,travelSide*6.3));
   float gap=regionalLocal.y+8.-(section*14.+3.1+6.2*heave)
      +.62*(regionalPatch-.5)+.65*(basinWash-.5)+rimX*(.61-heave);
   float fracture=asphaltLine(gap,.014+.037*heave,regionalPixel.y+.21*regionalPixel.x)*
     smoothstep(-.06,.54,rimX)*smoothstep(.11,.65,heave);
   float slough=smoothstep(.42,1.83,rimX+(basinWash-.48)*1.45);
   float fines=smoothstep(-.36,2.37,rimX+1.71*(windRoll-.49)+.76*(regionalPatch-.5));
   float rimPatina=clamp(.34*basinWash+.39*regionalWeathering+.27*windRoll,.03,.96);
   float broken=clamp(.5+2.16*(regionalClose.b-.5)*regionalScanNear,0.,1.);
   float grit=clamp(fines*(.13+.56*rimPatina+.43*broken)+.13*slough,0.,1.);
   vec3 desertBase=mix(vec3(1.015,1.067,1.12),vec3(1.20,1.19,1.16),rimPatina);
   vec3 oldCourse=mix(vec3(.78,.76,.74),vec3(1.43,1.28,1.11),basinWash);
   diffuseColor.rgb*=mix(desertBase,oldCourse,outerMat);
   diffuseColor.rgb+=vec3(.023,.026,.030)*(.55+.81*broken)*(1.-.80*outerMat);
   vec3 windblown=vec3(.227,.127,.078)*(.76+.36*regionalPatch+.28*(broken-.5));
   diffuseColor.rgb=mix(diffuseColor.rgb,windblown,.71*grit);
   diffuseColor.rgb*=1.-regionalNear*(.43*fracture+.46*squeeze)*(1.-.66*fines);
`;
