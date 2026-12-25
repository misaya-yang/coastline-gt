import {exteriorSurface} from '../vehicles/exterior.mjs';

// Profiles are in coachwork metres, +Z forward, +X the driver's left.
// Hood: z limits and half-width at each end; deck/roof: z limits, half-width,
// and lower y. Mirrors: inner x, lower y, z limits. Side murals use z/y limits.
const profiles={
 '930': {
  hood:[.63,1.92,.45,.56],hoodHeight:[.81,.49],
  roof:[-.84,.16,.55,1.11],mirrors:[.755,.782,.25,.53],
  wing:[-2.11,-1.76,.513,.818],side:[-1.22,.98,.28,.82],sideDepth:.62
 },
 f40:{
  hood:[1.09,2.00,.66,.65],hoodHeight:[.79,.51],
  frontClam:[1.051,.763,.55,.91],
  roof:[-.74,.29,.58,1.08],mirrors:[.823,.748,.49,.75],
  wing:[-2.18,-1.54,1.04,1.045],wingSides:[.74,.895],side:[-1.04,.95,.33,.81],sideDepth:.68
 },
 gt3:{
  hood:[.94,1.96,.49,.59],hoodHeight:[.845,.61],
  roof:[-.93,.21,.59,1.14],mirrors:[.791,.843,.18,.53],
  side:[-1.21,.86,.31,.86],sideDepth:.66
 },
 svj:{
  hood:[1.49,2.14,.69,.62],hoodHeight:[.74,.58],
  roof:[-.71,.52,.66,1.046],mirrors:[.822,.775,.54,.95],
  wing:[-2.32,-1.82,.985,1.018],side:[-1.12,1.15,.28,.90],sideDepth:.71
 },
 chiron:{
  hood:[1.34,2.20,.65,.52],hoodHeight:[.83,.57],
  roof:[-.84,.54,.67,1.09],mirrors:[.855,.802,.54,.82],
  side:[-1.17,.95,.32,.90],sideDepth:.72
 },
 gtr:{
  hood:[.94,1.93,.61,.64],hoodHeight:[.91,.72],
  roof:[-.99,.18,.583,1.24],mirrors:[.799,.91,.18,.47],
  wing:[-2.53,-2.064,.95,1.104],wingSides:[.835,1.027],side:[-1.29,.92,.31,.92],sideDepth:.69
 },
 r8:{
  hood:[1.24,2.04,.61,.57],hoodHeight:[.81,.65],
  roof:[-.58,.66,.61,1.10],mirrors:[.844,.805,.57,.79],
  side:[-1.02,.98,.31,.85],sideDepth:.70
 },
 amggt:{
  hood:[.55,1.98,.73,.65],hoodHeight:[.825,.66],
  roof:[-.89,-.25,.543,1.194],mirrors:[.867,.879,-.215,.018],
  side:[-1.33,.63,.33,.87],sideDepth:.70
 }
};

export function finishProfile(model){
 return Object.hasOwn(profiles,model)?profiles[model]:null;
}

const wheelPaint={
 '930':'930 | Machined Fuchs / anodised spoke',f40:'F40_Rrims',gt3:'Forged titanium wheel',
 svj:'SVJ / forged graphite Y spokes',chiron:'Machined wheels and signature C rails',
 gtr:'R35 | dark forged rims',r8:'r8 / alloy',amggt:'amggt / alloy'
};

export function finishRole(model,mesh,material){
 if(!material?.isMeshStandardMaterial)return;
 const tag=mesh.userData.workshopPaint??material.userData.coastWorkshopPaint;
 if(tag==='aero')return 'aero';
 if(tag==='wheels'||tag==='rim'||tag==='rims')return 'rims';
 if(tag==='caliper'||tag==='calipers')return 'calipers';
 if(exteriorSurface(model,material)==='paint')return 'shell';
 const name=material.name;
 for(let node=mesh.parent;node;node=node.parent){
  if(node.name.endsWith(' | spin'))return name===wheelPaint[model]?'rims':undefined;
  if(node.name.endsWith(' | stationary caliper'))return /caliper|^F40_Brake$/i.test(name)?'calipers':undefined;
 }
 if(model==='gt3'&&name==='Upper surface of aerofoil')return 'wing';
 if(model==='gtr'&&name==='R35 | carbon roof panel')return 'roof';
 if(model==='amggt'&&name==='amggt / glass')return 'roof';
 if(model==='svj'&&name==='SVJ / satin pre-preg carbon aero')return 'trim';
 if(model==='amggt'&&(name==='amggt / black'||name==='amggt / chrome'))return 'trim';
 if(model==='chiron'&&name==='Blue graphite composite')return 'trim';
}
