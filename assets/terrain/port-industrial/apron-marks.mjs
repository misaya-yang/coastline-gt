// Original weathered depot tread, leaks and feet. A single vertex-alpha batch
// follows the rendered apron mesh and requires no texture or off-screen target.
const work={
  stacker:[[-1.70,3.40,.31,2.74,.49],[1.81,3.76,.32,2.68,.46],[-.16,.1,1.13,1.22,.49],
    [.45,.88,.63,1.42,.30],[.35,5.15,1.65,.32,.40]],
  brickService:[[-6.2,.6,2.60,1.22,.40],[-11.5,1.10,.56,1.16,.42],[-4.10,1.33,.38,1.84,.48],
    [7.52,.31,1.66,1.01,.43],[3.3,-1.29,5.9,.28,.32]],
  scale:[[-1.12,9.31,.28,4.90,.51],[1.12,8.82,.26,5.50,.53],[-1.05,-11.12,.24,3.92,.38],
    [1.1,-11.1,.25,3.60,.41],[-4.19,-4.06,1.80,2.04,.34],[-.25,-1.99,1.41,.83,.33]],
  coldStore:[[-5.72,2.90,1.21,1.84,.48],[-6.13,.75,2.68,.70,.51],[.16,2.82,.97,2.2,.36],
    [4.55,2.53,.34,3.59,.42],[6.45,2.84,.28,3.38,.42],[8.58,-.85,.52,3.06,.47],
    [2.22,.51,3.28,.38,.36],[.0,-6.82,7.45,1.17,.28]],
};

export function createApronMarks(T,sites,groundY,low){
  const positions=[],colors=[],index=[],segments=low?11:18;
  let patches=0;
  for(const {site,node} of sites){
    const cos=Math.cos(site.yaw),sin=Math.sin(site.yaw);
    for(const [x,z,a,b,opacity] of work[site.kind]||[]){
      const rings=3,start=positions.length/3;
      for(let row=0;row<=rings;row++)for(let i=0;i<segments;i++){
        const r=row/rings,t=i*Math.PI*2/segments,rough=1+.082*Math.cos(5*t+x)+.095*Math.sin(3*t+z);
        const dx=x+r*Math.cos(t)*a*rough,dz=z+r*Math.sin(t)*b*rough;
        const xx=site.x+dx*cos+dz*sin,zz=site.z-dx*sin+dz*cos;
        const floor=site.y??groundY(xx,zz);
        positions.push(xx,(Number.isFinite(floor)?floor:node.position.y)+.018,zz);
        const soot=.021+.013*(.5+.5*Math.sin(t*4+z+row));
        const alpha=opacity*[.84,1,.44,0][row]*(.72+.28*Math.abs(Math.cos(t*3+x)));
        colors.push(soot,soot*.85,soot*.62,alpha);
      }
      for(let row=0;row<rings;row++)for(let i=0;i<segments;i++){
        const j=(i+1)%segments,k=start+row*segments;
        index.push(k+i,k+segments+j,k+segments+i);
        if(row)index.push(k+i,k+j,k+segments+j);
      }
      patches++;
    }
  }
  if(!patches)return null;
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,4));
  geometry.setIndex(index);geometry.computeVertexNormals();geometry.computeBoundingSphere();
  const material=new T.MeshStandardMaterial({vertexColors:true,transparent:true,depthWrite:false,
    side:T.DoubleSide,roughness:.82,metalness:.01,envMapIntensity:.22,polygonOffset:true,polygonOffsetFactor:-1});
  const mesh=new T.Mesh(geometry,material);mesh.name='Port Meridian / local oil, rubber and loading stains';
  mesh.userData.patches=patches;mesh.userData.floorOffset=.018;return mesh;
}
