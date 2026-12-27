// Service lines at the summit and on the return to the ridge. Pin and saddle
// offsets match feeder.py. The road and the cut surface both constrain seating.
const circuits = [
  [1,[22,61,102,144,181,222,261,301,336,372,409,439]],
  [-1,[3098,3133,3170,3208,3246,3281,3316,3355,3392,3432]],
];
const pins=[[-1,10.654,.15],[0,10.654,.15],[1,10.654,.15],[.327,7.93,0]];

export function feederSites(track,surface) {
  const rows=track.layout==='grand'?[
    [-1,[3,38,79,116,153,190,230,271,309,344]],
    [1,[3920,3962,4004,4043,4081,4124,4163,4201,4244,4286,4330,4371,4414]],
    [-1,[8368,8405,8448,8484,8525,8568,8605]],
  ]:circuits;
  return rows.map(([side,stations])=>stations.map((s,i)=>{
    const a=track.sample(s),nx=Math.cos(a.yaw)*side,nz=-Math.sin(a.yaw)*side;
    let site=null;
    for (const off of [2.67,3.06,3.5,2.09]) {
      const x=a.x+nx*(track.width+off),z=a.z+nz*(track.width+off);
      const y=surface(x,z),gap=track.project(x,z);
      if (Math.abs(gap.lateral)<track.width+1.2) continue;
      const scale=Math.max(.9,Math.min(1.27,1+(a.y-y)/10.7));
      if (!site||Math.abs(a.y-y)<Math.abs(a.y-site.y))
        site={s,x,y:y-.12,z,yaw:a.yaw,scale,transformer:i===1||i===stations.length-1,sleeve:i%3!==2};
    }
    return site;
  }).filter(Boolean));
}

function conductors(T,nodes,low){
  const positions=[],indices=[];
  // Parabolic short-span catenary, meeting each pin in three dimensions.
  const segments=low?6:12;
  const side=new T.Vector3(),up=new T.Vector3(0,1,0),centre=new T.Vector3(),vertex=new T.Vector3();
  const ends=nodes.map(site=>pins.map(([x,y,z])=>new T.Vector3(x,site.scale*y,z)
    .applyAxisAngle(up,site.yaw).add(site)));
  for(let i=1;i<ends.length;i++) for(let j=0;j<pins.length;j++){
    const a=ends[i-1][j],b=ends[i][j];
    const distance=Math.hypot(a.x-b.x,a.z-b.z);
    if(distance>55) continue;
    const sag=(j===3?.00082:.00049)*distance*distance;
    const radius=j===3?.026:.014;
    side.set(b.z-a.z,0,a.x-b.x).normalize();
    for(let k=0;k<=segments;k++){
      const t=k/segments;
      centre.lerpVectors(a,b,t);
      centre.y-=4*t*(1-t)*sag;
      const start=positions.length/3;
      for(let f=0;f<4;f++){
        vertex.copy(centre).addScaledVector(f%2?up:side,f<2?radius:-radius);
        positions.push(vertex.x,vertex.y,vertex.z);
        if(k>0){
          const q=start+f,r=start+(f+1)%4;
          indices.push(q-4,r-4,q,q,r-4,r);
        }
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const cable=new T.Mesh(geometry,new T.MeshStandardMaterial({color:0x2c2e2c,roughness:.79,metalness:.25}));
  cable.name='Haruna / insulated aerial cable and three distribution lines';
  return cable;
}

export function seatFeeder(T,parent,models,track,surface,materials,low){
  const sections=[];
  const node=new T.Object3D();
  for(const row of feederSites(track,surface)){
    // Avoid submitting a whole 400 m run when only one bend is in view.
    for(let a=0;a<row.length;a+=5){
      const bases=row.slice(a,a+5),span=row.slice(a,a+6);
      if(!bases.length)continue;
      const group=new T.Group();
      group.name='Haruna / mountain feeder';
      if(span.length>1)group.add(conductors(T,span,low));
      for(const [model,parts] of models.entries()){
        const places=model===0?bases:bases.filter(x=>model===1?x.transformer:x.sleeve);
        if(!places.length)continue;
        for(const {slot,geometry} of parts){
          const mesh=new T.InstancedMesh(geometry,materials[slot],places.length);
          // Only the concrete shaft reaches grade, not the wires or crossarm.
          if(model===0&&slot===2)mesh.name='Haruna / concrete feeder poles';
          mesh.castShadow=mesh.receiveShadow=true;
          for(const [i,site] of places.entries()){
            node.position.set(site.x,site.y,site.z);
            node.rotation.y=site.yaw;
            node.scale.set(1,site.scale,1);node.updateMatrix();
            mesh.setMatrixAt(i,node.matrix);
            if(slot===0)mesh.setColorAt(i,new T.Color(0xffd650));
          }
          mesh.computeBoundingSphere();
          group.add(mesh);
        }
      }
      parent.add(group);
      sections.push([group,span[Math.floor(span.length/2)]]);
    }
  }
  const cutoff=low?212:340;
  return camera=>{
    for(const [group,middle] of sections)
      group.visible=(camera.position.x-middle.x)**2+(camera.position.z-middle.z)**2<cutoff**2;
  };
}
