// Moving sources in the player's frame. World x points to the driver's LEFT
// at yaw zero, while Web Audio pan +1 is the right speaker.
import {FLEET_VOICES,modelBankWave} from '../../assets/audio/fleet-voice.mjs';

const finite=(n,defaultValue=0)=>Number.isFinite(n)?n:defaultValue;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const soundSpeed=343;

// World-space separation works at the lap seam, on split routes and when
// the cars point different ways. Never differentiate a teleport or reset.
export function relativeSound(listener,source,out={}){
  const dx=source.x-listener.x,dz=source.z-listener.z,dy=finite(source.y)-finite(listener.y);
  const distance=Math.hypot(dx,dy,dz);
  if(!Number.isFinite(distance)||distance>=100)return null;
  const range=Math.max(1,distance),yaw=finite(listener.yaw),s=Math.sin(yaw),c=Math.cos(yaw);
  const angle=finite(source.yaw),speed=finite(source.speed),own=finite(listener.speed);
  const vx=finite(source.vx,speed*Math.sin(angle)),vz=finite(source.vz,speed*Math.cos(angle));
  const ux=finite(listener.vx,own*s),uz=finite(listener.vz,own*c);
  const observer=(dx*ux+dz*uz)/range,emitter=(dx*vx+dz*vz)/range;
  out.pitch=clamp((soundSpeed+observer)/Math.max(200,soundSpeed+emitter),.80,1.25);
  out.pan=clamp((dz*s-dx*c)/range,-1,1)*.93;
  out.rear=smooth(-.12,.85,-(dx*s+dz*c)/range);
  out.relativeSpeed=Math.hypot(vx-ux,vz-uz);
  out.distance=distance;
  out.level=5.6/Math.hypot(5.6,distance)*(1-smooth(60,100,distance));
  return out;
}

