#!/usr/bin/env node
// Offline metre-space exchange data for the playable classic and grand layouts.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {access, mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';
import * as T from '../vendor/three/build/three.module.js';
import {GAME_CATALOG, GAME_PROVIDERS} from '../src/catalog/game-catalog.mjs';
import {PRACTICE_SECTIONS} from '../src/race/practice.mjs';
import {grandRoute} from '../assets/track/grand-routes.mjs';
import {dressingProfile} from '../assets/track/road-finish.mjs';
import {regionalMaterialFiles} from '../assets/terrain/region-light.mjs';

const FORMAT = 'coastline-gt.alignment';
const VERSION = 1;
const REPO = new URL('../', import.meta.url);
const CONVENTIONS = {
  lengthUnit: 'metre', angleUnit: 'radian', axes: ['x', 'y-up', 'z'],
  heading: 'Forward vector is [sin(yaw), 0, cos(yaw)].',
  lateral: 'Positive offset is vehicle left and adds [cos(yaw), 0, -sin(yaw)] times offset.',
  chainage: 'Increasing along the lap, starting at zero and wrapping at length.',
};
const WIDE_AREA = {minX:-Number.MAX_VALUE, maxX:Number.MAX_VALUE, minZ:-Number.MAX_VALUE, maxZ:Number.MAX_VALUE};
const TRACK_SOURCE = 'src/world/track.mjs';
const CREDIT_INDEX = 'ASSET-CREDITS.md';
const ROAD_CREDITS = 'assets/track/asphalt/CREDITS.md';
const TERRAIN_CREDITS = {
  ginestre: ['assets/terrain/SOURCES.md', 'assets/terrain/ginestre-outcoast-CREDITS.md'],
  alpine: ['assets/terrain/alpine-survey-CREDITS.md', 'assets/terrain/alpine-schist/CREDITS.md'],
  desert: ['assets/terrain/desert-survey/CREDITS.md'],
  city: ['assets/terrain/port-industrial/SOURCES.md', 'assets/terrain/estuary-CREDITS.md'],
  forest: ['assets/terrain/woodland-v98/CREDITS.md'],
  akina: ['assets/terrain/haruna-CREDITS.md', 'assets/terrain/haruna-geology/CREDITS.md'],
  bayin: ['assets/terrain/bayin/README.md'],
};
const LANDSCAPE_SOURCE = {
  ginestre: 'assets/terrain/ginestre-outcoast.mjs',
  alpine: 'assets/terrain/alpine-survey.mjs',
  desert: 'assets/terrain/desert-survey/index.mjs',
  city: 'assets/terrain/region-light.mjs',
  forest: 'assets/terrain/alder-landscape.mjs',
  akina: 'assets/terrain/haruna-geology/elevation.mjs',
  bayin: 'assets/terrain/bayin-landscape.mjs',
};

function materialLayers(id) {
  if (id === 'ginestre') {
    return ['path', 'shore'].map(name => ({
      id: name,
      roles: [name === 'path' ? 'ground' : 'exposed-rock'],
      albedo: `assets/terrain/${name}-color.webp`,
      relief: `assets/terrain/${name}-surface.webp`,
    }));
  }
  const [primary, secondary] = regionalMaterialFiles(id);
  const layer = (name, ...roles) => ({
    id: name, roles,
    albedo: `assets/terrain/regions/${name}-albedo.webp`,
    relief: `assets/terrain/regions/${name}-relief.webp`,
  });
  const layers = [layer(primary, 'ground')];
  if (id === 'desert') return [...layers,layer(secondary,'secondary-ground','exposed-rock')];
  if (id !== 'city') layers.push(layer(secondary,'secondary-ground'));
  if (id === 'akina') {
    layers.push({id:'bedrock', roles:['exposed-rock'], albedo:'assets/terrain/regions/bedrock-albedo.webp',
                 normal:'assets/terrain/regions/bedrock-normal.webp'});
  } else {
    layers.push(layer('desert2', 'exposed-rock'));
  }
  return layers;
}

