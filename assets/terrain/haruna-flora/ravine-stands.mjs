// Young maples in the damp ravines, taller sugi along stable ridges and
// bamboo grass on collected soil. Locations use the actual survey mesh.
import { harunaRunoffDepth } from '../haruna-geology/runoff.mjs';
import { watershedHollow,watershedReach } from '../haruna-geology/watershed-plan.mjs';
import { harunaStrataBeds } from '../haruna-geology/strata-plan.mjs';
import { clearHarunaPlanting } from './reserves.mjs';

const mix=(a,b,t)=>a+(b-a)*t;
const random=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const banks=harunaStrataBeds.flatMap(([,beds])=>beds.map(([x,z,az,w,d])=>({
  x,z,c:Math.cos(az),s:Math.sin(az),w,d,
})));

// Centre, ellipse axes, rotation, share of cedar, range of tree heights,
// and density. Wide exposed benches retain grass; sheltered bowls carry
// tightly grouped regeneration. Positions remain world-space through bends.
const stands=[
  [-222,319,37,15,.18,.25,6.7,12.1,.45],[-167,340,39,17,.19,.46,8.6,16.6,.62],
  [-105,328,33,14,.03,.62,10.4,17.2,.58],
  [12,250,54,22,.06,.83,11.2,22.1,.79],[77,252,43,24,.19,.72,10.4,20.2,.74],
  [91,174,41,22,-.26,.61,9.4,20.1,.67],[43,176,30,12,.25,.42,7.0,15.1,.58],
  [13,157,38,16,-.12,.46,7.2,14.1,.69],[96,183,41,22,.15,.74,10.6,21.2,.72],
  [-221,52,35,18,-.36,.71,10.4,19.7,.74],[-206,-22,37,17,.30,.28,6.4,13.7,.67],
  [-172,-44,35,15,-.18,.35,6.6,13.1,.63],
  [95,19,33,18,-.14,.33,6.2,13.1,.72],[148,26,38,17,.21,.44,6.5,15.4,.79],
  [181,43,38,24,.07,.62,7.5,17.4,.74],
  [292,-97,29,14,1.49,.53,7.0,15.3,.56],[281,-44,36,19,1.29,.43,6.1,14.2,.69],
  [280,-12,33,18,1.42,.59,7.6,17.5,.68],[301,30,37,16,1.35,.62,8.2,19.2,.67],
  [449,79,34,22,1.44,.69,9.2,20.1,.75],[455,123,42,20,1.47,.76,10.5,21.6,.75],
  [446,172,43,22,1.64,.66,8.4,18.1,.68],[425,213,40,22,1.38,.55,7.5,18.2,.58],
  [330,118,33,16,1.69,.77,9.5,17.4,.65],[307,167,37,19,2.02,.62,7.5,16.6,.71],
  [287,201,36,18,1.79,.47,7.4,17.1,.69],
  [-41,245,40,18,.03,.35,7.0,14.8,.62],[-9,261,43,20,.10,.64,9.4,20.2,.75],
  [-141,104,36,15,.12,.57,8.4,17.3,.69],[-117,122,40,18,.11,.72,10.7,20.3,.77],
  [-84,109,39,17,-.03,.38,7.7,14.4,.73],[-51,114,33,17,.12,.54,9.1,17.7,.65],
  [-205,25,27,16,1.48,.56,8.0,16.5,.71],[-181,-22,31,18,1.34,.32,7.2,13.2,.64],
  [-135,32,31,10,.09,.36,7.4,14.3,.75],[-101,35,36,11,.08,.48,7.8,16.3,.73],
  [-63,33,37,10,.13,.63,9.5,17.1,.77],[-33,36,38,12,.15,.58,8.6,16.7,.70],
  [-135,-31,32,17,-.21,.27,7.7,15.1,.65],[-102,-23,33,13,.10,.37,8.1,17.6,.70],
  [-74,-38,37,19,.11,.64,11.7,21.2,.71],[-36,-40,38,19,-.11,.78,11.2,22.0,.76],
  [-9,-31,30,18,.04,.69,10.4,19.8,.60],[22,-35,34,17,.29,.33,7.2,14.8,.64],
  [53,-24,38,16,.09,.29,6.6,14.0,.70],
  [-115,42,25,8,.07,.45,7.4,13.3,.75],[-80,43,27,8,.06,.48,8.2,15.1,.74],
  [-44,44,31,8,.09,.65,9.2,17.6,.76],[-9,43,32,8,.18,.63,8.1,16.2,.72],
  [35,46,29,10,.13,.42,7.2,14.2,.67],[65,47,30,12,.18,.57,7.8,17.5,.72],
  [-55,28,20,12,.07,.31,5.8,11.2,.71],[40,34,23,13,.15,.34,6.7,13.2,.73],
  [103,33,37,18,.35,.24,7.8,15.1,.74],[131,48,36,17,.26,.45,8.7,17.1,.78],
  [157,38,32,16,-.13,.30,7.5,15.6,.72],[180,51,41,22,.14,.53,9.7,20.1,.71],
  // Lower traverse. Tall sugi on mature ridge soils, younger maples in
  // the protected drainage bowls and on the opposite valley shoulder.
  [31,39,21,11,-.07,.75,9.2,18,.74],[100,39,45,17,-.10,.68,9.7,19,.79],
  [174,27,34,17,-.64,.65,10.7,21,.81],[126,-24,32,14,3.28,.85,11.2,22,.81],
  [81,-106,41,19,3.19,.32,7.7,15,.68],[6,-111,28,19,3.27,.46,8.7,17,.72],
  [-78,-45,33,21,3.43,.40,8.7,17,.73],[-134,-66,37,17,3.73,.56,9.2,18,.76],
  [-190,-130,33,15,4.66,.77,11.2,22,.84],[-62,-143,34,17,-.29,.61,9.7,19,.71],
  [0,-146,53,22,-.34,.76,11.2,22,.81],[58,-181,45,18,-.41,.31,9.2,18,.74],
  [106,-211,32,17,-.46,.43,8.7,17,.69],[154,-223,50,23,-.34,.78,11.7,23,.82],
  [175,-320,32,16,-.23,.47,8.7,17,.79],[269,-323,43,20,.25,.74,10.2,20,.83],
  [362,-284,56,21,.77,.65,11.7,23,.77],[401,-239,41,21,1.08,.83,12.2,24,.81],
  [-211,-206,39,19,-.49,.77,11.2,21.5,.87],[-184,-232,35,21,-.76,.49,8.1,16.8,.83],
  [-160,-275,37,21,-.42,.84,11.3,22.6,.89],[-105,-278,32,19,.07,.63,9.4,19.2,.85],
  [208,-339,41,21,-.37,.58,10.1,19.8,.86],[322,-365,43,24,.17,.82,12.4,23.1,.84],
  [372,-322,49,23,.61,.78,10.8,22.3,.84],[420,-262,40,22,.67,.80,11.7,24.1,.84],
  [386,-161,43,19,.84,.62,8.3,18.8,.79],[424,-146,46,22,.43,.86,12.5,24.2,.85],
  // Behind the viewing glade the wooded shoulder rises across several
  // road legs. Root older cedar groups on the benches, with shorter oaks
  // on the eroded ridge and in the sheltered toe below it.
  [223,-211,37,14,.08,.82,13.4,22.5,.76],[265,-185,38,21,.52,.43,8.1,16.8,.75],
  [301,-195,29,14,1.09,.34,7.2,15.4,.84],[322,-162,24,14,1.31,.72,10.7,20.3,.78],
  [247,-150,47,17,.67,.48,9.9,15.7,.71],[266,-117,34,21,.76,.81,12.2,19.7,.75],
  [-110,309,34,13,-.05,.60,8.8,16.4,.72],[-137,253,42,16,-.11,.76,11.2,19.0,.83],
  [-21,106,32,11,-.13,.51,9.7,14.4,.76],[26,98,34,13,-.13,.77,10.2,17.7,.84],
  [364,206,18,14,1.04,.54,8.6,16.2,.62],[389,240,27,14,1.33,.69,9.5,15.2,.72],
];

