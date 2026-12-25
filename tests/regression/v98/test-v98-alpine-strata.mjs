import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {buildAlpineStrata,decodeAlpineStrata} from '../../../assets/terrain/alpine-strata/loader.mjs';
import {alpineCirqueSurface,decodeAlpineCirques} from '../../../assets/terrain/alpine-cirques/loader.mjs';

const terrainFile=file=>Uint8Array.from(gunzipSync(readFileSync(new URL(`../../../assets/terrain/${file}`,import.meta.url)))).buffer;
const track=createTrack(T,null,{circuitId:'alpine',layout:'grand'});
const datum={near(x,z){return {d:Math.abs(track.project(x,z).lateral)};}};
const ground=(x,z)=>41+x*.047-z*.056+Math.sin(x*.053+z*.062)*1.33;
const forms=[],displayed=[];
for(const [tier,step] of [['high',4],['low',8]]){
  const raw=terrainFile(`alpine-strata/limestone-${tier}.bin.gz`);
  const pack=decodeAlpineStrata(raw);
  assert.throws(()=>decodeAlpineStrata(raw.slice(0,512)),/Invalid|Truncated/);
  forms.push(pack);
  const tiles=decodeAlpineCirques(T,terrainFile(`alpine-cirques/cirques-${tier}.geo.gz`),ground);
  const surface=alpineCirqueSurface(tiles,ground,step);
  const sites=buildAlpineStrata(T,pack,track,surface,datum,{},tier==='low');
  const stations=new Set(),woodStations=new Set(),snowStations=new Set(),cutStations=new Set(),shelfCuts=new Set();
  const ascentScans=new Set(),returnScans=new Set(),finalScans=new Set();
  for(const {s,geometry} of sites){
    const {position,limestoneEdge,uv}=geometry.attributes;
    let buried=0,exposed=0;
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),z=position.getZ(i),y=position.getY(i);
      const depth=y-surface(x,z);
      assert(datum.near(x,z).d>track.width+2.8,'No photographed ledge reaches the road shoulder');
      if(limestoneEdge.getX(i)===0){
        assert(depth<-.267&&depth>-.273,'Exposed scans blend into the actual ground across their edges');
        buried++;
      }else if(depth>.76)exposed++;
      assert(uv.getX(i)>=0&&uv.getX(i)<=1&&uv.getY(i)>=0&&uv.getY(i)<=1);
    }
    assert(buried>5&&exposed>5,'A slab preserves an embedded edge and protruding original profile');
    if(s<1450)ascentScans.add(Math.floor((s-640)/125));
    else if(s>=8240)finalScans.add(Math.floor((s-8240)/75));
    else if(s>=7300)returnScans.add(Math.floor((s-7300)/125));
    else if(s>=5650)snowStations.add(Math.floor((s-5650)/185));
    else if(s>=4470)stations.add(Math.floor((s-4470)/190));
    else woodStations.add(Math.floor((s-2810)/240));
  }
  let firn=0,scree=0,shelfScree=0,woodlandFirn=0,ascentRock=0,ascentFirn=0,maxAscentLift=0;
  for(const {attributes:{position,alpineBedwork,alpineSediment}} of tiles)for(let i=0;i<position.count;i++){
    if(alpineBedwork.getY(i)<.39)continue;
    const x=position.getX(i),z=position.getZ(i),p=track.project(x,z);
    const wooded=p.s>=2760&&p.s<=4427;
    const snowy=p.s>=5650&&p.s<=6790;
    if(p.s>=875&&p.s<=1670&&x>-385&&x<155&&z>315&&z<615){
      const relief=position.getY(i)-ground(x,z);
      assert(Math.hypot(x-p.x,z-p.z)>22,'The new schist walls retreat from both levels of the ascent road');
      if(relief>3&&alpineSediment.getX(i)>.52)ascentRock++;
      if(alpineSediment.getY(i)>.13)ascentFirn++;
      maxAscentLift=Math.max(maxAscentLift,relief);
      continue;
    }
    assert(wooded||snowy||p.s>=4435&&p.s<=5635,'The material stays on the wooded traverse, refuge cut and snowline');
    if(snowy)continue;
    if(wooded&&alpineSediment.getY(i)>.22){
      const setback=Math.hypot(x-p.x,z-p.z);
      if(setback>=40&&setback<=150)woodlandFirn++;
    }
    if(position.getY(i)-ground(x,z)>2.3){
      if(wooded){
        shelfCuts.add(Math.floor((p.s-2810)/240));
        if(alpineSediment.getZ(i)>.46)shelfScree++;
        continue;
      }
      cutStations.add(Math.floor((p.s-4470)/190));
      if(alpineSediment.getY(i)>.28)firn++;
      if(alpineSediment.getZ(i)>.48)scree++;
    }
  }
  assert(stations.size>=5&&cutStations.size>=5,'Photographed blocks and raised terrain share a continuous part of the refuge traverse');
  assert(firn>=8&&scree>=28,'Distinct gravel fans and pockets of late snow persist in both tiers');
  assert(woodStations.size>=6&&shelfCuts.size>=6&&shelfScree>=28,'Closer rock faces and scree fans extend through the wooded cut in both tiers');
  assert(woodlandFirn>=3,'Retain late snow above and behind the forest line in both geometry tiers');
  assert(finalScans.size>=3,'Buried outcrops anchor the wall of the terminal valley');
  assert(returnScans.size>=4,'Buried photographic ledges continue around the new return section');
  assert(snowStations.size>=5,'Scan ledges follow the open cirque into the lower forest approach');
  assert(ascentScans.size>=5&&ascentRock>=120&&ascentFirn>=4&&maxAscentLift>=12,
    'Real scans and rock beds span both early slope exposures and retain localized firn in each tier');
  displayed.push(sites);
}
assert(forms[1].every((p,i)=>p.indices.length<forms[0][i].indices.length*.27));
assert(displayed[1].length<displayed[0].length&&displayed[1].length>=15);
console.log(`Alpine refuge strata, original glTF windows in both Blender tiers: ${displayed.map(s=>s.length).join('/')} seated scans`);