function alignmentFor(circuit, track) {
  const {circuitId, layout, length, width, points} = track;
  const variant = layout === 'grand' ? grandRoute(circuitId) : null;
  const circuitEvents = GAME_CATALOG.events.filter(event => event.circuitId === circuitId);
  const lap = GAME_PROVIDERS.createEvent(track, {eventId:circuitEvents.find(event => event.mode === 'time-trial').id});
  const practice = GAME_PROVIDERS.createEvent(track, {eventId:circuitEvents.find(event => event.mode === 'practice').id});
  const sections = (track.practiceSections ?? PRACTICE_SECTIONS).map(({id})=>{
    practice.choose(id);
    return practice.section;
  });
  const surfaces = track.surfaceSegments ?? [{id:'asphalt', label:'Asphalt', type:'asphalt', start:0, end:length}];
  const gutters = track.gutterRanges ?? [];
  const offsets = [1, .75, .5, .25, 0, -.25, -.5, -.75, -1].map(fraction => width * fraction);
  const stations = Array.from(new Set([
    ...points.map(point => point.s), length,
    ...surfaces.map(surface => surface.start),
    ...gutters.flatMap(gutter => [gutter.start, gutter.apex, gutter.end]),
  ])).sort((a,b) => a-b);
  const roadSamples = stations.map(station => {
    const surface = track.surfaceType?.(station) ?? surfaces[0].type;
    const deckY = offsets.map(offset => track.surfaceY(station, offset));
    const [leftY, , , , centerY, , , , rightY] = deckY;
    const gutter = track.gutterAt?.(station);
    const channel = gutter ? Array.from({length:9}, (_,i) => {
      const offset = gutter.center + (i/8-.5)*gutter.width;
      return [offset,track.surfaceY(station,offset)];
    }) : null;
    return [station,surface,width,width,(leftY-centerY)/width,(rightY-centerY)/width,deckY,channel];
  });
  const segments = track.barrierSegmentsIn(WIDE_AREA);

  return {
    format:FORMAT, version:VERSION, circuitId, layout,
    name:variant?.name ?? circuit.name,
    localName:variant?.localName ?? circuit.localName,
    length, closed:true, coordinates:CONVENTIONS,
    centerline:{
      source:TRACK_SOURCE,
      designSource:variant?'assets/track/grand-routes.mjs':circuitId==='ginestre'?TRACK_SOURCE:'assets/track/routes.mjs',
      interpolation:'linear position, shortest-arc yaw',
      spacing:length/points.length, seam:'The closed interval ends at the first position and yaw.',
      columns:['station','x','y','z','yaw'],
      controls:points.map(({s,x,y,z,yaw}) => [s,x,y,z,yaw]),
    },
    road:{
      source:TRACK_SOURCE, maxStationSpacing:2, closureRow:true, dressing:dressingProfile(circuitId).style,
      sectionOffsets:offsets,
      columns:['station','surface','leftWidth','rightWidth','leftOutwardSlope','rightOutwardSlope','sectionY','gutterProfile'],
      slopes:'Height change from center to edge divided by half width, measured outward on each side.',
      gutterProfileColumns:['offset','height'],
      samples:roadSamples,
      surfaces:surfaces.map(({id,label,type,start,end}) => ({id,label,type,start,end})),
      gutters,
    },
    timing:{
      start:lap.start, finish:length,
      checkpoints:lap.marks.map((station,i) => ({station,name:track.checkpointNames[i]})),
      practice:sections,
      events:circuitEvents.map(({id,mode,countdown}) => ({id,mode,countdown})),
    },
    collision:{
      source:TRACK_SOURCE, representation:'horizontal world-space collision strips',
      steelRailRanges:{left:track.railRanges[1].map(run=>run.map(fraction=>fraction*length)),
                       right:track.railRanges[-1].map(run=>run.map(fraction=>fraction*length))},
      stripFields:['index','id','type','side','start','end','vertices','edges'],
      vertexColumns:['x','z'], edgeColumns:['kind','exposed','normalX','normalZ'],
      strips:segments.map(({index,id,type,side,start,end,vertices,edges}) => [
        index,id,type,side,start,end,vertices.map(({x,z})=>[x,z]),
        edges.map(({kind,exposed,nx,nz})=>[kind,exposed,nx,nz]),
      ]),
    },
    terrain:{
      source:circuitId === 'ginestre' ? 'src/world/terrain.mjs' : 'assets/terrain/regional-landscape.mjs',
      landscapeSource:LANDSCAPE_SOURCE[circuitId], layers:materialLayers(circuitId),
      credits:TERRAIN_CREDITS[circuitId],
    },
    credits:{
      layoutAuthor:'Coastline GT contributors',
      sourceIndex:CREDIT_INDEX,
      references:[CREDIT_INDEX, ROAD_CREDITS, ...TERRAIN_CREDITS[circuitId],
                  ...(variant ? ['assets/terrain/grand/CREDITS.md'] : [])],
    },
  };
}

