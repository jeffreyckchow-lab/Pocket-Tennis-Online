# Lets a garment hang on the body in the relaxed waiting pose, then carries the folds back to the resting pose.
import bpy,numpy as np,json
PO=json.load(open('/home/user/bl/poses.json')); PW=np.array(PO['wait']).reshape(32,4,4).transpose(0,2,1)
def zu(P): return np.stack([P[:,0],-P[:,2],P[:,1]],1)
def lbs(Q): return np.einsum('nj,jab->nab',Q,PW)
def app(M,P): return np.einsum('nij,nj->ni',M,np.c_[P,np.ones(len(P))])[:,:3]
def sim(P,Q,Fv,body,bodyQ,bodyF,pin,loose=1.03,frames=45,shrink=0.,stiff=8):
    bpy.ops.wm.read_factory_settings(use_empty=True); S=.1; sc=bpy.context.scene; sc.frame_end=frames; sc.gravity=(0,0,-9.8)
    N=len(P); M=lbs(Q); A=app(M,P)*S; b=app(lbs(bodyQ),body)*S
    def add(n,V,F_):
        m=bpy.data.meshes.new(n); m.from_pydata(zu(V).tolist(),[],[list(map(int,f)) for f in F_]); o=bpy.data.objects.new(n,m); bpy.context.collection.objects.link(o); return o
    bo=add('b',b,bodyF); bo.modifiers.new('c','COLLISION'); bo.collision.thickness_outer=.006; bo.collision.cloth_friction=12
    c=add('c',A,Fv); c.shape_key_add(name='Basis'); r=c.shape_key_add(name='rest'); r.value=0; cen=P.mean(0); R=zu(((P-cen)*loose+cen)*S)
    r.data.foreach_set('co',R.ravel())
    g=c.vertex_groups.new(name='pin')
    for i in np.nonzero(pin>0)[0]: g.add([int(i)],float(pin[i]),'REPLACE')
    m=c.modifiers.new('cl','CLOTH'); s=m.settings; s.quality=7; s.mass=.18; s.tension_stiffness=stiff; s.compression_stiffness=stiff; s.shear_stiffness=stiff*.5; s.bending_stiffness=.03; s.tension_damping=5; s.compression_damping=5; s.air_damping=1.5; s.vertex_group_mass='pin'; s.pin_stiffness=1; s.rest_shape_key=r
    m.collision_settings.collision_quality=3; m.collision_settings.distance_min=.006; m.collision_settings.use_self_collision=False; m.point_cache.frame_end=frames
    for f in range(1,frames+1): sc.frame_set(f)
    e=c.evaluated_get(bpy.context.evaluated_depsgraph_get()); o=np.zeros(N*3); e.data.vertices.foreach_get('co',o); o=o.reshape(-1,3)/S; X=np.stack([o[:,0],o[:,2],-o[:,1]],1)
    mv=np.linalg.norm(X-A/S,axis=1); print('drape moved',mv.mean().round(3),mv.max().round(2))
    Mi=np.linalg.inv(M); return app(Mi,X),X

def drape(P,Q,F_,b,bq,bf,pin,loose=1.03):
    """the same garment on the same body is only simulated once"""
    import hashlib,os
    h=hashlib.sha1(open('/home/user/bl/drape.py','rb').read()+repr(loose).encode()+json.dumps([list(map(int,f)) for f in bf]).encode())
    for a in(P,Q,np.asarray(F_),b,bq,pin): h.update(np.ascontiguousarray(np.round(np.asarray(a,float),6)).tobytes())
    f='/home/user/bl/cache/'+h.hexdigest()+'.npz'
    if os.path.exists(f): z=np.load(f); return z['a'],z['b']
    a,c=sim(P,Q,F_,b,bq,bf,pin,loose); np.savez(f,a=a,b=c); return a,c