// No additional bank downloads, decoded buffers or nodes in a clean solo
// drive. Rivals share their model's two periodic pressure waves. They have
// independent crank speeds, load colour, shift cut and tyre / pass-by wash.
export function mountRaceSound(ctx,output,noise,grains,slide,{low,voice,native}){
  const waves=new Map(),cars=new Map(),relative={};
  let rail=null,railTime=-1,tick=0;
  function channel(){
    const nodes=[],sources=[];
    const add=(node,to)=>{nodes.push(node);if(to)node.connect(to);return node;};
    const gain=(level,to)=>{const n=add(ctx.createGain(),to);n.gain.value=level;return n;};
    const filter=(type,hz,q,to)=>{
      const n=add(ctx.createBiquadFilter(),to);n.type=type;n.frequency.value=hz;n.Q.value=q;return n;
    };
    const loop=(buffer,to,offset)=>{
      const n=add(ctx.createBufferSource(),to);n.buffer=buffer;n.loop=true;
      n.start(ctx.currentTime,offset);sources.push(n);return n;
    };
    const pan=ctx.createStereoPanner?add(ctx.createStereoPanner(),output):null;
    const level=gain(0,pan??output);
    level.channelCount=1;level.channelCountMode='explicit';
    const position=(amount,side,tau)=>{
      slide(level.gain,amount,tau);
      if(pan)slide(pan.pan,side,.026);
    };
    const disconnect=()=>{for(const node of nodes)node.disconnect();};
    function stop(fade){
      const time=ctx.currentTime;
      if(fade){
        level.gain.setTargetAtTime(0,time,.008);
        sources[0].onended=disconnect;
      }
      for(const source of sources)source.stop(time+(fade?.055:0));
      if(!fade)disconnect();
    }
    return {add,gain,filter,loop,sources,level,position,stop};
  }
  function engine(profile,index){
    const bus=channel();
    let pair=waves.get(profile);
    if(!pair){
      pair=[modelBankWave(ctx,profile,0),modelBankWave(ctx,profile,1)];
      waves.set(profile,pair);
    }
    const body=bus.filter('lowpass',1200,.6,bus.level);
    const colour=low?body:bus.filter('peaking',profile.body,.79,body);
    if(colour!==body)colour.gain.value=profile.bark*.59;
    const motor=bus.gain(0,colour);
    const start=ctx.currentTime+index*.0037;
    const banks=pair.map(wave=>{
      const node=bus.add(ctx.createOscillator(),motor);node.setPeriodicWave(wave);
      node.frequency.value=profile.idle/120;node.start(start);bus.sources.push(node);
      return node.frequency;
    });
    const air=bus.gain(0,bus.level);
    const wash=bus.filter('bandpass',960,.72,air);
    bus.loop(noise,wash,.31+index*.47);
    let sample,mic;
    function follow(state,r,cabin){
      const rpm=clamp(finite(state.rpm,profile.idle),580,11050);
      const rev=smooth(profile.idle,profile.red,rpm);
      const load=clamp(finite(state.throttle),0,1),shift=state.shifting?.48:1;
      const opening=(1-.46*r.rear)*(cabin?.52:1);
      const pitch=rpm*r.pitch/120;
      for(const frequency of banks)slide(frequency,pitch,.022);
      slide(body.frequency,(830+1880*load+1520*rev)*opening/(1+.019*r.distance),.046);
      const recorded=voice===profile&&native?.passSample;
      const ratio=recorded?rpm/recorded.rpm:0;
      const blend=smooth(.39,.80,ratio)*(1-smooth(1.53,2.16,ratio));
      if(recorded&&(sample||blend>.01)){
        if(!sample){
          mic=bus.gain(0,body);
          sample=bus.loop(recorded.buffer,mic,recorded.buffer.duration*(.19+.23*index));
        }
        slide(sample.playbackRate,clamp(ratio*r.pitch,.30,2.6),.022);
        slide(mic.gain,blend*(.08+.26*load)*shift,.032);
      }
      slide(motor.gain,(.061+.093*rev+.245*load)*shift*profile.scale*(1-.40*blend),.033);
      // Broad displaced air peaks beside the listener, when radial speed
      // crosses zero. It must not whistle in a stationary, matched pack.
      const pass=smooth(2,36,r.relativeSpeed)*(1-smooth(3,23,r.distance));
      const tyre=state.airborne?0:smooth(3,43,Math.abs(finite(state.speed)));
      slide(wash.frequency,(540+1240*pass+350*tyre)*opening,.049);
      slide(air.gain,.205*pass+.055*tyre+.019*load,.039);
      bus.position(r.level*(cabin?.54:1),r.pan,.032);
    }
    return {profile,follow,stop:bus.stop,seen:0};
  }
  function scraper(){
    const bus=channel();
    // Friction excites fixed beam resonances. The moving grains excite a
    // different panel mode; their cadence follows the tangential speed.
    const beam=bus.filter('peaking',1550,6.3,bus.level);beam.gain.value=14;
    const grit=bus.filter('bandpass',1950,1.12,beam);
    bus.loop(noise,grit,.94);
    const shell=bus.filter('peaking',639,5.5,bus.level);shell.gain.value=12;
    const chatter=bus.loop(grains,bus.gain(2.12,shell),.42);
    function follow(state,cabin,contact,along){
      const speed=smooth(2,38,along),wet=clamp(finite(state.wetness),0,1);
      const facing=Math.cos(finite(state.yaw)-finite(state.roadYaw));
      const side=-Math.sign(contact)*Math.sign(facing);
      const travel=finite(state.branchS,finite(state.s));
      const ripple=.96+.21*Math.sin(2.45*travel)+.096*Math.sin(4.39*travel);
      const pressure=smooth(0,.68,Math.abs(contact))*smooth(.45,3.6,along)*ripple;
      slide(grit.frequency,(1680+1790*speed)*(cabin?.64:1),.042);
      if(chatter.playbackRate)slide(chatter.playbackRate,.69+1.08*speed,.047);
      bus.position(pressure*(.32+.12*speed)*(1-.22*wet)*(cabin?.54:1),side*.86,.012);
    }
    return {follow,stop:bus.stop,release:()=>slide(bus.level.gain,0,.022)};
  }
  function update(player,rivals,view){
    const cabin=view==='cockpit',contact=finite(player.railContact);
    if(contact&&!player.airborne){
      const yaw=finite(player.roadYaw,finite(player.yaw));
      const along=Number.isFinite(player.vx)&&Number.isFinite(player.vz)?
        Math.abs(player.vx*Math.sin(yaw)+player.vz*Math.cos(yaw)):Math.abs(finite(player.speed));
      if(along>.45){
        railTime=ctx.currentTime;
        (rail??=scraper()).follow(player,cabin,contact,along);
      }
    }
    // Keep a silent voice briefly between physical beam sections. Repeated
    // glances must not start a fresh pair of loops on every render frame.
    if(rail&&ctx.currentTime>railTime){
      if(ctx.currentTime-railTime>.19){rail.stop(false);rail=null;}
      else rail.release();
    }
    if(!rivals?.length&&!cars.size)return;
    ++tick;
    for(let i=0;i<Math.min(3,rivals?.length??0);i++){
      const entry=rivals[i],state=entry?.state;
      if(!state||entry.race?.state?.done)continue;
      const profile=Object.hasOwn(FLEET_VOICES,state.model)?FLEET_VOICES[state.model]:null;
      if(!profile||!relativeSound(player,state,relative))continue;
      const id=entry.id??i;
      let car=cars.get(id);
      if(!car||car.profile!==profile){
        if(relative.distance>92)continue;
        car?.stop(true);car=engine(profile,i);cars.set(id,car);
      }
      car.seen=tick;car.follow(state,relative,cabin);
    }
    for(const [id,car] of cars)if(car.seen!==tick){car.stop(true);cars.delete(id);}
  }
  function clear(fade=true){
    for(const car of cars.values())car.stop(fade);
    cars.clear();rail?.stop(fade);rail=null;
  }
  return {update,clear,dispose(){clear(false);waves.clear();}};
}