// Independent consumer of the serialized controls. This uses only the
// schema's spacing, station range and shortest-arc interpolation contract.
function readCenterline(alignment, station) {
  const {controls,spacing} = alignment.centerline;
  const position = ((station%alignment.length)+alignment.length)%alignment.length;
  const index = Math.min(controls.length-1, Math.floor(position/spacing));
  const a = controls[index], b = controls[(index+1)%controls.length];
  const t = position/spacing-index;
  const delta = Math.atan2(Math.sin(b[4]-a[4]), Math.cos(b[4]-a[4]));
  return [a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t, a[3]+(b[3]-a[3])*t, a[4]+delta*t];
}

async function verify(alignment, expected, track) {
  assert.ok(JSON.stringify(alignment)===JSON.stringify(expected),'JSON changes provider values');
  const {length,centerline,road,collision,terrain,credits} = alignment;
  assert.ok(centerline.spacing>0 && centerline.spacing<=2);
  assert.ok(centerline.controls.every((row,i)=>row[0]===i*centerline.spacing&&row.every(Number.isFinite)));
  assert.equal(road.samples[0][0],0);
  assert.equal(road.samples.at(-1)[0],length);
  assert.deepEqual(road.samples[0].slice(1),road.samples.at(-1).slice(1),'Road cross section has a join at the seam');
  let previous=-1;
  for(const [station,surface,leftWidth,rightWidth,leftSlope,rightSlope,heights,gutter] of road.samples){
    assert.ok(station>previous && station-previous<=2+1e-9,'Invalid road sample spacing');
    previous=station;
    assert.equal(surface,track.surfaceType?.(station) ?? 'asphalt');
    assert.equal(leftWidth,track.width);
    assert.equal(rightWidth,track.width);
    assert.ok([leftSlope,rightSlope,...heights].every(Number.isFinite));
    assert.deepEqual(heights,road.sectionOffsets.map(offset=>track.surfaceY(station,offset)));
    if(gutter)for(const [offset,y] of gutter)assert.equal(y,track.surfaceY(station,offset));
  }
  for(let station=-2.6;station<length+3;station+=1.03){
    const {x,y,z,yaw}=track.sample(station);
    assert.deepEqual(readCenterline(alignment,station),[x,y,z,yaw]);
  }
  assert.ok(collision.strips.length);
  assert.ok(collision.strips.every(([index,,type,side,start,end,vertices,edges],i)=>
    index===i && ['rail','wall'].includes(type) && Math.abs(side)===1 && end>start &&
    vertices.length===4 && vertices.flat().every(Number.isFinite) && edges.length===4 && edges[0][1] && edges[2][1]));
  assert.ok(alignment.timing.practice.every(({start,apex,end})=>start>=0&&start<apex&&apex<end&&end<=length));
  for(const file of new Set([
    centerline.source,centerline.designSource,road.source,collision.source,terrain.source,terrain.landscapeSource,...credits.references,
    ...terrain.layers.flatMap(({albedo,relief,normal})=>[albedo,relief,normal].filter(Boolean)),
  ])) await access(new URL(file,REPO));
}

const {values} = parseArgs({options:{output:{type:'string'},verify:{type:'boolean'},help:{type:'boolean'}}});
if(values.help){
  console.log('node tools/export-alignments.mjs --output <directory> [--verify]');
  process.exit(0);
}
if(!values.output)throw new Error('Pass --output <directory> for the alignment files.');
const output = resolve(values.output);
if(!values.verify)await mkdir(output,{recursive:true});
const layouts = GAME_CATALOG.circuits.flatMap(circuit=>[
  {circuit,layout:'classic'}, ...(grandRoute(circuit.id)?[{circuit,layout:'grand'}]:[]),
]);
const entries=[];
for(const {circuit,layout} of layouts){
  const track = GAME_PROVIDERS.createTrack(T,null,{circuitId:circuit.id,layout});
  assert.equal(track.layout,layout);
  const alignment = alignmentFor(circuit,track);
  const file = `${circuit.id}-${layout}.json`;
  const path = resolve(output,file);
  if(!values.verify)await writeFile(path,JSON.stringify(alignment)+'\n');
  const raw = await readFile(path);
  await verify(JSON.parse(raw),alignment,track);
  entries.push({circuitId:circuit.id,layout,file,length:track.length,controls:track.points.length,
                stations:alignment.road.samples.length,barrierStrips:alignment.collision.strips.length,
                bytes:raw.length,sha256:createHash('sha256').update(raw).digest('hex')});
}
const manifest={format:FORMAT+'-manifest',version:VERSION,coordinates:CONVENTIONS,alignments:entries};
const manifestPath=resolve(output,'manifest.json');
if(!values.verify)await writeFile(manifestPath,JSON.stringify(manifest,null,2)+'\n');
assert.deepEqual(JSON.parse(await readFile(manifestPath,'utf8')),manifest);
console.log(`Verified ${entries.length} alignments in ${output}`);
