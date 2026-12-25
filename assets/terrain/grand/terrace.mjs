// Original Coastline GT mesh. The local sandstone, rubble infill and battered
// face follow the Cinque Terre field description and park photography.
// https://www.parconazionale5terre.it/page.php?id=103
// https://www.parconazionale5terre.it/Egallery_dettaglio.php?id=25288
// Visual references: park archive. The shared CC0 scans are Rock Face
// (Greg Zaal, Dario Barresi) and Grass Path 3 (Rob Tuytel), both at Poly Haven.
// https://polyhaven.com/a/rock_face · https://polyhaven.com/a/grass_path_3
import {rubbleFace,sealMasonry,stoneBuffer,stoneMaterial} from '../../track/ginestre-masonry.mjs';
import {canLoadCoastal,coastalTexture} from '../coastal-scans.mjs';
import {seeded,station} from './fabrication.mjs';

const start=3768,end=3809.6;
const clamp=(v)=>Math.min(1,Math.max(0,v));
const ease=(v)=>{const t=clamp(v);return t*t*(3-2*t);};

export async function terrace({T,track,root,ground,low,wet}){
 const stone=stoneMaterial(T),face=stoneBuffer(),scree=stoneBuffer();
 stone.color.setRGB(1.74,1.67,1.56);
 stone.envMapIntensity=.59;
 const dirt=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,
  roughness:wet?.77:.96,envMapIntensity:.28});
 const earth=new T.Color(0x7d735a),grass=new T.Color(0x676a4a),soil=new T.Color();
 const edge=(s)=>ease((s-start)/5)*ease((end-s)/6.0);
 const d=(s)=>-13.72+1.20*Math.sin((s-start)*.105)+.51*Math.cos((s-start)*.232);
 const terrain=(s,offset)=>{
  const [x,y,z]=station(track,s,d(s)+offset);
  return [x,ground(x,z),z,y];
 };
 const footing=(s)=>terrain(s,.18)[1]-.20;
 const rise=(s)=>{
  const crest=track.sample(s).y+1.17+.17*Math.sin((s-start)*.155);
  return .12+edge(s)*Math.max(0,Math.min(1.92,crest-footing(s)));
 };
 const point=(s,h,relief)=>{
  const [x,,z]=terrain(s,relief-.29*h+.045*Math.sin(s*.84));
  return [x,footing(s)+rise(s)*h,z];
 };
 rubbleFace(T,face,{start,end,pitch:low?.59:.47,height:1.4,rows:4,seed:16109,backed:true,
  heightAt:rise,point});
 sealMasonry(T,root,'Ginestre / aqueduct dry-stone revetment',face,stone,{shadow:!low});

 // Shoulder-facing foot and retained earth follow the exact rendered grade.
 // The first and last few metres and the uphill edge are buried into it.
 const back=stoneBuffer(),cross=[.17,.51,.93,1.65,2.55,3.65,5.18,6.15];
 const count=low?41:73;
 for(let i=0;i<=count;i++){
  const s=start+(end-start)*i/count, crest=point(s,1,0)[1];
  const row=back.p.length/3,weight=edge(s);
  for(const [j,width] of cross.entries()){
   const [x,bed,z]=terrain(s,-width-(j?Math.sin(s*.37)*width*.055:0));
   const grain=Math.sin(s*.95+width*1.4)*Math.cos(s*.23-width*2.2);
   const slope=(1-ease((width-.43)/5.7))*weight;
   const filled=crest-.078+.073*width+.041*grain;
   back.p.push(x,bed+(filled-bed)*slope-.052,z);
   soil.copy(earth).lerp(grass,Math.min(.94,.41+width*.073+grain*.21));
   back.c.push(soil.r,soil.g,soil.b);back.u.push(x*.237+z*.033,z*.236-x*.033);
   if(i&&j){const a=row+j,b=a-cross.length;back.i.push(b-1,b,a,b-1,a,a-1);}
  }
 }
 sealMasonry(T,root,'Ginestre / tapered aqueduct backfill',back,dirt);

 const rnd=seeded(83041),tint=new T.Color();
 const colours=[0x918b76,0x777366,0x9e917c,0x706f60,0x958874];
 for(let i=0;i<(low?56:132);i++){
  const s=start+1+rnd()*(end-start-2),offset=.18+1.43*rnd()**2;
  const [x,base,z]=terrain(s,offset),radius=.023+.145*rnd()**2.2;
  const index=scree.p.length/3,phase=rnd()*Math.PI*2;
  tint.setHex(colours[Math.floor(rnd()*colours.length)]);
  for(let j=0;j<=5;j++){
   const a=phase+j*Math.PI*2/5,r=radius*(.65+rnd()*.66);
   const y=j===5?base+radius*(.44+rnd()*.37):base-.021+.024*rnd();
   const px=j===5?x+radius*.22:x+Math.cos(a)*r,pz=j===5?z-radius*.15:z+Math.sin(a)*r;
   scree.p.push(px,y,pz);const shade=.61+rnd()*.42;
   scree.c.push(tint.r*shade,tint.g*shade,tint.b*shade);
   scree.u.push(px*.83,pz*.81);
   if(j<5)scree.i.push(index+j,index+5,index+(j+1)%5);
  }
 }
 sealMasonry(T,root,'Ginestre / weathered apron chips',scree,stone);
 if(canLoadCoastal()){
  // Existing CC0 coastal-path tile. The fill fades below terrain on all sides.
  try{dirt.map=await coastalTexture(T,'path-color.webp',true,true);dirt.color.setScalar(1.12);dirt.needsUpdate=true;}
  catch{dirt.needsUpdate=true;}
 }
}
