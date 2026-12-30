# shoulder, chest, waist and arm widths in the relaxed pose, share of standing height
import sys,json,struct; sys.path.insert(0,'/home/user/bl')
import numpy as np
from load import arrays
import drape as D
def rep(n,P,Q,I,h):
    r=np.random.default_rng(1); k=r.integers(0,len(I),60000); b=r.dirichlet((1,1,1),60000)[...,None]; P=(P[I[k]]*b).sum(1); Q=(Q[I[k]]*b).sum(1)
    X=D.app(D.lbs(Q),P); c=np.median(X[(P[:,1]>12)&(P[:,1]<14)&(np.abs(P[:,0])<1.5)],0); a=(np.abs(P[:,0])>2.2)&(P[:,1]>12.5)
    y=X[(P[:,1]>17)][:,1].max(); o=[]
    sh=(P[:,1]>13)&(np.abs(P[:,0])<4.2); s=np.ptp(X[sh&(X[:,1]>12.6)][:,0]); tr=lambda q:np.ptp(P[(np.abs(P[:,1]-q)<.2)&(np.abs(P[:,0])<2.3)][:,0])
    arm=lambda x:[np.ptp(P[(np.abs(np.abs(P[:,0])-x)<.2)&(P[:,0]>0)&(P[:,1]>12)][:,k]) for k in(1,2)]
    print(f'{n:14s} shoulders {s/h:.3f} chest {tr(13.8)/h:.3f} waist {tr(11.5)/h:.3f} deltoid {np.round(arm(2.4),2)} upper arm {np.round(arm(3.9),2)} forearm {np.round(arm(5.6),2)}')
def body(f):
    b=open(f,'rb').read(); n=struct.unpack('<I',b[4:8])[0]; h=json.loads(b[8:8+n]); g=lambda k,t,m:np.frombuffer(b[8+n+h['arrays'][k][0]:][:h['arrays'][k][1]],t).reshape(-1,m)
    P=g('pos','<i2',3)/1600; S=g('si','u1',4); W=g('sw','u1',4)/255; Q=np.zeros((len(P),32)); np.add.at(Q,(np.repeat(np.arange(len(P)),4),S.astype(int).ravel()),W.ravel()); return P,Q,g('idx','<u2',3).astype(int)
if __name__=='__main__':
    for p in sys.argv[1:]:
        a=arrays(p); Q=np.zeros((len(a['P']),32)); np.add.at(Q,(np.repeat(np.arange(len(Q)),4),a['S'].astype(int).ravel()),a['W'].ravel()); rep(p+' old',a['P'],Q,a['I'],18.3)
        rep(p+' new',*body(f'/home/user/bl/out/{p}.body'),18.3)
