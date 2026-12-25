// Protect the actual alpha cutouts and transparent fringe, not just mesh counts.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import * as T from '../../vendor/three/build/three.module.js';import {createFoliage} from '../../src/world/foliage.mjs';
const t=performance.now(),{atlas}=createFoliage(T,new T.Group()),ms=performance.now()-t;
const {data,width,height}=atlas.image;assert.equal(width,1024);assert.equal(height,1024);
assert.equal(createHash('sha256').update(data).digest('hex'),'6987432d6098eb38fce39287cedcc76b1fb83573e18741ab85f54cc2fd25d70c','the accelerated atlas must reproduce every RGBA texel of the original');
console.log('Foliage startup: all 4,194,304 RGBA bytes match the original (CPU build '+Math.round(ms)+'ms on this machine).');
