// Three different topographic sections behind the estuary. The shipping
// approach between the western and southern spurs and the eastern canal
// through the middle of the uplands stay open. Coordinates are surveyed in
// the same metre grid as the quays, independent of the car and its camera.
const clamp=t=>Math.min(1,Math.max(0,t));
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
const blend=(a,b,t)=>a+t*(b-a);
function field(x,z){
 const a=Math.floor(x),b=Math.floor(z);
 const h=(i,j)=>{
  let n=Math.imul(i,0x2636ef9b)^Math.imul(j,0x598cd62d);
  n=Math.imul(n^(n>>>16),0x7feb352d);
  return ((n^(n>>>15))>>>0)/4294967296;
 };
 const u=smooth(x-a),v=smooth(z-b);
 return blend(blend(h(a,b),h(a+1,b),u),blend(h(a,b+1),h(a+1,b+1),u),v);
}

const sections=[
 {name:'East bank / forested quarry ridge',base:[1200,-40],run:[0,1],rise:[1,0],length:1570,depth:688,
  crests:[[0,0],[148,25],[402,83],[511,64],[713,126],[1010,144],[1125,117],[1375,68],[1570,0]]},
 {name:'South narrows / former aggregate workings',base:[-353,-1116],run:[1,0],rise:[0,-1],length:1210,depth:575,
  crests:[[0,0],[145,83],[305,106],[459,89],[571,50],[761,115],[822,127],[982,93],[1210,0]]},
 {name:'West roads / low promontory',base:[-444,-1052],run:[0,1],rise:[-1,0],length:985,depth:527,
  crests:[[0,0],[123,37],[332,72],[450,63],[615,95],[750,67],[864,50],[985,0]]}
];
function profile(site,index,u,v,survey){
 const {crests,length,depth}=site;
 const s=field(u*.0071,depth*.01),t=field(u*.0042,v*.0039);
 const bench=field(.021*u+.17*t,v*.0158+22.41);
 const cliff=field(.037*u,.034*v);
 const frac=smooth(Math.min(u,length-u)/106);
 let j=1;
 while(j<crests.length-1&&crests[j][0]<u)j++;
 const [a,lo]=crests[j-1],[b,hi]=crests[j];
 const rock=blend(lo,hi,smooth((u-a)/(b-a)));
 const shore=21+58*s+18*bench;
 const face=(v-shore)/(depth*.44+111*t);
 const fold=smooth(face*1.17)*smooth((depth-v)/(.51*depth));
 const undercut=1.-Math.abs(2*field(u*.009+v*.0024,.0041*v+.73*s)-1.);
 const gully=smooth((undercut-.67)/.33)*smooth(face*2.)*(1.-smooth((face-.6)/.62));
 // A main divide, folded toe, incised lateral gullies and a lower saddle.
 const foot=31*smooth((v-shore)/58)*smooth((.52*depth-v)/125)*s;
 let elevation=rock*fold*(.69+.44*t)+foot-24*gully+
   smooth((v-shore)/64)*(13*(bench-.4)+7*(cliff-.52)+8*(s-.56));
 // Rotate three disjoint cuts through the bundled SRTM catchments.
 // Retain the tributaries and ridge breaks, fit their feet to the tidal
 // grade. This is fictional terrain, not a survey of the port.
 if(survey){
  const x=index===0?-1960+u*2.38:index===1?-1950+u*1.49:1820-u*1.67;
  const z=index===0?-447-v*2.18:index===1?233+v*2.93:-651-v*2.42;
  const hit=survey(x,z,{});
  const measured=Math.max(0,hit.y-56)*.431;
  elevation=.28*elevation+.66*measured*smooth((v-shore)/135)*smooth((depth-v)/155)+
    (field(u*.109,v*.145)-.53)*4.81+2.77*(hit.hollow-.5);
 }
 const taper=frac*smooth((depth-v)/54)*smooth((v-shore)/30);
 return {height:-6+(8+elevation)*taper,bench,cliff,gully,face,t};
}

