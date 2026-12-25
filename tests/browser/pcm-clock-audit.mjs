// Test-only. Capture the production limiter's stereo output and a separate
// source-clock witness without putting the witness into the listenable mix.
class FleetPcmAudit extends AudioWorkletProcessor {
 constructor({processorOptions:{serial,seconds,clockPeriod}}){
  super();
  const capacity=Math.ceil(seconds*sampleRate);
  this.left=new Float32Array(capacity);
  this.right=new Float32Array(capacity);
  this.ledger=new Int32Array((Math.ceil(capacity/128)+1)*8);
  this.serial=serial;
  this.period=clockPeriod;
  this.used=0;
  this.callbacks=0;
  this.inactiveQuanta=0;
  this.overflow=false;
  this.armed=false;
  this.done=false;
  this.port.onmessage=({data})=>{
   if(data==='arm'){this.armed=true;return;}
   if(data!=='stop'||this.done)return;
   this.done=true;
   const {left,right,ledger,used,callbacks,inactiveQuanta,overflow}=this;
   this.port.postMessage({done:true,left,right,ledger,used,callbacks,inactiveQuanta,overflow},
    [left.buffer,right.buffer,ledger.buffer]);
  };
 }
 process([input,witness],[output]){
  if(this.serial&&input.length)for(let c=0;c<output.length;c++)output[c].set(input[c]??input[0]);
  if(this.done)return this.serial;
  if(!this.armed)return true;
  const index=this.callbacks++;
  const slot=index*8,width=output[0].length;
  if(this.used+width>this.left.length||slot>=this.ledger.length){
   this.overflow=true;
   return true;
  }
  const hasStereo=input.length===2&&input[0].length===width&&input[1].length===width;
  if(!hasStereo)this.inactiveQuanta++;
  const clock=witness[0];
  let first=-1,last=-1,bad=0;
  if(clock?.length===width){
   first=Math.round(clock[0]*this.period);
   for(let i=0;i<width;i++){
    const observed=clock[i]*this.period;
    if(Math.abs(observed-(first+i)%this.period)>.02)bad++;
   }
   last=Math.round(clock[width-1]*this.period);
  }else bad=width;
  const ledger=this.ledger;
  ledger[slot]=index;
  ledger[slot+1]=currentFrame;
  ledger[slot+2]=this.used;
  ledger[slot+3]=width;
  ledger[slot+4]=first;
  ledger[slot+5]=last;
  ledger[slot+6]=bad;
  ledger[slot+7]=Number(hasStereo);
  if(hasStereo){
   this.left.set(input[0],this.used);
   this.right.set(input[1],this.used);
   if(!this.used)this.port.postMessage({started:true});
   this.used+=width;
  }
  return true;
 }
}
registerProcessor('fleet-pcm',FleetPcmAudit);
