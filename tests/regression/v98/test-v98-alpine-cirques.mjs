import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {decodeAlpineCirques,alpineCirqueSurface} from '../../../assets/terrain/alpine-cirques/loader.mjs';

const ground=(x,z)=>38+.032*x-.019*z;
const track=createTrack(T,null,{circuitId:'alpine',layout:'grand'});
const load=quality=>{
  const file=new URL(`../../../assets/terrain/alpine-cirques/cirques-${quality}.geo.gz`,import.meta.url);
  return Uint8Array.from(gunzipSync(readFileSync(file))).buffer;
};
const high=decodeAlpineCirques(T,load('high'),ground),low=decodeAlpineCirques(T,load('low'),ground);
const faces=tiles=>tiles.reduce((sum,geometry)=>sum+geometry.index.count/3,0);
assert(faces(low)<.33*faces(high));
assert.throws(()=>decodeAlpineCirques(T,load('high').slice(0,1000),ground),/Incomplete|Invalid/);

for(const [tiles,step] of [[high,4],[low,8]]){
  const surface=alpineCirqueSurface(tiles,ground,step),sectors=new Set();
  const vertices=new Map();
  let snow=0,rock=0,wet=0,shared=0,ridgeIce=0,snowlineFirn=0;
  const raisedPatches=new Set(),snowlineLedges=new Set(),outwashSectors=new Set();
  let gravelBars=0,dampChannels=0,upperFirn=0;
  let minValleyX=Infinity,maxValleyX=-Infinity,minValleyZ=Infinity,maxValleyZ=-Infinity;
  for(const shape of tiles){
    const {position,normal,alpineSediment,alpineBedwork}=shape.attributes;
    assert(position.count===alpineSediment.count&&alpineSediment.normalized);
    assert(normal.count===position.count&&normal.normalized);
    assert(alpineBedwork.count===position.count&&alpineBedwork.normalized);
    assert(shape.boundingSphere.radius<95);
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
      const rise=y-ground(x,z),p=track.project(x,z);
      const key=x+','+z,nx=normal.array[i*3],ny=normal.array[i*3+1],nz=normal.array[i*3+2];
      const n=(nx+128)*65536+(ny+128)*256+nz+128;
      if(vertices.has(key)){
        assert.equal(vertices.get(key),n,'Neighboring terrain tiles share normal directions at their borders');
        shared++;
      }else vertices.set(key,n);
      if(rise>.05){
        assert(Math.hypot(p.x-x,p.z-z)>=15.6,'Raised scenery stops beyond the road and railing');
        assert(Math.abs(surface(x,z)-y)<.002,'Vegetation and scenery sample the same raised geometry');
      }
      if(rise>1.5&&Math.abs(p.lateral)<92)sectors.add(Math.floor(p.s/410));
      if(rise>2&&alpineSediment.getY(i)>.48)snow++;
      if(rise>4&&alpineSediment.getX(i)>.52)rock++;
      if(rise>1&&alpineSediment.getW(i)>.60)wet++;
      if(p.s<2760&&rise>2&&alpineBedwork.getX(i)>.43){
        raisedPatches.add(Math.floor((p.s-1440)/150));
        if(alpineSediment.getY(i)>.43)ridgeIce++;
      }
      if(p.s>=5650&&p.s<=6790&&rise>1.2&&alpineBedwork.getX(i)>.15){
        snowlineLedges.add(Math.floor((p.s-5650)/187));
        if(alpineSediment.getY(i)>.30)snowlineFirn++;
      }
      if(z>0&&alpineBedwork.getZ(i)>.12){
        assert(Math.hypot(p.x-x,p.z-z)>32,'The glacial deposits stop outside every road approach');
        assert(shape.userData.distantValley);
        outwashSectors.add(Math.floor(x/168)+','+Math.floor(z/168));
        minValleyX=Math.min(minValleyX,x);maxValleyX=Math.max(maxValleyX,x);
        minValleyZ=Math.min(minValleyZ,z);maxValleyZ=Math.max(maxValleyZ,z);
        if(rise>1.7&&alpineSediment.getW(i)<.44)gravelBars++;
        if(rise>.32&&alpineSediment.getW(i)>.66)dampChannels++;
        if(rise>1&&z>1130&&alpineSediment.getY(i)>.12)upperFirn++;
      }
    }
  }
  assert(shared>300,'Reject split normals along terrain seams even when positions agree');
  assert(sectors.size>=18,`The sculpt should cover successive landforms across the real 8.5 km alignment (${sectors.size}/21)`);
  assert(snow>=120&&rock>=80&&wet>=80,'Both layouts preserve the relief and distinct site materials');
  assert(raisedPatches.size>=6&&ridgeIce>=7,'The new col has raised, snow-bearing geometry in both resolutions');
  assert(snowlineLedges.size>=5&&snowlineFirn>=5,'The lower snowline includes raised bedwork and recessed firn in both geometry tiers');
  assert(outwashSectors.size>=28&&maxValleyX-minValleyX>=1000&&maxValleyZ-minValleyZ>=1100);
  assert(gravelBars>=2500&&dampChannels>=300&&upperFirn>=3,
    'Both geometry tiers contain continuous stage-scale outwash, separate raised bars, damp channels and upper firn');
  // The north cut's measured grade originally cut through this thin
  // mantle in both tiers. Keep the entire exposed seam seated above it.
  for(const [x,z] of [[30,550],[24,552],[20,554],[16,556],[8,558],[0,560]]){
    const cover=surface(x,z)-ground(x,z);
    assert(cover>.73&&cover<1.58,'The colluvial mantle covers the old bed without forming a second wall');
  }
  // The descent deposits must cover the original darker surface where
  // the low alder terrace joins the incised schist on the opposite hill.
  for(const [x,z] of [[227.65,-811.32],[228,-812],[230,-814]]){
    assert(surface(x,z)-ground(x,z)>.67,'Keep a continuous rooted surface through the woodland contact');
  }
  for(let s=8;s<track.length;s+=10){
    const p=track.sample(s);
    for(const side of [-1,0,1]){
      const d=(track.width+2.4)*side,x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
      assert.equal(surface(x,z),ground(x,z),'The artwork does not cover the driving surface or shoulder');
    }
  }
}
console.log(`Alpine Blender cirques: ${high.length}/${low.length} stitched tiles, ${faces(high)}/${faces(low)} high/low geometric faces`);
