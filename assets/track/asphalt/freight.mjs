// Meridian. The lane, wheel paths and drainage run are measured outwards
// from the surveyed centre line. Both layouts retain their 6.2 m half deck.
export const freightLane=4.03;
export const freightWheelPaths=[1.13,2.91];

// The two transhipment approaches carry a load-spreading concrete pavement.
// Beyond the freight gates this survives as a narrow service strip only.
// Adjacent pours have independent batch ages, sealed expansion joints and
// transverse broom texture. Work in the same filtered basis as the scan.
export const freightBed=/* glsl */`
 #define FREIGHT_PAVEMENT
 float chainage=regionalLocal.y;
 float band=abs(regionalLocal.x);
 float quayShoulder=band-${freightLane};
 float bonded=quayShoulder-.237+.046*(regionalPatch-.5)+.068*(edgeNoise-.5);
 float sideBed=smoothstep(-.028,.028+regionalPixel.x,bonded);
 float freightKey=asphaltLine(bonded,.030+.016*liftedStone,regionalPixel.x);
 float slabStation=chainage+.013*regionalPatch+.022*regionalLocal.x;
 float dockApron=1.-smoothstep(174.,175.5,chainage);
 if(regionalLength>3200.){
  dockApron+=smoothstep(1192.,1193.,slabStation)*(1.-smoothstep(1606.,1607.,slabStation));
  dockApron+=smoothstep(3952.,3953.,slabStation)*(1.-smoothstep(4311.,4312.,slabStation));
 }else dockApron+=smoothstep(1592.,1593.,slabStation)*(1.-smoothstep(1787.,1788.,slabStation));
 dockApron=max(dockApron,smoothstep(regionalLength-34.,regionalLength-32.,chainage));
 float pour=floor(slabStation/5.35);
 float batch=asphaltHash(vec2(pour,travelSide*19.+sideBed));
 float seal=asphaltLine(5.35*fract(slabStation/5.35+.5)-2.675,.031,regionalPixel.y);
 float isolator=asphaltLine(5.35*fract(slabStation/5.35+.5)-2.675,
    .094+.054*edgeNoise,regionalPixel.y)*step(.748,batch);
 float trench=asphaltLine(band-5.86,.107,regionalPixel.x);
 float gully=trench*(.39+.61*asphaltLine(fract(slabStation*.66+.5)-.5,.107,regionalPixel.y));
 float setConcrete=max(dockApron,sideBed);
 float chippings=clamp((regionalClose.b-.5)*regionalScanNear*1.9,-.43,.49);
 float portWear=clamp(3.*(regionalBinderLuma-.066),-.16,.18);
 #ifdef REGIONAL_GRAIN_SAMPLE
  portWear+=clamp(colourRift*.63,-.14,.16);
 #endif
 float exposed=clamp(.16+.47*regionalWeathering+.32*batch+.23*chippings+portWear,0.,1.);
 vec3 washed=mix(vec3(.113,.105,.086),vec3(.186,.181,.163),exposed);
 washed*=.78+.24*batch+.18*regionalPatch+.92*chippings+portWear;
 washed*=1.-.19*actualRubber-.26*regionalRepair.x-.39*regionalCrack;
 washed*=1.-.21*smoothstep(5.21,6.14,band)-.32*isolator-.48*gully;
 float binderSeam=max(freightKey,max(setConcrete*seal,dockApron*centralSeam));
 vec3 dockLane=diffuseColor.rgb*vec3(1.16,1.12,1.05)+vec3(.009,.0085,.007);
 diffuseColor.rgb=mix(dockLane,washed,.83*setConcrete)*(1.-.53*binderSeam);
`;

export const freightFinish=/* glsl */`
 // Never turn polished dry paths into coherent mirrors at sunset.
 // The independently surveyed rain film is applied later.
 float cementGloss=.87-.082*actualRubber+.049*exposed+.033*chippings;
 roughnessFactor=mix(clamp(.25+.66*roughnessFactor,.68,1.),cementGloss,setConcrete);
 roughnessFactor=clamp(roughnessFactor-.127*binderSeam,.44,1.);
`;
