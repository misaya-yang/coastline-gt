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
   point.y+=2.1*swell+.17*lamina;
   point.x+=1.78*alpineNoise(point.zy*.089);
   point.z+=1.74*strike;
   xFace=mat2(.949,.315,-.315,.949)*point.zy*.066;
   yFace=mat2(.788,-.616,.616,.788)*point.xz*.083+vec2(.82,.21);
   zFace=mat2(.976,-.218,.218,.976)*point.xy*.072+vec2(.31,.69);
   return vec3(swell,lamina,strike);
 }
`;

// The graded ground and the rising scree meet with no extra texture.
// Both use the same damp swales and summer snow front in world space.
export const alpineFootProjection=`
 vec3 alpineFoot(vec3 p,float slope,vec3 bed,float grit){
   vec2 drainage=mat2(.84,.54,-.54,.84)*p.xz;
   float wash=alpineNoise(drainage*vec2(.088,.037)+bed.z*.38);
   float sand=alpineNoise(drainage*.225+.48*wash+vec2(.063*p.y));
   float pockets=smoothstep(.27,.68,.42*wash+.27*bed.z+.17*bed.x+.24*sand-.22*slope);
   float toe=smoothstep(.18,.64,.53*wash+.23*bed.x+.31*bed.y+.28*grit+.67*slope);
   float valley=1.-smoothstep(49.,126.,p.y);
   float turf=(1.-smoothstep(.07,.32,slope))*(1.-(.68-.37*valley)*toe);
   vec3 dried=mix(vec3(.223,.137,.056),vec3(.101,.128,.041),pockets);
   vec3 meadow=mix(dried,vec3(.056,.084,.028),smoothstep(.49,.98,pockets)*.71);
   vec3 stone=mix(vec3(.092,.092,.081),vec3(.263,.217,.158),.63*grit+.37*bed.z);
   meadow*=mix(vec3(1.),vec3(.76,1.02,.91),valley);
   vec3 apron=mix(stone,meadow,turf);
   float frost=smoothstep(126.,146.,p.y+20.*(wash-.47)+9.*(sand-.5)+6.*(bed.y-.5)-39.*slope);
   vec3 ice=mix(vec3(.253,.286,.291),vec3(.675,.685,.657),.43*grit+.26*bed.x+.31*sand);
   return mix(apron,ice,frost)*(.71+.40*sand+.16*grit);
 }
`;
