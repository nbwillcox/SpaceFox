# blender -b --python lod.py -- ratio id...  : reads assets/models/<id>.glb geometry via npz made by lodprep, writes ../lod/<id>.npz
import bpy, sys, os, numpy as np
a=sys.argv[sys.argv.index('--')+1:]; R=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); ratio=float(a[0])
for id in a[1:]:
    z=np.load(os.path.join(R,'lod',id+'_src.npz')); P,uv,I=z['P'],z['uv'],z['I']
    # weld by position: uv lives on loops so seams survive
    key=np.round(P*2e4).astype(np.int64); _,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); W=inv[I]; ok=(W[:,0]!=W[:,1])&(W[:,1]!=W[:,2])&(W[:,0]!=W[:,2]); I=I[ok]; W=W[ok]
    me=bpy.data.meshes.new(id); me.from_pydata([(p[0],-p[2],p[1]) for p in P[first]],[],W.tolist()); 
    l=me.uv_layers.new(name='uv'); l.data.foreach_set('uv',uv[I.ravel()].astype(np.float32).ravel()) if len(me.loops)==I.size else print('loop mismatch',id)
    o=bpy.data.objects.new(id,me); bpy.context.scene.collection.objects.link(o); m=o.modifiers.new('d','DECIMATE'); m.ratio=ratio; m.use_collapse_triangulate=True
    ev=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); ev.calc_loop_triangles(); co=np.array([v.co[:] for v in ev.vertices]); U=ev.uv_layers[0].data; T=np.array([t.loops[:] for t in ev.loop_triangles]); V=np.array([ev.loops[i].vertex_index for i in T.ravel()]); uu=np.array([U[i].uv[:] for i in T.ravel()])
    k=np.concatenate([V[:,None],np.round(uu*4096)],1); _,f,ii=np.unique(k,axis=0,return_index=True,return_inverse=True); p=co[V[f]]; p=np.stack([p[:,0],p[:,2],-p[:,1]],1)
    np.savez(os.path.join(R,'lod',id+'.npz'),P=p,uv=uu[f],I=ii.ravel().reshape(-1,3)); print('LOD',id,len(I),'->',len(T))
