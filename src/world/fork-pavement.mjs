// Original material layers in road metres. The measured aggregate, atmospheric
// lighting and rain remain those of the host circuit. No extra texture units,
// projected decals or coplanar geometry on the graded surfaces.
export const forkCourses={
 alpine:{mouth:'.114,.116,.109',shoulder:[.89,.93,.92],gravel:[.72,.92,1.39]},
 desert:{mouth:'.149,.093,.059',shoulder:[1.38,.83,.51],gravel:[1.19,.88,.72]},
 city:{mouth:'.082,.085,.081',shoulder:[.63,.68,.67]}
};

// A flush segmented scale at the weigh house. The paired guide lines flare
// on the approach, while the tyre paths stay on the steel through the shed.
const weighbridge=`
 float bay=abs(along-170.);
 float queue=1.-smoothstep(27.,55.,bay);
 float alignment=1.90+1.37*smoothstep(12.,45.,bay);
 float guide=abs(across-alignment);
 float intact=smoothstep(.12,.48,.54*abrasion+.46*forkPatch);
 float line=(1.-smoothstep(.044,.063+px.x,guide))*intact*queue;
 float tyre=abs(across-1.01-.17*(forkPatch-.5));
 float dual=(1.-smoothstep(.07,.30+px.x,tyre))*(.57+.43*forkPatch);
 float rim=across-1.68;
 float lengthwise=1.-smoothstep(-px.x,px.x,rim);
 float endZone=1.-smoothstep(9.-px.y,9.+px.y,bay);
 float deck=lengthwise*endZone;
 float slot=abs(mod(along-170.+1.5,3.)-1.5);
 float joint=(1.-smoothstep(.011,.026+px.y,slot))*min(1.,.026/px.y);
 float border=1.-smoothstep(.022,.051+px.x,abs(rim));
 float endEdge=1.-smoothstep(.023,.058+px.y,abs(bay-9.));
 float coupling=max(border*endZone,endEdge*lengthwise);
 float rib=1.-smoothstep(.002,.008+px.y,abs(mod(along,.042)-.021));
 float plate=.078+.032*forkPatch+.045*abrasion+.023*rib*min(1.,.008/px.y);
 vec3 metal=vec3(.84,.91,.93)*plate*(1.-.63*joint-.25*dual);
 float seal=1.-smoothstep(.34,.79,roughnessFactor);
 float load=dual*(.074+.22*queue)*smoothstep(.06,.70,abrasion);
 diffuseColor.rgb*=1.-load;
 diffuseColor.rgb=mix(diffuseColor.rgb,metal*(1.-.29*seal),deck*.87);
 diffuseColor.rgb*=1.-.67*coupling;
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.46,.292,.068)*(.71+.53*abrasion)*(1.-.34*seal),line*fade);
 roughnessFactor=mix(roughnessFactor,min(roughnessFactor,.58-.19*dual+.06*abrasion),deck);
 metalnessFactor=mix(metalnessFactor,.24+.17*dual,deck*(1.-.81*seal));
`;

// Frost damage strips away the old margin seal in irregular flakes. A narrow
// dark crack follows the retained asphalt, prior to grading into pale scree.
const oldPass=`
 float edge=across-halfRoad+.42+.19*(forkPatch-.5)+.082*(abrasion-.5);
 float stitching=1.-smoothstep(.012,.038+px.x,abs(edge));
 float lift=smoothstep(-.084,.08+px.x,edge);
 float frost=smoothstep(.33,.78,.48*forkPatch+.52*abrasion);
 float fill=lift*(.24+.47*frost)*fade;
 diffuseColor.rgb*=1.-.51*stitching*(1.-.8*frost)*fade;
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.162,.168,.155)*(.59+.72*abrasion),fill);
 roughnessFactor=mix(roughnessFactor,max(roughnessFactor,.77),fill);
`;

// On the ledges, pale glacial fines and rust-coloured runout accumulate
// beyond the swept path. Keep the local scan and the existing wet rut normal.
const gravel=id=>`
 float spill=smoothstep(-1.56,.46,across-halfRoad+1.08*(forkPatch-.5)+.62*(abrasion-.5));
 float scatter=smoothstep(.29,.77,.32*forkPatch+.42*abrasion+.26*spill);
 float fan=spill*(.37+.54*scatter)*fade;
 vec3 cut=${id==='alpine'?'vec3(.86,.92,.96)':'vec3(1.16,.86,.64)'};
 diffuseColor.rgb*=mix(vec3(1.),cut*(.71+.58*abrasion),fan);
 // The matrix darkens as the pores fill, but the crowns of the stones
 // remain above the film. Reuse the measured albedo and the wheel/water
 // masks from the compacted course, not another tiling layer or sampler.
 float chips=smoothstep(.026,.159,aggregate);
 float exposed=(.17+.83*chips)*(.51+.48*scatter)*(1.-.79*wheelPath)*(1.-.91*rutWater);
 float gritCover=exposed*(.09+.61*wetSediment)*(1.-forkDeposit.w);
 vec3 mineral=${id==='alpine'?'vec3(.236,.253,.255)':'vec3(.261,.142,.082)'};
 diffuseColor.rgb=mix(diffuseColor.rgb,mineral*(.69+.63*abrasion),gritCover);
 roughnessFactor=mix(roughnessFactor,max(roughnessFactor,.79),max(.39*fan,gritCover));
`;

export function wearingCourse(id,loose){
 return `
 #ifdef USE_MAP
 {
  vec2 coord=vMapUv*vec2(2.1,forkPitch);
  vec2 px=max(fwidth(coord),vec2(.001));
  float along=coord.y,across=abs(coord.x),halfRoad=forkDeposit.z*15.9375;
  float fade=(1.-smoothstep(.19,.67,px.x))*(1.-smoothstep(0.,.73,forkDeposit.w));
  float forkPatch=forkBank(coord*vec2(1.3,.39));
  float abrasion=mix(.50,forkBank(forkDeposit.xy*14.1),1.-smoothstep(.034,.167,max(px.x,px.y)));
  ${loose?gravel(id):id==='city'?weighbridge:oldPass}
 }
 #endif`;
}
