import {simulate} from './estimate-bench.mjs';

const tasks=new Map();
let timer;

function schedule(){
  if(!timer&&tasks.size)timer=setTimeout(run,0);
}

function run(){
  timer=undefined;
  const [id,measurement]=tasks.entries().next().value;
  const end=performance.now()+8;
  try{
    do{
      const next=measurement.next();
      if(next.done){
        tasks.delete(id);
        self.postMessage({id,result:next.value});
        break;
      }
    }while(performance.now()<end);
  }catch(error){
    tasks.delete(id);
    self.postMessage({id,error:error instanceof Error?error.message:'Unable to estimate performance.'});
  }
  schedule();
}

self.addEventListener('message',({data:{id,carId,parts,cancel}})=>{
  if(cancel){
    tasks.get(id)?.return();
    tasks.delete(id);
    if(!tasks.size){clearTimeout(timer);timer=undefined;}
  }else{
    tasks.set(id,simulate(carId,parts));
    schedule();
  }
});
