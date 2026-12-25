import {ravineData,ravineGrid} from './ravine-field.mjs';
import {ravineData as upperData,ravineGrid as upperGrid} from './upper-ravine-field.mjs';
import {ravineData as gorgeData,ravineGrid as gorgeGrid} from './gorge-field.mjs';
import {ravineData as westData,ravineGrid as westGrid} from './west-ravine-field.mjs';
import {ravineData as eastData,ravineGrid as eastGrid} from './east-basin-field.mjs';
import {ravineData as hairpinData,ravineGrid as hairpinGrid} from './upper-hairpin-field.mjs';
import {ravineData as pineData,ravineGrid as pineGrid} from './pine-valley-field.mjs';

function reliefField({left,front,step,nx,nz,scale=12},data){
 const heights=new Uint8Array(nx*nz).fill(128);
 for(let cursor=0,position=0;cursor<data.length;){
  const block=data.charCodeAt(cursor++);
  const count=(block&127)+1;
  if(block&128){
   position+=count;
  }else{
   for(let i=0;i<count;i++)heights[position++]=data.charCodeAt(cursor++);
  }
 }
 return (x,z)=>{
  const u=(x-left)/step,v=(z-front)/step;
  if(u<=0||v<=0||u>=nx-1||v>=nz-1)return 0;
  const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=j*nx+i;
  const south=(1-a)*heights[k]+a*heights[k+1];
  const north=(1-a)*heights[k+nx]+a*heights[k+nx+1];
  return ((1-b)*south+b*north-128)/scale;
 };
}
const lower=reliefField(ravineGrid,ravineData);
const upper=reliefField(upperGrid,upperData);
const gorge=reliefField(gorgeGrid,gorgeData);
const west=reliefField(westGrid,westData);
const east=reliefField(eastGrid,eastData);
const hairpin=reliefField(hairpinGrid,hairpinData);
const pines=reliefField(pineGrid,pineData);
const ease=value=>{
 const t=Math.max(0,Math.min(1,value));
 return t*t*(3-2*t);
};

// Both triangle lattices read the same earthwork, with setback calculated
// from the actual closest leg so the new banks never touch either verge.
export function harunaRavineRelief(x,z,lateral){
 const firstBrow=ease((x-33)/10)*ease((107-x)/15)*ease((z-21.5)/3.5)*ease((43-z)/6);
 const verge=24-3.4*firstBrow;
 const lowerRise=lateral>verge?lower(x,z)*ease((lateral-verge)/7):0;
 const outside=ease((x-148)/12)*ease((205-x)/20)*ease((z-218)/27)*ease((288-z)/18);
 const uphill=ease((-82-x)/14)*ease((x+175)/20)*ease((z-200)/12)*ease((252-z)/16);
 const upperVerge=24-4.4*Math.max(outside,uphill);
 const lowerBend=ease((x-147)/14)*ease((219-x)/17)*ease((z+30)/7)*ease((10-z)/8);
 const gorgeVerge=24-3.4*Math.max(firstBrow,lowerBend);
 const gorgeRise=lateral>gorgeVerge?gorge(x,z)*ease((lateral-gorgeVerge)/5):0;
 // The straight gullies on the upper switchbacks start in set-back toes
 // on either side of the preserved road triangle envelope.
 const upperRise=lateral>upperVerge?upper(x,z)*ease((lateral-upperVerge)/5):0;
 const returnToe=ease((-314-x)/12)*ease((x+391)/12)*ease((z-261)/18)*ease((374-z)/13);
 const eastBrow=ease((x-179)/17)*ease((251-x)/18)*ease((z-316)/13)*ease((372-z)/7);
 const weirMouth=ease((x+101)/7)*ease((-76-x)/9)*ease((z-412)/9)*ease((434-z)/8);
 const closingBrow=ease((x+387)/12)*ease((-279-x)/16)*ease((z-218)/18)*ease((310-z)/13);
 const cliffFan=ease((x+378)/8)*ease((-341-x)/7)*ease((z-289)/10)*ease((329-z)/9);
 const westVerge=24-Math.max(3.4*Math.max(returnToe,eastBrow),5.2*weirMouth,5.7*closingBrow,5.1*cliffFan);
 const westRise=lateral>westVerge?west(x,z)*ease((lateral-westVerge)/5):0;
 const firstCut=ease((x-282)/15)*ease((322-x)/13)*ease((z+114)/20)*ease((45-z)/20);
 const turnCut=ease((x-301)/17)*ease((450-x)/20)*ease((z-116)/15)*ease((221-z)/20);
 const endCut=ease((x-323)/15)*ease((430-x)/16)*ease((z-338)/12)*ease((429-z)/23);
 const eastVerge=24-5.1*Math.max(firstCut,turnCut,endCut);
 const eastRise=lateral>eastVerge?east(x,z)*ease((lateral-eastVerge)/4.8):0;
 const hairpinRise=lateral>24?hairpin(x,z)*ease((lateral-24)/5):0;
 const lowerCut=ease((x+126)/13)*ease((153-x)/18)*ease((z-146)/10)*ease((205-z)/11);
 // Preserve the two invert seats and the old cross-slope bore that supplies them.
 // These collars include the corners of the coarser rendered triangles.
 const firstDrain=ease((x-17)/7)*ease((61-x)/11)*ease((z-129)/15)*ease((185-z)/16);
 const secondDrain=ease((x-54)/4)*ease((83-x)/8)*ease((z-130)/7)*ease((171-z)/8);
 const bore=ease((x-37)/10)*ease((79-x)/16)*ease((z-153)/14)*ease((201-z)/17);
 const pineVerge=24-3.7*lowerCut;
 const retained=Math.max(firstDrain,secondDrain,bore);
 const pineRise=lateral>pineVerge?pines(x,z)*ease((lateral-pineVerge)/4.6)*(1-retained):0;
 return lowerRise+upperRise+gorgeRise+westRise+eastRise+hairpinRise+pineRise;
}
