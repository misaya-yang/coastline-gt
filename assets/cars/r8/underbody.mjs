// Axle-centred profiles measured against the licensed shell. Narrow throats
// beside the axles leave the tire sweep open. Between them the skins turn up
// to the inside of the donor's rocker returns.
const front=[
 [.66,.714,.163],[.81,.650,.154],[.98,.489,.158],[1.17,.493,.168],
 [1.50,.500,.174],[1.69,.534,.184],[1.85,.594,.207],[2.00,.530,.244]
];
const middle=[
 [-.95,.591,.168],[-.83,.721,.160],[-.64,.835,.155],[-.34,.866,.149],[-.07,.874,.146],
 [.25,.873,.148],[.49,.874,.153],[.66,.852,.158],[.77,.734,.165]
];
const rear=[
 [-2.015,.437,.251],[-1.90,.549,.184],[-1.71,.545,.160],[-1.48,.523,.158],
 [-1.24,.527,.157],[-1.07,.547,.151],[-.93,.568,.153],[-.79,.669,.159]
];

export const floorMaterials={
 'front-undertray':[0x474b4e,.22,.63,0],
 'centre-undertray':[0x373b3e,.16,.68,0],
 'rear-undertray':[0x555555,.34,.59,0],
 'sill-return':[0x373a3c,.38,.56,0],
 'undertray-fasteners':[0x6b6f70,.74,.42,0]
};

const lerp=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{
 const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
 return t*t*(3-2*t);
};
function section(profile,z){
 const i=profile.findIndex(q=>q[0]>=z);
 if(i<=0)return i===0?profile[0]:profile.at(-1);
 const [a,w,h]=profile[i-1],[b,width,y]=profile[i];
 const t=(z-a)/(b-a);
 return [z,lerp(w,width,t),lerp(h,y,t)];
}
function trayHeight(profile,u,z){
 const [,w,h]=section(profile,z);
 const x=u*w,edge=Math.abs(u);
 const pressure=smooth(profile[0][0]+.06,profile[0][0]+.23,z)*
  (1-smooth(profile.at(-1)[0]-.22,profile.at(-1)[0]-.07,z));
 const wave=(center,width)=>1-smooth(width*.19,width,Math.abs(edge-center));
 const ribs=profile===front?.019*wave(.31+.075*z,.075)+.018*wave(.67,.083):
  profile===rear?.025*wave(.25,.096)+.020*wave(.65-.045*z,.081):
  .018*wave(.43,.085)+.021*wave(.70,.065);
 const trough=profile===middle?.033*(1-smooth(.04,.34,Math.abs(x))):
  profile===rear?.027*(1-smooth(.025,.28,Math.abs(x))):.012*(1-edge*edge);
 const raisedEdge=(profile===middle?.059:.028)*smooth(.81,1,edge);
 const lap=.0045*wave(.85,.022);
 // One hidden return underlaps the middle at each joint. With a defined
 // stack order the separate pressings leave a straight service seam.
 const join=profile===front?.057*(1-smooth(.77,.92,z)):
  profile===rear?.060*smooth(-1.09,-.95,z):0;
 const bumperReturn=profile===rear
  ?.10*smooth(.29,.505,Math.abs(x))*(1-smooth(-1.9,-1.63,z)):0;
 const brace=profile===middle?.013*(1-smooth(.57,.86,edge))*(
  1-smooth(.027,.092,Math.min(Math.abs(z+.53+.10*edge),Math.abs(z-.40-.08*edge)))
 ):0;
 return h+raisedEdge+trough+join+bumperReturn-ribs*pressure-lap-brace;
}

