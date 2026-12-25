// Exact exterior materials from the production loaders. In particular, some
// headlamp covers are transparent and the closed AMG/R8 cabin glass is not.
const exteriorMaterials=new Map([
 ['930',{paint:['930 | Silver metallic enamel'],glass:['930 | Green laminated glass']}],
 ['svj',{
  paint:['SVJ / three-coat arancio atlas','SVJ | three-coat bronze orange'],
  glass:['SVJ / bonded graphite glazing','Smoked laminated glass','Tempered side glass with dark laminate']
 }],
 ['f40',{
  paint:['material'],
  glass:['F40_Glass','F40_Glass.001','F40_Window','F40_Window.001']
 }],
 ['gt3',{paint:['Carrera jade metallic','GT3 front, rear and mirrors'],glass:['Tinted cabin glazing']}],
 ['chiron',{paint:['Atelier blue · forward shell','Atlantic indigo · clamshell'],glass:['Blue-tinted glass']}],
 ['r8',{paint:['r8 / coat'],glass:['r8 / glass']}],
 ['amggt',{paint:['amggt / coat'],glass:['amggt / glass']}],
 ['gtr',{paint:['R35 | bayside cobalt metallic, lacquer base'],glass:['R35 | green-grey bonded glazing']}]
]);

export function exteriorSurface(model,material){
 const set=exteriorMaterials.get(model);
 if(!set)return;
 if(material.clearcoat>0&&set.paint.includes(material.name))return 'paint';
 if((model!=='f40'||material.transparent)&&set.glass.includes(material.name))return 'glass';
}
