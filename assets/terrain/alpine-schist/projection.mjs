// The survey surface, the raised deposits and the UV-mapped cliff lenses
// all intersect. Carry one set of bed coordinates through those intersections.
// Metres in game space, independent of the tile and the camera.
export const alpineBedProjection=`
 float alpineHash(vec2 p){
   vec3 v=fract(p.xyx*vec3(.1091,.1149,.1031));
   v+=dot(v,v.yzx+33.33);
   return fract((v.x+v.y)*v.z);
 }
 float alpineNoise(vec2 p){
   vec2 i=floor(p), f=fract(p);f=f*f*(3.-2.*f);
   return mix(mix(alpineHash(i),alpineHash(i+vec2(1,0)),f.x),
     mix(alpineHash(i+vec2(0,1)),alpineHash(i+1.),f.x),f.y);
 }
 vec3 alpineBed(vec3 point,out vec2 xFace,out vec2 yFace,out vec2 zFace){
   float lamina=alpineNoise(vec2(point.x*.18+point.z*.14,point.y*.67+point.x*.21-point.z*.12));
   float strike=alpineNoise(vec2(point.x*.035-point.z*.026,point.y*.066+point.x*.015));
   float swell=alpineNoise(point.xz*.061+point.y*.019);
   point.y+=.86*swell+.10*lamina;
   point.x+=.74*alpineNoise(point.zy*.089);
   point.z+=.66*strike;
   // The inclined datum keeps fractures from reading as perfectly
   // horizontal bands. Let the strike change between the two valley arms.
   float refold=alpineNoise(point.xz*.013+point.y*.004);
   point.y+=3.7*refold+1.08*strike;
   xFace=mat2(.956,-.293,.293,.956)*point.zy*vec2(.089,.125);
   yFace=mat2(.788,-.616,.616,.788)*point.xz*.138+vec2(.82,.21);
   zFace=mat2(.926,.378,-.378,.926)*point.xy*vec2(.101,.139)+vec2(.31,.69);
   return vec3(swell,lamina,strike);
 }
`;

