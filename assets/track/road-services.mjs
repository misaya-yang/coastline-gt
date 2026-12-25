// Cast cover installations and the local asphalt reinstatements use the same
// chainage, lateral offset and cover rotation. Dimensions are metres.
const covers={
 ginestre:[[.0163,-4.18],[.421,4.34]],
 alpine:[[.283,-4.30]],
 city:[[.0157,-4.45],[.063,3.84],[.381,-4.50],[.749,4.34],[.964,-3.88]],
 forest:[],
 desert:[[.019,-4.60]],
 akina:[[.066,-4.41],[.92,4.26]],
 bayin:[[.096,-4.25]]
};
export function serviceCovers(track){
 return (covers[track.circuitId]??[]).map(([fraction,lateral])=>[
  fraction*track.length,lateral,fraction*2*Math.PI
 ]);
}
