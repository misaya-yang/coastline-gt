const clamp01 = x => Math.max(0, Math.min(1, x));
const smooth = (a,b,x) => {
  const f=clamp01((x-a)/(b-a));
  return f*f*(3-2*f);
};

export const EAST_CANAL = Object.freeze({
  x0:694, x1:1110, centre:x=>158+.065*(x-842),
  halfWidth:26.5, level:-.55, bottom:-3.4
});
export const EAST_TANKS=Object.freeze([
  [757,-213,14.2,16.5,0x9f9e93],
  [715,-234,19.1,19.9,0xb0aea2],
  [676,-211,14.7,15.1,0x8f9b9a],
  [716,-296,16.1,14.7,0xa99983],
  [757,-333,14.7,20.1,0xa0a094],
  [711,-362,22.0,17.7,0xa9a59a],
  [664,-335,18.5,19.9,0x84918c],
  [861,-325,23.5,20.8,0xa5a79d],
  [894,-381,18.4,18.1,0xa39988]
]);

export const SOUTH_PONDS = Object.freeze([
  Object.freeze({x:233,z:-802,rx:115,rz:43,level:.24}),
  Object.freeze({x:118,z:-932,rx:55,rz:14,level:.16}),
  Object.freeze({x:-126,z:-747,rx:54,rz:40,level:.19})
]);

function wetlandDistance(x,z,pond){
  const dz=z-pond.z;
  const a=(x-pond.x+.29*dz)/pond.rx,b=dz/pond.rz;
  return Math.hypot(a,b)+.047*Math.sin(a*9+b*4)+.034*Math.cos(a*12-b*6);
}

export function estuaryHeight(x,z,distance,height){
  const {x0,x1,centre,halfWidth,bottom}=EAST_CANAL;
  const basin=Math.abs(z-centre(x)),waterCut=(1-smooth(halfWidth-4,halfWidth+10,basin))
    *smooth(x0-8,x0+14,x)*(1-smooth(x1-7,x1+18,x));
  height+=(bottom-height)*waterCut;
  if(z< -634 && distance>14){
    for(const pond of SOUTH_PONDS){
      const t=wetlandDistance(x,z,pond);
      const cut=(1-smooth(.78,1.26,t))*smooth(14,25,distance);
      height+=(pond.level-1.32-height)*cut;
    }
  }
  return outerHarbourHeight(x,z,distance,height);
}

export function estuaryMeadow(x,z,distance){
  if(z> -615 || distance<9 || z< -1013)return 0;
  const lowland=smooth(-269,-204,x)*(1-smooth(533,674,x))*(1-smooth(-686,-613,z));
  const drainage=.6+.4*Math.sin(x*.0202+z*.023)*Math.cos(z*.022-x*.017);
  return lowland*smooth(9,23,distance)*drainage;
}

// Dredged basins share a tidal datum with the East Canal. Survey coordinates
// are independent of the closed-road ribbon and leave a dry maintenance berm.
export const OUTER_HARBOUR = Object.freeze({
  tide:-.55,
  eastShore:z=>1003+14*Math.sin((z-240)*.006)+.037*(z-550),
  eastEnds:[254,1044],
  southShore:x=>-1009-17*Math.cos((x+43)*.008)-.039*x,
  southEnds:[-280,641],
  repairShore:z=>748+22*Math.sin((z+673)*.01),
  repairEnds:[-847,-529]
});

export const REPAIR_INLETS = Object.freeze({
  eastCentre:x=>-765-52*smooth(632,744,x),
  eastWidth:x=>17+13*smooth(658,748,x),
  southCentre:z=>573+20*smooth(-1015,-920,z)+47*smooth(-936,-852,z),
  southWidth:z=>26+6*smooth(-1001,-965,z)
});

export const SOUTH_FITTING_POCKET=Object.freeze({left:259.5,right:319.2,head:-976.8,mouth:-1038});

function southFittingPocket(x,z){
  const {left,right,head,mouth}=SOUTH_FITTING_POCKET;
  return smooth(left-3,left+5,x)*(1-smooth(right-5,right+3,x))*
    smooth(mouth-8,mouth+7,z)*(1-smooth(head-4,head+4,z));
}

