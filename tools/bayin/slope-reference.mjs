// Export the actual game grade after the geological survey, floodplain,
// Blender terrace sheets and pass relaxation. Avoid feeding the new erosion
// back into itself when re-baking from a previously generated checkout.
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../vendor/three/build/three.module.js';
import {createTrack} from '../../src/world/track.mjs';
import {createTerrain} from '../../src/world/terrain.mjs';
import {bayinAlluvium} from '../../assets/terrain/bayin-alluvium.mjs';
import {decodeBayinReaches} from '../../assets/terrain/bayin-sculpted-reaches.mjs';
import {decodeBayinField,settleBayinPass} from '../../assets/terrain/bayin-landscape.mjs';

function layer(name){
 const bytes=gunzipSync(readFileSync(new URL('../../assets/terrain/bayin/'+name+'.bin.gz',import.meta.url)));
 return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
}
const classic=process.argv.includes('--classic');
const track=createTrack(T,null,{circuitId:'bayin',layout:classic?'classic':'grand'});
const terrain=createTerrain(T,new T.Scene(),track,{low:false});
const survey=decodeBayinField(layer('tianshan-field'),classic?null:layer('east-wall'),layer('tributaries'));
survey.measuredDrainage=true;
survey.alluvium=bayinAlluvium(track,survey,classic?null:decodeBayinReaches(layer('long-reaches')));
survey.fairSaddles=(axis,heights,positions,clearance)=>{
 if(!classic)settleBayinPass(axis,heights,positions,clearance);
 const head=Buffer.alloc(8);
 head.write('BYG1');
 head.writeUInt32LE(axis.length,4);
 const bytes=values=>Buffer.from(new Float32Array(values).buffer);
 writeFileSync(process.argv[2],Buffer.concat([head,bytes(axis),bytes(heights),bytes(clearance)]));
};
terrain.groundY.setSurvey(survey);
