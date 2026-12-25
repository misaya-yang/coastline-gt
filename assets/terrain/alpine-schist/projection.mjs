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