function repairBasins(x,z){
  if(x<443||x>850||z> -718||z< -1050)return 0;
  const {eastCentre,eastWidth,southCentre,southWidth}=REPAIR_INLETS;
  const a=eastWidth(x),b=southWidth(z);
  const inlet=(1-smooth(a-6,a+9,Math.abs(z-eastCentre(x))))*
    smooth(625,654,x)*(1-smooth(809,850,x));
  const slip=(1-smooth(b-6,b+9,Math.abs(x-southCentre(z))))*
    (1-smooth(-859,-806,z));
  const caisson=(1-smooth(13,23,Math.abs(x-469)))*
    (1-smooth(8,15,Math.abs(z+918)));
  return Math.max(inlet,slip,caisson);
}

export function outerHarbourHeight(x,z,distance,height){
  const {eastShore,eastEnds,southShore,southEnds,repairShore,repairEnds}=OUTER_HARBOUR;
  const interval=(v,a,b)=>smooth(a-16,a+11,v)*(1-smooth(b-11,b+16,v));
  const east=smooth(eastShore(z)-9,eastShore(z)+11,x)*interval(z,...eastEnds)*(1-smooth(1184,1250,x));
  const south=(1-smooth(southShore(x)-10,southShore(x)+10,z))*interval(x,...southEnds);
  const basin=smooth(repairShore(z)-9,repairShore(z)+12,x)*interval(z,...repairEnds)*(1-smooth(1028,1116,x));
  // A short approach channel bends around the rail head, then opens into
  // the turning basin. Retain both the tide house pad and the road fill.
  let north=0;
  if(z>820 && z<1133 && x> -196 && x<452){
    const bank=863+26*Math.sin((x+102)*.021)+.00073*(x-60)**2;
    const inlet=smooth(bank-9,bank+17,z)*(1-smooth(310,344,x));
    const arm=smooth(942,966,z)*(1-smooth(409,450,x));
    north=Math.max(inlet,arm)*smooth(-196,-143,x)*(1-smooth(1092,1124,z));
  }
  if(x>775&&x<956&&z> -161&&z<118&&distance>14&&distance<29){
    const fill=smooth(775,801,x)*(1-smooth(932,956,x))*smooth(-161,-113,z)*(1-smooth(86,118,z));
    // Break up the otherwise uniform conical ramp. Seaward embankments
    // at larger X and the rail/deck interfaces retain their original height.
    const drain=.72+.19*Math.cos(.121*x+.084*z)+.11*Math.sin(z*.43);
    height-=Math.max(0,height-2.1)*.39*fill*drain*smooth(14,18,distance)*(1-smooth(21,29,distance));
  }
  const fairway=smooth(989,1011,x)*(1-smooth(1177,1210,x))*interval(z,-480,92);
  const cut=Math.max(east,south,basin,north,fairway,repairBasins(x,z),southFittingPocket(x,z))*smooth(14,29,distance);
  return height+(-4.2-height)*cut;
}

