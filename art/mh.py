# MakeHuman (CC0) body, posed onto the game's skeleton
import numpy as np,json,gzip,struct,os
A='/tmp/pk/an/anny/data/mpfb2/'; AR='/tmp/pk/ara3d-data/package/assets/'; X='/home/user/bl/x/'
HD=json.load(open(X+'head.json')); BN=HD['bones']; BIND=np.array(HD['bind']).reshape(-1,4,4).transpose(0,2,1); GJ={n:BIND[i][:3,3] for i,n in enumerate(BN)}
def obj():
    V,VT,F,G=[],[],[],{}; g=None
    for l in open(A+'3dobjs/base.obj'):
        s=l.split()
        if not s: continue
        if s[0]=='v': V.append([float(x) for x in s[1:4]])
        elif s[0]=='vt': VT.append([float(x) for x in s[1:3]])
        elif s[0]=='g': g=s[1]
        elif s[0]=='f': q=[tuple(int(y) if y else 0 for y in x.split('/')[:2]) for x in s[1:]]; F.append(([a-1 for a,_ in q],[b-1 for _,b in q])); G.setdefault(g,[]).append(len(F)-1)
    return np.array(V),np.array(VT),F,G
V0,VT,F,GR=obj()
def target(p):
    d=np.zeros_like(V0)
    for l in gzip.open(A+'targets/'+p+'.target.gz','rt'):
        if l[:1] in '#\n' or not l.strip(): continue
        s=l.split(); d[int(s[0])]=[float(x) for x in s[1:4]]
    return d
def pack(p):
    b=gzip.decompress(open(AR+p,'rb').read()); n=struct.unpack('<I',b[4:8])[0]; h=json.loads(b[8:8+n]); base=8+n; o={}
    for a in h['arrays']: o[a['name']]=np.frombuffer(b,{'Uint32Array':'<u4','Float32Array':'<f4','Uint8Array':'u1'}[a['type']],a['length'],base+a['offset'])
    return h['meta'],o
RIG=json.load(open(A+'rigs/standard/rig.default.json')); WT=json.load(open(A+'rigs/standard/weights.default.json'))['weights']
def joint(V,j):
    if j['strategy']=='CUBE': 
        vs=sorted({v for f in GR[j['cube_name']] for v in F[f][0]}); return V[vs].mean(0)
    if j['strategy']=='VERTEX': return V[j['vertex_index']]
    if j['strategy']=='MEAN': return V[j['vertex_indices']].mean(0)
    raise Exception(j)
if __name__=='__main__':
    V=V0+target('macrodetails/caucasian-male-young')+target('macrodetails/universal-male-young-maxmuscle-averageweight')
    print(V0.shape,V[:13380].min(0),V[:13380].max(0),{k:len(v) for k,v in GR.items() if not k.startswith('joint')})
    for b in ['root','spine05','spine03','spine01','neck01','head','clavicle.L','upperarm01.L','lowerarm01.L','wrist.L','finger2-1.L','finger2-3.L','finger1-1.L','upperleg01.L','lowerleg01.L','foot.L','toe2-1.L']: print(b,joint(V,RIG[b]['head']).round(2),joint(V,RIG[b]['tail']).round(2),RIG[b]['parent'])
    for n in BN: print(n,GJ[n].round(2))