// Compact tenements follow the shallower benches. A returned gable, a
// roof and the visible floors share one batch per spur. Sample the exact
// triangulated bed so a stepped terrace always extends through its grade.
function shoreEstates(T,parent,site,position,columns,rows,low){
 const {length,depth,base,run,rise}=site;
 const bed=(u,v)=>{
  const a=u*columns/length,b=v*rows/depth;
  const i=Math.floor(a),j=Math.floor(b),dx=a-i,dz=b-j,k=i+j*(columns+1);
  const h=q=>position[q*3+1];
  return dx+dz<=1?h(k)*(1-dx-dz)+h(k+1)*dx+h(k+columns+1)*dz:
   h(k+columns+2)*(dx+dz-1)+h(k+1)*(1-dz)+h(k+columns+1)*(1-dx);
 };
 const vtx=[],tone=[],tint=new T.Color();
 const pt=(u,y,v)=>[base[0]+u*run[0]+v*rise[0],y,base[1]+u*run[1]+v*rise[1]];
 const surface=(color,...points)=>{
  tint.setHex(color);
  for(let i=1;i<points.length-1;i++){
   vtx.push(...points[0],...points[i],...points[i+1]);
   for(let j=0;j<3;j++)tone.push(tint.r,tint.g,tint.b);
  }
 };
 const streets=[[.18,135,9],[.28,191,12],[.47,126,12],[.61,228,11],[.77,162,9],[.83,260,10]];
 for(const [at,level,n] of streets){
  for(let i=0;i<n;i++){
   const u=length*at+12.2*(i-n*.5),v=level+7.34*Math.sin(u*.028)+.16*(i-n*.5);
   const colour=field(u*.52,v*.65);
   if(colour<.14)continue;
   const w=4.91+colour,d=4.63;
   const ground=[bed(u-w,v-d),bed(u+w,v-d),bed(u-w,v+d),bed(u+w,v+d)];
   const foot=Math.min(...ground),baseY=Math.max(...ground);
   if(foot<3.0||baseY-foot>5.45||baseY>46)continue;
   const wall=colour>.7?0x766757:colour>.51?0x704b39:0x807a6f;
   const roof=colour>.42?0x414647:0x634536;
   const floors=level===191||level===126&&i<7?3:2;
   const top=baseY+floors*2.87,ridge=top+2.39;
   const corner=(du,y,dv)=>pt(u+du,y,v+dv);
   for(const s of [-1,1]){
    const A=corner(-w,top,s*d),B=corner(w,top,s*d);
    surface(wall,A,B,corner(w,foot-.32,s*d),corner(-w,foot-.32,s*d));
    surface(roof,A,B,corner(w,ridge,0),corner(-w,ridge,0));
    surface(wall,corner(s*w,foot-.32,-d),corner(s*w,top,-d),corner(s*w,ridge,0),corner(s*w,top,d),corner(s*w,foot-.32,d));
   }
   if(!low){
    // Eaves oversail the cottage wall and screen the upper sash.
    for(const end of [-1,1]){
     const face=end*d;
     surface(0x363933,corner(-w,top-.36,face),corner(w,top-.36,face),corner(w,top,face+end*.22),corner(-w,top,face+end*.22));
    }
   }
   if(!low)for(let j=0;j<floors;j++)for(const x of [-3.52,0,3.52]){
    const bottom=top-j*2.87-2.07;
    surface(0x364345,corner(x-1.04,bottom,-d-.09),corner(x+1.04,bottom,-d-.09),
     corner(x+1.04,bottom+1.39,-d-.09),corner(x-1.04,bottom+1.39,-d-.09));
   }
  }
 }
 if(!vtx.length)return;
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(vtx,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(tone,3));
 geo.computeVertexNormals();geo.computeBoundingSphere();
 const block=new T.Mesh(geo,new T.MeshStandardMaterial({name:'Port Meridian / hillside terraces',vertexColors:true,
  roughness:.93,side:T.DoubleSide,envMapIntensity:.40}));
 block.name=site.name+' / stepped terraces';
 parent.add(block);
}

