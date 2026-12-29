# Builds one game-ready player: python3 -I -c "exec(open('build.py').read())" federer ...
import sys,os; sys.path.insert(0,'/home/user/bl')
exec(open('/home/user/bl/body.py').read()); from load import arrays,part,zup
import bpy
from PIL import Image
from scipy.spatial import cKDTree
from scipy.interpolate import RBFInterpolator
from scipy.ndimage import map_coordinates,gaussian_filter,distance_transform_edt
from players import PL
TX=AR+'textures/'; OUT='/home/user/bl/out/'; os.makedirs(OUT,exist_ok=True)
lin=lambda c:np.clip(c,0,1)**2.2; srgb=lambda c:np.clip(c,0,1)**(1/2.2)
img=lambda p,m='RGB':np.asarray(Image.open(p).convert(m)).astype(float)/255
def sample(im,x,y): return np.stack([map_coordinates(im[...,k],[y,x],order=3 if len(x)<4e6 else 1,mode='nearest',prefilter=True) for k in range(im.shape[2])],-1)
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
BI={n:i for i,n in enumerate(BN)}
# ---- soups: dict(P verts, Q weights, F tris (vertex), U tris (uv index), uv)
def tri(Fv,Fu):
    a,b=[],[]
    for f,u in zip(Fv,Fu):
        for k in range(2,len(f)): a.append((f[0],f[k-1],f[k])); b.append((u[0],u[k-1],u[k]))
    return np.array(a),np.array(b)
def subsurf(P,Q,Fv,Fu,uv,lv=1):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    m=bpy.data.meshes.new('m'); m.from_pydata(P.tolist(),[],[list(f) for f in Fv]); L=m.uv_layers.new(); L.data.foreach_set('uv',np.concatenate([uv[i] for f in Fu for i in f]).ravel()); o=bpy.data.objects.new('m',m); bpy.context.collection.objects.link(o)
    used=[j for j in range(Q.shape[1]) if Q[:,j].max()>1e-4]
    for j in used:
        g=o.vertex_groups.new(name=str(j))
        for i in np.nonzero(Q[:,j]>1e-5)[0]: g.add([int(i)],float(Q[i,j]),'REPLACE')
    s=o.modifiers.new('s','SUBSURF'); s.levels=lv; s.uv_smooth='NONE'; s.boundary_smooth='ALL'; e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); n=bpy.data.meshes.new_from_object(e)
    P2=np.zeros(len(n.vertices)*3); n.vertices.foreach_get('co',P2); Q2=np.zeros((len(n.vertices),Q.shape[1]))
    for v in n.vertices:
        for g in v.groups: Q2[v.index,used[g.group]]=g.weight
    uu=np.zeros(len(n.loops)*2); n.uv_layers[0].data.foreach_get('uv',uu); uu=uu.reshape(-1,2); key=np.round(uu*20000).astype(int); _,fi,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.ravel()
    FV=[list(p.vertices) for p in n.polygons]; FU=[[int(inv[l]) for l in p.loop_indices] for p in n.polygons]
    return P2.reshape(-1,3),Q2,FV,FU,uu[fi]
def soup(P,Q,Fv,Fu,uv,part):
    a,b=tri(Fv,Fu); return dict(P=P,Q=Q,F=a,U=b,uv=np.asarray(uv,float).copy(),part=part)
def compact(s):
    k,inv=np.unique(s['F'],return_inverse=True); s['P']=s['P'][k]; s['Q']=s['Q'][k]; s['F']=inv.reshape(-1,3); k,inv=np.unique(s['U'],return_inverse=True); s['uv']=s['uv'][k]; s['U']=inv.reshape(-1,3); return s
def clip(s,h):
    """keep where h(vertex)>=0, cutting triangles cleanly"""
    F_,U_=[],[]; P,Q,uv,H=list(s['P']),list(s['Q']),list(s['uv']),list(h); ce,cu={},{}
    for f,u in zip(s['F'],s['U']):
        q=[H[i]>=0 for i in f]
        if all(q): F_.append(f); U_.append(u); continue
        if not any(q): continue
        a,b=[],[]
        for k in range(3):
            i,j,x,y=f[k],f[(k+1)%3],u[k],u[(k+1)%3]
            if q[k]: a.append(i); b.append(x)
            if q[k]!=q[(k+1)%3]:
                t=H[i]/(H[i]-H[j]); e=(min(i,j),max(i,j)); 
                if e not in ce: ce[e]=len(P); P.append(P[i]*(1-t)+P[j]*t); Q.append(Q[i]*(1-t)+Q[j]*t); H.append(0)
                e2=(e,min(x,y),max(x,y))
                if e2 not in cu: cu[e2]=len(uv); uv.append(uv[x]*(1-t)+uv[y]*t)
                a.append(ce[e]); b.append(cu[e2])
        for k in range(2,len(a)): F_.append((a[0],a[k-1],a[k])); U_.append((b[0],b[k-1],b[k]))
    return compact(dict(P=np.array(P),Q=np.array(Q),F=np.array(F_),U=np.array(U_),uv=np.array(uv),part=s['part']))
