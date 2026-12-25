import {BANKS} from '../../assets/audio/sound/banks.mjs';
import {FLEET_VOICES} from '../../assets/audio/fleet-voice.mjs';

const exhausts={
 stock:{level:1,cutoff:1,presence:0,transient:1},
 sport:{level:1.09,cutoff:1.18,presence:2.5,transient:1.13},
 race:{level:1.18,cutoff:1.40,presence:4.8,transient:1.29}
};
const transmissions={
 stock:{cut:1,cutFloor:.24,rate:1,eventLevel:1},
 sport:{cut:.82,cutFloor:.32,rate:1.13,eventLevel:1.04},
 race:{cut:.63,cutFloor:.43,rate:1.29,eventLevel:1.11}
};
const inductionTypes=['na','turbo','supercharger'];
const intakeTypes=['stock','turbo','supercharger'];
const ecuTypes=['stock','sport','race'];
const bounded=(value,otherwise,min,max)=>Number.isFinite(value)?Math.max(min,Math.min(max,value)):otherwise;

export function workshopSoundProfile(carId,build,performance){
 const donorId=Object.hasOwn(BANKS,performance?.donorId)?performance.donorId:carId;
 if(!Object.hasOwn(BANKS,donorId))return null;
 const bank=BANKS[donorId],voice=FLEET_VOICES[donorId],host=FLEET_VOICES[carId]??voice;
 const intake=performance?.intake??build?.intake;
 const intakeId=intakeTypes.includes(intake)?intake:'stock';
 const exhaust=performance?.exhaust??build?.exhaust;
 const exhaustId=Object.hasOwn(exhausts,exhaust)?exhaust:'stock';
 const gearbox=performance?.gearbox??build?.gearbox;
 const gearboxId=Object.hasOwn(transmissions,gearbox)?gearbox:'stock';
 const ecu=performance?.ecu??build?.ecu;
 const ecuId=ecuTypes.includes(ecu)?ecu:'stock';
 const induction=inductionTypes.includes(performance?.induction)?performance.induction:
  intakeId==='stock'?(bank.spool?'turbo':'na'):intakeId;
 const gearboxSound=transmissions[gearboxId];
 const modified=donorId!==carId||intakeId!=='stock'||exhaustId!=='stock'||gearboxId!=='stock'||ecuId!=='stock';
 const redline=bounded(performance?.redline,voice.red,4000,11000);
 const idle=bounded(performance?.idle,bank.idle.rpm,600,1400);
 return {
  donorId,bank,modified,redline,idle,intakeId,induction,exhaust:exhausts[exhaustId],gearbox:gearboxSound,
  shiftDuration:bounded(performance?.shiftDuration,host.shift*gearboxSound.cut,.040,.45),
  vent:induction==='turbo'?(voice.bov||.72):0,
  frontMounted:!host.order.rear,
  stagedTurboRpm:intakeId==='stock'&&induction==='turbo'?voice.order.stagedTurboRpm:undefined,
  // Only the existing air layer and valve transient are borrowed for a
  // kit on an unboosted donor. Its engine loops remain entirely its own.
  airBank:induction!=='na'&&!bank.spool?BANKS.f40:null
 };
}
