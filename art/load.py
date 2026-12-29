import bpy,numpy as np,json,bmesh,math
from mathutils import Vector
X='/home/user/bl/x/'; H=json.load(open(X+'head.json'))
def arrays(p):
    g=[q for q in H['players'] if q['id']==p][0]['geo']; r=lambda k,t:np.fromfile(X+p+'.'+k,t)
    return dict(P=r('pos','<f4').reshape(-1,3),N=r('nor','i1').reshape(-1,3)/127.,T=r('uv','<f4').reshape(-1,2),I=r('idx','<u2')[:g['racketStart']].reshape(-1,3).astype(int),S=r('si','u1').reshape(-1,4),W=r('sw','u1').reshape(-1,4)/255.)
def part(u,v):
    if u<.5075 and v<.5063: return 'tee'
    if u<.3037 and v>.5063: return 'shorts'
    if u>.75 and .325<v<.5: return 'hand'
    if u>.5075 and v<.5: return 'limb'
    if .304<u<.515 and .5063<v<.68: return 'hair'
    if .304<u<.64 and v>.683: return 'face'
    if u>.812 and .5<v<.7: return 'band'
    if u>.735 and .7<v<.8: return 'sock'
    if u>.69 and v>.8: return 'shoe'
    return 'wrist'
def zup(P): return np.stack([P[:,0],-P[:,2],P[:,1]],1)
def mesh(p,name=None,faces=None):
    a=arrays(p); I=a['I'] if faces is None else a['I'][faces]
    m=bpy.data.meshes.new(name or p); m.from_pydata(zup(a['P']).tolist(),[],I.tolist()); uv=m.uv_layers.new(name='uv')
    li=np.zeros(len(m.loops),int); m.loops.foreach_get('vertex_index',li); t=a['T'][li].copy(); t[:,1]=1-t[:,1]; uv.data.foreach_set('uv',t.ravel()); o=bpy.data.objects.new(name or p,m); bpy.context.collection.objects.link(o); return o,a
def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)
def render(out,cams,res=(500,900),samples=24,light=True):
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.samples=samples; s.cycles.use_denoising=False; s.render.resolution_x,s.render.resolution_y=res; s.view_settings.view_transform='Standard'
    if light:
        w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.45,.52,.62,1); w.node_tree.nodes['Background'].inputs[1].default_value=.7
        l=bpy.data.lights.new('s','SUN'); l.energy=3; l.angle=.1; lo=bpy.data.objects.new('s',l); lo.rotation_euler=(.7,.2,-.7); s.collection.objects.link(lo)
    c=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',c); s.collection.objects.link(co); s.camera=co
    for i,(pos,at,lens) in enumerate(cams):
        co.location=pos; co.rotation_euler=(Vector(at)-Vector(pos)).to_track_quat('-Z','Y').to_euler(); c.lens=lens; s.render.filepath=f'{out}{i}.png'; bpy.ops.render.render(write_still=True)
