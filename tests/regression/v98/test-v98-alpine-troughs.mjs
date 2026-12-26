import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeAlpineCirques,alpineCirqueSurface,shadeAlpineFirn} from '../../../assets/terrain/alpine-cirques/loader.mjs';
import {decodeGalibierGrade} from '../../../assets/terrain/alpine-schist/loader.mjs';
import {alpineCuts,alpineHeadwall,decodeAlpineSurvey} from '../../../assets/terrain/alpine-survey.mjs';
import * as cleavage from '../../../assets/terrain/alpine-schist/cleavage.mjs';

const bytes=file=>Uint8Array.from(gunzipSync(readFileSync(new URL('../../../assets/terrain/'+file,import.meta.url)))).buffer;
const survey=decodeAlpineSurvey(bytes('alpine-galibier.elev.gz'));
const kit=cleavage.readCleavage(T,bytes('alpine-schist/jointed-limestone.bin.gz'));
for(const layout of ['grand','classic'])for(const low of [false,true]){
  const track=createTrack(T,null,{circuitId:'alpine',layout,quickArt:low});
  const base=createTerrain(T,new T.Scene(),track,{low,quickArt:low}).groundY;
  const grade=decodeGalibierGrade(bytes('alpine-schist/galibier-grading-'+(low?'compact':'full')+'.bin.gz'));
  base.setAlpineSurvey(survey,alpineCuts,alpineHeadwall,grade.elevation);
  const prefix=layout==='grand'?'cirques':'classic';
  const tiles=decodeAlpineCirques(T,bytes('alpine-cirques/'+prefix+'-'+(low?'low':'high')+'.geo.gz'),base.rendered);
  const surface=alpineCirqueSurface(tiles,base.rendered,low?8:4);
  if(layout==='grand'){
    // Traverse the actual visible divide across the basin from the Chiron
    // approach at 3.13 km. The previous mushrooms rose over 150 m at their
    // tips but dropped to 113 m in gaps between the independent deposits.
    const rim=[];
    for(let x=336;x<=488;x+=8){
      let peak=-Infinity;
      for(let z=110;z<=197;z+=4)peak=Math.max(peak,surface(x,z));
      rim.push(peak);
    }
    assert(Math.min(...rim)>126&&Math.max(...rim)>160,
      'The two spurs share a high sill across the full eastern basin');
    assert(rim.every((y,i)=>i===0||Math.abs(y-rim[i-1])<15),
      'A single sampled tooth must not replace the lee-side ridge');
    const crest=x=>rim[(x-336)/8];
    assert(crest(400)>crest(408)+6&&crest(432)>crest(448)+4&&crest(432)>170,
      'Keep the two offset fracture lips and the saddle between them above the east sill');
    let shelf=0;
    for(let z=-266;z<=-188;z+=4)for(let x=937;x<=1064;x+=8){
      if(surface(x,z)-base.rendered(x,z)>9)shelf++;
    }
    assert(shelf>140,'The forewall above the lift must carry a broad shelf in both tiers');
    // An oblique ray through the relief scan once left isolated spikes
    // taller than three metres in the snow at the 1.71 km switchback.
    for(let x=-207;x<=-197;x++)for(let z=676;z<=688;z++){
      const h=surface(x,z);
      assert(Math.max(Math.abs(h-surface(x+1,z)),Math.abs(h-surface(x,z+1)))<2.95,
        'The firn channel cannot jump between the two sheets of an overhang');
    }
  }
  const datum={near(x,z){const q=track.project(x,z);return {d:Math.hypot(q.x-x,q.z-z)};}};
  const placements=cleavage.alpineRockfallSites(T,track,datum,surface,kit,low);
  const sectors=new Set(),q=new T.Vector3(),rotation=new T.Euler();
  for(const {x,y,z,width,length,height,yaw,roll,pitch,form} of placements){
    const ground=surface(x,z);
    assert(ground>y&&ground-y<=height*.72,'Reject unseated or fully buried debris');
    assert(datum.near(x,z).d>track.width+6+length,'The full block clears the travelled shoulder');
    sectors.add(Math.floor(track.project(x,z).s/500));
    rotation.set(pitch,yaw,roll,'YXZ');
    const footprint=kit[form].userData.base;
    assert(footprint.length>=3);
    for(const [a,b,c] of footprint){
      q.set(a*width,b*height,c*length).applyEuler(rotation);
      assert(y+q.y<surface(x+q.x,z+q.z),'Each rotated underside is keyed into the rendered bed');
    }
  }
  assert(sectors.size>=(layout==='grand'?9:2),'Debris reaches the actual slope breaks along each layout');
  if(layout==='grand'&&!low){
    // In the rainy chase view a keyed rock read as floating because the
    // snow beneath it still received the full overcast sky irradiance.
    const socket=placements.find(p=>Math.hypot(p.x+158.74,p.z-676.83)<.05);
    assert(socket,'The visible shelf clast remains on its angled bed');
    const rock=new T.InstancedMesh(kit[socket.form],new T.MeshBasicMaterial(),1);
    const pose=new T.Object3D();
    pose.position.set(socket.x,socket.y,socket.z);
    pose.rotation.set(socket.pitch,socket.yaw,socket.roll,'YXZ');
    pose.scale.set(socket.width,socket.height,socket.length);
    pose.updateMatrix();
    rock.setMatrixAt(0,pose.matrix);
    shadeAlpineFirn(T,tiles,[rock]);
    let sheltered=0;
    for(const {attributes:{position,alpineClastContact:shade}} of tiles)for(let i=0;i<shade.count;i++){
      if(shade.getX(i)===0)continue;
      assert(Math.hypot(position.getX(i)-socket.x,position.getZ(i)-socket.z)<socket.length+1.3,
        'A local contact never darkens the other side of the snowbank');
      if(shade.getX(i)>.4)sheltered++;
    }
    assert(sheltered>=2,'The exposed lower edge shades the surrounding firn');
  }
}
console.log('Alpine hanging valley skyline, snow lip and embedded rockfall across both routes and tiers');
