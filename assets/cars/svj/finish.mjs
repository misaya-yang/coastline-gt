// V9 film on the existing independently authored SVJ-inspired vehicle. No extra
// geometry, shadow pass, transparent transmission or texture read on the hot path.
export function finishSVJ(T,m) {
 function set(i,hex,params={}){const mat=m[i];if(!mat)return;mat.color.setHex(hex);Object.assign(mat,params);mat.needsUpdate=true;}
 // Vertices in this mesh embed the old copper/violet showroom livery, including
 // highlight bands. Cancel that static livery: reflections now come from the world.
 set(0,0xc8751b,{name:'SVJ | three-coat bronze orange',vertexColors:false,metalness:.46,roughness:.32,clearcoat:.96,clearcoatRoughness:.12,envMapIntensity:.94,side:T.FrontSide});
 // Optical laminate is gently green at the edge; let the pre-existing dashboard
 // and seats read instead of brown tint. forceSinglePass avoids two glass passes.
 for(const i of [4,5])set(i,i===4?0x687c79:0x51656a,{opacity:i===4?.37:.46,transparent:true,metalness:.035,roughness:i===4?.15:.18,clearcoat:.62,clearcoatRoughness:.10,side:T.FrontSide,envMapIntensity:1.05,forceSinglePass:true,depthWrite:false});
 for(const i of [3,30,50])set(i,i===50?0x34383b:0x24292a,{roughness:.38,metalness:.16,envMapIntensity:.84});
 set(21,0xd7e1df,{opacity:.11,side:T.FrontSide,metalness:0,roughness:.12,clearcoat:.85,forceSinglePass:true,depthWrite:false});
 set(25,0x6a8790,{metalness:.16,roughness:.09,clearcoat:.93});
 set(26,0xc5d2d3,{metalness:.2,roughness:.19,emissiveIntensity:1.05});
 set(27,0xdce9ed,{metalness:.04,roughness:.24,emissiveIntensity:.76});
 set(38,0x341018,{name:'SVJ | deep garnet reflector',metalness:.26,roughness:.23});
 set(39,0x600d15,{name:'SVJ | sealed cherry border',metalness:.25,roughness:.19});
 set(40,0x9e0c17,{name:'SVJ | triple Y taillight guide',metalness:.08,roughness:.21});m[40].emissive.setHex(0xfa271e);
 set(41,0xcb3031,{name:'SVJ | ruby guide core',metalness:.06,roughness:.22});m[41].emissive.setHex(0xff4124);
 set(42,0x909ca2,{name:'SVJ | white reversing lens',metalness:.23,roughness:.26});
 for(const [i,c] of [[61,0x37383c],[62,0x55565b],[63,0x75767b],[64,0x383a3d]])set(i,c,{metalness:.76,roughness:i===63?.29:.34});
 set(68,0x383c3c,{metalness:.34,roughness:.56});
 set(70,0x494b49,{metalness:.4,roughness:.52});
 set(72,0x9b351d,{metalness:.21,roughness:.32,clearcoat:.57,clearcoatRoughness:.14});
}
