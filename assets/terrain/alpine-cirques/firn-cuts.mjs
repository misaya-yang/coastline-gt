import {firnSections} from './firn-data.mjs';

// Snow surviving the spring clearance. The northern trough holds deeper
// deposits than the windward lift road at the second saddle. The classic
// loop is down below the upper hairpins and has no roadside snow cut.
const patches=[
 // start, end, side, depth scale, phase
 [1422,1517, 1,.57,12],[1554,1631,1,.84,38],[1680,1886,1,1.71,68],
 [1903,1982, 1,1.37,323],[1991,2032,1,1.88,52],[2130,2210,1,.73,58],
 [1593,1644,-1,.62,82],[1704,1766,-1,1.16,710],[1795,1868,-1,1.02,54],
 [1877,1952,-1,.84,341],[2005,2032,-1,1.24,434],[2126,2282,-1,.88,53],
 [5360,5427, 1,.41,128],[5531,5610,-1,.77,98],[5661,5789,-1,.97,275],
 [5690,5733, 1,.56,44],[5755,5818,1,.46,912],[5880,5941,-1,.49,67]
];
const sat=t=>Math.min(1,Math.max(0,t));
const smooth=t=>sat(t)**2*(3-2*sat(t));
const lerp=(a,b,t)=>a+(b-a)*t;
function hash(i){
 let n=Math.imul(i,0x45d9f3b);
 n=Math.imul(n^(n>>>16),0x45d9f3b);
 return ((n^(n>>>16))>>>0)/4294967296;
}
const field=t=>lerp(hash(Math.floor(t)),hash(Math.floor(t)+1),smooth(t-Math.floor(t)));

export function installFirnCuts(T,group,track,ground,snow,low){
 if(track.circuitId!=='alpine'||track.layout!=='grand')return;
 const {knots,shapes,rows}=firnSections;
 const sample=low?[0,2,4,7,9,11,13,14]:knots.map((_,k)=>k);
 const n=sample.length,step=low?2:1;
 for(const [start,end,side,depth,phase] of patches){
  const points=[],indices=[],color=[],uv=[];
  let s=start,prev=-1;
  for(let section=phase;s<end;section++){
   const form=shapes[Math.floor(hash(section*37)*shapes.length)];
   const run=Math.min(end-s,9+14*hash(section*281));
   for(let q=s===start?0:step;q<rows;q+=step){
    const u=s+run*q/(rows-1),p=track.sample(u),i=points.length/3;
    const ax=side*Math.cos(p.yaw),az=-side*Math.sin(p.yaw);
    const edge=field(u*.038+phase),sluice=field(u*.19-phase);
    const aperture=smooth(Math.min(u-start,end-u)/(6+13*edge));
    const lee=field(u*.011+phase);
    const collapse=smooth((.48-sluice)/.39)*smooth((.94-lee)*2.6);
    const bank=field(u*.073-phase*1.31);
    const h=depth*(.26+.51*lee+.43*bank+.27*field(u*.217+phase))*(1.-collapse*.98)*aperture;
    const toe=track.width+2.19+1.13*edge+.67*sluice;
    const spread=(.61+.47*lee+.27*depth)*(.62+.38*aperture);
    // Intersect real ground along the toe and back edge. Never substitute
    // road elevation for either contact on a steep cross-slope.
    const near=ground(p.x+ax*toe,p.z+az*toe);
    const far=ground(p.x+ax*(toe+3.52*spread),p.z+az*(toe+3.52*spread));
    const base=Math.max(near,track.surfaceY(u,side*toe)-.26);
    let valid=track.hasRail(u,side)&&p.y>100;
    for(const k of sample){
     const a=2*(q*knots.length+k);
     const width=knots[k][0]+form[a]*.01;
     const z=knots[k][1]+form[a+1]*.01;
     const d=toe+width*spread,x=p.x+ax*d,y=p.z+az*d;
     const owner=track.project(x,y);
     if(Math.abs(owner.lateral)<track.width+2.05||Math.abs(owner.s-u)>6)valid=false;
     const bed=ground(x,y);
     const seat=lerp(base,far,smooth(width/3.52));
     const rise=lerp(seat,bed,.50)+z*h;
     const alt=k===0||k===knots.length-1?bed-.23:
      lerp(bed-.18,rise,smooth(h/.17));
     const ash=field(u*.61+k*.26+phase);
     const dirty=(1.-smooth((z-.18-.23*ash)/.74))*.82+.08*ash;
     const band=(k===4||k===5)?.26*sluice+.12*bank:0;
     const light=(.46+.29*edge+.14*ash)*(1.-band)*(.83+.17*smooth(z));
     points.push(x,alt,y);
     color.push(light*(.97-dirty*.68),light*(1.-dirty*.78),light*(1.05-dirty*.84));
     uv.push(width,u*.14);
    }
    if(valid&&prev>=0)for(let j=0;j<n-1;j++){
     const a=prev+j,b=i+j;
     if(side===1)indices.push(a,b,a+1,a+1,b,b+1);
     else indices.push(a,a+1,b,a+1,b+1,b);
    }
    prev=valid?i:-1;
   }
   s+=run;
  }
  if(!indices.length)continue;
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('color',new T.Float32BufferAttribute(color,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();
  const mesh=new T.Mesh(g,snow);
  mesh.name='Galibier / ploughed snow ridge '+start;
  mesh.castShadow=!low;mesh.receiveShadow=true;
  mesh.userData.firnBank={start,end,side};
  group.add(mesh);
 }
}
