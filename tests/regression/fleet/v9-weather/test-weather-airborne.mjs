import assert from 'node:assert/strict';import * as T from '../../../../vendor/three/build/three.module.js';import {applyWeather} from '../../../../src/weather/weather.mjs';
const s=new T.Scene(),g=new T.Group(),c=new T.PerspectiveCamera(50,1,.1,1800);s.add(g);const fx=applyWeather(T,s,{group:g},{root:g,circuitId:'bayin'},{weather:'rain'});
const pose={x:2,z:2,y:43,yaw:0,airborne:true,groundClearance:3.6,speed:22,surface:'asphalt'};
for(let i=0;i<30;i++){pose.z+=.36;fx.update(c,pose,1/60);}assert(!fx.inspect().tyreSpray,'clear road spray while in the air');const u=s.getObjectByName('Weather / rainfall').material.uniforms;
assert(Math.abs(u.wxFloor.value-(43-3.6-.12))<1e-7);pose.airborne=false;pose.groundClearance=0;for(let i=0;i<10;i++)fx.update(c,pose,1/60);assert(fx.inspect().tyreSpray);console.log('Airborne and landing, visual spray + precipitation floor: PASS.');fx.dispose();
