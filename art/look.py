import sys,struct,json,io; sys.path.insert(0,'/home/user/bl'); from load import *; from PIL import Image
clear(); ids=sys.argv[-1].split(',') if 0 else __import__('os').environ['WHO'].split(',')
def load(p,dx):
    b=open(f'/home/user/bl/out/{p}.body','rb').read(); n=struct.unpack('<I',b[4:8])[0]; h=json.loads(b[8:8+n]); g=lambda k,t:np.frombuffer(b,t,h['arrays'][k][1]//np.dtype(t).itemsize,8+n+h['arrays'][k][0])
    P=g('pos','<i2').reshape(-1,3)/1600; T=g('uv','<u2').reshape(-1,2)/65535; I=g('idx','<u2').reshape(-1,3).astype(int); N=g('nor','i1').reshape(-1,3)/127
    m=bpy.data.meshes.new(p); m.from_pydata(zup(P).tolist(),[],I.tolist()); o=bpy.data.objects.new(p,m); bpy.context.collection.objects.link(o); o.location.x=dx; L=m.uv_layers.new(); t=T[I.ravel()].copy(); t[:,1]=1-t[:,1]; L.data.foreach_set('uv',t.ravel()); mi=np.zeros(len(I),int)
    for k,(nm,gr) in enumerate(zip(('skin','default','hair'),h['groups'])):
        mi[gr[0]//3:(gr[0]+gr[1])//3]=k; mt=bpy.data.materials.new(nm); mt.use_nodes=True; nt=mt.node_tree; bs=nt.nodes['Principled BSDF']; i=nt.nodes.new('ShaderNodeTexImage'); i.image=bpy.data.images.load(f'/home/user/bl/out/{p}-{nm}.webp'); nt.links.new(i.outputs[0],bs.inputs['Base Color']); bs.inputs['Roughness'].default_value=(.5,.85,.5)[k]
        if k==2: nt.links.new(i.outputs[1],bs.inputs['Alpha'])
        m.materials.append(mt)
    m.polygons.foreach_set('material_index',mi); m.normals_split_custom_set_from_vertices(zup(N).tolist()); return o
for i,p in enumerate(ids): load(p,i*(11 if len(ids)>1 else 0))
c=(len(ids)-1)*5.5
if len(ids)==1: 
    render('/home/user/bl/k',[((8,-50,12),(0,0,9.3),75),((14,40,14),(0,0,9.3),75),((2,-20,17.5),(0,.0,17.1),150),((-15,-9,17.5),(0,0,17.1),140),((9,16,18),(0,0,17.1),140)],(620,620),24)
else:
    render('/home/user/bl/k',[((c,-190,12),(c,0,9.3),105),((c+4,190,14),(c,0,9.3),105)],(1800,560),16)