export function clearStrataPlanting(x,z) {
  const bankReach=watershedReach(x,z);
  if (bankReach>.62&&watershedHollow(x,z)<3.4) return false;
  return harunaRunoffDepth(x,z)<2.8 && !banks.some(bed=>{
    const dx=x-bed.x,dz=z-bed.z;
    if (Math.abs(dx)>bed.w+bed.d || Math.abs(dz)>bed.w+bed.d) return false;
    const u=(dx*bed.c+dz*bed.s)/(.68*bed.w);
    const v=(dz*bed.c-dx*bed.s)/(.52*bed.d);
    return u*u+v*v<1;
  });
}

export function growHarunaRavineStands(track,ground,datum,index,lowIndex) {
  const stems=[],undergrowth=[],rng=random(325057);
  for(const [cx,cz,length,width,heading,cedar,young,old,density] of stands) {
    const c=Math.cos(heading),s=Math.sin(heading);
    for(let i=0;i<30;i++) {
      const a=2.39996*i+.47*rng(),r=Math.sqrt((i+.48)/30);
      const u=Math.cos(a)*length*r,v=Math.sin(a)*width*r;
      const x=cx+c*u-s*v,z=cz+s*u+c*v;
      const canopy=i<23;
      const d=datum.near(x,z).d;
      if (d<track.width+(canopy?9.6:5.9) || d>137 || !clearStrataPlanting(x,z)) continue;
      const p=track.project(x,z);
      if (!clearHarunaPlanting(p.s,p.lateral,canopy?4.6:1.1)) continue;
      const y=ground(x,z),w=ground(x-1.6,z),e=ground(x+1.6,z);
      const a0=ground(x,z-1.6),b=ground(x,z+1.6);
      const dx=(e-w)/3.2,dz=(b-a0)/3.2,grade=Math.hypot(dx,dz);
      const hollow=(w+e+a0+b)*.25-y;
      if (grade>1.03 || y<p.y-8 || y>p.y+77) continue;
      const growth=Math.min(1,density+.14*Math.sin(.117*x-.12*z)+.23*hollow);
      if (rng()>growth) continue;
      if (canopy) {
        const broadleaf=rng()>cedar+.09*grade;
        const h=mix(young,old,rng()**.73)*(broadleaf?.86:1);
        if (!index.add(x,z,4.6+.16*h)) continue;
        const foot=Math.min(y,ground(x-.53,z),ground(x+.53,z),ground(x,z-.53),ground(x,z+.53));
        const tint=broadleaf?(i%3===0?0xbdcca4:0xb4bf99):0xafc2a2;
        stems.push([x,foot-.094,z,h,mix(.79,1.08,rng()),broadleaf,6.283*rng(),tint,broadleaf?i%3:i%6===0?6:5]);
        lowIndex.add(x,z,1.26);
      } else if (hollow>-.26 && lowIndex.add(x,z,1.31)) {
        const bamboo=cedar<.64;
        const height=bamboo?mix(.49,.90,rng()):mix(1.50,3.24,rng());
        undergrowth.push({x,y:y-.071,z,height,aspect:mix(.81,1.19,rng()),bamboo,
          yaw:6.283*rng(),variant:i%3,young:i%3===1,dx,dz});
      }
    }
  }
  return {stems,undergrowth};
}
