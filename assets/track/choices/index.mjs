import {branches as alpine} from './alpine.mjs';
import {branches as desert} from './desert.mjs';
import {branches as city} from './city.mjs';

export function regionalForks(id,layout){
 if(id==='alpine'&&layout!=='grand')return alpine;
 if(layout==='grand')return id==='desert'?desert:id==='city'?city:null;
 return null;
}