function skinGeometry(T,profile){
 const stations=[];
 for(let i=1;i<profile.length;i++){
  const a=profile[i-1][0],b=profile[i][0],steps=Math.ceil((b-a)/.061);
  for(let j=0;j<steps;j++)stations.push(lerp(a,b,j/steps));
 }
 stations.push(profile.at(-1)[0]);
 const columns=27,rows=stations.length,p=[],ix=[];
 for(let i=0;i<rows;i++){
  const z=stations[i],w=section(profile,z)[1];
  for(let j=0;j<columns;j++){
   const u=j*2/(columns-1)-1;
   p.push(w*u,trayHeight(profile,u,z),z);
   if(i&&j){
    const a=(i-1)*columns+j-1,b=a+1,c=a+columns,d=c+1;
    ix.push(a,b,c,b,d,c);
   }
  }
 }
 // Return the hem towards the chassis. Split its vertices so the rolled
 // edge shades separately from the pressed bottom skin.
 function hem(a,b){
  const j=p.length/3;
  for(const i of [a,b]){
   const x=p[3*i],y=p[3*i+1],z=p[3*i+2];
   p.push(x,y,z,x*.996,y+.012,z*.999);
  }
  ix.push(j,j+1,j+2,j+1,j+3,j+2);
 }
 for(let j=0;j<columns-1;j++){
  hem(j,j+1);
  hem((rows-1)*columns+j+1,(rows-1)*columns+j);
 }
 for(let i=0;i<rows-1;i++){
  hem((i+1)*columns,i*columns);
  hem((i+1)*columns-1,(i+2)*columns-1);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setIndex(ix);
 g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
 return g;
}

function sillGeometry(T){
 const p=[],ix=[];
 // The upward flange finishes behind the exposed sill, inside the painted
 // lower return. Its ends stop before the front and rear wheelhouses.
 const spans=[
  [-.81,.698,.198],[-.70,.814,.244],[-.46,.867,.221],[-.30,.874,.194],
  [-.05,.886,.234],[.26,.884,.245],[.53,.891,.241],[.68,.872,.228],[.78,.734,.206]
 ];
 for(const side of [-1,1]){
  const offset=p.length/3;
  spans.forEach(([z,w,height],i)=>{
   const [,width]=section(middle,z);
   p.push(side*(width-.055),trayHeight(middle,.94,z)+.007,z,
    side*(w-.017),height-.019,z,side*w,height,z);
   if(!i)return;
   for(let k=0;k<2;k++){
    const a=offset+(i-1)*3+k,b=a+1,c=a+3,d=c+1;
    if(side>0)ix.push(a,b,c,b,d,c);else ix.push(a,c,b,b,c,d);
   }
  });
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setIndex(ix);
 g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
 return g;
}

function fastenerGeometry(T){
 const p=[],ix=[],n=10;
 for(const [profile,anchors] of [
  [front,[.91,1.25,1.63,1.88]],[middle,[-.71,-.40,-.04,.30,.63]],[rear,[-1.04,-1.39,-1.75,-1.96]]
 ]){
  for(const z of anchors)for(const side of [-1,1]){
   const [,width]=section(profile,z);
   const u=.83,x=side*u*width,y=trayHeight(profile,u,z),start=p.length/3;
   p.push(x,y-.009,z);
   for(let i=0;i<n;i++){
    const a=i*Math.PI*2/n,c=Math.cos(a),s=Math.sin(a);
    p.push(x+.0105*c,y-.008,z+.0105*s,x+.015*c,y+.005,z+.015*s);
   }
   for(let i=0;i<n;i++){
    const a=start+1+i*2,b=start+1+(i+1)%n*2;
    ix.push(start,a,b,a,a+1,b,b,a+1,b+1);
   }
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setIndex(ix);
 g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
 return g;
}

export function fitUnderbody(T,parts){
 parts.push(
  [skinGeometry(T,front),'front-undertray'],
  [skinGeometry(T,middle),'centre-undertray'],
  [skinGeometry(T,rear),'rear-undertray'],
  [sillGeometry(T),'sill-return'],
  [fastenerGeometry(T),'undertray-fasteners']
 );
}
