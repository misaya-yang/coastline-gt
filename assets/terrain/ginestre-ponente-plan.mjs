// The lower street follows the lip of the western inlet, before the two
// layouts diverge. The upper borgo stands on the spur between both roads.
export const ponente={
 id:'ponente',name:'Marina di Ponente',shared:true,reach:[390,730],bounds:[-341,-26,242,625],
 houses:[
  [-250,317,7,9,-.31,2,'intonaco'],[-260,331,6,7,-.7,2,'casale'],[-246,342,7,8,-.28,3,'loggia'],
  [-259,352,5.7,8,-.28,2,'casale'],[-247,360,7.2,8,-.13,2,'intonaco'],[-263,367,6.5,9,.18,2,'cantina'],
  [-247,376,5.8,8,.21,3,'ballatoio'],[-233,381,6.4,9,.20,2,'casale'],
  [-224,394,7.5,8.8,1.29,3,'loggia'],[-213,395,6.5,8.6,.55,2,'intonaco'],
  [-220,405,6.4,8,1.32,2,'cantina'],[-211,406,7.8,8.4,1.04,3,'loggia'],
  [-200,406,6.4,8.6,.91,3,'ballatoio'],[-191,414,6.1,9,.57,2,'loggia'],
  // Staggered terrace fronts and shared service lanes behind the road.
  [-122,477,7.1,8.5,-.32,3,'loggia'],[-114,475,6.3,8.2,-.22,4,'intonaco'],
  [-105,473,8.2,8.8,-.16,3,'loggia'],[-96,472,7.4,8.4,-.06,2,'intonaco'],
  [-84,475,6.9,8.8,.34,3,'ballatoio'],[-76,479,6.5,7.1,.43,2,'cantina'],
  [-116,490,6.5,9,-.13,3,'intonaco'],[-107,488,8.2,8.3,-.24,3,'loggia'],
  [-97,487,7.6,9,.15,4,'intonaco'],[-87,489,7.9,8.4,.26,3,'loggia'],
  [-78,492,6.1,8.2,.46,2,'casale'],[-108,504,7,9,-.11,3,'loggia'],
  [-99,502,8.4,8.8,-.20,2,'intonaco'],[-89,504,7.9,8.2,.18,3,'ballatoio'],
  [-80,507,6.3,8.2,.34,2,'intonaco'],[-73,517,6.2,8.6,.24,1,'cantina']
 ],
 plots:[[-239,330,1.54,60,7,3,17,.92,'orchard'],[-236,365,1.50,38,6,2,18,.8,'orchard']],
 trails:[[[-254,307],[-255,329],[-247,353],[-255,373],[-243,384],[-225,386],[-208,388]],
   [[-229,399],[-212,401],[-202,415],[-190,423]],
   [[-128,483],[-114,481],[-103,480],[-94,480],[-82,484],[-71,490]],
   [[-114,499],[-103,496],[-94,495],[-82,499],[-70,505]]],
 walls:[[[-232,380],[-220,381],[-211,383],[-200,390],[-189,406],[-186,415]],
  [[-129,472],[-113,469],[-99,466],[-91,466],[-71,475]],
  [[-121,484],[-104,482],[-91,482],[-78,484],[-67,490]],
  [[-111,500],[-99,497],[-88,498],[-76,502]]],
 porticos:[[-221,383,.34,12.5,4.1,true]],
 belfry:[-96,514,-.20],
 vineyards:[
  [-111,454,-.13,63,6.2,2],[-72,466,.37,43,6.7,2],[-153,355,-1.98,54,7.8,3],
 ],
 coast:[[-281,381,-284,407,-316,410,-330,394]],
 boats:[[-298,-17.05,400,1.15,5.4],[-304,-17.05,393,1.54,7.6],[-312,-17.05,401,-.93,4.1]],
 stone:[[-274,337,1.4,42,15,3],[-267,389,1.15,32,14,4],[-254,420,1.35,35,14,4]],
 woods:[[-139,484,20,33,31,'fonti-maquis'],[-109,552,39,43,70,'oak'],
  [-76,532,26,31,63,'pine'],[-73,494,17,31,30,'oak'],
  [-151,449,21,14,38,'villa-olive'],[-184,414,17,19,31,'fonti-maquis'],
  [-219,382,13,14,31,'fonti-maquis'],[-166,354,22,28,34,'fonti-maquis'],
  [-140,389,22,18,39,'fonti-maquis'],[-123,377,21,16,35,'villa-olive'],
  [-238,393,22,25,19,'pine'],[-251,293,22,26,17,'fonti-maquis'],[-195,442,25,23,17,'oak'],
  [-172,443,27,21,17,'villa-pine'],[-193,433,13,18,14,'villa-olive'],
  [-67,504,21,46,42,'pine'],[-109,529,49,34,64,'oak'],[-120,576,61,48,93,'chestnut'],
  [-48,471,27,41,46,'oak'],[-136,349,31,28,24,'villa-olive'],[-116,375,19,27,22,'pine']],
 plantedEdges:[[-138,464,6.6,'villa-pine'],[-132,453,6.1,'villa-olive'],[-141,478,6.8,'villa-pine'],
  [-134,495,8.6,'villa-pine'],[-141,500,6.6,'villa-olive'],[-135,508,7.6,'villa-pine'],
  [-145,483,5.7,'villa-olive'],[-145,476,6.1,'villa-olive'],[-140,489,5.8,'villa-olive'],
  [-206,378,8.1,'villa-pine'],[-208,386,6.3,'villa-olive'],[-198,394,8.1,'cypress'],
  [-216,385,9.6,'cypress'],[-218,386,7.7,'cypress'],[-186,428,8.4,'villa-pine'],
  [-186,407,4.3,'villa-olive'],[-198,397,5.3,'villa-olive'],[-203,390,7.7,'villa-pine'],
  [-154,373,8.3,'villa-pine'],[-150,377,5.1,'villa-olive'],[-134,383,7.1,'villa-pine'],
  [-144,393,6.3,'cypress'],[-142,394,9.5,'cypress'],[-130,472,9.5,'cypress'],[-128,469,8.3,'cypress'],
  [-71,481,8.9,'cypress'],[-67,481,7.4,'cypress'],[-77,505,8.5,'villa-pine']]
};

const fade=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};

// Both courses carve a different cut in front of this hill. Seat the common
// inhabited crest after that cut, retaining its road and shoulder datum.
export function shapePonente(x,z,y,d,width){
 if(d<=width+9||z<=440||z>=617||x<=-156||x>=-27)return y;
 const across=x+102-.22*(z-480);
 const spur=1-fade(27,69,Math.abs(across));
 const footprint=fade(-156,-130,x)*(1-fade(-59,-27,x))*fade(440,466,z)*(1-fade(551,617,z));
 const rim=fade(width+9,width+25,d);
 const h=z-443+.086*across+1.5*Math.cos(.103*x);
 const rise=Math.min(42,.36*h)+.48*Math.sin(.37*h-.049*x);
 const incision=5.4*Math.exp(-(((across-41-7*Math.sin(z*.083))/11)**2));
 const peak=25.25+rise*(.44+.56*spur)-incision+2.1*Math.sin(x*.043+z*.067);
 return y+(peak-y)*rim*footprint;
}
