import {choices,cleanBuild} from './build.mjs';
import {donorsFor} from './performance.mjs';
import {VEHICLE_DYNAMICS} from '../driving/vehicle-specs.mjs';
import {simulate} from './estimate-bench.mjs';

const maxCache=64,sliceMillis=4;
const keyParts=['engine',...Object.keys(choices).filter(key=>key!=='rims')];
// Hold only the four finished numbers. An abandoned promise must not keep a
// worker, an iterator, or the editor that requested it alive.
const results=new Map(),jobs=new Map();
let worker,workerUnavailable=false,serial=0;

function stopWorker(){
  if(!worker)return;
  worker.removeEventListener('message',receive);
  worker.removeEventListener('error',fallback);
  worker.removeEventListener('messageerror',fallback);
  worker.terminate();
  worker=null;
}

function finish(job,error,result){
  if(!jobs.delete(job.id))return;
  job.signal?.removeEventListener('abort',job.abort);
  clearTimeout(job.timer);
  job.steps?.return();
  if(!jobs.size)stopWorker();
  if(error)job.reject(error);else job.resolve(Object.freeze(result));
}

function receive({data}){
  const job=jobs.get(data?.id);
  if(job)finish(job,data.error?new Error(data.error):null,data.result);
}

function defer(job){
  job.steps=simulate(job.carId,job.parts);
  function slice(){
    try{
      const end=performance.now()+sliceMillis;
      do{
        const next=job.steps.next();
        if(next.done){finish(job,null,next.value);return;}
      }while(performance.now()<end);
      job.timer=setTimeout(slice,0);
    }catch(error){finish(job,error);}
  }
  job.timer=setTimeout(slice,0);
}

function fallback(event){
  event?.preventDefault();
  stopWorker();
  workerUnavailable=true;
  for(const job of jobs.values())if(!job.steps)defer(job);
}

function measure(carId,parts,signal){
  return new Promise((resolve,reject)=>{
    const id=++serial;
    const job={id,resolve,reject,carId,parts,signal,abort(){
      const active=jobs.size>1?worker:null;
      finish(job,signal.reason);
      if(active){
        try{active.postMessage({id,cancel:true});}catch{fallback();}
      }
    }};
    jobs.set(id,job);
    signal?.addEventListener('abort',job.abort,{once:true});
    if(typeof Worker!=='function'||workerUnavailable){
      defer(job);
      return;
    }
    try{
      if(!worker){
        worker=new Worker(new URL('./estimate-worker.mjs',import.meta.url),{type:'module'});
        worker.addEventListener('error',fallback);
        worker.addEventListener('messageerror',fallback);
        worker.addEventListener('message',receive);
      }
      worker.postMessage({id,carId,parts});
    }catch{fallback();}
  });
}

/** Dry flat surface, no boost. Seconds, km/h, metres from 100 km/h, and lateral g. */
export async function estimate(carId,build,{signal}={}){
  signal?.throwIfAborted();
  if(!Object.hasOwn(VEHICLE_DYNAMICS,carId))throw new RangeError('Unknown performance vehicle: '+carId);
  const parts=cleanBuild(build,donorsFor(carId));
  const key=JSON.stringify([carId,...keyParts.map(name=>parts[name]),parts.tune]);
  if(results.has(key)){
    const prior=results.get(key);
    results.delete(key);
    results.set(key,prior);
    return prior;
  }
  const outcome=await measure(carId,{...parts,paint:{},decals:[],rims:'stock'},signal);
  signal?.throwIfAborted();
  results.set(key,outcome);
  if(results.size>maxCache)results.delete(results.keys().next().value);
  return outcome;
}