def normals(P,F):
    n=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); N=np.zeros_like(P)
    for k in range(3): np.add.at(N,F[:,k],n)
    return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
def loops(F):
    """boundary loops as ordered vertex lists"""
    E=set(); 
    for f in F:
        for k in range(3): E.add((f[k],f[(k+1)%3]))
    nx={a:b for a,b in E if (b,a) not in E}; out=[]
    while nx:
        a=next(iter(nx)); l=[a]; b=nx.pop(a)
        while b!=a and b in nx: l.append(b); b=nx.pop(b)
        out.append(l)
    return out
def rim(s,depth,sel=None):
    """turn every open edge inwards a little, so cloth has thickness"""
    N=normals(s['P'],s['F']); P,Q,uv,F_,U_=[list(s[k]) for k in('P','Q','uv','F','U')]; vu={}
    for f,u in zip(s['F'],s['U']):
        for i,x in zip(f,u): vu.setdefault(i,x)
    for l in loops(s['F']):
        if len(l)<6 or (sel and not sel(s['P'][l].mean(0))): continue
        ids=[]
        for i in l: ids.append((len(P),len(uv))); P.append(s['P'][i]-N[i]*depth); Q.append(s['Q'][i]); uv.append(s['uv'][vu[i]])
        for k in range(len(l)):
            i,j=l[k],l[(k+1)%len(l)]; (a,x),(b,y)=ids[k],ids[(k+1)%len(l)]; F_+=[(j,i,a),(j,a,b)]; U_+=[(vu[j],vu[i],x),(vu[j],x,y)]
    return dict(P=np.array(P),Q=np.array(Q),F=np.array(F_),U=np.array(U_),uv=np.array(uv),part=s['part'])
# ---- rasterise a uv layout: for each texel the triangle and barycentrics
def raster(s,size,pad=6,box=None):
    T=s['uv'][s['U']]*size-.5; T[...,1]=T[...,1]; ti=-np.ones((size,size),int); B=np.zeros((size,size,3))
    for t,(a,b,c) in enumerate(T):
        x0,y0=np.floor(np.minimum(np.minimum(a,b),c)-1).astype(int); x1,y1=np.ceil(np.maximum(np.maximum(a,b),c)+1).astype(int); x0,y0,x1,y1=max(x0,0),max(y0,0),min(x1,size-1),min(y1,size-1)
        if x1<x0 or y1<y0: continue
        d=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
        if abs(d)<1e-9: continue
        X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1)); v=((X-a[0])*(c[1]-a[1])-(c[0]-a[0])*(Y-a[1]))/d; w=((b[0]-a[0])*(Y-a[1])-(X-a[0])*(b[1]-a[1]))/d; u=1-v-w; m=(u>=-.02)&(v>=-.02)&(w>=-.02); r=ti[y0:y1+1,x0:x1+1]; r[m]=t; B[y0:y1+1,x0:x1+1][m]=np.stack([u,v,w],-1)[m]
    return ti,B
def texels(s,size):
    ti,B=raster(s,size); yy,xx=np.nonzero(ti>=0); t=ti[yy,xx]; b=B[yy,xx]; N=normals(s['P'],s['F']); g=lambda A:(A[s['F'][t]]*b[...,None]).sum(1); n=g(N); return yy,xx,g(s['P']),n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9),(s['uv'][s['U'][t]]*b[...,None]).sum(1)
def dilate(im,mask,r=12):
    d,(iy,ix)=distance_transform_edt(~mask,return_indices=True); out=im.copy(); q=(~mask); out[q]=im[iy[q],ix[q]]; return out
class Old:
    """colours of the game's own kit, read from the nearest point of the old model"""
    def __init__(s,p):
        s.a=arrays(p); a=s.a; I=a['I']; s.t=np.array([part(*a['T'][f].mean(0)) for f in I]).astype('U8'); cy=a['P'][I].mean(1); s.t[(cy[:,1]>13)&(s.t=='shoe')]='wrist'; s.t[(cy[:,1]<9)&(s.t=='wrist')]='none'; s.t[(cy[:,1]>16)&(s.t=='wrist')]='face'; s.tree={}; ce=a['T'][I].mean(1)*1024; s.t[(s.t=='tee')&(len(s.verts('tee'))>300)&(ce[:,0]>105)&(ce[:,0]<195)&(ce[:,1]<52)]='none'
        s.im={k:img(X+f'{p}-{k}.webp') for k in('default','wim')}
    def verts(s,part,f=None): return s.a['P'][np.unique(s.a['I'][s.t==part])]
    def pts(s,part):
        if part not in s.tree:
            I=s.a['I'][s.t==part]; P,T=s.a['P'],s.a['T']; ar=np.linalg.norm(np.cross(P[I[:,1]]-P[I[:,0]],P[I[:,2]]-P[I[:,0]]),axis=1); n=500000; r=np.random.default_rng(1); k=r.choice(len(I),n,p=ar/ar.sum()); u,v=r.random(n),r.random(n); q=u+v>1; u[q],v[q]=1-u[q],1-v[q]; b=np.stack([1-u-v,u,v],1)[...,None]; s.tree[part]=(cKDTree((P[I[k]]*b).sum(1)),(T[I[k]]*b).sum(1))
        return s.tree[part]
    def bake(s,part,pos,skin):
        tr,uv=s.pts(part); d,i=tr.query(pos,workers=4); c=uv[i]; return sample(s.im[skin],c[:,0]*1024-.5,c[:,1]*1024-.5),d
