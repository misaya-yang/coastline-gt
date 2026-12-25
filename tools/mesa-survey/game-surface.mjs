// Same engineering cut, survey, rock anchors and sun as the driver sees.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../vendor/three/build/three.module.js';
import {createTrack} from '../../src/world/track.mjs';
import {buildField} from '../../src/world/mesa/field.mjs';
import {cutStations} from '../../src/world/mesa/outcrops.mjs';
import {daylight} from '../../src/world/mesa/indirect.mjs';
import {decodeApron} from '../../assets/terrain/mesa-survey/apron.mjs';
import {decodeSurvey} from '../../assets/terrain/mesa-survey/survey.mjs';
import {decodeOutcrop,outcropCatalog} from '../../assets/terrain/mesa-outcrops/loader.mjs';

export const source=new URL('../../assets/terrain/',import.meta.url);
function read(name){
 const buf=gunzipSync(readFileSync(new URL(name,source)));
 return buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength);
}
const survey=decodeSurvey(read('mesa-survey/fruita-dem.bin.gz'));
survey.apron=decodeApron(read('mesa-survey/fruita-apron.bin.gz'));
export const track=createTrack(T,new T.Scene(),{circuitId:'desert',quickArt:true});
export const sun=new T.Vector3(...daylight.dir);
const scans=outcropCatalog.filter(a=>a.kind==='cliff').map(({id,kind,parts})=>({
 id,kind,geometry:decodeOutcrop(T,read('mesa-outcrops/'+parts[0].near))
}));
export const field=buildField(T,track,survey,sun,cutStations(track,scans));
