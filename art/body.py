import sys; sys.path.insert(0,'/home/user/bl')
from mh import *
YS=[-1.0,1.15,2.79,4.78,5.82,6.11,6.86,7.83,9.5]; YG=[7.6,9.82,11.68,13.92,15.05,15.38,16.02,16.80,18.9]
S=1.04; SH=1.055
def trunk(p):
    y=np.interp(p[...,1],YS,YG); u=np.clip((p[...,1]-1.15)/5,0,1); dz=.46*(1-u)+.20*u
    k=np.where(p[...,1]>7,SH,S); return np.stack([p[...,0]*k-.02,y,p[...,2]*k+dz],-1)
def rot(a,b):
    a=a/np.linalg.norm(a); b=b/np.linalg.norm(b); v=np.cross(a,b); c=a@b; K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]); return np.eye(3)+K+K@K/(1+c)
def twist(axis,t):
    x=axis/np.linalg.norm(axis); K=np.array([[0,-x[2],x[1]],[x[2],0,-x[0]],[-x[1],x[0],0]]); return np.eye(3)+np.sin(t)*K+(1-np.cos(t))*K@K
def seg(h,t,h2,t2,perp,tw=0):
    a=t-h; b=t2-h2; R=rot(a,b); R=twist(b,tw)@R; u=a/np.linalg.norm(a); k=np.linalg.norm(b)/np.linalg.norm(a); Sx=perp*np.eye(3)+(k-perp)*np.outer(u,u); M=R@Sx; return M,h2-M@h
# game bone for each MakeHuman bone
def gbone(b):
    s='L' if b.endswith('.L') else 'R'; q=f'Bip01_{s}_'
    n=b.split('.')[0]
    if n.startswith('upperleg'): return q+'Thigh'
    if n.startswith('lowerleg'): return q+'Calf'
    if n=='foot': return q+'Foot'
    if n.startswith('toe'): return q+'Toe0'
    if n.startswith('upperarm'): return q+'UpperArm'
    if n.startswith('lowerarm'): return q+'Forearm'
    if n.startswith('finger1') or n.startswith('metacarpal') or n=='wrist': return q+'Hand'
    if n.startswith('finger'): return q+('Finger0' if n.endswith('-1') else 'Finger01')
    if n in('clavicle','shoulder01'): return q+'Clavicle'
    if n in('root','pelvis','spine05'): return 'Bip01_Pelvis'
    if n=='spine04': return 'Bip01_Spine'
    if n=='spine03': return 'Bip01_Spine1'
    if n=='spine02' : return 'Bip01_Spine1'
    if n in('spine01','breast'): return 'Bip01_Spine2'
    if n.startswith('neck'): return 'Bip01_Neck'
    return 'Bip01_Head'
def weights():
    n=len(V0); W={}
    for b,l in WT.items():
        if b not in W: W[b]=np.zeros(n)
        for i,w in l: W[b][i]+=w
    t=sum(W.values()); t[t==0]=1
    for b in W: W[b]/=t
    return W