// The inner working quay retains its original hardstand. Beyond it, pavement
// belongs to surveyed parcel envelopes rather than the entire reclaimed flat.
export function applyEstuaryGround(material){
  if(!material.userData.workingApron||material.userData.estuaryGround)return;
  material.userData.estuaryGround=true;
  const prior=material.onBeforeCompile.bind(material),key=material.customProgramCacheKey.bind(material);
  material.onBeforeCompile=(shader,renderer)=>{
    prior(shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace(
      'diffuseColor.rgb=mix(aged,terrainBase,cliffMix*.83);',
      `float estuaryOutside=max(smoothstep(540.,664.,wp.x),smoothstep(394.,548.,abs(wp.z)));
       float parcelDetail=rgNoise(wp.xz*.016+vec2(27.,-4.61))*.62+.38*rgNoise(wp.xz*.042);
       float railApron=smoothstep(161.,222.,wp.x)*(1.-smoothstep(279.,375.,wp.x))*smoothstep(487.,585.,wp.z);
       float outerQuay=smoothstep(874.,973.,wp.x)*smoothstep(283.,336.,wp.z)*(1.-smoothstep(1000.,1044.,wp.z));
       float southQuay=smoothstep(956.,990.,-wp.z)*(1.-smoothstep(1014.,1052.,-wp.z));
       float oldWorks=(1.-smoothstep(430.,551.,abs(wp.z)))*(1.-smoothstep(580.,700.,abs(wp.x)));
       float paved=clamp(max(max(railApron,outerQuay),max(southQuay,oldWorks))*(.60+.48*parcelDetail),0.,1.);
       float closeJoint=1.-smoothstep(55.,173.,length(vViewPosition));
       float realGap=mix(1.,gap,.82*closeJoint);
       vec3 workingStone=mix(vec3(.091,.11,.115),vec3(.149,.145,.129),parcelDetail)*gritLight*(.84+.16*realGap);
       float marsh=smoothstep(610.,706.,-wp.z)*(1.-smoothstep(338.,792.,wp.x))*smoothstep(-256.,-215.,wp.x);
       float drift=rgNoise(wp.xz*.106+vec2(17.2,8.1));
       float rawTide=smoothstep(-.55,2.8,wp.y);
       vec3 marineSilt=mix(vec3(.106,.124,.129),vec3(.175,.161,.119),.41*parcelDetail+.22*drift+.36*rawTide);
       vec3 saltTurf=mix(vec3(.081,.095,.063),vec3(.172,.155,.095),.63*parcelDetail+.36*drift);
       float northDrain=smoothstep(290.,327.,wp.x)*(1.-smoothstep(418.,457.,wp.x))
         *smoothstep(902.,922.,wp.z)*(1.-smoothstep(964.,990.,wp.z))*(1.-smoothstep(2.25,3.14,wp.y));
       float moss=rgNoise(wp.xz*.085+vec2(5.8,4.3))*.68+.32*drift;
       float turf=max(marsh*(.41+.58*smoothstep(.27,.61,moss)),northDrain*smoothstep(.26,.75,moss)*.79);
       vec3 softGround=mix(marineSilt,saltTurf,turf)*clamp(.68+1.41*da,.66,1.49);
       // Local drainage makes the sandy marsh floor rough and mottled.
       // Use the same drainage axis as the mesh and the reed placements.
       float runnels=rgNoise(vec2(wp.x*.076+wp.z*.047,wp.z*.23+drift*.91));
       float shoreMask=max(marsh,northDrain);
       softGround*=mix(1.,.63+.56*moss+.39*runnels,shoreMask);
       // The refinery, fabrication shop and north bonded floor are paved
       // working sites. The eastern edge previously read as marine silt all
       // the way from the channel to the centre of the tank farm.
       float refinery=smoothstep(622.,676.,wp.x)*(1.-smoothstep(935.,973.,wp.x))
         *smoothstep(156.,206.,-wp.z)*(1.-smoothstep(485.,552.,-wp.z));
       float shipyard=smoothstep(178.,263.,wp.x)*(1.-smoothstep(698.,764.,wp.x))
         *smoothstep(578.,673.,-wp.z)*(1.-smoothstep(956.,998.,-wp.z));
       float bonded=smoothstep(378.,415.,wp.x)*(1.-smoothstep(903.,949.,wp.x))
         *smoothstep(454.,522.,wp.z)*(1.-smoothstep(1012.,1073.,wp.z));
       float dryField=max(max(refinery,shipyard),bonded)*smoothstep(.24,1.67,wp.y);
       vec2 run=refinery>.1?wp.xz:pSlab;
       float longWear=rgNoise(run*vec2(.24,.049)+.48*drift);
       float repairsMask=smoothstep(.57,.86,drift*.47+longWear*.53);
       float grainApron=dot(texture2D(gA,wp.xz*.063+vec2(.13,.82)).rgb,vec3(.21,.72,.07));
       float stoneNoise=clamp(.39+grainApron*2.45,.44,1.42);
       vec3 slabBed=mix(vec3(.136,.118,.093),vec3(.226,.222,.209),longWear);
       vec3 apron=slabBed*stoneNoise*gritLight*(1.-.43*repairsMask-.28*(1.-realGap));
       // Steel tank rings on the existing containment bund. Light washes
       // down the apron from the drainage side of each concrete footing.
       if(refinery>.01){
        float rim=1e4;
        ${EAST_TANKS.filter(([x,z])=>x!==861||z!==-325).map(([x,z,r])=>
          `rim=min(rim,length(wp.xz-vec2(${x}.,${z}.))-${(r+.83).toFixed(2)});`).join('\n        ')}
        float shade=1.-smoothstep(-.07,2.94,rim+.33*(drift-.5));
        float ring=1.-smoothstep(.15,.67,abs(rim-1.9));
        apron*=1.-.70*shade-.20*ring;
       }
       vec3 district=mix(mix(softGround,workingStone,paved),apron,dryField);
       // The repair slip is reclaimed hardstand, unlike the next drainage
       // parcel. Work out the oil and wheel scuff envelope in shipway metres.
       vec2 loc=wp.xz-vec2(429.968,-940.263);
       vec2 yardUV=vec2(dot(loc,vec2(.92471,.38067)),dot(loc,vec2(-.38067,.92471)));
       float margin=max(abs(yardUV.x-2.)-50.,abs(yardUV.y+5.)-15.);
       if(margin<6.){
         float launch=1.-smoothstep(-1.,4.,margin+drift*3.6);
         float spool=abs(abs(yardUV.y-1.+.0008*yardUV.x*yardUV.x)-.94);
         float rubber=(1.-smoothstep(.07,.37+.05*drift,spool))*(.12+.2*parcelDetail);
         vec3 workface=workingStone*(1.08+.42*drift-rubber);
         float grime=1.-smoothstep(0.,1.7,max(abs(yardUV.x)-9.8,abs(yardUV.y)-9.9));
         district=mix(district,workface*(1.-.61*grime),launch);
       }
       float yardBank=smoothstep(766.,799.,wp.x)*(1.-smoothstep(938.,961.,wp.x))*
        smoothstep(-174.,-107.,wp.z)*(1.-smoothstep(80.,111.,wp.z));
       if(yardBank>.001){
         vec2 gradeUV=vec2(wp.x*.29+wp.z*.107,wp.y*.43+.081*wp.z);
         float bed=rgNoise(gradeUV)*.41+rgNoise(gradeUV*3.47)*.29+rgNoise(gradeUV*10.2)*.15+.15*moss;
         float bankTurf=smoothstep(.26,.68,moss+bed*.51-.21);
         vec3 backfill=mix(vec3(.106,.085,.064),vec3(.235,.214,.157),bed);
         backfill=mix(backfill,vec3(.116,.132,.05)*(.41+bed),bankTurf*.84);
         float gradeFace=smoothstep(2.15,4.8,wp.y);
         vec3 section=mix(workingStone*(.76+.51*drift),backfill*(.69+.57*drift),gradeFace);
         district=mix(district,section,yardBank);
       }
       vec3 portColor=mix(aged,district,estuaryOutside);
       float eastCut=smoothstep(792.,829.,wp.x)*(1.-smoothstep(884.,925.,wp.x))
         *smoothstep(89.,111.,wp.z)*(1.-smoothstep(195.,226.,wp.z));
       float bank=eastCut*smoothstep(.08,1.52,wp.y)*(1.-smoothstep(12.2,15.4,wp.y));
       vec2 bankGrade=vec2(wp.x*.35+wp.z*.153,wp.y*.92+wp.z*.14);
       float mineralBank=rgNoise(bankGrade)*.52+rgNoise(bankGrade*3.87)*.33+rgNoise(bankGrade*11.51)*.15;
       vec3 quarry=mix(vec3(.074,.081,.074),vec3(.173,.161,.132),mineralBank)*(1.-.21*(1.-rawTide));
       diffuseColor.rgb=mix(mix(portColor,terrainBase,cliffMix*.78),quarry,bank*.80);`
    );
  };
  material.customProgramCacheKey=()=>key()+'-meridian-outer-parcels-shipway';
  material.needsUpdate=true;
}