# ---- where things sit in the two pictures
HEADBOX=(.49,.0,1.4); BODYBOX=(0,.0,.63)
def skinuv(uv,F_):
    u=uv[:,0]; v=1-uv[:,1]; o=np.zeros_like(uv); head=(u>.633)&(v>.17)&(v<.87); hand=(v>.79)&(u>.355)&(u<.78)&~head
    o[:]=np.stack([u*.63,v*.63],1); o[head]=np.stack([(u[head]-.633)*1.37+.495,(v[head]-.18)*1.42+.005],1); o[hand]=np.stack([(u[hand]-.355)*.95+.005,(v[hand]-.79)*.95+.60],1); return o
FACE={'eyeL':(770,335),'eyeR':(627,335),'eyeLo':(806,330),'eyeRo':(592,330),'eyeLi':(743,328),'eyeRi':(655,328),'tip':(698,262),'wingL':(730,255),'wingR':(667,255),'base':(698,238),'mL':(742,187),'mR':(656,187),'m':(698,185),'browL':(780,372),'browR':(617,372)}
def mhface(P):
    seen={}
    for j in GR['body']:
        for v,t in zip(*F[j]): seen[t]=v
    ts=np.array(list(seen)); tv=np.array([seen[t] for t in ts]); tr=cKDTree(VT[ts]); r={}
    for k,(x,y) in FACE.items():
        d,i=tr.query([(2047-y)/2048,1-(360+x)/2048],k=3); w=1/(d+1e-5); r[k]=(P[tv[i]]*w[:,None]).sum(0)/w.sum()
    return r
from drape import drape
def hang(name,s,bp,bq,bf,pin,loose):
    new,_=drape(s['P'],s['Q'],s['F'],bp,bq,bf,pin,loose); d=new-s['P']; l=np.linalg.norm(d,axis=1); d*=np.minimum(1,.55/np.maximum(l,1e-6))[:,None]
    nb=[set() for _ in s['P']]
    for f in s['F']:
        for a in f: nb[a].update(f)
    nb=[list(x) for x in nb]; d=np.array([.55*d[i]+.45*d[n].mean(0) for i,n in enumerate(nb)]); 
    for _ in range(2 if name=='sh' else 0): d=np.array([.5*d[i]+.5*d[n].mean(0) for i,n in enumerate(nb)])
    s['P']=s['P']+d