// The graded ground and the rising scree meet with no extra texture.
// Both use the same damp swales and summer snow front in world space.
export const alpineFootProjection=`
 // Both the LiDAR bed and the glacial deposits use this geological frame.
 // The discontinuous dark layers run *through* a ridge. An oblique fracture
 // opens runoff slots in the layers. Cover the broken material with either
 // summer grass or retained snow according to aspect and angle of repose.
 vec4 alpineMassif(vec3 p,vec3 n,vec3 bed,float grit,float ice,float water,float hollow){
   float slope=1.-abs(n.y);
   float lee=clamp(dot(n.xz,vec2(.62,-.78))+.49,0.,1.);
   vec2 valley=mat2(.78,-.63,.63,.78)*p.xz;
   float fold=alpineNoise(valley*vec2(.011,.018)+.002*p.y);
   // Long dipping beds and cross-cutting joints remain legible after the
   // metre-sized scan has reached its coarse mip. Let the fold change the
   // dip slowly. Fine-grain weathering only enters the broken interfaces.
   float separation=p.y+.28*p.x-.16*p.z+11.*fold+1.1*bed.z;
   float beds=alpineNoise(vec2(.031*valley.x,.116*separation)+.22*bed.x);
   float dip=alpineNoise(vec2(.047*valley.y,.59*separation)+.19*bed.y);
   float run=alpineNoise(vec2((valley.x+.43*p.y+12.*fold)*.046,valley.y*.017)+.11*bed.z);
   float gorge=1.-smoothstep(.018,.172,abs(.81*run+.19*bed.x-.53));
   float strata=smoothstep(.21,.80,.43*beds+.29*dip+.28*grit);
   float erosion=smoothstep(.26,.71,.53*grit+.27*bed.y+.20*bed.x);
   float grain=clamp(.63+.72*grit,.59,1.34);
   float slot=smoothstep(.32,.75,.50*gorge+.30*hollow+.20*(1.-strata));
   vec3 schist=mix(vec3(.065,.074,.087),vec3(.232,.244,.241),strata);
   vec3 shale=mix(vec3(.085,.069,.055),vec3(.282,.215,.149),strata);
   vec3 cliff=mix(schist,shale,.79*smoothstep(.34,.72,.66*fold+.34*beds));
   float parting=1.-smoothstep(.021,.144,abs(dip+.13*(grit-.48)-.51));
   float vein=smoothstep(.32,.69,bed.x*.41+beds*.59);
   cliff*=grain*(.79+.41*erosion)*(1.-.41*slot)*(1.-.37*parting*vein);
   vec3 fan=mix(vec3(.075,.076,.063),vec3(.252,.222,.174),.43*grit+.57*beds);
   float talus=smoothstep(.117,.36,slope+.09*(strata-.5)-.126*slot);
   float wet=smoothstep(.24,.73,.38*water+.23*lee+.29*run+.25*fold);
   vec3 meadow=mix(vec3(.166,.139,.050),vec3(.039,.096,.024),wet);
   meadow*=.67+.46*bed.x+.12*dip+.20*grit;
   float rim=p.y+31.*(1.-wet)+64.*slope-29.*hollow+24.*(dip-.45);
   float soil=(1.-smoothstep(91.,163.,rim))*(1.-smoothstep(.055,.295,slope-.094*run+.08*(grit-.5)));
   vec3 base=mix(mix(fan*grain,meadow,soil),cliff,talus);
   // Ice in a shaded bowl extends below the snowline. The windward
   // face sheds it, even on the adjoining summit at the same altitude.
   float moraine=alpineNoise(vec2(.112*valley.x+.025*p.y,.052*valley.y)+.62*bed.z);
   float elevation=p.y+17.*lee+16.*hollow+23.*slot+26.*(fold-.5)-62.*slope;
   // The more distant survey includes a higher pass. Break the snow into
   // separate shaded catchments, leaving wind-scoured summits exposed.
   float outer=smoothstep(1280.,1770.,max(abs(p.x),abs(p.z)));
   float snowline=outer*(136.+42.*(fold-.5)-27.*slot);
   float retention=smoothstep(173.,258.,elevation-snowline)*(1.-smoothstep(.19,.60,slope));
   // Within the surveyed snowline, keep the Blender accumulation field
   // authoritative. A smoothed normal at a sharp ridge can face the sky
   // despite the actual slope being much too steep to hold fresh snow.
   retention*=smoothstep(155.,197.,p.y);
   float accumulation=max(ice,retention*(.47+.53*max(slot,.63*lee+.37*run)));
   float boundary=accumulation+.19*(bed.x-.51)+.18*(grit-.5)+.124*(dip-.5)+.29*(moraine-.5);
   boundary+=outer*(.37*(run-.5)+.21*(gorge-.46)-.11*strata);
   // Talus lips and their accumulation channel cross from rock to till.
   // Snow remains coherent inside the basin, with thawing at the edges.
   float cover=smoothstep(.266,.432,boundary)*(1.-smoothstep(.225,.493,slope))
     *smoothstep(.109,.282,accumulation);
   vec3 snow=mix(vec3(.415,.488,.545),vec3(.792,.830,.847),
     clamp(.26*bed.x+.29*grit+.47*accumulation,0.,1.));
   float melt=1.-smoothstep(.025,.147,abs(boundary-.286));
   snow*=1.-outer*(.13+.16*(1.-lee)+.10*strata);
   return vec4(mix(base*(1.-.26*melt),snow,cover),cover);
 }

 vec3 alpineFoot(vec3 p,float slope,vec3 bed,float grit){
   vec2 drainage=mat2(.84,.54,-.54,.84)*p.xz;
   float wash=alpineNoise(drainage*vec2(.088,.037)+bed.z*.38);
   float sand=alpineNoise(drainage*.225+.48*wash+vec2(.063*p.y));
   float pockets=smoothstep(.27,.68,.42*wash+.27*bed.z+.17*bed.x+.24*sand-.22*slope);
   float toe=smoothstep(.18,.64,.53*wash+.23*bed.x+.31*bed.y+.28*grit+.67*slope);
   float valley=1.-smoothstep(49.,126.,p.y);
   float turf=(1.-smoothstep(.07,.32,slope))*(1.-(.68-.37*valley)*toe);
   vec3 dried=mix(vec3(.161,.137,.056),vec3(.077,.129,.034),pockets);
   vec3 meadow=mix(dried,vec3(.034,.080,.022),smoothstep(.49,.98,pockets)*.71);
   vec3 stone=mix(vec3(.092,.092,.081),vec3(.263,.217,.158),.63*grit+.37*bed.z);
   meadow*=mix(vec3(1.),vec3(.76,1.02,.91),valley);
   vec3 apron=mix(stone,meadow,turf);
   float frost=smoothstep(135.,141.,p.y+31.*(wash-.47)+8.*(sand-.5)+5.*(bed.y-.5)-48.*slope);
   vec3 ice=mix(vec3(.253,.286,.291),vec3(.675,.685,.657),.43*grit+.26*bed.x+.31*sand);
   return mix(apron,ice,frost)*(.71+.40*sand+.16*grit);
 }
`;