W_=weights()
def bonemaps(V):
    J=lambda b,e='head': joint(V,RIG[b][e]); M={}
    for sd,g in (('.L','L'),('.R','R')):
        G=lambda n: GJ[f'Bip01_{g}_{n}']-np.array([0,dict(UpperArm=.22,Forearm=.08).get(n,0),0]); sg=1 if g=='L' else -1
        sh,el,wr=J('upperarm01'+sd),J('lowerarm01'+sd),J('wrist'+sd); f3=J('finger3-1'+sd); f3e=J('finger3-3'+sd,'tail'); th=J('finger1-2'+sd)
        M['clavicle'+sd]=M['shoulder01'+sd]=seg(J('clavicle'+sd),sh,np.array([sg*.32-.02,15.22,.42]),G('UpperArm'),S)
        ua=seg(sh,el,G('UpperArm'),G('Forearm'),S*1.0)
        M['upperarm01'+sd]=M['upperarm02'+sd]=ua
        # hand frame: fingers along the arm, thumb forward, palm down
        gd=G('Finger0')-G('Hand'); gd/=np.linalg.norm(gd); hz=np.array([0,0,1.])-gd*gd[2]; hz/=np.linalg.norm(hz); hy=np.cross(hz,gd)
        d=f3-wr; d/=np.linalg.norm(d); z=th-wr; z=z-d*(z@d); z/=np.linalg.norm(z); y=np.cross(z,d); R=np.stack([gd,hy,hz],1)@np.stack([d,y,z],1).T
        kh=1.0; M['wrist'+sd]=(R*kh,G('Hand')-R@wr*kh)
        for b in W_:
            if b.endswith(sd) and (b.startswith('finger') or b.startswith('metacarpal')): M[b]=M['wrist'+sd]
        f1=seg(el,wr,G('Forearm'),G('Hand'),S)
        # find the twist that makes the forearm arrive like the hand
        ax=G('Hand')-G('Forearm'); ax/=np.linalg.norm(ax); q=f1[0]@z; q=q-ax*(q@ax); r=(R@z); r=r-ax*(r@ax); a=np.arctan2(np.cross(q,r)@ax,q@r); print(g,'forearm twist',round(np.degrees(a)))
        M['lowerarm01'+sd]=seg(el,wr,G('Forearm'),G('Hand'),S,a*.35); M['lowerarm02'+sd]=seg(el,wr,G('Forearm'),G('Hand'),S,a*.8)
        M['upperarm02'+sd]=seg(sh,el,G('UpperArm'),G('Forearm'),S,a*.12)
        hp,kn,an=J('upperleg01'+sd),J('lowerleg01'+sd),J('foot'+sd)
        M['upperleg01'+sd]=M['upperleg02'+sd]=seg(hp,kn,G('Thigh'),G('Calf'),S*.98); M['lowerleg01'+sd]=M['lowerleg02'+sd]=seg(kn,an,G('Calf'),G('Foot'),S)
        ft=np.eye(3)*1.14; ft[1,1]=1.2; to=J('toe2-1'+sd)-an; a=np.arctan2(to[0],to[2]); ft=ft@twist(np.array([0,1.,0]),-a+sg*.06); M['foot'+sd]=(ft,G('Foot')-ft@an+np.array([0,.02,0]))
        for b in W_:
            if b.endswith(sd) and b.startswith('toe'): M[b]=M['foot'+sd]
    return M
def pose(P,W,M):
    out=np.zeros_like(P); T=trunk(P); rest=np.ones(len(P))
    for b,w in W.items():
        if b in M: A,t=M[b]; out+=w[:,None]*(P@A.T+t); rest-=w
    return out+rest[:,None]*T
def gweights(W):
    n=len(next(iter(W.values()))); Q=np.zeros((n,len(BN)))
    for b,w in W.items(): Q[:,BN.index(gbone(b))]+=w
    return Q
def proxy(file,V):
    m,o=pack(file); R=o['refs'].reshape(-1,3); w=o['weights'].reshape(-1,3); f=o['offsets'].reshape(-1,3); sc=np.array([abs(V[a][i]-V[b][i])/d for i,(a,b,d) in enumerate(m['scale'])]) if m.get('scale') else np.ones(3)
    # scale entries are x, y, z
    P=(V[R]*w[...,None]).sum(1)+f*sc; WW={b:(q[R]*w).sum(1) for b,q in W_.items()}; t=sum(WW.values()); t[np.abs(t)<1e-6]=1; WW={b:q/t for b,q in WW.items()}
    fs=o['faceSizes']; off=np.concatenate([[0],np.cumsum(fs.astype(int))]).astype(int); FV=[o['faceVerts'][off[i]:off[i+1]].tolist() for i in range(len(fs))]; FU=[o['faceUVs'][off[i]:off[i+1]].tolist() for i in range(len(fs))]
    return dict(P=P,W=WW,F=FV,U=FU,uv=o['uvs'].reshape(-1,2),meta=m,hide=o['deleteVerts'])
BASE=[('mouth/mouth-angles-up',.6),('arms/x-lowerarm-muscle-incr',1.0),('arms/x-upperarm-muscle-incr',.9),('arms/x-upperarm-shoulder-muscle-incr',.3),('legs/x-lowerleg-muscle-incr',.8),('legs/x-upperleg-muscle-incr',.75),('head/head-scale-horiz-incr',.45),('head/head-scale-vert-decr',.12),('macrodetails/caucasian-male-young',1),('macrodetails/universal-male-young-maxmuscle-averageweight',.62),('macrodetails/universal-male-young-averagemuscle-averageweight',.38)]
