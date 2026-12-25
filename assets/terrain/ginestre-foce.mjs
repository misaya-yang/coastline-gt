import {erodeFoceBackwall} from './ginestre-foce-approach.mjs';

// The Foce is a drowned valley. Its inner beach and two rock shoulders share the
// main sea datum. The graded channel opens westward beyond the drivable ribbon.
export const foceLowWater=-17;
const clamp=x=>Math.max(0,Math.min(1,x));
function smooth(a,b,x){const t=clamp((x-a)/(b-a));return t*t*(3-2*t);}
const reach=[-554,-376];
function pocket(z){
 const v=Math.abs((z+461)/94);
 return -65-141*Math.pow(v,1.68)+3.9*Math.sin((z+451)*.064)+2.4*Math.sin((z+433)*.133);
}

function foceHeadland(x,z,height){
 if(x< -344||x> -104||z< -593||z> -466)return height;
 const u=(-x-104)/240;
 const axis=-560+65*u+5.5*Math.sin(6.8*u);
 const cross=z-axis;
 const width=(cross<0?34:27)*(1-.24*u);
 const profile=1-smooth(.16,1.16,Math.abs(cross)/width);
 const reach=smooth(0,.20,u)*(1-smooth(.76,1,u));
 if(!profile||!reach)return height;
 const ribs=1.9*Math.sin(.099*x+.049*z)+1.3*Math.sin(.17*x-.27*z);
 const crest=19.0+6.7*Math.sin(Math.PI*u)-9.5*u+ribs;
 const bedding=2.1*Math.sin(profile*26+.037*x)*smooth(.08,.58,profile);
 const top=foceLowWater-4.4+(crest-foceLowWater+4.4)*profile+bedding;
 return height+Math.max(0,top-height)*reach;
}

function foceOuterSpur(x,z,height){
 if(x< -391||x> -275||z< -552||z> -411)return height;
 const dx=x+294,dz=z+529;
 const distance=-.54*dx+.842*dz;
 const cross=.842*dx+.54*dz-4*Math.sin(distance*.083);
 const w=21-11*smooth(21,105,distance);
 const taper=smooth(-13,13,distance)*(1-smooth(109,126,distance));
 const ridge=(1-smooth(.10,1.36,Math.abs(cross)/w))*taper;
 if(ridge<=0)return height;
 const crest=39-18*smooth(8,103,distance);
 const beds=1.8*Math.sin(.35*cross+.13*distance)+1.2*Math.sin(.36*distance);
 const top=foceLowWater-4+(crest+beds)*ridge;
 return height+Math.max(0,top-height)*smooth(.006,.21,ridge);
}

function foceNorthernLedges(x,z,height){
 if(x< -341||x> -233||z< -345||z> -204)return height;
 const reach=smooth(-345,-315,z)*(1-smooth(-231,-204,z));
 const edge=-284+8.2*Math.sin((z+279)*.042)+4.4*Math.sin((z+288)*.096);
 const d=x-edge;
 const toe=foceLowWater-4.3+6.8*smooth(-11,11,d);
 const rockFace=17*smooth(6,35,d)+4.4*smooth(28,49,d);
 const bedding=1.8*Math.sin(d*.39-z*.043)*smooth(5,27,d);
 const weight=reach*smooth(-341,-314,x)*(1-smooth(-256,-233,x));
 return height+(toe+rockFace+bedding-height)*weight;
}

function foceShoreProfile(x,z,height,roadDistance,width){
 if(roadDistance<=width+7)return height;
 height=foceOuterSpur(x,z,height);
 height=foceNorthernLedges(x,z,height);
 if(x< -323||x>12||z<=reach[0]||z>=reach[1])return foceHeadland(x,z,height);
 const spread=smooth(reach[0],-538,z)*(1-smooth(-411,reach[1],z));
 const verge=smooth(width+7,width+20,roadDistance);
 const inshore=x-pocket(z);
 const beach=foceLowWater-2.7+2.7*smooth(-10,0,inshore);
 const toe=19.8*smooth(-1,57,inshore)+.20*Math.max(0,inshore-52);
 const scree=.53*Math.sin(.114*z+.19*x)*smooth(3,37,inshore);
 const townShoulder=smooth(-154,-104,x)*smooth(-454,-430,z)*(1-smooth(-422,-405,z));
 const laidBank=5.3*townShoulder;
 const lowered=height+Math.min(0,beach+toe+scree+laidBank-height)*spread*verge;
 return foceHeadland(x,z,lowered);
}

export function gradeFoceInlet(x,z,height,roadDistance,width){
 const surface=foceShoreProfile(x,z,height,roadDistance,width);
 return roadDistance<=width+7?surface:erodeFoceBackwall(x,z,surface);
}

// The older surveyed cape overlaps the mainland mesh. Trim its toe to the
// same profile before generating coastal tree roots and the reef mask.
export function gradeFoceCape(x,z,height){
 if(x< -322||x> -51||z< -544||z> -411)return height;
 const window=smooth(-322,-265,x)*(1-smooth(-102,-51,x))
  *smooth(-544,-507,z)*(1-smooth(-438,-411,z));
 const profile=foceShoreProfile(x,z,height,140,7);
 const clipped=height+Math.min(0,profile-height-1.65)*window;
 return erodeFoceBackwall(x,z,clipped);
}

// The base shoreline search spans a short band around the existing cliffs.
// Resample the new inlet where it extends farther inland. The same bed used by
// the quay foundations and the main terrain determines the shader's surf line.
export function resampleFoceShoreline(root,bed){
 const sea=root.getObjectByName('Open water / west facing coast');
 const strip=sea?.material?.uniforms?.coastT?.value;
 if(!strip?.image?.data)return;
 const {width,data}=strip.image;
 for(let i=0;i<width;i++){
  const z=-1500+3600*(i+.5)/width;
  if(z<= -593||(z>=reach[1]&&(z<= -345||z>= -204)))continue;
  let hi=12,lo=hi-8;
  // Enter the water from the mainland so a detached shelf never masks
  // the inner shore's depth. The main sea mesh remains at low water.
  while(lo> -410&&bed(lo,z)>foceLowWater){hi=lo;lo-=8;}
  if(bed(lo,z)>foceLowWater||bed(hi,z)<=foceLowWater)continue;
  for(let step=0;step<14;step++){
   const x=(lo+hi)*.5;
   if(bed(x,z)<=foceLowWater)lo=x;else hi=x;
  }
  const value=Math.round(clamp(((lo+hi)*.5+540)/620)*65535);
  data[i*4]=value>>8;data[i*4+1]=value&255;
 }
 strip.needsUpdate=true;
}