def build(pid):
    C=PL[pid]; V=V0.copy()
    for t,w in {**dict(BASE),**C['shape']}.items():
        if '/x-' in t:
            for sd in 'lr': V+=w*target(t.replace('/x-',f'/{sd}-'))
        else: V+=w*target(t)
    M=bonemaps(V); G=gweights; old=Old(pid); parts=[]
    def armsplit(P,Q):
        for sd,sg in(('L',1),('R',-1)):
            w=Q[:,BI[f'Bip01_{sd}_UpperArm']].copy(); t=sm(2.5,3.9,np.abs(P[:,0])); Q[:,BI[f'Bip01_{sd}UpArmTwist']]+=w*(1-t); Q[:,BI[f'Bip01_{sd}UpArmTwist1']]+=w*t; Q[:,BI[f'Bip01_{sd}_UpperArm']]=0
        return Q
    drop=lambda p:.30*np.exp(-((np.abs(p[:,0])-2.25)/.62)**2)*sm(14.9,15.7,p[:,1])
    P=pose(V,W_,M); P[:,1]-=drop(P)*(P[:,1]<16.3); hc=np.array([0,17.0,.45]); hw=P[:,1]>16.2; Q=armsplit(P,G(W_))
    # ---- skin
    suit=proxy('proxies/outfit_male_casualsuit04.pack',V); hid=np.zeros(len(P),bool); hid[suit['hide']]=1; hid[(P[:,1]<9.3)&(np.abs(P[:,0])<3)]=0; hid[P[:,1]<1.35]=1; hid[(np.abs(P[:,0])<2.95)&(P[:,1]>9.3)&(P[:,1]<14.75)]=1; hid[(np.abs(P[:,0])>2.2)&(np.abs(P[:,0])<2.75)]=1
    b=[F[j] for j in GR['body'] if not all(hid[i] for i in F[j][0])]; PS=P.copy(); ax_=np.abs(P[:,0]); kk=.34*sm(4.0,3.5,ax_)*(ax_>2.2)*(P[:,1]>13)
    for sg,g in((1,'L'),(-1,'R')): a_=GJ[f'Bip01_{g}_UpperArm']-[0,.22,0]; d_=GJ[f'Bip01_{g}_Forearm']-[0,.08,0]-a_; d_/=np.linalg.norm(d_); m_=P[:,0]*sg>0; c_=a_+np.outer((P-a_)@d_,d_); PS[m_]=(P+(c_-P)*kk[:,None])[m_]
    body=soup(PS,Q,[f[0] for f in b],[f[1] for f in b],VT,0); mhuv=VT.copy(); body['mh']=0; body['uv']=skinuv(VT,None); skin_src=dict(body); skin_src['uv0']=mhuv
    L=mhface(P)
    # ---- shirt and shorts
    sp,sq=pose(suit['P'],suit['W'],M),armsplit(pose(suit['P'],suit['W'],M),G(suit['W'])); vtop=1-suit['uv'][:,1]; top=[np.mean([vtop[i] for i in u])<.40 for u in suit['U']]
    sub=lambda w:[(f,u) for f,u,t in zip(suit['F'],suit['U'],top) if t==w]
    def cloth(w,part): 
        fs=sub(w); p2,q2,fv,fu,uv=subsurf(sp,sq,[f for f,_ in fs],[u for _,u in fs],suit['uv'],1); s=compact(soup(p2,q2,fv,fu,uv,part)); s['uv'][:,1]=1-s['uv'][:,1]; return s
    tee=cloth(True,1); cen=np.array([0,0,.3]); p=tee['P']; ax=np.abs(p[:,0]); slim=C.get('slim',.94); t=sm(15,13.5,p[:,1])*sm(3.0,2.2,ax); p[:,0]*=1-(1-slim)*t; p[:,2]=.35+(p[:,2]-.35)*(1-(1-slim)*t)
    bf=[F[j][0] for j in GR['body']]; bp=P[:13380]; bq=Q[:13380]
    p=tee['P']; p[:,1]-=drop(p); pin=sm(15.0,15.5,p[:,1])*sm(2.4,1.5,np.abs(p[:,0])); hang('tee',tee,bp,bq,bf,pin,C.get('loose',1.035))
    tee=rim(tee,.07); sh=cloth(False,2); hem=C.get('hem',6.75); sh=clip(sh,sh['P'][:,1]-hem); sh=clip(sh,10.75-sh['P'][:,1]); p=sh['P']; k=sm(9.7,10.4,p[:,1]); p[:,0]*=1-.09*k; p[:,2]=.3+(p[:,2]-.3)*(1-.09*k); p=tee['P']; k=sm(11.2,10.0,p[:,1]); p[:,0]*=1+.05*k; p[:,2]=.3+(p[:,2]-.3)*(1+.07*k); p=sh['P']
    for sg in(1,-1):
        m=p[:,0]*sg>0; c=np.array([sg*.93,0,.25]); k=sm(9.6,hem,p[:,1])*C.get('flare',.2)+.03; d=p-c; d[:,1]=0; r=np.maximum(np.linalg.norm(d,axis=1),1e-6)[:,None]; side=np.where(d[:,0]*sg<0,.35,1); p[m]+=(d/r*(k*side)[:,None])[m]
    pin=sm(10.0,10.4,sh['P'][:,1]); hang('sh',sh,bp,bq,bf,pin,1.03); sh=rim(sh,.07)
    parts+=[tee,sh]
    # ---- shoes and socks
    q=proxy(f"proxies/shoes_shoes0{C.get('shoe',5)}.pack",V); s=soup(pose(q['P'],q['W'],M),G(q['W']),q['F'],q['U'],q['uv'],4); s['mhuv']=s['uv'].copy(); s['uv'][:,1]=1-s['uv'][:,1]; s['uv']=s['uv']*.285+[.003,.708]; lo=s['P'][:,1].min(); s['P'][:,1]-=lo*np.clip((1.5-s['P'][:,1])/1.5,0,1); parts.append(s); shoe=s
    # ---- wrist bands cut from the forearm
    ov=old.verts('wrist'); 
    for g,sg,bx in(('L',1,.68),('R',-1,.84)):
        m=ov[(ov[:,0]*sg>4)&(ov[:,1]>13)]; 
        if len(m)<12: continue
        a,b_=GJ[f'Bip01_{g}_Forearm']-[0,.08,0],GJ[f'Bip01_{g}_Hand']; d=(b_-a)/np.linalg.norm(b_-a); tt=(m-a)@d; t0,t1=tt.min(),tt.max(); 
        fb=[F[j] for j in GR['body'] if all(P[i][0]*sg>5 for i in F[j][0])]; s=soup(P,Q,[f[0] for f in fb],[f[1] for f in fb],VT,5); s=compact(s); t=(s['P']-a)@d; s=clip(s,t-t0); t=(s['P']-a)@d; s=clip(s,t1-t); N=normals(s['P'],s['F']); t=(s['P']-a)@d; e=np.minimum(t-t0,t1-t); s['P']+=N*(.05+.07*sm(0,.12,e))[:,None]*(.6 if t1-t0<.4 else 1); r=s['P']-a-np.outer(t,d); an=np.arctan2(r[:,2],r[:,1]); s=cyl(s,an,(t-t0)/(t1-t0),(bx+.005,.708,.15,.10)); s=rim(s,.05); s['old']='wrist'; parts.append(s)
    # ---- hair, band, cap
    hd=proxy(f"proxies/hair_{C['hair']}.pack",V); hs=soup(pose(hd['P'],hd['W'],M),G(hd['W']),hd['F'],hd['U'],hd['uv'],3); hs['uv'][:,1]=1-hs['uv'][:,1]; scalp=cKDTree(P[:13380][hw[:13380]]); SP=P[:13380][hw[:13380]]
    grow=C.get('hairscale',(1,1,1)); d,i=scalp.query(hs['P']); hs['P']=SP[i]+(hs['P']-SP[i])*C.get('puff',1); hs['P']=hc+(hs['P']-hc)*np.array(grow)
    if C.get('band'):
        y0,sl,wd=C['band']; h=lambda p:p[:,1]-(y0+sl*(p[:,2]-1.4)); e=h(hs['P']); d,i=scalp.query(hs['P']); k=sm(-.12,.03,e)*sm(wd+.12,wd-.03,e); near=np.minimum(1,.05/np.maximum(d,1e-4)); f=1-(1-near)*k; hs['P']=SP[i]+(hs['P']-SP[i])*f[:,None]
        n,r_=72,7; zc=.42; sc=SP[(np.abs(SP[:,0])<.80)]; er=h(sc); rows=[]
        for j in range(r_):
            y=wd*j/(r_-1); q=sc[np.abs(er-y)<.09]; an=np.arctan2(q[:,0],q[:,2]-zc); rd=np.hypot(q[:,0],q[:,2]-zc); g=np.array([(lambda w:(w*rd).sum()/w.sum())(np.exp(-(((an-t+np.pi)%(2*np.pi)-np.pi)/.16)**2)) for t in np.linspace(0,2*np.pi,n,endpoint=False)]); f_=np.fft.rfft(g); f_[7:]=0; f_[1:7:2]*=np.where(np.arange(1,7,2)>4,.5,1); rows.append(np.fft.irfft(f_,n))
        g=np.mean(rows,0)*.6+np.array(rows)*.4; p=[];uv=[]; bx=(.325,.708,.34,.12)
        for j in range(r_):
            for k in range(n+1):
                t=2*np.pi*(k%n)/n; R=g[j][k%n]+.075+.03*np.sin(np.pi*j/(r_-1)); z=zc+np.cos(t)*R; p.append((np.sin(t)*R,y0+sl*(z-1.4)+wd*j/(r_-1),z)); uv.append((bx[0]+((k/n+.5)%1 if k<n or 1 else 0)*bx[2],bx[1]+(1-j/(r_-1))*bx[3]))
        fv=[(j*(n+1)+k,j*(n+1)+k+1,(j+1)*(n+1)+k+1,(j+1)*(n+1)+k) for j in range(r_-1) for k in range(n)]; uv=np.array(uv).reshape(r_,n+1,2)
        # the seam of the picture is at the back
        fu=[];U2=[]
        for j in range(r_-1):
            for k in range(n):
                q=[]; 
                for jj,kk in((j,k),(j,k+1),(j+1,k+1),(j+1,k)): x=(kk/n+.5); x=x-1 if k>=n//2 else x; q.append(len(U2)); U2.append((bx[0]+x*bx[2],bx[1]+(1-jj/(r_-1))*bx[3]))
                fu.append(q)
        p=np.array(p); hq=np.zeros((len(p),32)); hq[:,BI['Bip01_Head']]=1; wm=np.array([i-(n if i%(n+1)==n else 0) for i in range(len(p))]); s=compact(soup(p,hq,[[wm[i] for i in f] for f in fv],fu,np.array(U2),5)); u_,iv=np.unique(np.round(s['uv']*1e5),axis=0,return_inverse=True); s['uv'],s['U']=u_/1e5,iv.ravel()[s['U']]; s=rim(s,.06); s['old']='band'; parts.append(s)
    if C.get('cap'):
        a=old.a; I=a['I'][old.t=='band']; s=compact(dict(P=a['P'].copy(),Q=np.eye(32)[np.full(len(a['P']),BI['Bip01_Head'])],F=I,U=I,uv=a['T'].copy(),part=5)); 
        # weld by position, one smooth level
        k=np.round(s['P']*200).astype(int); _,fi,inv=np.unique(k,axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); f=inv[s['F']]; ok=[len(set(x))==3 for x in f]; p2,q2,fv,fu,uv=subsurf(s['P'][fi],s['Q'][fi],f[ok].tolist(),s['U'][ok].tolist(),s['uv'],1); s=soup(p2,q2,fv,fu,uv,5); s['oldT']=1
        s['uv']=(s['uv']-[.812,.5])/[.188,.2]*[.34,.17]+[.325,.708]; cc=np.array(C['cap']); s['P']=(s['P']-[0,17.8,.4])*cc[3:]+[0,17.8,.4]+cc[:3]; e0=np.array([0,17.2,.42]); un=lambda v:v/np.linalg.norm(v,axis=1,keepdims=True); up=SP[SP[:,1]>17.0]; ar=np.linalg.norm(up-e0,axis=1); at=cKDTree(un(up-e0)); vv=s['P']-e0; rr=np.linalg.norm(vv,axis=1); _,i=at.query(un(vv),k=5); need=ar[i].max(1)+.07; ok=(rr>.7)&(rr<1.9); r0=np.where(ok,np.maximum(1,need/rr),1); vt=cKDTree(un(vv)); nn=vt.query_ball_point(un(vv),.22); g=np.array([np.median(np.sort(r0[n])[-max(1,len(n)//3):]) for n in nn]); g=np.array([g[n].mean() for n in nn]); s['P']=e0+vv*g[:,None]; print('cap pushed',g.max(),(g>1).mean()); parts.append(s)
        # hair stays under the cap
        ct=cKDTree(s['P']); e=hs['P'][:,1]-(17.35+C.get('caplift',0)); d,i=scalp.query(hs['P']); f=np.minimum(1,.02/np.maximum(d,1e-4)); k=sm(-.25,.0,e); hs['P']=SP[i]+(hs['P']-SP[i])*(1-(1-f)*k)[:,None]
    # ---- eyes: the picture of the face is laid over them from the front
    ey=proxy('proxies/eyes_low-poly.pack',V); es=soup(pose(ey['P'],ey['W'],M),G(ey['W']),ey['F'],ey['U'],ey['uv'],0); keep=(es['P'][es['F']][:,:,2].mean(1)>es['P'][:,2].mean()); es['F'],es['U']=es['F'][keep],es['F'][keep]; ex=(-.62,.62,L['eyeL'][1]-.2,L['eyeL'][1]+.2); es['uv']=np.stack([(es['P'][:,0]-ex[0])/(ex[1]-ex[0])*.24+.01,(ex[3]-es['P'][:,1])/(ex[3]-ex[2])*.0775+.76],1); es=compact(es); eyes=es
    # ==== pictures
    S=1024; tone=np.array(C['tone'])/255; src=img(TX+C.get('skin','skin_young_caucasian_male')+'.jpg'); r=src[700:1100,250:600].reshape(-1,3); gain=lin(tone)/lin(r).mean(0)
    im=np.zeros((S,S,3)); mk=np.zeros((S,S),bool); s2=dict(body); s2['F'],s2['U']=body['F'],body['U']; yy,xx,p,n,uvn=texels(s2,S)
    s3=dict(s2); s3['uv']=mhuv; ti,B=raster(s2,S); t=ti[yy,xx]; muv=(mhuv[s2['U'][t]]*B[yy,xx][...,None]).sum(1); c=lin(sample(src,muv[:,0]*2048-.5,(1-muv[:,1])*2048-.5))
    # thin-plate map from the new face to the old face picture
    ol=dict(eyeL=(497,823),eyeR=(437,823),eyeLo=(512,826),eyeRo=(422,826),eyeLi=(483,826),eyeRi=(451,826),tip=(467,852),wingL=(485,857),wingR=(449,857),base=(467,864),mL=(489,883),mR=(445,883),m=(467,883),browL=(499,808),browR=(435,808)); ol.update(C.get('marks',{}))
    q=P[:13380]; f=q[(q[:,2]>.6)&(np.abs(q[:,0])<.08)]; chin=f[(f[:,1]<L['m'][1]-.25)]; cy=chin[np.argmax(chin[:,2]-.6*np.abs(chin[:,1]-(L['m'][1]-.55)))][1]; keys=[k for k in ol if k in L and not k.startswith('brow')]; kx=(ol['eyeL'][0]-ol['eyeR'][0])/(L['eyeL'][0]-L['eyeR'][0]); ky=(ol['m'][1]-ol['eyeL'][1])/(L['eyeL'][1]-L['m'][1]); chy=C.get('chin',914); src_=[L[k][:2] for k in keys]; dst=[ol[k] for k in keys]
    for x,y,yo in((0,cy,chy),(.35,cy+.08,chy-5),(.6,L['m'][1]-.05,ol['m'][1]+3),(.72,L['base'][1],ol['base'][1]),(.75,L['eyeL'][1],ol['eyeL'][1]),(0,L['eyeL'][1]+.75,ol['eyeL'][1]-.75*ky),(.6,L['eyeL'][1]+.7,ol['eyeL'][1]-.7*ky)):
        for sg in((1,-1) if x else (1,)): src_.append((sg*x,y)); dst.append((467+sg*x*kx,yo))
    print('scale',(L['browL'][1]-L['eyeL'][1])*ky,kx,ky,'chin',cy)
    rb=RBFInterpolator(np.array(src_),np.array(dst,float),kernel='thin_plate_spline',smoothing=C.get('soft',.004))
    front=(n[:,2]>.05)&(p[:,1]>cy-.6)&(p[:,1]<18.6)&(np.abs(p[:,0])<1.1)&(p[:,2]>.5); fi=np.nonzero(front)[0]; m=rb(p[fi][:,:2])
    face=old.im['default']
    def tidy(m):
        x,y=(m[:,0]-467)/C.get('fw',55),(m[:,1]-848)/np.where(m[:,1]>848,C.get('low',78),72); k=sm(1.0,.72,np.hypot(np.abs(x)**1.0,y)); return k*sm(C.get('fore',786)-6,C.get('fore',786)+10,m[:,1])
    ref=lin(face[828:850,425:510].reshape(-1,3)); ref=ref[(ref.sum(1)>np.percentile(ref.sum(1),35))]; fg=lin(tone)*1.0/ref.mean(0); fg=fg**.85
    def photo(m):
        c=lin(sample(face,m[:,0],m[:,1])); soft=lin(sample(np.stack([gaussian_filter(face[...,k],9) for k in range(3)],-1),m[:,0],m[:,1])); lum=soft.mean(1,keepdims=True); even=(lin(tone).mean()/fg.mean()/np.maximum(lum,.03))**C.get('even',.35); return c*fg*even
    w=tidy(m)*sm(.12,.42,n[fi][:,2]); c=c*gain; hl=gaussian_filter; c[fi]=c[fi]*(1-w)[:,None]+photo(m)*w[:,None]
    # shaved sides and stubble under the hair take the hair colour
    hcol=lin(np.array(C['hairtone'])/255); ha=np.asarray(Image.open(TX+f"hair_{C['hair']}.png").convert('RGBA'))[...,3]/255.; rg=np.random.default_rng(2); fa=np.linalg.norm(np.cross(hs['P'][hs['F'][:,1]]-hs['P'][hs['F'][:,0]],hs['P'][hs['F'][:,2]]-hs['P'][hs['F'][:,0]]),axis=1); kk=rg.choice(len(hs['F']),60000,p=fa/fa.sum()); bb=rg.dirichlet((1,1,1),60000)[...,None]; hp=(hs['P'][hs['F'][kk]]*bb).sum(1); hu=(hs['uv'][hs['U'][kk]]*bb).sum(1); al=ha[np.clip((hu[:,1]*ha.shape[0]).astype(int),0,ha.shape[0]-1),np.clip((hu[:,0]*ha.shape[1]).astype(int),0,ha.shape[1]-1)]; d,_=cKDTree(hp[al>.5]).query(p,k=12); d=d.mean(1); k=(p[:,1]>16.5)*sm(.16,.04,d)*np.maximum(C.get('stubble',.75),sm(17.0,17.4,p[:,1])*sm(.10,.05,d))*(1-(w_:=np.zeros(len(p)),w_.__setitem__(fi,w))[0]); c=c*(1-k)[:,None]+hcol*k[:,None]
    im[yy,xx]=c; mk[yy,xx]=1
    ys,xs=np.mgrid[int(.755*S):int(.845*S),0:int(.26*S)]; px=((xs+.5)/S-.01)/.24*(ex[1]-ex[0])+ex[0]; py=ex[3]-((ys+.5)/S-.76)/.0775*(ex[3]-ex[2]); m=rb(np.stack([px.ravel(),py.ravel()],1)); im[ys.ravel(),xs.ravel()]=lin(sample(face,m[:,0],m[:,1])); mk[ys,xs]=1
    im=dilate(im,mk); Image.fromarray((srgb(im)*255+.5).astype('u1')).save(OUT+pid+'-skin.webp',quality=88)
    kits={}
    for k in('default','wim'):
        im=np.zeros((S,S,3)); mk=np.zeros((S,S),bool)
        for s in parts:
            yy,xx,p,n,uv=texels(s,S)
            if s.get('oldT'): o=(uv-[.325,.708])/[.34,.17]*[.188,.2]+[.812,.5]; c=sample(old.im[k],o[:,0]*1024-.5,o[:,1]*1024-.5)
            elif s['part']==4:
                c1,d1=old.bake('shoe',p,k); c2,d2=old.bake('sock',p,k); o=(uv-[.003,.708])/.285; tex=img(TX+f"outfit_shoes0{C.get('shoe',5)}.jpg"); g=sample(tex,o[:,0]*tex.shape[1]-.5,o[:,1]*tex.shape[0]-.5); sock=(p[:,1]>1.25)&(np.linalg.norm(p[:,[0,2]]-np.stack([np.sign(p[:,0])*.95,np.full(len(p),-.5)],1),axis=1)<.62)|(p[:,1]>1.75); c=np.where(sock[:,None],c2,c1)
            else: c,_=old.bake({1:'tee',2:'shorts'}.get(s['part'],s.get('old')),p,k)
            im[yy,xx]=c; mk[yy,xx]=1
        im=dilate(im,mk); Image.fromarray((np.clip(im,0,1)*255+.5).astype('u1')).save(OUT+f'{pid}-{k}.webp',quality=88)
    # hair picture, tinted
    h=np.asarray(Image.open(TX+f"hair_{C['hair']}.png").convert('RGBA').resize((512,512),1)).astype(float)/255; l=lin(h[...,:3]).mean(-1); a=h[...,3]; mean=l[a>.6].mean(); rgb=hcol*(.45+.55*np.clip(l/mean,0,3))[...,None]; rgb=dilate(rgb,a>.35); Image.fromarray((np.dstack([srgb(rgb),a])*255+.5).astype('u1'),'RGBA').save(OUT+pid+'-hair.webp',quality=86)
    # ==== geometry
    PP,NN,TT,SI,SW,II,PT,groups=[],[],[],[],[],[],[],[]; n0=0
    for name,ls in(('skin',[body,eyes]),('kit',parts),('hair',[hs])):
        st=sum(map(len,II))*3
        for s in ls:
            N=normals(s['P'],s['F']); key=np.stack([s['F'].ravel(),s['U'].ravel()],1); u,inv=np.unique(key,axis=0,return_inverse=True); PP.append(s['P'][u[:,0]]); NN.append(N[u[:,0]]); TT.append(s['uv'][u[:,1]]); q=s['Q'][u[:,0]]; o=np.argsort(-q,1)[:,:4]; w=np.take_along_axis(q,o,1); w/=np.maximum(w.sum(1,keepdims=True),1e-9); wi=np.floor(w*255+.5); wi[:,0]+=255-wi.sum(1); SI.append(o); SW.append(wi); II.append(inv.reshape(-1,3)+n0); PT.append(np.full(len(u),s['part'])); n0+=len(u)
        groups.append([st,sum(map(len,II))*3-st])
    PP,NN,TT,SI,SW,II,PT=[np.concatenate(z) for z in(PP,NN,TT,SI,SW,II,PT)]
    print(pid,'verts',len(PP),'tris',len(II),groups,'top',PP[:,1].max().round(2),'min',PP[:,1].min().round(2))
    A=[('pos',np.round(PP*1600).astype('<i2')),('uv',np.round(np.clip(TT,0,1)*65535).astype('<u2')),('idx',II.astype('<u2')),('nor',np.round(NN*127).astype('i1')),('si',SI.astype('u1')),('sw',SW.astype('u1')),('part',PT.astype('u1'))]
    for k,f in(('skin','skin'),('default','default'),('wim','wim'),('hair','hair')): A.append((k,np.frombuffer(open(OUT+f'{pid}-{f}.webp','rb').read(),'u1')))
    hdr={'verts':len(PP),'groups':groups,'arrays':{}}; blob=b''
    for k,a in A:
        d=a.tobytes(); blob+=b'\0'*(-len(blob)%4); hdr['arrays'][k]=[len(blob),len(d)]; blob+=d
    j=json.dumps(hdr).encode(); j+=b' '*(-len(j)%4); open(OUT+pid+'.body','wb').write(b'PTB1'+struct.pack('<I',len(j))+j+blob); print('KB',round(len(blob)/1024))
def cyl(s,an,v,box,centre=False):
    """cylinder unwrap with a seam"""
    u=(an/(2*np.pi))%1; U=np.zeros_like(s['F']); keys={}; uv=[]
    for a,f in enumerate(s['F']):
        x=u[f]; w=x.max()-x.min()>.5
        for k in range(3):
            q=x[k]+(1 if w and x[k]<.5 else 0); q=min(q,1.0)
            key=(f[k],round(float(q),5)); 
            if key not in keys: keys[key]=len(uv); uv.append((box[0]+q*box[2],box[1]+float(np.clip(v[f[k]],0,1))*box[3]))
            U[a,k]=keys[key]
    s=dict(s); s['U']=U; s['uv']=np.array(uv); return s
if __name__=='__main__' or 1:
    for p in os.environ.get('WHO','federer').split(','): build(p)
