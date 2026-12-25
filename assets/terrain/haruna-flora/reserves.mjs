import {clearHarunaReach} from '../haruna-reach-plan.mjs';

// Clear the surveyed roadside structure footprints before placing either
// near foliage or optional woodland scan derivatives. Offsets are metres.
const reserves = [
  { from: 50, to: 113, side: 1, edge: 11.5, depth: 30 }, // tea house and steps
  { from: 53, to: 78, side: -1, edge: 9, depth: 20.7 }, // observation tower
  { from: 3200, to: 3311, side: -1, edge: 15.2, depth: 29 }, // reinforced slope bays
  { from: 3771, to: 3791, side: 1, edge: 19, depth: 46 }, // stone check dams
  { from: 3845, to: 3888, side: 1, edge: 8, depth: 29 }, // lookout pullout
];

export function clearHarunaPlanting(station, lateral, radius = 0) {
  const side = Math.sign(lateral), offset = Math.abs(lateral);
  return clearHarunaReach(station,lateral,radius)&&!reserves.some(({ from, to, side: reservedSide, edge, depth }) => side === reservedSide &&
    station > from - radius && station < to + radius && offset > edge - radius && offset < depth + radius);
}
