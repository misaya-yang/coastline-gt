// A compressed weather front in simulation seconds. No user input, course
// station, rendering quality, camera or wall clock participates in the draw.
// Each grid driver advances on the same 120 Hz clock, including during a
// recovery. This lets CPUs and replays use identical rain without a renderer.
import {forecastSeed} from './weather-profile.mjs';

// A regional storm's duration, fog retention, drying rate and maximum rain.
// Game calibrations for a short lap, not real-time local weather forecasts.
const regions={
 ginestre:[1,.48,1.14,.92], alpine:[1.12,.94,.91,.96],
 desert:[.78,.16,1.47,.98], city:[1.02,.62,1.01,1],
 forest:[1.14,.92,.79,.96], akina:[1.05,.86,.84,.98],
 bayin:[.92,.44,1.22,.90], yunling:[1.11,.76,.96,1]
};
const smooth=(a,b,x)=>{
 const f=Math.max(0,Math.min(1,(x-a)/(b-a)));
 return f*f*(3-2*f);
};

export function createFront(track,requestedSeed){
 const seed=forecastSeed(requestedSeed);
 const region=Object.hasOwn(regions,track.circuitId)?track.circuitId:'ginestre';
 const [duration,fog,drying,peak]=regions[region];
 let start=seed;
 for(const c of region+'/'+(track.layout??'classic'))start=Math.imul(start^c.charCodeAt(0),16777619);
 let randomState;
 function random(){
  randomState=(Math.imul(1664525,randomState)+1013904223)>>>0;
  return randomState/4294967296;
 }
 let time,arrive,rise,leave,depart,trail,maximum,bank,dip,period;
 function schedule(first){
  // Leave time to see the inbound cloud before the first drops. Later
  // showers on grand routes have independent dry spells and intensities.
  arrive=first?9+8*random():14+29*random();
  rise=arrive+5+3*random();
  leave=rise+(11+11*random())*duration;
  depart=leave+5+5*random();
  trail=depart+(9+7*random())*duration;
  maximum=peak*((first?.87:.64)+(first?.13:.36)*random());
  bank=fog*(.66+.34*random());
  dip=.11+.38*random();
  period=trail+19/drying+14*random();
 }
 function reset(s){
  time=0;randomState=start;schedule(true);
  s.weatherSeed=seed;
  s.weatherTime=s.cloudCover=s.fogBank=s.precipitation=0;
  s.wetness=s.roadFilm=s.puddles=s.bodyWater=0;
 }
 function step(s,h){
  time+=h;s.weatherTime+=h;
  if(time>=period){time-=period;schedule(false);}
  const cover=smooth(arrive-8,rise-2,time)*(1-smooth(leave+3,trail,time));
  const pulse=1-dip*smooth(rise,rise+4,time)*(1-smooth(leave-4,leave,time));
  const rain=maximum*smooth(arrive,rise,time)*(1-smooth(leave,depart,time))*pulse;
  const mist=bank*smooth(rise-3,leave+1,time)*(1-smooth(depart+2,trail+4,time));
  // Film first fills the pores. Only excess rain feeds standing water.
  // Gutter discharge outpaces evaporation; a cold, cloudy road stays
  // slippery for a while even after the sky has reopened.
  const air=drying*(1-.72*cover)*(1-.32*mist);
  const film=s.roadFilm+h*(.69*rain*(1-s.roadFilm)-(.031+.12*air)*(1-rain)*s.roadFilm);
  const feed=rain*smooth(.45,.86,film);
  const pool=s.puddles+h*(.39*feed*(1-s.puddles)-(.083+.105*air)*(1-rain)*s.puddles);
  s.cloudCover=cover;s.precipitation=rain;s.fogBank=mist;
  s.roadFilm=film<.0001?0:film;s.puddles=pool<.0001?0:pool;
  s.wetness=.76*s.roadFilm+.24*s.puddles;
  // Body droplets clear sooner than water at the bottom of the ruts.
  s.bodyWater+=h*(1.13*rain*(1-s.bodyWater)-.39*(1-rain)*s.bodyWater);
 }
 return {reset,step};
}
