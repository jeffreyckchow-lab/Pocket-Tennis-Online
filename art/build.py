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
    new,_=drape(s['P'],s['Q'],s['F'],bp,bq,bf,pin,loose); d=new-s['P']; l=np.linalg.norm(d,axis=1); d*=np.minimum(1,.7/np.maximum(l,1e-6))[:,None]
    nb=[set() for _ in s['P']]
    for f in s['F']:
        for a in f: nb[a].update(f)
    nb=[list(x) for x in nb]; d=np.array([.55*d[i]+.45*d[n].mean(0) for i,n in enumerate(nb)]); 
    if name=='tee':
        k=sm(1.0,1.7,np.abs(s['P'][:,0]))[:,None]
        for _ in range(6): d=d*(1-.6*k)+.6*k*np.array([d[n].mean(0) for n in nb])
        d=d*(1-k)
    for _ in range(2 if name=='sh' else 0): d=np.array([.5*d[i]+.5*d[n].mean(0) for i,n in enumerate(nb)])
    s['P']=s['P']+d
def relax(s,nq,np_):
    import scipy.sparse as sp
    n=len(s['P']); f=s['F']; i=np.concatenate([f[:,a] for a in(0,1,2)]*2); j=np.concatenate([f[:,a] for a in(1,2,0)]+[f[:,a] for a in(2,0,1)]); A=sp.csr_matrix((np.ones(len(i)),(i,j)),(n,n)); A.data[:]=1; A=sp.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
    for _ in range(nq): s['Q']=.5*s['Q']+.5*(A@s['Q'])
    s['Q']/=s['Q'].sum(1,keepdims=True); edge=np.zeros(n,bool); edge[[v for l in loops(f) for v in l]]=1
    for _ in range(np_):
        for t in(.5,-.52): d=A@s['P']-s['P']; d[edge]=0; s['P']=s['P']+t*d
    for l in loops(f):
        L=s['P'][l]
        for _ in range(np_//2): L=(L*2+np.roll(L,1,0)+np.roll(L,-1,0))/4
        s['P'][l]=L
def shade(s,extra):
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    N=normals(s['P'],s['F']); P=s['P']; V=np.concatenate([P,extra['P']]); F_=np.concatenate([s['F'],extra['F']+len(P)]); T=BVHTree.FromPolygons(V.tolist(),F_.tolist()); g=np.random.default_rng(5).normal(size=(40,3)); g/=np.linalg.norm(g,axis=1,keepdims=True); o=np.zeros(len(P))
    for i in range(len(P)):
        d=g+N[i]*1.05; d/=np.linalg.norm(d,axis=1,keepdims=True); q=Vector(P[i]+N[i]*.05); o[i]=sum((lambda h:0 if h is None else 1-h/2.0)(T.ray_cast(q,Vector(x),2.0)[3]) for x in d)/40
    import scipy.sparse as sp
    f=s['F']; n=len(P); a=np.concatenate([f[:,0],f[:,1],f[:,2]]*2); b=np.concatenate([f[:,1],f[:,2],f[:,0],f[:,2],f[:,0],f[:,1]]); A=sp.csr_matrix((np.ones(len(a)),(a,b)),(n,n)); A.data[:]=1; A=sp.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A; L=P.copy()
    for _ in range(4): L=A@L
    cv=((L-P)*N).sum(1); edge=np.zeros(n,bool); edge[[v for l in loops(f) for v in l]]=1; cv[edge]=0; cv=A@cv
    for _ in range(3): o=A@o
    o=np.maximum(0,o-np.percentile(o,40)); return np.clip((1-.45*o)*(1-np.clip(cv*2.4,-.10,.22)),.74,1.06)
def smoothhead(P,T,Q,I):
    """one round of smoothing over the welded head, so its outline is round and not a polygon"""
    _,wf,wi=np.unique(np.round(P*400).astype(int),axis=0,return_index=True,return_inverse=True); wi=wi.ravel(); W=wi[I]; ok=(W[:,0]!=W[:,1])&(W[:,1]!=W[:,2])&(W[:,0]!=W[:,2]); _,k=np.unique(np.sort(W[ok],1),axis=0,return_index=True); W,I=W[ok][k],I[ok][k]
    p,q,fv,fu,uv=subsurf(P[wf],Q[wf],W.tolist(),I.tolist(),T,1); s=soup(p,q,fv,fu,uv,3); return compact(s)
def collar(tee,gap):
    P=tee['P']; l=max((l for l in loops(tee['F']) if P[l][:,1].mean()>14.8 and abs(P[l][:,0].mean())<.4),key=len); L=P[l]; Q=tee['Q'][l]; vu={}
    for f,u in zip(tee['F'],tee['U']):
        for i,x in zip(f,u): vu.setdefault(i,x)
    c=L.mean(0); az=np.arctan2(L[:,0]-c[0],L[:,2]-c[2]); o=np.argsort(az); L,Q,az=L[o],Q[o],az[o]; k=np.ones(5)/5; m=len(L)
    for _ in range(3): L=np.stack([np.convolve(np.r_[L[-2:,j],L[:,j],L[:2,j]],k,'valid') for j in range(3)],1)
    n=L-c; n[:,1]=0; n/=np.linalg.norm(n,axis=1,keepdims=True); up=np.array([0,1.,0]); fr=sm(1.5,.2,np.abs(az))[:,None]
    rows=[L-up*.03,L+up*.20-n*.05,L+up*.25+n*.03,L+up*.10+n*.17,L-up*(.16+.30*fr)+n*(.25+.02*fr)]; keep=[i for i in range(m) if abs(az[i])>gap]
    pts=np.concatenate(rows); q=np.tile(Q,(5,1)); fv=[]
    for i in range(m):
        j=(i+1)%m
        if abs(az[i])<gap or abs(az[j])<gap: continue
        for r in range(4): fv.append((r*m+i,r*m+j,(r+1)*m+j,(r+1)*m+i))
    uv=np.array([(.33+.30*((az[i%m]/(2*np.pi)+.5)),.845+.012*(i//m)) for i in range(len(pts))]); fv=[f for f in fv if abs(uv[f[0]][0]-uv[f[1]][0])<.15]
    s=compact(soup(pts,q,fv,fv,uv,1)); s['old']='tee'; return s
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
    drop=lambda p:C.get('drop',.16)*np.exp(-((np.abs(p[:,0])-2.25)/.62)**2)*sm(14.9,15.7,p[:,1])
    trap=lambda p:C.get('trap',.24)*np.exp(-((np.abs(p[:,0])-1.0)/.5)**2)*sm(14.6,15.5,p[:,1])*sm(16.6,16.0,p[:,1])
    B_=C.get('bulk',1.)
    def bulk(p):
        # athletic build: fuller deltoids, upper arms and chest than the base mesh (measured by wid.py against the original model)
        p=p.copy(); y=p[:,1]; ax=np.abs(p[:,0]); t=sm(11.4,13.2,y)*sm(15.9,15.0,y)*sm(2.9,1.6,ax); p[:,0]*=1+(.03*B_)*t; p[:,2]=.35+(p[:,2]-.35)*(1+.07*B_*t)
        for sg,g in((1,'L'),(-1,'R')):
            a=GJ[f'Bip01_{g}_UpperArm']-[0,.22,0]; e=GJ[f'Bip01_{g}_Forearm']-[0,.08,0]; h_=GJ[f'Bip01_{g}_Hand']
            for u,v,ks,vs in((a,e,(-.35,.0,.18,.5,.85,1.1),C.get('arm',(0,.27,.32,.25,.10,0))),(e,h_,(-.1,.05,.3,.7,.95),(0,.08,.12,.06,0))):
                d=v-u; ln=np.linalg.norm(d); d=d/ln; q=(p-u)@d; k=np.interp(q/ln,ks,vs)*B_*(p[:,0]*sg>1.0)*(y>12.6)*sm(1.15,2.0,ax); c=u+np.outer(q,d); w=p-c; f=np.ones((len(p),3)); f[:,1]+=k; f[:,2]+=k*.75; p=c+w*f
        return p
    P=bulk(pose(V,W_,M)); P[:,1]-=drop(P)*(P[:,1]<16.3); P[:,1]+=trap(P); hc=np.array([0,17.0,.45]); hw=P[:,1]>16.2; Q=armsplit(P,G(W_))
    # ---- skin
    suit=proxy('proxies/outfit_male_casualsuit04.pack',V); hid=np.zeros(len(P),bool); hid[suit['hide']]=1; hid[(P[:,1]<9.3)&(np.abs(P[:,0])<3)]=0; hid[P[:,1]<1.35]=1; hid[(np.abs(P[:,0])<2.95)&(P[:,1]>9.3)&(P[:,1]<14.75)]=1; hid[(np.abs(P[:,0])>2.2)&(np.abs(P[:,0])<2.95)]=1
    b=[F[j] for j in GR['body'] if not all(hid[i] for i in F[j][0])]; PS=P.copy(); ax_=np.abs(P[:,0]); kk=.5*sm(4.1,3.6,ax_)*(ax_>2.2)*(P[:,1]>13)
    for sg,g in((1,'L'),(-1,'R')): a_=GJ[f'Bip01_{g}_UpperArm']-[0,.22,0]; d_=GJ[f'Bip01_{g}_Forearm']-[0,.08,0]-a_; d_/=np.linalg.norm(d_); m_=P[:,0]*sg>0; c_=a_+np.outer((P-a_)@d_,d_); PS[m_]=(P+(c_-P)*kk[:,None])[m_]
    k_=sm(15.95,16.45,P[:,1])*(np.abs(P[:,0])<1.5); PS[:,0]*=1-.30*k_; PS[:,2]=.35+(PS[:,2]-.35)*(1-.42*k_); PS[:,1]-=.10*k_; hid[P[:,1]>17.0]=1; b=[F[j] for j in GR['body'] if not all(hid[i] for i in F[j][0])]
    body=soup(PS,Q,[f[0] for f in b],[f[1] for f in b],VT,0); mhuv=VT.copy(); body['mh']=0; body['uv']=skinuv(VT,None); skin_src=dict(body); skin_src['uv0']=mhuv
    L=mhface(P)
    # ---- shirt and shorts
    sp,sq=bulk(pose(suit['P'],suit['W'],M)),armsplit(pose(suit['P'],suit['W'],M),G(suit['W'])); vtop=1-suit['uv'][:,1]; top=[np.mean([vtop[i] for i in u])<.40 for u in suit['U']]
    sub=lambda w:[(f,u) for f,u,t in zip(suit['F'],suit['U'],top) if t==w]
    _,wf,wi=np.unique(np.round(suit['P']*500).astype(int),axis=0,return_index=True,return_inverse=True); wi=wi.ravel(); print('welded',len(wi),'to',len(wf))
    def cloth(w,part): 
        fs=[([int(wf[wi[i]]) for i in f],u) for f,u in sub(w)]; fs=[(f,u) for f,u in fs if len(set(f))==len(f)]; p2,q2,fv,fu,uv=subsurf(sp,sq,[f for f,_ in fs],[u for _,u in fs],suit['uv'],1); s=compact(soup(p2,q2,fv,fu,uv,part)); s['uv'][:,1]=1-s['uv'][:,1]; return s
    tee=cloth(True,1); cen=np.array([0,0,.3]); p=tee['P']; ax=np.abs(p[:,0]); slim=C.get('slim',1.07); t=sm(15,13.5,p[:,1])*sm(3.0,2.2,ax); p[:,0]*=1-(1-slim)*t; p[:,2]=.35+(p[:,2]-.35)*(1-(1-slim)*t)
    bf=[F[j][0] for j in GR['body']]; bp=P[:13380]; bq=Q[:13380]
    p=tee['P']; p[:,1]-=drop(p); p[:,1]+=trap(p); lo_=p[:,1].min(); p[:,1]-=C.get('long',.85)*sm(11.6,lo_,p[:,1])
    for sg,g in((1,'L'),(-1,'R')):
        a_=GJ[f'Bip01_{g}_UpperArm']-[0,.2,0]; d_=GJ[f'Bip01_{g}_Forearm']-a_; ln=np.linalg.norm(d_); d_=d_/ln; t_=(p-a_)@d_; k=.10*sm(.35,1.5,t_)*(p[:,0]*sg>2.1); c_=a_+np.outer(t_,d_); p+=(p-c_)*k[:,None]; p+=np.outer(np.maximum(0,t_-.25)*C.get('sleeve',.75)*(p[:,0]*sg>2.1),d_)
    pin=sm(15.0,15.5,p[:,1])*sm(2.4,1.5,np.abs(p[:,0])); hang('tee',tee,bp,bq,bf,pin,C.get('loose',1.13))
    relax(tee,14,3)
    hemE={}
    for sg,g in((1,'L'),(-1,'R')):
        a_=GJ[f'Bip01_{g}_UpperArm']; d_=GJ[f'Bip01_{g}_Forearm']-a_; ln=np.linalg.norm(d_); d_=d_/ln; t_=lambda:(tee['P']-a_)@d_; l_=[l for l in loops(tee['F']) if tee['P'][l][:,0].mean()*sg>2.4]
        if l_: e=t_()[l_[0]].min()-.02; hemE[sg]=(a_,d_,e); print('sleeve',g,round(e/ln,2)); tee=clip(tee,np.where(tee['P'][:,0]*sg>1.5,e-t_(),1.))
    if C.get('collar'): parts.append(collar(tee,C['collar']))
    sh=cloth(False,2); hem=C.get('hem',6.25); sh=clip(sh,sh['P'][:,1]-hem+.7); sh=clip(sh,10.75-sh['P'][:,1]); p=sh['P']; k=sm(8.9,9.9,p[:,1]); p[:,0]*=1-.09*k; p[:,2]=.3+(p[:,2]-.3)*(1-.09*k); p=tee['P']; k=sm(10.8,9.6,p[:,1]); p[:,0]*=1+.07*k; p[:,2]=.2+(p[:,2]-.2)*(1+.11*k); p=sh['P']
    for sg in(1,-1):
        m=p[:,0]*sg>0; c=np.array([sg*.93,0,.25]); k=sm(9.6,hem,p[:,1])*C.get('flare',.30)+.05; d=p-c; d[:,1]=0; r=np.maximum(np.linalg.norm(d,axis=1),1e-6)[:,None]; side=np.where(d[:,0]*sg<0,.35,1); p[m]+=(d/r*(k*side)[:,None])[m]
    pin=sm(10.0,10.4,sh['P'][:,1]); hang('sh',sh,bp,bq,bf,pin,1.07); relax(sh,8,3); sh=clip(sh,sh['P'][:,1]-hem)
    # the hem of the shirt moves with the shorts below it and always lies outside them
    tr=cKDTree(sh['P']); N_=normals(sh['P'],sh['F'])
    for _ in range(3):
        d,i=tr.query(tee['P'],k=6); w=1/(d+.02); w/=w.sum(1,keepdims=True); k=sm(11.0,10.1,tee['P'][:,1]); ct=(sh['P'][i]*w[...,None]).sum(1); nn=(N_[i]*w[...,None]).sum(1); nn/=np.maximum(np.linalg.norm(nn,axis=1,keepdims=True),1e-6); g=((tee['P']-ct)*nn).sum(1); tee['P']+=nn*(np.maximum(0,.19-g)*k*(tee['P'][:,1]<10.75))[:,None]
    qh=(sh['Q'][i]*w[...,None]).sum(1)
    for g in 'LR':
        for b_ in(f'Bip01_{g}_Thigh',): m_=.35*qh[:,BI[b_]]; qh[:,BI[b_]]-=m_; qh[:,BI['Bip01_Pelvis']]+=m_
    tee['Q']=tee['Q']*(1-k)[:,None]+qh*k[:,None]; relax(tee,10,0); y_=tee['P'][:,1]; tee=clip(tee,y_-(y_.min()+.22)); tee=rim(tee,.07); sh=clip(sh,tee['P'][:,1].min()+.40-sh['P'][:,1])
    sh=rim(sh,.07)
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
    hj=json.load(open(X+pid+'.head.json')); hP,hN,hT,hS,hW=[np.array(hj[k],float).reshape(-1,n) for k,n in(('position',3),('normal',3),('uv',2),('skinIndex',4),('skinWeight',4))]; hI=np.array(hj['index']).reshape(-1,3); ce=hP[hI].mean(1); tt=np.array([part(*hT[f].mean(0)) for f in hI]); hI=hI[(ce[:,1]>14.5)&(np.abs(ce[:,0])<1.8)&~np.isin(tt,('tee','limb'))]
    hQ=np.zeros((len(hP),len(BN))); np.add.at(hQ,(np.repeat(np.arange(len(hP)),4),hS.astype(int).ravel()),hW.ravel()); bnd=(hT[hI][:,:,0]>.812).all(1)&(hT[hI][:,:,1]<.71).all(1); hhead=smoothhead(hP,hT,hQ,hI[~bnd])
    if bnd.any(): # headband and cap keep their own clean edges
        z=hI[bnd]; k_=len(hhead['P']); hhead['P']=np.concatenate([hhead['P'],hP]); hhead['Q']=np.concatenate([hhead['Q'],hQ]); hhead['F']=np.concatenate([hhead['F'],z+k_]); hhead['U']=np.concatenate([hhead['U'],z+len(hhead['uv'])]); hhead['uv']=np.concatenate([hhead['uv'],hT]); hhead=compact(hhead)
    k_h=1-(1-C.get('head',.94))*sm(15.2,16.2,hhead['P'][:,1])[:,None]; hc_=np.array([0,16.0,.25])
    # soft edge of the hair: skin-coloured borders of the hair patch go, and its lower ends thin out like sideburns
    HB=(300,500,530,710); base=np.asarray(Image.open(X+pid+'-default.webp').convert('RGBA')).astype(float)/255; hf=hhead['uv'][hhead['U']].mean(1)*1024; m_=(hf[:,0]>HB[0])&(hf[:,0]<HB[2])&(hf[:,1]>HB[1])&(hf[:,1]<HB[3]); hp_=dict(hhead); hp_['F'],hp_['U']=hhead['F'][m_],hhead['U'][m_]
    ti,B=raster(hp_,1024); yy,xx=np.nonzero(ti>=0); t=ti[yy,xx]; p=(hp_['P'][hp_['F'][t]]*B[yy,xx][...,None]).sum(1); up_=(hP[:,1]>16.2)&(hP[:,1]<17.6); ear=up_&(np.abs(hP[:,0])>np.abs(hP[up_][:,0]).max()-.10); ey_=hP[ear][:,1]; rg=np.random.default_rng(4); ns=gaussian_filter(rg.random((1024,1024)),(2.6,.55)); ns=(ns-ns.mean())/ns.std(); lum=gaussian_filter(base[...,:3]@[.3,.6,.1],.8); sk=np.median(lum[900:1000,320:400]); hA=sm(sk*.90,sk*.62,lum+ns*.03); low=np.ones((1024,1024)); sb=C.get('burn',ey_.mean()+.05); low[yy,xx]=np.where(p[:,2]>.05+hP[ear][:,2].mean(),sm(sb-.05,sb+.30,p[:,1]+ns[yy,xx]*.03),1); mk_=ti>=0; low=dilate(low,mk_); hA=hA*low*base[...,3]; HA=hA[HB[1]:HB[3],HB[0]:HB[2]]; Image.fromarray((np.clip(HA,0,1)*255+.5).astype('u1')).resize((460,420),3).convert('RGB').save(OUT+pid+'-hairA.webp',quality=85); print('ear',ey_.min().round(2),ey_.max().round(2),'burn',round(float(sb),2),'hair',HA.mean().round(2))
    # scalp under the hair takes the hair's colour, so no skin shines through
    hz=np.nonzero(hA[yy,xx]>.6)[0]; d,_=cKDTree(p[hz]).query(hhead['P'],k=1); onhair=np.zeros(len(hhead['P']),bool); onhair[hp_['F'].ravel()]=1; hhead['scalp']=(~onhair)*sm(.30,.12,d)*sm(17.55,17.85,hhead['P'][:,1]); q_=hhead['P']; t_=(onhair|(hhead['scalp']>.3)); hv=q_[onhair&(q_[:,1]>17.6)]
    if not C.get('cap'): # hair as a dome over the skull, not a box
        c0=np.array([0,17.35,(hv[:,2].max()+hv[:,2].min())/2]); R0=np.array([np.percentile(np.abs(hv[:,0]),97)*1.02,(hv[:,1].max()-17.35)*C.get('hairlow',.95),(hv[:,2].max()-hv[:,2].min())/2]); d_=(q_-c0)/R0; r_=np.maximum(np.linalg.norm(d_,axis=1),.3); g_=(1/r_-1)*C.get('dome',.45)*t_*sm(17.55,18.0,q_[:,1]); q_+= (q_-c0)*np.minimum(0,g_)[:,None]
    q_[:,0]*=1-(1-C.get('narrow',.94))*sm(15.2,16.2,q_[:,1]); hhead['P']=hc_+(q_-hc_)*k_h
    # strands: thin layers over the hair, each with fewer hairs than the one below
    fl=onhair[hhead['F']].all(1); bandv=(hhead['uv'][:,0]>.812)&(hhead['uv'][:,1]<.71); bf_=bandv[hhead['U']].all(1); bt=hhead['P'][np.unique(hhead['F'][bf_])] if bf_.any() else np.array([[9,99,9.]]); db,_=cKDTree(bt).query(hhead['P'][hhead['F']].mean(1)); fl&=db>(.30 if not C.get('cap') else .22)
    if C.get('cap'): fl&=hhead['P'][hhead['F']][:,:,1].max(1)<17.45
    hF,hU=hhead['F'][fl],hhead['U'][fl]; shells=[]; hN_=normals(hhead['P'],hhead['F']); ln_=C.get('strand',.05); comb=np.array(C.get('comb',(0,.25,-.35)))
    for a_ in range(1,3):
        z=dict(hhead); z.pop('scalp'); z['P']=hhead['P']+(hN_*a_+comb*a_*a_*.35)*ln_*(.25+.75*sm(17.3,18.1,hhead['P'][:,1]))[:,None]; z['F'],z['U']=hF,hU; z['part']=60+a_; shells.append(compact(z))
    # ---- eyes: the picture of the face is laid over them from the front
    ey=proxy('proxies/eyes_low-poly.pack',V); es=soup(pose(ey['P'],ey['W'],M),G(ey['W']),ey['F'],ey['U'],ey['uv'],0); keep=(es['P'][es['F']][:,:,2].mean(1)>es['P'][:,2].mean()); es['F'],es['U']=es['F'][keep],es['F'][keep]; ex=(-.62,.62,L['eyeL'][1]-.2,L['eyeL'][1]+.2); es['uv']=np.stack([(es['P'][:,0]-ex[0])/(ex[1]-ex[0])*.24+.01,(ex[3]-es['P'][:,1])/(ex[3]-ex[2])*.0775+.76],1); es=compact(es); eyes=es
    # ==== pictures
    S=1024; tone=np.median((old.im['default'][900:1000,320:400]).reshape(-1,3),0)*np.array(C.get('tan',(1,1,1))); src=img(TX+C.get('skin','skin_young_caucasian_male')+'.jpg'); r=src[700:1100,250:600].reshape(-1,3); sl=lin(src); bl_=np.stack([gaussian_filter(sl[...,k],70) for k in range(3)],-1); src=srgb(sl*(lin(r).mean(0)/np.maximum(bl_,.02))**.8); r=src[700:1100,250:600].reshape(-1,3); gain=lin(tone)/lin(r).mean(0)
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
        x,y=(m[:,0]-467)/C.get('fw',55),(m[:,1]-848)/np.where(m[:,1]>848,C.get('low',78),72); k=sm(1.0,.72,np.hypot(np.abs(x)**1.0,y)); return k*sm(C.get('fore',786)-4,C.get('fore',786)+5,m[:,1])
    ref=lin(face[828:850,425:510].reshape(-1,3)); ref=ref[(ref.sum(1)>np.percentile(ref.sum(1),35))]; fg=lin(tone)*1.0/ref.mean(0); fg=fg**.85
    def photo(m):
        c=lin(sample(face,m[:,0],m[:,1])); soft=lin(sample(np.stack([gaussian_filter(face[...,k],9) for k in range(3)],-1),m[:,0],m[:,1])); lum=soft.mean(1,keepdims=True); even=(lin(tone).mean()/fg.mean()/np.maximum(lum,.03))**C.get('even',.35); return c*fg*even
    w=tidy(m)*0; c=c*gain; hl=gaussian_filter; c[fi]=c[fi]*(1-w)[:,None]+photo(m)*w[:,None]
    bd=0
    if bd:
        W0=np.zeros(len(p)); W0[fi]=w; z0=L['base'][1]-.10+.62*np.clip(np.abs(p[:,0])-.25,0,1); g=sm(z0+.06,z0-.10,p[:,1])*sm(cy-.42,cy-.12,p[:,1])*sm(.15,.6,p[:,2])*(p[:,1]>15.6); gr=np.random.default_rng(3).random(len(p))*.5+.75; k=bd*g*gr*(1-W0*np.where((np.abs(p[:,0])<.34)&(np.abs(p[:,1]-L['m'][1])<.16),1,.55)); c=c*(1-k)[:,None]+lin(np.array(C['hairtone'])/255)*k[:,None]
    # shaved sides and stubble under the hair take the hair colour
    hcol=lin(np.array(C['hairtone'])/255); ha=np.asarray(Image.open(TX+f"hair_{C['hair']}.png").convert('RGBA'))[...,3]/255.; rg=np.random.default_rng(2); fa=np.linalg.norm(np.cross(hs['P'][hs['F'][:,1]]-hs['P'][hs['F'][:,0]],hs['P'][hs['F'][:,2]]-hs['P'][hs['F'][:,0]]),axis=1); kk=rg.choice(len(hs['F']),60000,p=fa/fa.sum()); bb=rg.dirichlet((1,1,1),60000)[...,None]; hp=(hs['P'][hs['F'][kk]]*bb).sum(1); hu=(hs['uv'][hs['U'][kk]]*bb).sum(1); al=ha[np.clip((hu[:,1]*ha.shape[0]).astype(int),0,ha.shape[0]-1),np.clip((hu[:,0]*ha.shape[1]).astype(int),0,ha.shape[1]-1)]; d,_=cKDTree(hp[al>.5]).query(p,k=12); d=d.mean(1); k=(p[:,1]>16.5)*sm(.16,.04,d)*np.maximum(C.get('stubble',.75),sm(17.0,17.4,p[:,1])*sm(.10,.05,d))*0*(1-(w_:=np.zeros(len(p)),w_.__setitem__(fi,w))[0]); c=c*(1-k)[:,None]+hcol*k[:,None]
    im[yy,xx]=c; mk[yy,xx]=1
    ys,xs=np.mgrid[int(.755*S):int(.845*S),0:int(.26*S)]; px=((xs+.5)/S-.01)/.24*(ex[1]-ex[0])+ex[0]; py=ex[3]-((ys+.5)/S-.76)/.0775*(ex[3]-ex[2]); m=rb(np.stack([px.ravel(),py.ravel()],1)); im[ys.ravel(),xs.ravel()]=lin(sample(face,m[:,0],m[:,1])); mk[ys,xs]=1
    im=dilate(im,mk); Image.fromarray((srgb(im)*255+.5).astype('u1')).save(OUT+pid+'-skin.webp',quality=88)
    kits={}; sk_=dict(P=PS,F=body['F']); ao=[shade(s,sk_) if s['part'] in(1,2) else None for s in parts]
    for k in('default','wim'):
        im=np.zeros((S,S,3)); mk=np.zeros((S,S),bool)
        for s,a_ in zip(parts,ao):
            yy,xx,p,n,uv=texels(s,S)
            if s.get('oldT'): o=(uv-[.325,.708])/[.34,.17]*[.188,.2]+[.812,.5]; c=sample(old.im[k],o[:,0]*1024-.5,o[:,1]*1024-.5)
            elif s['part']==4:
                c1,d1=old.bake('shoe',p,k); c2,d2=old.bake('sock',p,k); o=(uv-[.003,.708])/.285; tex=img(TX+f"outfit_shoes0{C.get('shoe',5)}.jpg"); g=sample(tex,o[:,0]*tex.shape[1]-.5,o[:,1]*tex.shape[0]-.5); sock=(p[:,1]>1.25)&(np.linalg.norm(p[:,[0,2]]-np.stack([np.sign(p[:,0])*.95,np.full(len(p),-.5)],1),axis=1)<.62)|(p[:,1]>1.75); c=np.where(sock[:,None],c2,c1)
            else:
                if s['part']==1:
                    if s.get('old')!='tee': p=p-np.outer(trap(p),[0,1,0])
                    for sg,(a_1,d_1,e1) in hemE.items(): p=p-np.outer((p[:,0]*sg>1.5)*np.maximum(0,(p-a_1)@d_1-(e1-.32)),d_1)
                c,_=old.bake({1:'tee',2:'shorts'}.get(s['part'],s.get('old')),p,k)
            if a_ is not None: t_,B_=raster(s,S); c=c*(a_[s['F'][t_[yy,xx]]]*B_[yy,xx]).sum(1)[:,None]
            im[yy,xx]=c; mk[yy,xx]=1
        im=dilate(im,mk); Image.fromarray((np.clip(im,0,1)*255+.5).astype('u1')).save(OUT+f'{pid}-{k}.webp',quality=88)
    # hair picture, tinted
    h=np.asarray(Image.open(TX+f"hair_{C['hair']}.png").convert('RGBA').resize((512,512),1)).astype(float)/255; l=lin(h[...,:3]).mean(-1); a=h[...,3]; mean=l[a>.6].mean(); rgb=hcol*(.45+.55*np.clip(l/mean,0,3))[...,None]; rgb=dilate(rgb,a>.35); Image.fromarray((np.dstack([srgb(rgb),a])*255+.5).astype('u1'),'RGBA').save(OUT+pid+'-hair.webp',quality=86)
    # ==== geometry
    PP,NN,TT,SI,SW,II,PT,groups=[],[],[],[],[],[],[],[]; n0=0
    for name,ls in(('skin',[body]),('kit',parts),('head',[hhead]+shells)):
        st=sum(map(len,II))*3
        for s in ls:
            N=normals(s['P'],s['F']); key=np.stack([s['F'].ravel(),s['U'].ravel()],1); u,inv=np.unique(key,axis=0,return_inverse=True); PP.append(s['P'][u[:,0]]); NN.append(N[u[:,0]]); TT.append(s['uv'][u[:,1]]); q=s['Q'][u[:,0]]; o=np.argsort(-q,1)[:,:4]; w=np.take_along_axis(q,o,1); w/=np.maximum(w.sum(1,keepdims=True),1e-9); wi=np.floor(w*255+.5); wi[:,0]+=255-wi.sum(1); SI.append(o); SW.append(wi); II.append(inv.reshape(-1,3)+n0); PT.append(np.full(len(u),s['part']) if 'scalp' not in s else 30+np.round(s['scalp'][u[:,0]]*20)); n0+=len(u)
        groups.append([st,sum(map(len,II))*3-st])
    PP,NN,TT,SI,SW,II,PT=[np.concatenate(z) for z in(PP,NN,TT,SI,SW,II,PT)]
    print(pid,'verts',len(PP),'tris',len(II),groups,'top',PP[:,1].max().round(2),'min',PP[:,1].min().round(2))
    A=[('pos',np.round(PP*1600).astype('<i2')),('uv',np.round(np.clip(TT,0,1)*65535).astype('<u2')),('idx',II.astype('<u2')),('nor',np.round(NN*127).astype('i1')),('si',SI.astype('u1')),('sw',SW.astype('u1')),('part',PT.astype('u1'))]
    for k,f in(('skin','skin'),('default','default'),('wim','wim'),('hair','hairA')): A.append((k,np.frombuffer(open(OUT+f'{pid}-{f}.webp','rb').read(),'u1')))
    hdr={'tint':C.get('tint',[1.1,1.1,1.1]),'verts':len(PP),'groups':groups,'arrays':{}}; blob=b''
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