export function installOuterHeadlands(T,parent,low,survey){
 const material=new T.MeshStandardMaterial({name:'Port Meridian / inland grass, woodland and exposed cut',
  roughness:.97,metalness:0,vertexColors:true,envMapIntensity:.36});
 // At several hundred metres the surface reads as clumps of vegetation,
 // quarry faces and terraces. Add crown-scale variation in metre space.
 material.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 portSlope;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nportSlope=position;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
varying vec3 portSlope;
float portField(vec2 p){
 vec3 h=fract(p.xyx*vec3(.12841,.1563,.0975));
 h+=dot(h,h.yzx+33.33);
 return fract((h.x+h.z)*h.y);
}
float portGrove(vec2 p){
 vec2 u=floor(p),v=fract(p);
 v=v*v*(3.-2.*v);
 return mix(mix(portField(u),portField(u+vec2(1.,0.)),v.x),mix(portField(u+vec2(0.,1.)),portField(u+1.),v.x),v.y);
}`).replace('#include <color_fragment>',`#include <color_fragment>
vec2 spread=portSlope.xz+vec2(.43,.79)*portSlope.y;
float contour=portGrove(spread*.052);
float patchTone=portGrove(spread*.22+1.72*contour);
float grove=portGrove(spread*.071+1.9*patchTone);
float scrub=portGrove(spread*.39+vec2(1.23*grove,1.3*contour));
float textureScale=1.-smoothstep(.66,1.8,length(fwidth(spread))*.32);
float darkWood=smoothstep(.29,.68,.68*contour+.32*grove);
diffuseColor.rgb*=mix(vec3(1.36,1.24,1.04),vec3(.42,.57,.49),darkWood)*(.39+.92*patchTone)*mix(1.,.63+.78*scrub,textureScale);
`);
 };
 const grass=new T.Color(0x656443),forest=new T.Color(0x263b32),shale=new T.Color(0x7d7164);
 const tone=new T.Color();
 for(const [index,site] of sections.entries()){
  const {base,run,rise,length,depth}=site;
  const columns=Math.ceil(length/(low?15:6)),rows=Math.ceil(depth/(low?20:8));
  const position=[],colours=[],triangles=[];
  const forward=rise[0]*run[1]-rise[1]*run[0]<0;
  for(let j=0;j<=rows;j++)for(let i=0;i<=columns;i++){
   const u=i*length/columns,v=j*depth/rows;
   const {height,bench,cliff,gully,face,t}=profile(site,index,u,v,survey);
   const x=base[0]+u*run[0]+v*rise[0],z=base[1]+u*run[1]+v*rise[1];
   const canopy=smooth((t*.34+bench*.25+cliff*.21+gully*.28+.12*face-.22)/.31);
   const bare=smooth((.82*bench+.2*t-.51)/.32)*(1.-gully)*smooth((face-.12)*3);
   tone.copy(grass).lerp(forest,.19+.81*canopy).lerp(shale,bare);
   tone.multiplyScalar((.55+.53*cliff+.19*t)*(index===1?1.12:1));
   position.push(x,height,z);
   colours.push(tone.r,tone.g,tone.b);
   if(i&&j){
    const c=j*(columns+1)+i,b=c-1,a=c-columns-2,d=a+1;
    if(forward)triangles.push(a,b,d,b,c,d);else triangles.push(a,d,b,b,d,c);
   }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(position,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  g.setIndex(triangles);
  g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
  const ridge=new T.Mesh(g,material);
  ridge.name=site.name;
  parent.add(ridge);
  shoreEstates(T,parent,site,position,columns,rows,low);
 }
}
