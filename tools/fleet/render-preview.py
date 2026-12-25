import moderngl as m,numpy as np,json,pathlib,os,sys
from PIL import Image
ctx=m.create_standalone_context(backend='egl',require=330)
W,H=864,510
p=ctx.program(vertex_shader='''#version 330
uniform mat4 vp;in vec3 pos;in vec3 nor;out vec3 P;out vec3 N;void main(){P=pos;N=nor;gl_Position=vp*vec4(pos,1.);}''',fragment_shader='''#version 330
in vec3 P;in vec3 N;out vec4 outCol;uniform vec3 eye,color,emi;uniform float metal,rough,clearcoat,alpha;uniform int ground;
vec3 ton(vec3 v){return pow(clamp(v*(2.51*v+.03)/(v*(2.43*v+.59)+.14),0.,1.),vec3(1./2.2));}
vec3 env(vec3 r,float h){vec3 e=mix(vec3(.045,.049,.055),vec3(.55,.65,.76),clamp(.45+r.y*.64,0.,1.));vec3 L[4]=vec3[4](vec3(-.8,1.,.4),vec3(.7,.5,-.9),vec3(.1,.43,.9),vec3(.91,.12,.2));for(int i=0;i<4;i++)e+=pow(max(0.,dot(r,normalize(L[i]))),(25.+27.*i)/(1.+10.*h*h))*(i==0?vec3(4.3,3.8,3.4):vec3(2.4,2.7,3.0));return e;}
void main(){if(ground==1){float ao=.76*exp(-dot(P.xz/vec2(1.01,2.16),P.xz/vec2(1.01,2.16)));for(int a=0;a<4;a++){vec2 q=(P.xz-vec2((a%2==0?-.81:.81),(a<2?-1.3:1.3)))/vec2(.28,.39);ao+=.43*exp(-dot(q,q));}outCol=vec4(ton(mix(vec3(.15,.19,.23),vec3(.24,.29,.34),smoothstep(0.,14.,length(P.xz)))*max(.15,1.-ao)),1);return;}
vec3 v=normalize(eye-P),n=normalize(N);if(dot(n,v)<0.)n=-n;vec3 r=reflect(-v,n);float nv=max(.001,dot(n,v)),fr=pow(1.-nv,5.);vec3 f0=mix(vec3(.04),color,metal),envR=env(r,rough);
vec3 c=color*(.32+.46*(n.y*.5+.5))*(1.-.61*metal)+envR*(f0+fr*(1.-f0))*(.73-.26*rough);
vec3 L[2]=vec3[2](normalize(vec3(-3,6,3)),normalize(vec3(3,4,-5)));for(int i=0;i<2;i++){float nl=max(dot(n,L[i]),0.),nh=max(dot(n,normalize(v+L[i])),0.);c+=(i==0?vec3(1.9,1.70,1.5):vec3(.94,1.,1.17))*(color*(1.-metal)*nl*.40+f0*pow(nh,4.+(1.-rough)*56.)*(.45+.58*metal));}
c+=emi*.43+clearcoat*env(r,.10)*(.019+.20*fr);c*=.74+.26*smoothstep(0.,.58,P.y);outCol=vec4(ton(c),alpha);}''')
f=ctx.simple_framebuffer((W,H),components=3);f.use();ctx.viewport=(0,0,W,H)
tmp=pathlib.Path('/tmp/cgt-fleet-visual');root=pathlib.Path.cwd();unit=lambda x:x/np.linalg.norm(x)
def bufge(arr,indices):
 va=ctx.buffer(np.array(arr,'f4').tobytes());el=ctx.buffer(np.array(indices,'u4').tobytes());return (ctx.vertex_array(p,[(va,'3f 3f','pos','nor')],el),va,el)
floor=bufge([[-70,-.018,-70,0,1,0],[-70,-.018,70,0,1,0],[70,-.018,-70,0,1,0],[70,-.018,70,0,1,0]],[0,1,2,2,1,3])
for id in sys.argv[1:] or ['gt3','chiron','r8','amggt','gtr','f40','svj']:
 meta=json.loads((tmp/(id+'.json')).read_text());data=(tmp/(id+'.dat')).read_bytes();meshes=[]
 for o in meta:
  vb=ctx.buffer(data[o['off']:o['idxOff']]);ib=ctx.buffer(data[o['idxOff']:o['idxOff']+o['ni']*4]); vao=ctx.vertex_array(p,[(vb,'3f 3f','pos','nor')],ib);meshes.append([o,vao,vb,ib])
 meshes.sort(key=lambda z:z[0]['alpha']<.96)
 for rev,view in enumerate(['front','rear']):
  d=-1 if rev else 1;eye=np.array([4.55*d,2.12,4.9*d]);v=unit(np.array([0,.57,0])-eye);rt=unit(np.cross(v,[0,1,0]));up=np.cross(rt,v);a=np.eye(4);a[:3,:3]=[rt,up,-v];a[:3,3]=-a[:3,:3]@eye;pr=np.zeros((4,4));t=1/np.tan(.485/2);pr[0,0]=t*H/W;pr[1,1]=t;pr[2,2]=-1.003;pr[2,3]=-.2;pr[3,2]=-1;p['vp'].write(np.array(pr@a,'f4').T.tobytes());p['eye'].value=tuple(eye);f.clear(.52,.57,.61,1,depth=1);ctx.enable(m.DEPTH_TEST);ctx.disable(m.BLEND);ctx.depth_mask=True;p['ground'].value=1;floor[0].render();p['ground'].value=0
  for o,vao,_,_ in meshes:
   for u,k in [('color','col'),('emi','emi')]:p[u].value=tuple(o[k])
   for u,k in [('metal','metal'),('rough','rough'),('alpha','alpha'),('clearcoat','clear')]:p[u].value=o[k]
   if o['alpha']<.96:ctx.enable(m.BLEND);ctx.blend_func=m.SRC_ALPHA,m.ONE_MINUS_SRC_ALPHA;ctx.depth_mask=False
   vao.render()
  ctx.depth_mask=True;im=Image.frombytes('RGB',(W,H),f.read(components=3,alignment=1)).transpose(Image.Transpose.FLIP_TOP_BOTTOM).resize((720,428),Image.Resampling.LANCZOS);folder=root/'assets/cars'/id;folder.mkdir(exist_ok=True);out=folder/('garage-'+view+'.webp');staged=out.with_suffix('.tmp');im.save(staged,format='WebP',quality=91);staged.replace(out);print('EGL',id,view,out.stat().st_size,flush=True)
 for _,vao,vb,ib in meshes:vao.release();vb.release();ib.release()
