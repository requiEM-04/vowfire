# Alle Modelle per Blender-Python (bpy 5.3), eigene Formen, Texturen gebacken (Farbe mit Kantenabrieb und Schmutz, Rauheit/Metall/Leuchten).
# /opt/bpyenv/bin/python werkzeug/modelle.py -- assets [hauer bot kartusche ...]
# Achsen in Blender: Y vorn, Z oben, X rechts
import bpy, bmesh, math, sys, os
from mathutils import Vector, Matrix
A = sys.argv[sys.argv.index('--') + 1:]; OUT = os.path.abspath(A[0]); NUR = A[1:]
os.makedirs(OUT, exist_ok=True)

def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)
# Name: Farbe, Rauheit, Metall, Kanten-Farbe, Kanten-Rauheit, Kanten-Metall, Kantenstärke, Leuchten
STOFF = {
    'lack': ('#34383d', .46, .55, '#9a9fa4', .3, 1, 1.0, 0), 'schwarz': ('#1d1f22', .62, .0, '#4a4d50', .5, 0, .55, 0), 'gummi': ('#141516', .85, .0, '#2b2c2e', .75, 0, .3, 0),
    'stahl': ('#74797e', .34, 1, '#c9cdd0', .22, 1, .8, 0), 'brueniert': ('#23262a', .36, .9, '#8c9196', .28, 1, 1.0, 0), 'rost': ('#8a6048', .6, .75, '#c0a593', .35, 1, .8, 0),
    'orange': ('#e85a14', .48, .05, '#c9b8a6', .4, .6, .7, 0), 'messing': ('#c79a45', .3, 1, '#e6c98a', .2, 1, .4, 0), 'weiss': ('#cfccc4', .6, 0, '#cfccc4', .6, 0, 0, 0),
    'rot': ('#a8141c', .46, .1, '#b9a8a2', .36, .9, .75, 0), 'rot_d': ('#4e0c14', .55, .15, '#a39490', .4, .8, .7, 0), 'rahmen': ('#25282c', .45, .75, '#80858a', .3, 1, .8, 0), 'stoff': ('#26282b', .92, 0, '#37393c', .9, 0, .3, 0),
    'visier': ('#ffc27a', .25, 0, '#ffc27a', .25, 0, 0, 1), 'glut': ('#ff3a18', .3, 0, '#ff3a18', .3, 0, 0, 1), 'holz': ('#8d673c', .62, 0, '#b08a5a', .7, 0, .6, 0), 'gelb': ('#d99a12', .5, .05, '#b9b09a', .4, .6, .7, 0),
    'plane': ('#4d4a3c', .94, 0, '#6d6955', .9, 0, .35, 0), 'plane_h': ('#7a2226', .92, 0, '#99585a', .9, 0, .35, 0), 'visier_glas': ('#1a2226', .12, .3, '#1a2226', .12, .3, 0, 0),
    'violett': ('#6b4fd0', .44, .08, '#b4aad0', .38, .6, .7, 0), 'violett_glut': ('#b79bff', .3, 0, '#b79bff', .3, 0, 0, 1),
    'mint': ('#2fae9e', .46, .05, '#a9bdb8', .4, .6, .7, 0), 'mint_glut': ('#58ffe2', .3, 0, '#58ffe2', .3, 0, 0, 1), 'schaum': ('#33383b', .97, 0, '#40464a', .95, 0, .25, 0), 'nacht': ('#2a3138', .5, .45, '#8e989e', .3, 1, .9, 0),
}
def reset(): bpy.ops.wm.read_factory_settings(use_empty=True)
def material(n):
    if n in bpy.data.materials: return bpy.data.materials[n]
    m = bpy.data.materials.new(n); m.use_nodes = True; return m
def link(o): bpy.context.collection.objects.link(o); return o
def aktiv(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def fertig(o, stoff, fase=0.0, seg=2, winkel=30):
    o.data.materials.clear(); o.data.materials.append(material(stoff))
    if fase > 0:
        md = o.modifiers.new('f', 'BEVEL'); md.width = fase; md.segments = seg; md.limit_method = 'ANGLE'; md.angle_limit = math.radians(winkel); md.harden_normals = False
    for p in o.data.polygons: p.use_smooth = True
    return o
def netz(name, v, f):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(x) for x in v], [], f); me.update()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    return link(bpy.data.objects.new(name, me))
def profil(punkte, w, stoff, fase=.003, x=0, seg=2, achse='X', oben=1.0):
    """Umriss (y,z) quer ausgezogen auf Breite w"""
    n = len(punkte); v = [(x - w / 2, y, z) for y, z in punkte] + [(x + w / 2, y, z) for y, z in punkte]
    f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    return fertig(netz('p', v, f), stoff, fase, seg)
def quer(punkte, y0, y1, stoff, fase=.003, seg=2, skala=1.0):
    """Querschnitt (x,z) entlang y"""
    n = len(punkte); cz = sum(p[1] for p in punkte) / n
    v = [(x, y0, z) for x, z in punkte] + [(x * skala, y1, cz + (z - cz) * skala) for x, z in punkte]
    f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    return fertig(netz('q', v, f), stoff, fase, seg)
def box(c, s, stoff, fase=.003, rot=(0, 0, 0), seg=2, oben=(1, 1), schub=(0, 0)):
    """Kasten; oben = Verjüngung der Oberseite (x,y), schub = Versatz der Oberseite"""
    X, Y, Z = [q / 2 for q in s]; v = []
    for z in (-1, 1):
        k = oben if z > 0 else (1, 1); d = schub if z > 0 else (0, 0)
        for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1)): v.append((x * X * k[0] + d[0], y * Y * k[1] + d[1], z * Z))
    o = netz('b', v, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
    M = Matrix.Translation(c) @ Matrix.Rotation(math.radians(rot[2]), 4, 'Z') @ Matrix.Rotation(math.radians(rot[1]), 4, 'Y') @ Matrix.Rotation(math.radians(rot[0]), 4, 'X')
    o.data.transform(M); return fertig(o, stoff, fase, seg)
def rohr(a, b, r, stoff, r2=None, n=18, fase=.0012, seg=1):
    a, b = Vector(a), Vector(b); d = b - a; r2 = r if r2 is None else r2
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r2, depth=d.length); me = bpy.data.meshes.new('r'); bm.to_mesh(me); bm.free()
    me.transform(Matrix.Translation((a + b) / 2) @ Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4()); return fertig(link(bpy.data.objects.new('r', me)), stoff, fase, seg, 40)
def kugel(c, r, stoff, s=(1, 1, 1), n=20):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=n, v_segments=n // 2 + 2, radius=r); me = bpy.data.meshes.new('k'); bm.to_mesh(me); bm.free()
    me.transform(Matrix.Translation(c) @ Matrix.Diagonal((*s, 1))); return fertig(link(bpy.data.objects.new('k', me)), stoff)
def schlauch(pts, r, stoff, n=8, teile=10):
    """glatte Leitung durch Punkte"""
    cu = bpy.data.curves.new('s', 'CURVE'); cu.dimensions = '3D'; sp = cu.splines.new('NURBS'); sp.points.add(len(pts) - 1)
    for p, q in zip(sp.points, pts): p.co = (*q, 1)
    sp.use_endpoint_u = True; sp.order_u = min(4, len(pts)); cu.resolution_u = teile; cu.bevel_depth = r; cu.bevel_resolution = max(1, n // 4 - 1); cu.use_fill_caps = True
    o = link(bpy.data.objects.new('s', cu)); aktiv(o); bpy.ops.object.convert(target='MESH'); return fertig(bpy.context.object, stoff)
def dreh(pkt, stoff, n=36, fase=0, c=(0, 0, 0), achse='Y'):
    """Drehkörper: Punkte (Radius, Lage auf der Achse)"""
    v = [(r * math.cos(i / n * 2 * math.pi), t, r * math.sin(i / n * 2 * math.pi)) for r, t in pkt for i in range(n)]; f = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(len(pkt) - 1) for i in range(n)]
    if pkt[0] != pkt[-1]: f += [tuple(range(n)), tuple(range((len(pkt) - 1) * n, len(pkt) * n))]
    else: v = v[:-n]; m = len(v); f = [tuple(q % m for q in x) for x in f]
    o = netz('d', v, f)
    if achse == 'Z': o.data.transform(Matrix.Rotation(math.radians(90), 4, 'X'))
    o.data.transform(Matrix.Translation(c)); return fertig(o, stoff, fase, 1, 40)
def rippstahl(pts, r, stoff='rost'):
    o = [schlauch(pts, r, stoff, 12, 12)]; me = o[0]; P = [Vector(p) for p in pts]
    for i in range(len(P) - 1):
        L = (P[i + 1] - P[i]).length; n = int(L / (r * 1.9)); d = (P[i + 1] - P[i]).normalized()
        if len(P) > 2: break
        for k in range(1, n): c = P[i] + d * (L * k / n); o.append(rohr(c - d * r * .22, c + d * r * .22, r * 1.16, stoff, n=12, fase=0))
    return o
def schraube(c, achse, r=.0042, stoff='stahl', h=.0022):
    d = Vector(achse); c = Vector(c); return [rohr(c, c + d * h, r, stoff, n=12, fase=.0005), rohr(c + d * h, c + d * (h + .0002), r * .5, 'gummi', n=6, fase=0)]
def text(t, c, gr, stoff, seite):
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = t; cu.size = gr; cu.extrude = .0004; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.space_character = 1.15; cu.resolution_u = 2
    o = link(bpy.data.objects.new('t', cu)); aktiv(o); bpy.ops.object.convert(target='MESH'); o = bpy.context.object
    o.data.transform(Matrix.Translation(c) @ Matrix.Rotation(math.radians(90 * seite), 4, 'Z') @ Matrix.Rotation(math.radians(90), 4, 'X')); return fertig(o, stoff)
def ab(o, *weg):
    """Körper abziehen (vor der Fase)"""
    for w in weg:
        for m in list(w.modifiers): w.modifiers.remove(m)
        md = o.modifiers.new('ab', 'BOOLEAN'); md.operation = 'DIFFERENCE'; md.object = w; md.solver = 'EXACT'
        while o.modifiers.find('ab') > 0: o.modifiers.move(o.modifiers.find('ab'), 0)
        aktiv(o); bpy.ops.object.modifier_apply(modifier='ab'); bpy.data.objects.remove(w)
    for p in o.data.polygons: p.use_smooth = True
    return o
def flach(l):
    r = []
    for x in l: r += flach(x) if isinstance(x, (list, tuple)) else [x]
    return r
def zusammen(teile, name, ursprung=(0, 0, 0)):
    teile = flach(teile)
    for o in teile:
        aktiv(o)
        for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.object.select_all(action='DESELECT')
    for o in teile: o.select_set(True)
    bpy.context.view_layer.objects.active = teile[0]; bpy.ops.object.join(); o = bpy.context.object; o.name = name; o.data.name = name
    aktiv(o); bpy.ops.object.modifier_add(type='WEIGHTED_NORMAL'); o.modifiers[-1].keep_sharp = True; o.modifiers[-1].weight = 60
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(50)) if hasattr(bpy.ops.object, 'shade_smooth_by_angle') else None
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    o.data.transform(Matrix.Translation(-Vector(ursprung))); o.location = ursprung; return o
def leer(name, c, vater=None):
    e = link(bpy.data.objects.new(name, None)); e.location = c
    if vater: kind(e, vater)
    return e
def kind(k, v): bpy.context.view_layer.update(); w = k.matrix_world.copy(); k.parent = v; k.matrix_world = w; bpy.context.view_layer.update()

# ---------- Texturen backen ----------
def stoff_knoten(n, bild, art, r, schmutz):
    m = material(n); t = m.node_tree; t.nodes.clear(); N = lambda typ: t.nodes.new(typ); L = t.links.new
    f, ra, me, kf, kr, km, ks, le = STOFF[n]
    ziel = N('ShaderNodeTexImage'); ziel.image = bild; ziel.select = True; t.nodes.active = ziel
    geo = N('ShaderNodeNewGeometry'); bev = N('ShaderNodeBevel'); bev.samples = 8; bev.inputs['Radius'].default_value = r
    dot = N('ShaderNodeVectorMath'); dot.operation = 'DOT_PRODUCT'; L(bev.outputs[0], dot.inputs[0]); L(geo.outputs['Normal'], dot.inputs[1])
    tc = N('ShaderNodeTexCoord'); no = N('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = .9 / r; no.inputs['Detail'].default_value = 6; L(tc.outputs['Object'], no.inputs['Vector'])
    gross = N('ShaderNodeTexNoise'); gross.inputs['Scale'].default_value = .12 / r; gross.inputs['Detail'].default_value = 4; L(tc.outputs['Object'], gross.inputs['Vector'])
    def rech(op, a, b, klemm=False):
        q = N('ShaderNodeMath'); q.operation = op; q.use_clamp = klemm
        for i, x in enumerate((a, b)):
            if isinstance(x, (int, float)): q.inputs[i].default_value = x
            elif x is not None: L(x, q.inputs[i])
        return q.outputs[0]
    kante = rech('SUBTRACT', 1, dot.outputs['Value']); spitz = rech('GREATER_THAN', geo.outputs['Pointiness'], 0.497)
    k = rech('MULTIPLY', kante, 14, True); k = rech('MULTIPLY', k, spitz); k = rech('MULTIPLY', k, rech('MULTIPLY', rech('SUBTRACT', no.outputs[0], .40), 7, True)); k = rech('MULTIPLY', k, rech('MULTIPLY', rech('SUBTRACT', gross.outputs[0], .36), 5, True)); k = rech('MULTIPLY', k, ks, True)
    ao = N('ShaderNodeAmbientOcclusion'); ao.samples = 12; ao.inputs['Distance'].default_value = r * 9; dreck = rech('MULTIPLY', rech('SUBTRACT', 1, ao.outputs['AO']), schmutz, True)
    mix = lambda fak, a, b: _mix(t, L, N, fak, a, b)
    if art == 'farbe':
        c = srgb(f); hell = mix(rech('MULTIPLY', gross.outputs[0], 1, True), (*[x * .86 for x in c], 1), (*[min(1, x * 1.14) for x in c], 1)); d = mix(dreck, hell, (*[x * .32 for x in c], 1)); aus = mix(k, d, (*srgb(kf), 1))
    else:
        rr = rech('ADD', rech('ADD', rech('MULTIPLY', rech('SUBTRACT', no.outputs[0], .5), .22), ra), rech('MULTIPLY', dreck, .25)); rr = rech('ADD', rech('MULTIPLY', rr, rech('SUBTRACT', 1, k)), rech('MULTIPLY', k, kr), True)
        mm = rech('ADD', rech('MULTIPLY', me, rech('SUBTRACT', 1, k)), rech('MULTIPLY', k, km), True); co = N('ShaderNodeCombineColor'); co.inputs[0].default_value = le; L(rr, co.inputs[1]); L(mm, co.inputs[2]); aus = co.outputs[0]
    e = N('ShaderNodeEmission'); L(aus, e.inputs[0]); o = N('ShaderNodeOutputMaterial'); L(e.outputs[0], o.inputs[0])
def _mix(t, L, N, fak, a, b):
    q = N('ShaderNodeMix'); q.data_type = 'RGBA'; L(fak, q.inputs[0])
    for i, x in ((6, a), (7, b)):
        if isinstance(x, tuple): q.inputs[i].default_value = x
        else: L(x, q.inputs[i])
    return q.outputs[2]
def backen(objs, name, gr, r=.0035, schmutz=1.1, nr=None):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 6; sc.cycles.use_denoising = False; sc.view_settings.view_transform = 'Standard'
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
        if not o.data.uv_layers: o.data.uv_layers.new(name='UVMap')
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(58), island_margin=0.0025, area_weight=0.2, scale_to_bounds=False); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=0.0025, rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
    stoffe = {s.material.name for o in objs for s in o.material_slots}; bilder = {}
    for art in ('farbe', 'orm'):
        g = gr if art == 'farbe' else (nr or gr // 2); b = bpy.data.images.new(name + '_' + art, g, g, alpha=False, float_buffer=False); b.colorspace_settings.name = 'sRGB' if art == 'farbe' else 'Non-Color'; bilder[art] = b
        for s in stoffe: stoff_knoten(s, b, art, r, schmutz)
        sc.render.bake.margin = 6; bpy.ops.object.select_all(action='DESELECT')
        for o in objs: o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.bake(type='EMIT', use_clear=True); b.pack()
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; p = t.nodes['Principled BSDF']; a = t.nodes.new('ShaderNodeTexImage'); a.image = bilder['farbe']; t.links.new(a.outputs[0], p.inputs['Base Color'])
    q = t.nodes.new('ShaderNodeTexImage'); q.image = bilder['orm']; z = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(q.outputs[0], z.inputs[0]); t.links.new(z.outputs[1], p.inputs['Roughness']); t.links.new(z.outputs[2], p.inputs['Metallic'])
    for o in objs: o.data.materials.clear(); o.data.materials.append(m); [setattr(f, 'material_index', 0) for f in o.data.polygons]
def raus(fn):
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, fn), export_format='GLB', export_apply=True, export_yup=True, export_image_format='WEBP', export_image_quality=88, export_tangents=False)
    n = sum(len(o.data.loop_triangles) or (o.data.calc_loop_triangles() or len(o.data.loop_triangles)) for o in bpy.data.objects if o.type == 'MESH'); print(fn, n, 'Dreiecke', os.path.getsize(os.path.join(OUT, fn)) // 1024, 'KB')
def spiegeln(f): return [f(-1), f(1)]

# ---------- Sturmgewehr "Hauer" ----------
def hauer():
    reset(); g = []
    # Unterteil mit Magazinschacht
    g.append(profil([(-.128, -.004), (-.128, -.030), (-.096, -.050), (-.02, -.054), (.066, -.056), (.072, -.092), (.150, -.098), (.158, -.052), (.176, -.034), (.176, -.004)], .046, 'lack', .0035, seg=3))
    g.append(profil([(.066, -.080), (.066, -.100), (.156, -.106), (.156, -.086)], .052, 'schwarz', .0025))
    # Oberteil: Querschnitt mit gebrochenen Kanten
    ober = quer([(-.026, -.006), (.026, -.006), (.028, .004), (.028, .026), (.019, .043), (-.019, .043), (-.028, .026), (-.028, .004)], -.135, .186, 'lack', .0025)
    g.append(ober); g.append(box((.0275, .068, .017), (.003, .080, .024), 'gummi', .001))
    g.append(box((.0285, .068, .0045), (.004, .084, .0045), 'brueniert', .001))
    g.append(profil([(.018, .026), (.030, .026), (.024, .008), (.018, .008)], .009, 'lack', .001, x=.0295)); g.append(rohr((.030, -.052, .018), (.045, -.066, .018), .0075, 'brueniert', n=14))
    # Schiene oben
    g.append(box((0, .150, .0455), (.0165, .56, .006), 'brueniert', .0008))
    for i in range(27): g.append(box((0, -.118 + i * .0205, .0513), (.0212, .0105, .0062), 'brueniert', .0011, oben=(.8, 1), seg=1))
    # Handschutz achteckig mit Langlöchern
    achteck = [(-.018, -.034), (.018, -.034), (.031, -.019), (.031, .018), (.021, .038), (-.021, .038), (-.031, .018), (-.031, -.019)]
    hg = quer(achteck, .190, .430, 'schwarz', .0025, 2); loecher = []
    loecher.append(quer([(x * .86, z * .86 + .0005) for x, z in achteck], .182, .438, 'schwarz', 0))
    for i in range(4):
        y = .232 + i * .052
        for s in (-1, 1): loecher.append(box((s * .031, y, 0), (.02, .034, .0115), 'schwarz', 0)); loecher.append(box((s * .027, y + .002, .029), (.022, .026, .008), 'schwarz', 0, rot=(0, s * 38, 0)))
        loecher.append(box((0, y, -.034), (.0115, .034, .02), 'schwarz', 0))
    g.append(ab(hg, *loecher)); g.append(quer([(x * 1.06, z * 1.06) for x, z in achteck], .186, .200, 'lack', .0015)); g.append(quer([(x * 1.04, z * 1.04) for x, z in achteck], .420, .434, 'orange', .0015))
    # Lauf, Gasrohr, Mündungsbremse
    g.append(rohr((0, .18, .006), (0, .60, .006), .0105, 'brueniert', n=20)); g.append(rohr((0, .19, .026), (0, .47, .026), .0052, 'stahl', n=12)); g.append(box((0, .468, .015), (.026, .036, .038), 'brueniert', .004)); g.append(schraube((.013, .468, .008), (1, 0, 0), .0035)); g.append(schraube((-.013, .468, .008), (-1, 0, 0), .0035))
    br = rohr((0, .578, .006), (0, .640, .006), .0178, 'brueniert', n=24, fase=.0018); g.append(ab(br, *[box((0, .592 + i * .0135, .010), (.05, .0062, .016), 'brueniert', 0) for i in range(3)], rohr((0, .57, .006), (0, .65, .006), .0072, 'brueniert', n=14))); g.append(rohr((0, .566, .006), (0, .578, .006), .0162, 'orange', n=24))
    # Bügel aus Rippstahl: Rebars Handschrift
    for s in (-1, 1): g += rippstahl([(s * .0355, .205, -.012), (s * .0355, .418, -.012)], .0042)
    for s in (-1, 1):
        for y in (.212, .312, .410): g.append(box((s * .0335, y, -.012), (.008, .012, .0125), 'stahl', .001))
    g += [schlauch([(0, .392, -.034), (0, .402, -.062), (0, .372, -.092), (0, .318, -.092), (0, .276, -.062), (0, .272, -.034)], .0072, 'rost', 14, 16)]
    g.append(schlauch([(0, .388, -.080), (0, .372, -.0925), (0, .346, -.0935), (0, .318, -.0925), (0, .300, -.079)], .0102, 'gummi', 14, 14))
    # Schaft: Rohr + Skelett
    g.append(rohr((0, -.13, .014), (0, -.285, .014), .0145, 'brueniert', n=20))
    for i in range(5): g.append(rohr((0, -.152 - i * .020, .014), (0, -.158 - i * .020, .014), .0158, 'brueniert', n=20))
    sch = profil([(-.215, .037), (-.360, .037), (-.386, .030), (-.392, -.098), (-.372, -.104), (-.318, -.046), (-.228, -.020), (-.212, -.004)], .040, 'schwarz', .005, seg=3)
    g.append(ab(sch, profil([(-.292, -.006), (-.366, -.006), (-.370, -.072), (-.326, -.028)], .08, 'schwarz', 0))); g.append(box((0, -.398, -.032), (.044, .018, .140), 'gummi', .005, seg=3))
    for i in range(7): g.append(box((0, -.4075, .022 - i * .018), (.040, .004, .006), 'gummi', .001))
    g.append(box((0, -.300, .0395), (.030, .115, .009), 'schwarz', .003)); g.append(box((.0205, -.250, .012), (.004, .048, .012), 'orange', .001)); g.append(box((-.0205, -.250, .012), (.004, .048, .012), 'orange', .001))
    # Griff, Abzug
    g.append(profil([(-.040, -.048), (-.098, -.048), (-.106, -.066), (-.122, -.150), (-.112, -.160), (-.072, -.160), (-.064, -.150), (-.056, -.112), (-.052, -.082), (-.036, -.066)], .032, 'schwarz', .007, seg=4))
    for i in range(6): g.append(box((0, -.087 - i * .0032, -.084 - i * .0115), (.0345, .034, .0034), 'gummi', .0012, rot=(-14, 0, 0)))
    g.append(schlauch([(0, -.040, -.053), (0, -.036, -.086), (0, .012, -.094), (0, .056, -.090), (0, .068, -.074)], .0034, 'brueniert', 8, 12)); g.append(schlauch([(0, .006, -.052), (0, .000, -.066), (0, .004, -.082)], .0036, 'stahl', 8, 8))
    for s in (-1, 1): g.append(rohr((s * .0225, -.062, -.026), (s * .0285, -.062, -.026), .0062, 'brueniert', n=14)); g.append(box((s * .0285, -.054, -.026), (.004, .024, .0062), 'orange' if s < 0 else 'brueniert', .001, rot=(24, 0, 0)))
    g.append(rohr((-.023, .044, -.040), (-.0275, .044, -.040), .0068, 'stahl', n=16)); g.append(box((-.026, -.012, -.026), (.004, .034, .012), 'brueniert', .0015))
    for y, z in ((-.112, -.018), (.166, -.020)): g.append(schraube((.0228, y, z), (1, 0, 0), .0048, 'stahl')); g.append(schraube((-.0228, y, z), (-1, 0, 0), .0048, 'stahl'))
    for y in (.202, .424): g.append(schraube((.0318, y, .008), (1, 0, 0), .003)); g.append(schraube((-.0318, y, .008), (-1, 0, 0), .003))
    g.append(text('HAUER', (-.0284, .105, .012), .017, 'weiss', -1)); g.append(text('R-01', (-.0232, .012, -.036), .010, 'weiss', -1)); g.append(text('HAUER', (.0232, .010, -.030), .013, 'weiss', 1))
    # Visier: offener Rahmen, dünner Rand, damit man daran vorbeisieht
    g.append(box((0, .012, .059), (.030, .062, .010), 'lack', .002)); g.append(box((0, -.006, .068), (.034, .030, .013), 'lack', .0025)); g.append(rohr((.017, -.006, .069), (.0235, -.006, .069), .0062, 'brueniert', n=16)); g.append(rohr((-.017, .012, .060), (-.022, .012, .060), .0052, 'stahl', n=12))
    ra = quer([(-.0225, .072), (.0225, .072), (.0225, .117), (.0155, .1255), (-.0155, .1255), (-.0225, .117)], .012, .034, 'lack', .0014); g.append(ab(ra, quer([(-.0197, .0755), (.0197, .0755), (.0197, .1155), (.0140, .1222), (-.0140, .1222), (-.0197, .1155)], 0, .05, 'lack', 0))); g.append(box((0, .023, .1263), (.022, .010, .0016), 'orange', .0004))
    g.append(box((0, .4275, .0535), (.012, .012, .010), 'brueniert', .001))
    gun = zusammen(g, 'hauer')
    glas = zusammen([quer([(-.0195, .0757), (.0195, .0757), (.0195, .1153), (.0138, .1220), (-.0138, .1220), (-.0195, .1153)], .0225, .0235, 'stahl', 0)], 'visier_glas')
    # Magazin, leicht gebogen
    vorn, hint = [], []
    for i in range(8): t = i / 7; w = t * .34; vorn.append((.150 + .30 * (1 - math.cos(w)) + .006, -.062 - .40 * math.sin(w))); hint.append((.080 + .30 * (1 - math.cos(w)), -.062 - .40 * math.sin(w) + t * .012))
    m = [profil(hint + vorn[::-1], .0285, 'schwarz', .003, seg=2)]
    for i in range(1, 7): a, b = vorn[i], hint[i]; m.append(box((0, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2), (.0315, .058, .0045), 'schwarz', .0012, rot=(math.degrees(math.atan2(a[1] - b[1], a[0] - b[0])), 0, 0)))
    e = ((vorn[7][0] + hint[7][0]) / 2, (vorn[7][1] + hint[7][1]) / 2); wi = math.degrees(math.atan2(vorn[7][1] - hint[7][1], vorn[7][0] - hint[7][0])); m.append(box((0, e[0], e[1] - .005), (.036, .086, .016), 'orange', .004, rot=(wi, 0, 0), seg=3))
    for i in range(3): m.append(rohr((-.004, .094, -.055 - .0 * i), (-.004, .138, -.055), .0045, 'messing', r2=.003, n=10)) if i == 0 else None
    m = [x for x in flach(m) if x]; mag = zusammen(m, 'magazin', (0, .115, -.085))
    vs = zusammen([box((.0335, .040, .028), (.017, .014, .011), 'stahl', .003), box((.043, .040, .028), (.008, .020, .014), 'brueniert', .003), box((.0285, .066, .0195), (.004, .062, .012), 'stahl', .001)], 'verschluss')
    backen([gun, mag, vs], 'hauer', 2048, .0028, 1.0)
    mg = bpy.data.materials.new('Visier_Glas'); mg.use_nodes = True; glas.data.materials.clear(); glas.data.materials.append(mg)
    for k in (mag, vs, glas): kind(k, gun)
    leer('muendung', (0, .645, .006), gun); leer('auswurf', (.036, .066, .016), gun); raus('hauer.glb')

# ---------- Pistole "Dorn" ----------
def dorn():
    reset(); g = []
    # Rahmen mit Schiene, Bügel und Griff
    g.append(profil([(-.094, .000), (-.094, -.014), (-.070, -.024), (-.012, -.026), (.030, -.026), (.112, -.022), (.112, .000)], .0268, 'schwarz', .0022, seg=3))
    for i in range(4): g.append(box((0, .058 + i * .0125, -.0245), (.021, .0068, .0055), 'schwarz', .001))
    griff = profil([(-.018, -.020), (-.078, -.016), (-.090, -.030), (-.086, -.046), (-.108, -.122), (-.100, -.130), (-.052, -.130), (-.044, -.120), (-.026, -.052)], .0300, 'schwarz', .0065, seg=4)
    g.append(griff)
    for s in (-1, 1):
        g.append(profil([(-.034, -.040), (-.076, -.040), (-.096, -.112), (-.056, -.112)], .0030, 'gummi', .001, x=s * .0152))
        for i in range(6): g.append(box((s * .0170, -.0565 - i * .0031, -.050 - i * .0108), (.0016, .034, .0030), 'gummi', .0006, rot=(-10, 0, 0)))
        g.append(rohr((s * .0134, -.030, -.013), (s * .0160, -.030, -.013), .0040, 'stahl', n=14)); g.append(rohr((s * .0134, .030, -.012), (s * .0155, .030, -.012), .0034, 'brueniert', n=14))
    g.append(schlauch([(0, -.022, -.030), (0, -.018, -.058), (0, .010, -.066), (0, .034, -.058), (0, .040, -.026)], .0036, 'schwarz', 10, 12)); g.append(schlauch([(0, .012, -.022), (0, .004, -.036), (0, .009, -.052)], .0034, 'orange', 8, 8))
    g.append(box((-.0148, .012, -.0065), (.0034, .042, .0062), 'brueniert', .001)); g.append(box((-.0150, -.052, -.012), (.0036, .022, .0072), 'brueniert', .0012)); g.append(box((0, -.097, -.006), (.019, .016, .012), 'schwarz', .003))
    # Lauf unter dem Schlitten, Mündungsstück mit drei Schlitzen
    g.append(rohr((0, -.02, .0155), (0, .122, .0155), .0072, 'stahl', n=20))
    komp = quer([(-.0132, .002), (.0132, .002), (.0138, .022), (.0095, .0315), (-.0095, .0315), (-.0138, .022)], .1165, .150, 'lack', .0018); g.append(ab(komp, rohr((0, .10, .0155), (0, .17, .0155), .0062, 'schwarz', n=16), *[box((0, .126 + i * .0085, .0290), (.019, .0042, .012), 'schwarz', 0) for i in range(3)])); g.append(quer([(-.0140, .0045), (.0140, .0045), (.0140, .0090), (-.0140, .0090)], .1180, .1490, 'orange', .0008))
    # Bügel aus Rippstahl hinten: dieselbe Handschrift wie am Gewehr
    g += [schlauch([(-.0105, -.094, -.004), (-.0105, -.108, .000), (0, -.112, .002), (.0105, -.108, .000), (.0105, -.094, -.004)], .0030, 'rost', 10, 12)]
    G = zusammen(g, 'dorn')
    # Schlitten: kantig, mit Griffrillen, Auswurffenster, Kimme und Korn
    q = [(-.0142, .0008), (.0142, .0008), (.0146, .0200), (.0098, .0318), (-.0098, .0318), (-.0146, .0200)]; sl = quer(q, -.098, .1150, 'lack', .0014, 3)
    weg = [box((.0100, .012, .0265), (.0170, .040, .0150), 'schwarz', 0), rohr((0, -.04, .0155), (0, .13, .0155), .0085, 'schwarz', n=18)] + [box((s * .0156, y, .0140), (.0034, .0030, .0230), 'schwarz', 0, rot=(-12, 0, 0)) for s in (-1, 1) for y in [-.088 + i * .0068 for i in range(6)] + [.088 + i * .0068 for i in range(3)]] + [box((0, .070, .0320), (.0080, .040, .0080), 'schwarz', 0)]
    v = [ab(sl, *weg), box((.0040, .012, .0225), (.0125, .0370, .0075), 'stahl', .0010), box((0, .1060, .0352), (.0036, .0070, .0085), 'brueniert', .0006), box((0, .1022, .0368), (.0022, .0010, .0030), 'glut', 0)]
    kimme = box((0, -.0860, .0352), (.0215, .0110, .0090), 'brueniert', .0012); v.append(ab(kimme, box((0, -.0860, .0385), (.0048, .03, .0080), 'schwarz', 0))); v += [box((s * .0062, -.0918, .0365), (.0026, .0008, .0026), 'weiss', 0) for s in (-1, 1)]
    v += [text('DORN', (-.0150, .050, .0120), .0125, 'weiss', -1), text('R-02', (.0150, .060, .0110), .0090, 'weiss', 1), box((0, -.0990, .0150), (.0085, .0040, .0110), 'orange', .001)]
    V = zusammen(v, 'verschluss')
    m = [profil([(-.054, -.050), (-.080, -.050), (-.098, -.128), (-.066, -.128)], .0205, 'brueniert', .002), profil([(-.052, -.1285), (-.106, -.1285), (-.109, -.1390), (-.103, -.1430), (-.052, -.1430), (-.047, -.1380)], .0300, 'orange', .0028, seg=3)]
    MA = zusammen(m, 'magazin', (0, -.078, -.10)); backen([G, V, MA], 'dorn', 1024, .0020, 1.0)
    for k in (V, MA): kind(k, G)
    leer('muendung', (0, .152, .0155), G); leer('auswurf', (.016, .012, .028), G); raus('dorn.glb')

# ---------- Scharfschützengewehr "Senkblei" ----------
def senkblei():
    reset(); g = []; acht = lambda a, b, f, z=0: [(-a + f, z - b), (a - f, z - b), (a, z - b + f), (a, z + b - f), (a - f, z + b), (-a + f, z + b), (-a, z + b - f), (-a, z - b + f)]
    # Gehäuse und Unterteil
    k = quer(acht(.0235, .0245, .009, .016), -.150, .180, 'lack', .0024, 3); g.append(ab(k, box((.022, .050, .030), (.030, .092, .024), 'schwarz', 0), box((.024, -.080, .022), (.022, .120, .0095), 'schwarz', 0)))
    g.append(rohr((.004, .002, .027), (.004, .098, .027), .0098, 'stahl', n=20))
    g.append(profil([(-.150, -.004), (-.150, -.026), (-.110, -.044), (-.014, -.048), (.044, -.050), (.048, -.074), (.128, -.076), (.134, -.046), (.182, -.030), (.182, -.004)], .042, 'schwarz', .0035, seg=3))
    # Vorderschaft: zwei Holme, dazwischen Luft, davor eine Klammer
    vs = quer(acht(.0275, .0265, .010, .000), .180, .465, 'schwarz', .0025, 3); loch = [quer(acht(.0215, .0205, .008, .004), .170, .480, 'schwarz', 0)]
    for i in range(3):
        for s in (-1, 1): loch.append(profil([(.212 + i * .080, -.010), (.232 + i * .080, .012), (.272 + i * .080, .012), (.252 + i * .080, -.010)], .02, 'schwarz', 0, x=s * .0275))
        loch.append(box((0, .240 + i * .080, -.026), (.018, .052, .02), 'schwarz', 0))
    loch.append(box((0, .325, .028), (.024, .30, .02), 'schwarz', 0)); g.append(ab(vs, *loch)); g.append(quer(acht(.0288, .0278, .010, .000), .176, .190, 'orange', .0014)); g.append(quer(acht(.0288, .0278, .010, .000), .456, .472, 'lack', .0014))
    # Schwerer Lauf mit Nuten und großer Bremse
    lauf = rohr((0, .175, .010), (0, .790, .010), .0135, 'brueniert', r2=.0112, n=32); g.append(ab(lauf, *[box((math.cos(math.radians(a)) * .0140, .610, .010 + math.sin(math.radians(a)) * .0140), (.0062, .240, .0040), 'schwarz', 0, rot=(0, 90 - a, 0)) for a in range(30, 390, 60)]))
    br = quer(acht(.0205, .0165, .006, .010), .786, .872, 'brueniert', .0016); g.append(ab(br, rohr((0, .77, .010), (0, .90, .010), .0068, 'schwarz', n=16), *[box((s * .018, .806 + i * .0195, .010), (.022, .0095, .021), 'schwarz', 0, rot=(0, 0, s * -18)) for s in (-1, 1) for i in range(3)])); g.append(rohr((0, .772, .010), (0, .787, .010), .0172, 'orange', n=28))
    # Bügel aus Rippstahl, eingeklapptes Zweibein
    for s in (-1, 1):
        g += rippstahl([(s * .0315, .196, -.014), (s * .0315, .452, -.014)], .0038); g += [box((s * .0295, y, -.014), (.008, .012, .012), 'stahl', .001) for y in (.206, .324, .444)]
        g += [rohr((s * .0165, .452, -.036), (s * .0200, .262, -.046), .0056, 'brueniert', n=14), rohr((s * .0200, .262, -.046), (s * .0205, .232, -.0475), .0080, 'gummi', n=14), rohr((s * .0165, .442, -.0365), (s * .0168, .420, -.0378), .0078, 'stahl', n=16)]
    g.append(box((0, .454, -.034), (.040, .022, .016), 'lack', .003)); g += schraube((.020, .454, -.034), (1, 0, 0), .0042); g += schraube((-.020, .454, -.034), (-1, 0, 0), .0042)
    # Schaft: Skelett mit verstellbarer Wange
    sch = profil([(-.146, .030), (-.250, .028), (-.430, .028), (-.446, .018), (-.450, -.100), (-.430, -.108), (-.372, -.070), (-.250, -.030), (-.146, -.030)], .036, 'schwarz', .0055, seg=3); g.append(ab(sch, profil([(-.268, .004), (-.418, .004), (-.424, -.076), (-.372, -.044), (-.280, -.016)], .08, 'schwarz', 0)))
    g += [box((0, -.330, .0490), (.034, .130, .020), 'gummi', .0065, seg=3), box((0, -.456, -.036), (.040, .018, .146), 'gummi', .005, seg=3), box((0, -.4435, -.036), (.0385, .006, .142), 'orange', .001)] + [rohr((0, y, .020), (0, y, .042), .0052, 'stahl', n=14) for y in (-.290, -.370)] + [box((0, -.466, .026 - i * .0175), (.036, .004, .006), 'gummi', .001) for i in range(8)]
    g += rippstahl([(0, -.268, .004), (0, -.424, -.074)], .0042)
    # Griff und Abzug
    g.append(profil([(-.052, -.040), (-.108, -.036), (-.118, -.056), (-.134, -.140), (-.124, -.150), (-.084, -.150), (-.076, -.140), (-.068, -.104), (-.062, -.076), (-.048, -.060)], .031, 'schwarz', .007, seg=4))
    for i in range(6): g.append(box((0, -.097 - i * .0032, -.076 - i * .0112), (.0335, .034, .0033), 'gummi', .0012, rot=(-14, 0, 0)))
    g.append(schlauch([(0, -.050, -.046), (0, -.046, -.078), (0, -.004, -.086), (0, .036, -.080), (0, .046, -.066)], .0033, 'brueniert', 8, 12)); g.append(schlauch([(0, -.010, -.046), (0, -.016, -.060), (0, -.012, -.076)], .0034, 'stahl', 8, 8))
    # Zielfernrohr: Schiene, zwei Ringe, Rohr, Türme
    g.append(box((0, .040, .0425), (.020, .270, .0060), 'brueniert', .0008)); g += [box((0, -.080 + i * .0205, .0480), (.0212, .0105, .0058), 'brueniert', .0011, oben=(.8, 1), seg=1) for i in range(13)]
    Z = .0850; g.append(dreh([(.0165, -.128), (.0215, -.126), (.0225, -.118), (.0225, -.078), (.0205, -.066), (.0158, -.046), (.0158, .092), (.0178, .108), (.0262, .150), (.0272, .158), (.0272, .206), (.0262, .212), (.0236, .212), (.0236, .198), (.0060, .197)], 'lack', 40, .0006, (0, 0, Z)))
    for y in (-.026, .078):
        g += [box((0, y, .0580), (.030, .022, .020), 'brueniert', .003), rohr((0, y - .011, Z), (0, y + .011, Z), .0196, 'brueniert', n=36, fase=.0014)]
        for s in (-1, 1): g.append(box((s * .0205, y, Z), (.008, .020, .012), 'brueniert', .0015)); g += schraube((s * .0212, y, Z + .006), (0, 0, 1), .0030)
    g += [rohr((0, .026, Z + .012), (0, .026, Z + .036), .0122, 'schwarz', n=28, fase=.0016), rohr((0, .026, Z + .0215), (0, .026, Z + .0245), .0127, 'orange', n=28, fase=.0004), rohr((.012, .026, Z), (.034, .026, Z), .0112, 'schwarz', n=28, fase=.0016), rohr((-.012, .026, Z), (-.024, .026, Z), .0100, 'schwarz', n=24, fase=.0016), dreh([(.0232, -.112), (.0246, -.111), (.0246, -.094), (.0232, -.093), (.0232, -.112)], 'gummi', 40, 0, (0, 0, Z))]
    for i in range(14): w = i / 14 * 2 * math.pi; g.append(rohr((math.cos(w) * .0121, .026 + math.sin(w) * .0121, Z + .026), (math.cos(w) * .0121, .026 + math.sin(w) * .0121, Z + .035), .0010, 'gummi', n=6, fase=0))
    g += [text('SENKBLEI', (-.0238, .092, .018), .0160, 'weiss', -1), text('R-03', (-.0213, -.080, -.024), .0100, 'weiss', -1), text('SENKBLEI', (.0213, .000, -.022), .0125, 'weiss', 1)]
    for y, z in ((-.134, -.014), (.166, -.016)): g += schraube((.0210, y, z), (1, 0, 0), .0046) + schraube((-.0210, y, z), (-1, 0, 0), .0046)
    G = zusammen(g, 'senkblei')
    # Linse hinten und vorn: dunkles, bläuliches Glas
    L = zusammen([rohr((0, .1985, Z), (0, .1995, Z), .0236, 'nacht', n=36, fase=0), rohr((0, -.1290, Z), (0, -.1282, Z), .0162, 'nacht', n=30, fase=0)], 'linse')
    # Kammergriff: der Knauf ist ein Senkblei aus Messing
    kn = [rohr((0, -.160, .022), (0, -.012, .022), .0092, 'stahl', n=22), rohr((0, -.176, .022), (0, -.150, .022), .0122, 'brueniert', n=24, fase=.0016), rohr((.006, -.128, .022), (.050, -.140, .004), .0050, 'stahl', n=14)]
    a, b = Vector((.050, -.140, .004)), Vector((.082, -.149, -.009)); d = (b - a).normalized(); kn += [rohr(a - d * .004, a + d * .006, .0080, 'brueniert', n=20), rohr(a + d * .006, a + d * .020, .0118, 'messing', n=24, fase=.0018), rohr(a + d * .020, a + d * .042, .0112, 'messing', r2=.0022, n=24, fase=.0006)]
    V = zusammen(kn, 'verschluss', (0, -.10, .022))
    m = [profil([(.052, -.040), (.124, -.040), (.128, -.112), (.054, -.106)], .0265, 'brueniert', .003), profil([(.048, -.1050), (.132, -.1118), (.132, -.1250), (.048, -.1180)], .0330, 'orange', .0032, seg=3)] + [box((s * .0136, .090, -.078 - i * .010), (.0016, .054, .0042), 'schwarz', .0006) for s in (-1, 1) for i in range(3)]
    MA = zusammen(m, 'magazin', (0, .088, -.075)); backen([G, L, V, MA], 'senkblei', 2048, .0028, 1.0)
    for k in (L, V, MA): kind(k, G)
    leer('muendung', (0, .876, .010), G); leer('auswurf', (.026, .050, .030), G); raus('senkblei.glb')

# ---------- Gegner ----------
def bot():
    reset(); wurzel = leer('bot', (0, 0, 0))
    becken = [box((0, 0, .965), (.27, .19, .13), 'rahmen', .02, seg=2, oben=(.86, .9)), box((0, .0, 1.02), (.30, .215, .045), 'stoff', .012), box((0, .108, .935), (.13, .035, .15), 'rot_d', .012, oben=(1.25, 1), schub=(0, .012)), box((0, -.105, .95), (.17, .035, .12), 'rot_d', .012)]
    for s in (-1, 1): becken += [box((s * .155, .01, .965), (.05, .13, .13), 'stoff', .012), box((s * .165, .045, .98), (.03, .05, .06), 'rahmen', .008), rohr((s * .10, 0, .93), (s * .175, 0, .93), .055, 'rahmen', n=16, fase=.006)]
    becken.append(box((0, .112, 1.02), (.05, .012, .034), 'stahl', .003)); B = zusammen(becken, 'becken', (0, 0, .98))
    r = [quer([(-.115, 1.04), (.115, 1.04), (.17, 1.14), (.205, 1.30), (.19, 1.46), (.11, 1.54), (-.11, 1.54), (-.19, 1.46), (-.205, 1.30), (-.17, 1.14)], -.10, .095, 'rahmen', .02, 2)]
    # Brustplatten links/rechts, schräg gestellt, mit Spalt
    for s in (-1, 1):
        r += [box((s * .098, .118, 1.385), (.180, .055, .215), 'rot', .016, rot=(-7, 0, -s * 11), oben=(.80, .75), schub=(-s * .008, -.008), seg=3), box((s * .080, .120, 1.215), (.135, .042, .095), 'rot_d', .012, rot=(6, 0, -s * 9), oben=(1.18, 1)), box((s * .165, .0, 1.24), (.055, .16, .20), 'rot_d', .014, rot=(0, s * 10, 0)),
              box((s * .118, .1475, 1.42), (.075, .008, .012), 'rahmen', .002, rot=(-7, 0, -s * 11)), box((s * .118, .1495, 1.40), (.075, .008, .012), 'rahmen', .002, rot=(-7, 0, -s * 11)),
              box((s * .13, -.02, 1.525), (.13, .20, .05), 'rot', .016, rot=(0, s * 18, 0)), schlauch([(s * .07, .10, 1.10), (s * .13, .13, 1.13), (s * .17, .09, 1.20), (s * .15, .03, 1.27)], .011, 'gummi', 8, 8)]
    r += [box((0, .108, 1.36), (.030, .05, .25), 'rahmen', .006), box((0, .134, 1.455), (.042, .02, .042), 'visier', .006), box((0, .105, 1.105), (.15, .045, .06), 'stoff', .012), rohr((0, 0, 1.50), (0, .005, 1.625), .058, 'gummi', r2=.05, n=16)]
    for i in range(3): r.append(rohr((0, .001, 1.548 + i * .022), (0, .001, 1.556 + i * .022), .064, 'rahmen', n=16))
    # Rückenteil: Akku, Lüfter, Antenne
    r += [box((0, -.145, 1.33), (.27, .12, .33), 'rahmen', .02, oben=(.85, .8), schub=(0, .012)), box((0, -.212, 1.36), (.18, .022, .20), 'rot_d', .010), rohr((0, -.220, 1.37), (0, -.232, 1.37), .062, 'rahmen', n=20), rohr((0, -.231, 1.37), (0, -.235, 1.37), .046, 'gummi', n=20)]
    for s in (-1, 1): r += [rohr((s * .155, -.15, 1.17), (s * .155, -.15, 1.43), .036, 'stahl', n=16, fase=.008), box((s * .155, -.15, 1.30), (.08, .08, .03), 'rahmen', .006)]
    r += [rohr((.10, -.17, 1.48), (.115, -.19, 1.78), .005, 'gummi', n=8), rohr((.115, -.19, 1.78), (.1155, -.1905, 1.795), .008, 'visier', n=8)]
    R = zusammen(r, 'rumpf', (0, 0, 1.0))
    # Kopf: Helm mit breitem Visierschlitz
    helm = profil([(-.125, 1.655), (-.135, 1.74), (-.105, 1.815), (-.03, 1.845), (.055, 1.830), (.112, 1.785), (.130, 1.745), (.118, 1.690), (.095, 1.640), (.02, 1.622), (-.07, 1.625)], .205, 'rot', .032, seg=4)
    k = [ab(helm, box((0, .125, 1.737), (.26, .075, .044), 'rot', 0)), box((0, .083, 1.737), (.176, .035, .043), 'gummi', .004), box((0, .098, 1.738), (.168, .014, .021), 'visier', .004), box((0, .098, 1.665), (.11, .065, .065), 'rahmen', .012, oben=(1.15, 1)), box((0, .128, 1.665), (.060, .012, .034), 'rot_d', .004), box((0, -.02, 1.848), (.036, .17, .022), 'rot_d', .007)]
    for i in range(3): k.append(box((0, .1345, 1.655 + i * .010), (.044, .004, .0045), 'gummi', .001))
    for s in (-1, 1): k += [rohr((s * .094, -.012, 1.715), (s * .124, -.012, 1.715), .044, 'rahmen', r2=.036, n=20, fase=.004), rohr((s * .123, -.012, 1.715), (s * .126, -.012, 1.715), .020, 'rot_d', n=16), box((s * .088, .062, 1.692), (.022, .095, .042), 'rot_d', .007, rot=(0, 0, -s * 9))]
    k.append(rohr((-.112, -.05, 1.74), (-.118, -.06, 1.90), .0045, 'gummi', n=8)); K = zusammen(k, 'kopf', (0, 0, 1.6))
    teile = [B, R, K]
    for s, nm in ((-1, 'L'), (1, 'R')):
        x = s * .12
        o = [rohr((x, 0, .93), (x, 0, .56), .062, 'rahmen', r2=.046, n=16, fase=.008), kugel((x, 0, .93), .072, 'rahmen'), box((x + s * .012, .040, .765), (.135, .075, .27), 'rot', .018, rot=(3, 0, 0), oben=(1.05, 1.1), seg=3), box((x + s * .062, -.005, .77), (.032, .115, .22), 'rot_d', .010), box((x, -.052, .76), (.09, .03, .20), 'stoff', .010), box((x + s * .085, .012, .80), (.030, .075, .11), 'stoff', .008),
             rohr((x - .056, 0, .53), (x + .056, 0, .53), .050, 'rahmen', n=18, fase=.005), rohr((x - .062, 0, .53), (x + .062, 0, .53), .026, 'stahl', n=14)]
        O = zusammen(o, 'bein_' + nm, (x, 0, .95))
        u = [rohr((x, 0, .52), (x, -.012, .13), .046, 'rahmen', r2=.036, n=16, fase=.006), box((x, .052, .535), (.105, .045, .115), 'rot', .016, oben=(.8, .8), schub=(0, -.008), seg=3), box((x, .040, .315), (.115, .060, .30), 'rot', .018, rot=(-3, 0, 0), oben=(1.08, 1.15), seg=3), box((x, .073, .33), (.035, .012, .24), 'rot_d', .004, rot=(-3, 0, 0)), box((x, -.045, .33), (.085, .05, .19), 'rot_d', .014), rohr((x + s * .045, -.030, .46), (x + s * .045, -.030, .20), .010, 'stahl', n=10),
             rohr((x - .045, -.01, .115), (x + .045, -.01, .115), .040, 'rahmen', n=16, fase=.004), box((x, .045, .048), (.115, .275, .062), 'rahmen', .014, oben=(.86, .80), schub=(0, -.022)), box((x, .045, .014), (.122, .285, .028), 'gummi', .006), box((x, .115, .062), (.108, .11, .052), 'rot_d', .014, oben=(.9, .65), schub=(0, -.018))]
        U = zusammen(u, 'knie_' + nm, (x, 0, .52)); sh, el, ha = Vector((s * .285, 0, 1.45)), Vector((s * .26, .20, 1.24)), Vector((.085, .215, 1.215) if s > 0 else (.045, .47, 1.245))
        d1, d2 = (el - sh).normalized(), (ha - el).normalized()
        a = [kugel(sh, .070, 'rahmen'), box(sh + Vector((s * .035, 0, .035)), (.135, .19, .135), 'rot', .030, rot=(0, s * 16, 0), oben=(.72, .72), seg=3), box(sh + Vector((s * .052, 0, -.045)), (.10, .165, .05), 'rot_d', .012, rot=(0, s * 10, 0)), rohr(sh, el, .043, 'rahmen', n=14), rohr(sh + d1 * .10, el - d1 * .035, .058, 'rot_d', r2=.052, n=14, fase=.008), kugel(el, .050, 'rahmen'),
             rohr(el + d2 * .02, ha - d2 * .035, .052, 'rot', r2=.041, n=14, fase=.010), rohr(ha - d2 * .06, ha - d2 * .03, .046, 'gummi', n=14), kugel(ha, .042, 'gummi', (1, 1.15, .9)), box(ha + Vector((0, .012, .012)), (.060, .070, .045), 'rahmen', .012)]
        for i in range(4): f = ha + Vector((-s * .012 + (.0), -.022 + i * .019, -.028)); a.append(rohr(f + Vector((s * .022, 0, 0)), f + Vector((-s * .020, 0, .006)), .0095, 'gummi', n=8, fase=.002))
        AR = zusammen(a, 'arm_' + nm, tuple(sh)); teile += [O, U, AR]
    backen(teile, 'bot', 1024, .0075, 1.05, 1024); N = {t.name: t for t in teile}
    kind(B, wurzel); kind(R, wurzel); kind(K, R)
    for nm in 'LR': kind(N['bein_' + nm], wurzel); kind(N['knie_' + nm], N['bein_' + nm]); kind(N['arm_' + nm], R)
    leer('waffe_halter', (.085, .275, 1.30), R); raus('bot.glb')

# ---------- Werkzeuge ----------
def kartusche():
    reset(); o = [rohr((0, -.075, 0), (0, .075, 0), .037, 'lack', n=28, fase=.003, seg=2), rohr((0, .05, 0), (0, .072, 0), .0395, 'orange', n=28), rohr((0, -.072, 0), (0, -.05, 0), .0395, 'orange', n=28), rohr((0, .075, 0), (0, .098, 0), .031, 'brueniert', r2=.020, n=24), rohr((0, .098, 0), (0, .124, 0), .013, 'stahl', n=16), rohr((0, .122, 0), (0, .130, 0), .017, 'orange', n=16), rohr((0, -.075, 0), (0, -.086, 0), .030, 'gummi', n=24)]
    for i in range(6): w = i / 6 * 6.283; o.append(box((math.cos(w) * .037, 0, math.sin(w) * .037), (.008, .094, .010), 'schwarz', .002, rot=(0, -math.degrees(w), 0)))
    o += [box((0, 0, .0395), (.026, .062, .006), 'weiss', .001), box((0, .015, .043), (.018, .008, .002), 'orange', 0), box((0, -.004, .043), (.018, .008, .002), 'glut', 0), schlauch([(.012, .11, 0), (.032, .115, .004), (.040, .092, .006), (.036, .070, .004)], .0024, 'stahl', 6, 8)]
    K = zusammen(o, 'kartusche'); backen([K], 'kartusche', 512, .003); raus('kartusche.glb')
def bolzengeraet():
    reset(); o = [profil([(-.092, .030), (-.098, -.018), (-.070, -.044), (.030, -.044), (.052, -.034), (.150, -.034), (.156, .022), (.140, .046), (-.060, .050)], .058, 'orange', .008, seg=3), profil([(-.070, .044), (.120, .044), (.105, .064), (-.050, .064)], .040, 'schwarz', .005), profil([(-.030, -.040), (-.082, -.040), (-.106, -.136), (-.060, -.142), (-.040, -.075)], .036, 'gummi', .008, seg=3), schlauch([(0, -.030, -.044), (0, -.020, -.082), (0, .020, -.084), (0, .036, -.044)], .0045, 'brueniert', 8, 10), box((0, -.012, -.060), (.008, .010, .026), 'stahl', .002, rot=(12, 0, 0))]
    o += [rohr((0, .150, .006), (0, .245, .006), .027, 'brueniert', n=22, fase=.003), rohr((0, .175, .006), (0, .188, .006), .031, 'orange', n=22), rohr((0, .245, .006), (0, .262, .006), .022, 'stahl', n=22), rohr((0, .25, .006), (0, .312, .006), .0085, 'stahl', n=14), rohr((0, .312, .006), (0, .342, .006), .013, 'stahl', r2=.001, n=14)]
    for i in range(3): w = i / 3 * 6.283 + .5; o.append(box((math.cos(w) * .013, .305, .006 + math.sin(w) * .013), (.013, .030, .0035), 'stahl', .0008, rot=(0, -math.degrees(w), 0), oben=(1, .4)))
    o += [rohr((.030, .01, -.002), (.060, .01, -.002), .046, 'lack', n=28, fase=.004), rohr((.060, .01, -.002), (.064, .01, -.002), .030, 'stahl', n=24)]
    for i in range(6): o.append(rohr((.034 + i * .0044, .01, -.002), (.0375 + i * .0044, .01, -.002), .0475, 'stahl', n=26, fase=0))
    o += [box((-.030, .03, .006), (.004, .10, .034), 'schwarz', .002), text('ANKER', (-.0322, .03, .006), .018, 'weiss', -1), box((0, -.078, .012), (.03, .034, .035), 'gummi', .004)]
    for y in (-.06, .11):
        for s in (-1, 1): o.append(schraube((s * .029, y, .020), (s, 0, 0), .0045))
    K = zusammen(o, 'bolzengeraet'); backen([K], 'bolzengeraet', 1024, .003); leer('spitze_punkt', (0, .345, .006), K); raus('bolzengeraet.glb')
def hammer():
    reset(); o = [rohr((0, 0, -.36), (0, 0, .33), .0155, 'holz', r2=.0175, n=18, fase=.004), rohr((0, 0, -.37), (0, 0, -.12), .0195, 'gummi', n=18, fase=.004)]
    for i in range(9): o.append(rohr((0, 0, -.35 + i * .026), (0, 0, -.342 + i * .026), .0212, 'gummi', n=18, fase=.002))
    kopf = quer([(-.040, .335), (.040, .335), (.047, .345), (.047, .415), (.040, .425), (-.040, .425), (-.047, .415), (-.047, .345)], -.075, .075, 'lack', .005, 3); o.append(kopf)
    for s in (-1, 1): o += [quer([(-.036, .340), (.036, .340), (.043, .350), (.043, .410), (.036, .420), (-.036, .420), (-.043, .410), (-.043, .350)], min(s * .070, s * .105), max(s * .070, s * .105), 'stahl', .008, 3)]
    o += [rohr((0, 0, .30), (0, 0, .338), .026, 'orange', n=18), rohr((0, 0, .424), (0, 0, .434), .017, 'stahl', n=16), box((.0475, 0, .38), (.002, .075, .028), 'orange', .0005), box((-.0475, 0, .38), (.002, .075, .028), 'orange', .0005)]
    K = zusammen(o, 'hammer'); K.data.transform(Matrix.Rotation(math.radians(90), 4, 'Z')); backen([K], 'hammer', 1024, .004); raus('hammer.glb')
def sprengladung():
    reset(); o = [box((0, 0, 0), (.20, .046, .14), 'lack', .008, seg=3)]
    for s in (-1, 1):
        for i in (-1, 1): o.append(rohr((s * .048 - .040, .026, i * .034), (s * .048 + .040, .026, i * .034), .024, 'orange', n=18, fase=.004))
        o += [box((s * .072, .012, 0), (.018, .062, .148), 'gummi', .004), box((s * .094, -.012, .058), (.026, .02, .022), 'stahl', .004), box((s * .094, -.012, -.058), (.026, .02, .022), 'stahl', .004)]
    o += [box((0, .046, .004), (.082, .026, .066), 'schwarz', .005, seg=3), box((0, .060, .014), (.052, .004, .024), 'glut', .001), box((-.018, .060, -.014), (.012, .005, .010), 'orange', .001), box((.0, .060, -.014), (.012, .005, .010), 'stahl', .001), box((.018, .060, -.014), (.012, .005, .010), 'stahl', .001), rohr((.055, .035, .05), (.055, .035, .135), .003, 'gummi', n=8), rohr((.055, .035, .135), (.055, .035, .141), .005, 'glut', n=8)]
    o += [schlauch([(-.038, .048, .02), (-.062, .062, .04), (-.074, .050, .034), (-.070, .036, .034)], .0028, 'rot', 6, 8), schlauch([(.038, .048, -.01), (.060, .064, -.03), (.074, .050, -.036), (.070, .036, -.034)], .0028, 'gelb', 6, 8)]
    K = zusammen(o, 'sprengladung'); backen([K], 'sprengladung', 512, .003); raus('sprengladung.glb')

# ---------- Hush: Geräte der Schall-Spezialistin ----------
def daempfer():
    reset(); sechs = lambda r: [(r * math.cos(math.radians(60 * i + 30)), r * math.sin(math.radians(60 * i + 30))) for i in range(6)]
    def platte(r, z0, z1, stoff, fase, k=1.0):
        p = sechs(r); v = [(x, y, z0) for x, y in p] + [(x * k, y * k, z1) for x, y in p]; return fertig(netz('h', v, [tuple(range(6)), tuple(range(11, 5, -1))] + [(i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i) for i in range(6)]), stoff, fase, 3)
    o = [platte(.088, .010, .040, 'nacht', .006), platte(.080, .040, .050, 'mint_glut', .001, .99), platte(.087, .050, .066, 'nacht', .005, .95), platte(.092, .020, .030, 'mint', .003)]
    # Akustikschaum: Pyramiden in Reihen
    for i in range(-3, 4):
        for j in range(-3, 4):
            x, y = i * .0205, j * .0205
            if max(abs(y), abs(y) * .5 + abs(x) * .866) < .066: o.append(box((x, y, .0745), (.0198, .0198, .020), 'schaum', .0012, oben=(.18, .18), seg=1))
    o += [rohr((0, 0, .06), (0, 0, .092), .0135, 'brueniert', n=20, fase=.002), rohr((0, 0, .092), (0, 0, .0945), .009, 'mint_glut', n=16)]
    for i in range(3):
        w = i / 3 * 6.283 + .52; c, d = math.cos(w), math.sin(w); g = math.degrees(w)
        o += [box((c * .094, d * .094, .026), (.022, .030, .028), 'stahl', .003, rot=(0, 0, g)), box((c * .112, d * .112, .012), (.034, .020, .010), 'brueniert', .002, rot=(0, 16, g)), rohr((c * .126, d * .126, 0), (c * .126, d * .126, .010), .012, 'gummi', n=14)]
    for i in range(3): w = i / 3 * 6.283 + 1.57; o += schraube((math.cos(w) * .0765, math.sin(w) * .0765, .066), (0, 0, 1), .0042)
    K = zusammen(o, 'daempfer'); backen([K], 'daempfer', 512, .003); raus('daempfer.glb')
def koeder():
    reset(); z = .205
    o = [quer([(-.030, z - .046), (.030, z - .046), (.046, z - .028), (.046, z + .030), (.030, z + .046), (-.030, z + .046), (-.046, z + .030), (-.046, z - .028)], -.038, .038, 'nacht', .005, 3)]
    # zwei Hörner, vorn für Schüsse, hinten für Schritte
    for s in (-1, 1):
        o += [dreh([(.018, s * .036), (.022, s * .050), (.034, s * .066), (.057, s * .080), (.061, s * .080), (.061, s * .085), (.055, s * .085), (.030, s * .068), (.014, s * .050), (.010, s * .036)], 'schwarz', 32, 0, (0, 0, z)), dreh([(.0615, s * .078), (.0645, s * .078), (.0645, s * .087), (.0615, s * .087), (.0615, s * .078)], 'mint', 32, 0, (0, 0, z)), kugel((0, s * .052, z), .012, 'stahl')]
        o += [box((s * .047, 0, z + .004), (.003, .044, .040), 'schwarz', .001)] + [box((s * .049, -.014 + i * .007, z + .004), (.0022, .0036, h), 'mint_glut', .0004, seg=1) for i, h in enumerate((.010, .022, .030, .018, .008))]
    o += [rohr((.028, -.018, z + .044), (.031, -.024, z + .150), .0024, 'brueniert', n=8), kugel((.031, -.024, z + .152), .0055, 'mint_glut', n=12), box((-.006, .004, z + .049), (.040, .040, .008), 'mint', .002)]
    o += [rohr((0, 0, z - .044), (0, 0, z - .076), .017, 'stahl', n=20, fase=.002), rohr((0, 0, z - .064), (0, 0, z - .088), .024, 'brueniert', n=20, fase=.003)]
    for i in range(3):
        w = i / 3 * 6.283 + .52; c, d = math.cos(w), math.sin(w); a, m, e = Vector((c * .018, d * .018, z - .076)), Vector((c * .062, d * .062, .066)), Vector((c * .104, d * .104, .008))
        o += [rohr(a, m, .0075, 'nacht', n=12), rohr(m, e, .0050, 'stahl', n=12), rohr(m + (a - m) * .06, m - (a - m) * .10, .0098, 'mint', n=12), kugel(e, .0095, 'gummi', (1, 1, .8), 12)]
    K = zusammen(o, 'koeder'); backen([K], 'koeder', 512, .003); raus('koeder.glb')
def echolot():
    reset(); Y = .055
    # Parabolschale mit Streben und Empfänger im Brennpunkt
    innen = [(.112 * i / 9, Y + .046 * (i / 9) ** 2) for i in range(1, 10)]; aussen = [(r + .0035, y - .0035) for r, y in innen[::-1]]
    o = [dreh(innen + aussen + innen[:1], 'nacht', 48), dreh([(.1125, Y + .042), (.1185, Y + .042), (.1185, Y + .050), (.1125, Y + .050), (.1125, Y + .042)], 'mint', 48), rohr((0, Y - .008, 0), (0, Y + .004, 0), .020, 'brueniert', n=24, fase=.002)]
    for i in range(1, 4): r = .028 * i + .012; o.append(dreh([(r, Y + .046 * (r / .112) ** 2 + .0002), (r + .0022, Y + .046 * (r / .112) ** 2 + .0002), (r + .0022, Y + .046 * (r / .112) ** 2 + .0020), (r, Y + .046 * (r / .112) ** 2 + .0020), (r, Y + .046 * (r / .112) ** 2 + .0002)], 'stahl', 40))
    for i in range(3): w = i / 3 * 6.283 + 1.57; o.append(rohr((math.cos(w) * .100, Y + .040, math.sin(w) * .100), (math.cos(w) * .010, Y + .098, math.sin(w) * .010), .0024, 'stahl', n=8))
    o += [rohr((0, Y + .080, 0), (0, Y + .112, 0), .0125, 'schaum', n=20, fase=.003), rohr((0, Y + .070, 0), (0, Y + .082, 0), .0135, 'mint', n=20)]
    # Gehäuse, Griff, Bildschirm zum Spieler
    o += [quer([(-.034, -.040), (.034, -.040), (.042, -.030), (.042, .034), (.034, .044), (-.034, .044), (-.042, .034), (-.042, -.030)], -.070, Y - .006, 'nacht', .005, 3, .8), profil([(-.050, -.036), (.004, -.036), (-.006, -.070), (-.022, -.142), (-.066, -.136), (-.058, -.080)], .032, 'gummi', .008, seg=3), box((0, .006, -.050), (.008, .010, .024), 'stahl', .002)]
    o += [box((0, -.071, .003), (.070, .006, .062), 'schwarz', .003)] + [schlauch([(math.sin(w) * r, -.0752, -.020 + math.cos(w) * r) for w in [(-.75 + .25 * k) for k in range(7)]], .0011, 'mint_glut', 6, 4) for r in (.014, .026, .038)] + [rohr((.011, -.0752, .004), (.011, -.0765, .004), .0030, 'mint_glut', n=10), rohr((-.013, -.0752, .011), (-.013, -.0765, .011), .0024, 'mint_glut', n=10)]
    for s in (-1, 1): o += [box((s * .042, -.018, .004), (.004, .060, .026), 'mint', .0015)] + schraube((s * .041, -.052, .018), (s, 0, 0), .004) + schraube((s * .041, -.052, -.018), (s, 0, 0), .004)
    K = zusammen(o, 'echolot'); backen([K], 'echolot', 1024, .003); raus('echolot.glb')
def stimmgabel():
    reset(); g = .025; sk = [(-g, .290), (-g, .10), (-g * .92, .050), (-g * .55, .020), (0, .008), (g * .55, .020), (g * .92, .050), (g, .10), (g, .290)]
    # U aus Vierkantstahl: Umriss versetzt und quer ausgezogen
    P = [Vector((x, z)) for x, z in sk]; d = .0085; li, re = [], []
    for i, p in enumerate(P): t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); n = Vector((-t.y, t.x)); li.append(p + n * d); re.append(p - n * d)
    o = [quer([(p.x, p.y) for p in li + re[::-1]], -.0095, .0095, 'stahl', .0022, 3)]
    for s in (-1, 1): o += [quer([(s * g - .0135, .205), (s * g + .0135, .205), (s * g + .0135, .235), (s * g - .0135, .235)], -.0145, .0145, 'nacht', .003), quer([(s * g - .0142, .2165), (s * g + .0142, .2165), (s * g + .0142, .2235), (s * g - .0142, .2235)], -.0152, .0152, 'mint_glut', .0006)]
    o += [rohr((0, 0, .012), (0, 0, -.030), .0105, 'stahl', n=20), rohr((0, 0, -.024), (0, 0, -.044), .0215, 'mint', n=28, fase=.003), rohr((0, 0, -.044), (0, 0, -.160), .0165, 'gummi', r2=.0185, n=24, fase=.002), rohr((0, 0, -.160), (0, 0, -.178), .0215, 'nacht', n=28, fase=.004), rohr((0, 0, -.178), (0, 0, -.1805), .012, 'mint_glut', n=20)]
    for i in range(8): o.append(rohr((0, 0, -.054 - i * .0125), (0, 0, -.060 - i * .0125), .0192, 'schwarz', n=24, fase=.0015))
    K = zusammen(o, 'stimmgabel'); backen([K], 'stimmgabel', 512, .003); raus('stimmgabel.glb')
# ---------- Glare: Geräte der Licht-Technikerin ----------
def blende():
    """Blendlaterne: acht Lamellen um einen leuchtenden Kern"""
    reset(); o = [rohr((0, 0, -.034), (0, 0, .034), .033, 'violett_glut', n=24)]
    for s in (-1, 1): o += [rohr((0, 0, s * .034), (0, 0, s * .052), .050, 'nacht', r2=.036, n=8, fase=.004, seg=2), rohr((0, 0, s * .030), (0, 0, s * .036), .0535, 'violett', n=8, fase=.002), rohr((0, 0, s * .052), (0, 0, s * .060), .018, 'stahl', n=20, fase=.002)]
    for i in range(8): w = i / 8 * 6.283 + .39; o.append(box((math.cos(w) * .044, math.sin(w) * .044, 0), (.020, .0055, .066), 'nacht', .0015, rot=(0, 0, math.degrees(w) + 28)))
    o += [box((0, .026, .062), (.016, .050, .006), 'stahl', .0015, rot=(-8, 0, 0)), rohr((0, 0, .060), (0, 0, .068), .009, 'violett_glut', n=14), schlauch([(.022, -.012, .058), (.040, -.020, .062), (.046, -.034, .054), (.030, -.040, .052)], .0022, 'brueniert', 6, 8)]
    for i in range(4): w = i / 4 * 6.283 + .785; o += schraube((math.cos(w) * .029, math.sin(w) * .029, .0525), (0, 0, 1), .0038)
    K = zusammen(o, 'blende'); backen([K], 'blende', 512, .003); raus('blende.glb')
def projektor():
    """Handprojektor: drei Linsen vorn, Kühlrippen oben, Schiebebild hinten"""
    reset(); o = [quer([(-.046, -.030), (.046, -.030), (.054, -.020), (.054, .024), (.044, .036), (-.044, .036), (-.054, .024), (-.054, -.020)], -.070, .062, 'nacht', .006, 3), box((0, -.002, -.034), (.070, .100, .010), 'violett', .003)]
    for x, z, r in ((0, .004, .023), (-.034, .010, .0115), (.034, .010, .0115)): o += [rohr((x, .058, z), (x, .086, z), r + .005, 'brueniert', r2=r + .007, n=28, fase=.0015), rohr((x, .078, z), (x, .0835, z), r, 'violett_glut', n=26), dreh([(r + .0045, .084), (r + .0085, .084), (r + .0085, .090), (r + .0045, .090), (r + .0045, .084)], 'violett', 28, 0, (x, 0, z))]
    for i in range(7): o.append(box((0, -.050 + i * .0145, .041), (.066, .0055, .014), 'stahl', .0012))
    o += [box((0, -.0715, .004), (.076, .005, .042), 'schwarz', .002), box((0, -.0745, .004), (.030, .002, .034), 'violett_glut', .0004), profil([(-.040, -.028), (.012, -.028), (.000, -.062), (-.018, -.128), (-.060, -.122), (-.050, -.072)], .032, 'gummi', .008, seg=3), box((0, .012, -.044), (.008, .010, .024), 'stahl', .002, rot=(10, 0, 0))]
    for s in (-1, 1): o += [box((s * .0545, -.004, .002), (.003, .066, .012), 'violett', .001)] + schraube((s * .054, -.052, .014), (s, 0, 0), .0042) + schraube((s * .054, .044, .014), (s, 0, 0), .0042)
    K = zusammen(o, 'projektor'); backen([K], 'projektor', 1024, .003); raus('projektor.glb')
def schranke():
    """Lichtschranke: Rückseite liegt an der Wand (y=0), Strahl nach vorn"""
    reset(); o = [box((0, .008, 0), (.090, .016, .150), 'brueniert', .004), quer([(-.032, -.056), (.032, -.056), (.040, -.046), (.040, .046), (.032, .056), (-.032, .056), (-.040, .046), (-.040, -.046)], .014, .056, 'nacht', .005, 3, .9), box((0, .036, .050), (.050, .040, .008), 'violett', .002), box((0, .036, -.050), (.050, .040, .008), 'violett', .002)]
    o += [rohr((0, .050, 0), (0, .078, 0), .021, 'brueniert', r2=.017, n=26, fase=.002), rohr((0, .070, 0), (0, .0795, 0), .0125, 'violett_glut', n=22), dreh([(.0225, .058), (.0265, .058), (.0265, .066), (.0225, .066), (.0225, .058)], 'violett', 28)]
    for z in (-.032, .032): o.append(box((0, .057, z), (.034, .003, .005), 'violett_glut', .0006))
    for x in (-1, 1):
        for z in (-1, 1): o += [rohr((x * .036, .012, z * .066), (x * .036, .023, z * .066), .0068, 'stahl', n=6, fase=.001)]
    K = zusammen(o, 'schranke'); backen([K], 'schranke', 512, .003); raus('schranke.glb')
def brennglas():
    """Große Linse im Ring mit Griff; das Glas selbst zeichnet das Spiel"""
    reset(); ring = lambda r0, r1, y0, y1, st: dreh([(r0, y0), (r1, y0), (r1, y1), (r0, y1), (r0, y0)], st, 56)
    o = [ring(.088, .108, -.013, .013, 'nacht'), ring(.084, .0885, -.006, .006, 'violett_glut'), ring(.1075, .1125, -.005, .005, 'violett')]
    for i in range(8): w = i / 8 * 6.283 + .39; o.append(box((math.cos(w) * .108, 0, math.sin(w) * .108), (.016, .034, .024), 'brueniert', .003, rot=(0, -math.degrees(w), 0)))
    o += [rohr((0, 0, -.108), (0, 0, -.142), .015, 'stahl', n=20, fase=.002), rohr((0, 0, -.138), (0, 0, -.152), .021, 'violett', n=24, fase=.003), rohr((0, 0, -.152), (0, 0, -.258), .0165, 'gummi', r2=.0185, n=22, fase=.002), rohr((0, 0, -.258), (0, 0, -.274), .021, 'nacht', n=24, fase=.004)]
    for i in range(6): o.append(rohr((0, 0, -.164 - i * .0145), (0, 0, -.171 - i * .0145), .0192, 'schwarz', n=22, fase=.0015))
    K = zusammen(o, 'brennglas'); backen([K], 'brennglas', 512, .003); raus('brennglas.glb')
# ---------- Zündkern (Modus "Kern") ----------
def kern():
    reset(); acht = lambda r: [(r * math.cos(math.radians(45 * i + 22.5)), r * math.sin(math.radians(45 * i + 22.5))) for i in range(8)]
    def platte(r, z0, z1, stoff, fase, k=1.0):
        p = acht(r); v = [(x, y, z0) for x, y in p] + [(x * k, y * k, z1) for x, y in p]; return fertig(netz('h', v, [tuple(range(8)), tuple(range(15, 7, -1))] + [(i, (i + 1) % 8, 8 + (i + 1) % 8, 8 + i) for i in range(8)]), stoff, fase, 3)
    o = [platte(.120, .030, .085, 'lack', .008, .92), platte(.106, .085, .098, 'gelb', .003), platte(.098, .098, .118, 'schwarz', .004, .9), platte(.098, .318, .338, 'schwarz', .004), platte(.108, .338, .350, 'gelb', .003), platte(.110, .350, .392, 'lack', .010, .78)]
    # Glühender Kern hinter vier Streben
    o += [rohr((0, 0, .112), (0, 0, .322), .052, 'visier', n=28), rohr((0, 0, .112), (0, 0, .322), .024, 'schwarz', n=16)] + [rohr((0, 0, .150 + i * .044), (0, 0, .158 + i * .044), .058, 'brueniert', n=28, fase=.0015) for i in range(4)]
    for i in range(4):
        w = math.radians(90 * i + 45); c, d = math.cos(w), math.sin(w); g = 90 * i + 45
        o += [box((c * .080, d * .080, .218), (.022, .034, .226), 'lack', .005, rot=(0, 0, g), seg=3), box((c * .092, d * .092, .218), (.004, .018, .150), 'gelb', .001, rot=(0, 0, g))] + schraube((c * .0915, d * .0915, .312), (c, d, 0), .0052) + schraube((c * .0915, d * .0915, .124), (c, d, 0), .0052)
        # Klauen greifen in den Boden
        w = math.radians(90 * i); c, d = math.cos(w), math.sin(w); q = lambda r, z: (c * r, d * r, z)
        o += [box(q(.118, .058), (.036, .044, .040), 'stahl', .004, rot=(0, 0, 90 * i)), rohr(q(.128, .062), q(.178, .072), .0125, 'brueniert', n=14, fase=.002), kugel(q(.178, .072), .0165, 'stahl', n=14), rohr(q(.178, .072), q(.196, .004), .0125, 'brueniert', r2=.004, n=14), box(q(.150, .082), (.034, .026, .010), 'gelb', .002, rot=(0, -12, 90 * i))]
    # Anzeige, Griff, Kabel
    o += [box((0, -.112, .216), (.076, .020, .070), 'schwarz', .004), box((0, -.1235, .230), (.058, .004, .028), 'visier', .001)] + [box((x, -.1235, .200), (.012, .005, .012), 'gelb' if x else 'glut', .001) for x in (-.02, 0, .02)]
    o += [schlauch([(-.055, 0, .388), (-.058, 0, .436), (-.030, 0, .452), (.030, 0, .452), (.058, 0, .436), (.055, 0, .388)], .0088, 'gummi', 12, 14), rohr((-.030, 0, .4515), (.030, 0, .4515), .0125, 'gelb', n=16, fase=.002), rohr((0, 0, .388), (0, 0, .400), .020, 'stahl', n=20), rohr((0, 0, .400), (0, 0, .405), .012, 'glut', n=16)]
    for s in (-1, 1): o.append(schlauch([(s * .036, -.110, .190), (s * .070, -.118, .165), (s * .078, -.095, .120), (s * .070, -.080, .092)], .0042, 'rot' if s < 0 else 'gummi', 8, 10))
    K = zusammen(o, 'kern'); backen([K], 'kern', 1024, .004); raus('kern.glb')

# ---------- Ausrüstung der besonderen Gegner ----------
# Alles im Koordinatensystem des Grundkörpers (bot). Jeder Teil heißt wie der Knochen, an dem er hängt; "waffe" kommt in den waffe_halter
KNOCHEN = {'becken': (0, 0, .98), 'rumpf': (0, 0, 1.0), 'kopf': (0, 0, 1.6), 'bein_L': (-.12, 0, .95), 'bein_R': (.12, 0, .95), 'knie_L': (-.12, 0, .52), 'knie_R': (.12, 0, .52), 'arm_L': (-.285, 0, 1.45), 'arm_R': (.285, 0, 1.45)}
def ausruesten(name, teile, gr=1024, waffe=None, extra=()):
    O = [zusammen(t, k, KNOCHEN.get(k, (0, 0, 0))) for k, t in teile.items()]
    if waffe: O.append(zusammen(waffe[0], 'waffe'))
    backen(O, name, gr, .0065, 1.05); w = leer(name, (0, 0, 0))
    for o in O: kind(o, w)
    if waffe: leer('muendung', waffe[1], O[-1])
    for n, c in extra: leer(n, c, w)
    raus(name + '.glb')

def ramme():
    """Stürmer: schmal, vorgebeugt, Stoßkamm auf dem Helm, breite Schulterkeile, kurze Doppelflinte"""
    reset(); k = [profil([(-.150, 1.700), (-.165, 1.800), (-.110, 1.900), (-.010, 1.925), (.085, 1.880), (.150, 1.790), (.120, 1.775), (.030, 1.835), (-.060, 1.835), (-.120, 1.760)], .034, 'weiss', .006, seg=3)]
    for i in range(5): k.append(box((0, -.135 + i * .052, [1.80, 1.862, 1.885, 1.872, 1.835][i]), (.044, .010, .050), 'rot_d', .002, rot=([38, 18, 0, -16, -34][i], 0, 0)))
    for s in (-1, 1): k += [profil([(-.02, 1.640), (.10, 1.628), (.165, 1.665), (.150, 1.700), (.02, 1.700)], .022, 'rot', .005, x=s * .092), box((s * .100, .150, 1.672), (.018, .050, .030), 'weiss', .004)]
    k.append(box((0, .172, 1.652), (.120, .030, .046), 'rahmen', .008, oben=(.8, .7)))
    r = []
    for s in (-1, 1):
        r += [quer([(s * .150, 1.500), (s * .330, 1.440), (s * .385, 1.500), (s * .300, 1.640), (s * .170, 1.600)][::s], -.120, .110, 'rot', .016, 3, .86), box((s * .285, .008, 1.585), (.150, .150, .012), 'weiss', .003, rot=(0, s * 38, 0)),
              rohr((s * .085, -.215, 1.14), (s * .085, -.215, 1.47), .052, 'rot_d', n=20, fase=.012), rohr((s * .085, -.215, 1.47), (s * .085, -.215, 1.52), .026, 'stahl', n=14), rohr((s * .085, -.215, 1.20), (s * .085, -.215, 1.225), .055, 'weiss', n=20), rohr((s * .085, -.215, 1.14), (s * .100, -.235, 1.05), .030, 'brueniert', r2=.044, n=18, fase=.002), rohr((s * .100, -.235, 1.052), (s * .1005, -.2355, 1.046), .034, 'glut', n=16)]
    r += [box((0, .172, 1.330), (.115, .024, .190), 'weiss', .006, rot=(-5, 0, 0), oben=(.72, 1)), box((0, .186, 1.350), (.070, .010, .110), 'rot_d', .003, rot=(-5, 0, 0), oben=(.72, 1))]
    b = {'bein_' + n: [box((s * .12 + s * .012, .085, .800), (.100, .030, .180), 'weiss', .008, rot=(4, 0, 0), oben=(1.15, 1))] for s, n in ((-1, 'L'), (1, 'R'))}
    for s, n in ((-1, 'L'), (1, 'R')): b['knie_' + n] = [profil([(.070, .440), (.120, .500), (.150, .585), (.095, .620), (.070, .560)], .070, 'weiss', .008, x=s * .12, seg=3)]
    # Doppelflinte: zwei weite Läufe, Vorderschaft, Trommel
    w = [profil([(-.250, .030), (-.250, -.055), (-.205, -.062), (-.090, -.016), (.080, -.028), (.120, -.010), (.120, .046), (-.060, .050)], .046, 'lack', .005), profil([(-.045, -.018), (-.092, -.016), (-.112, -.118), (-.060, -.124)], .032, 'gummi', .007, seg=3), box((0, .215, -.022), (.066, .190, .050), 'rot', .010, oben=(.86, 1)), rohr((-.040, .060, -.045), (.040, .060, -.045), .046, 'brueniert', n=24, fase=.005), box((0, .02, .058), (.020, .16, .012), 'brueniert', .003)]
    for s in (-1, 1): w += [rohr((s * .021, .06, .024), (s * .021, .400, .024), .0195, 'brueniert', n=20, fase=.002), rohr((s * .021, .360, .024), (s * .021, .420, .024), .0245, 'stahl', n=20, fase=.003), rohr((s * .021, .4195, .024), (s * .021, .4205, .024), .0165, 'gummi', n=18)]
    for i in range(5): w.append(box((0, .150 + i * .032, -.040), (.070, .010, .030), 'rot_d', .002))
    ausruesten('ramme', {'kopf': k, 'rumpf': r, **b}, 1024, (w, (0, .425, .024)))

def schott():
    """Schildträger: Schild wie eine Panzertür, dickes Visier. "schild" hängt frei und wird im Spiel bewegt; Ursprung in seiner Mitte"""
    reset(); W, H = .37, .62; p = [(-W + .09, -H), (W - .09, -H), (W, -H + .11), (W, H - .16), (W - .13, H), (-W + .13, H), (-W, H - .16), (-W, -H + .11)]
    platte = quer(p, -.018, .018, 'rot', .008, 3); weg = [box((0, 0, .415), (.40, .2, .100), 'rot', 0)]
    s = [ab(platte, *weg), box((0, 0, .415), (.41, .014, .110), 'visier_glas', .002)]
    # Rahmen, Rippen, Riegel
    for x in (-1, 1): s += [box((x * .335, .024, -.02), (.040, .022, .86), 'rahmen', .006), box((x * .215, .026, .415), (.020, .022, .150), 'rahmen', .004), rohr((x * .335, .030, -.36), (x * .335, .046, -.36), .020, 'stahl', n=16), rohr((x * .335, .030, .20), (x * .335, .046, .20), .020, 'stahl', n=16)]
    s += [box((0, .026, .345), (.46, .024, .030), 'rahmen', .005), box((0, .026, .487), (.46, .024, .030), 'rahmen', .005), box((0, .024, -.565), (.52, .026, .060), 'rahmen', .008), box((0, .022, .565), (.44, .020, .040), 'rahmen', .006)]
    s += [box((0, .024, z), (.60, .016, .034), 'rot_d', .005) for z in (.17, -.10, -.37)]
    for i in range(6): s.append(box((-.230 + i * .092, .0275, .035), (.040, .006, .085), 'weiss', .001, rot=(0, 32, 0)))
    s += [text('SCHOTT 4', (0, .0275, -.235), .075, 'weiss', 2), rohr((0, .020, -.235), (0, .0205, -.235), .001, 'weiss', n=6)]
    for x, z in [(-.29, .50), (.29, .50), (-.30, -.50), (.30, -.50), (-.25, .17), (.25, .17), (-.25, -.10), (.25, -.10), (-.25, -.37), (.25, -.37)]: s += schraube((x, .030, z), (0, 1, 0), .011, 'stahl', .006)
    s += [schlauch([(-.10, -.02, -.02), (-.10, -.075, -.02), (-.10, -.085, .05), (-.10, -.075, .12), (-.10, -.02, .12)], .013, 'gummi', 10, 10), box((-.05, -.03, .05), (.30, .024, .20), 'stoff', .008)]
    k = [profil([(-.150, 1.625), (-.160, 1.780), (-.120, 1.868), (-.020, 1.885), (.075, 1.862), (.150, 1.800), (.150, 1.770), (-.02, 1.800), (-.06, 1.625)], .235, 'rot_d', .018, seg=3), box((0, .105, 1.690), (.200, .040, .050), 'rahmen', .010)]
    r = [quer([(-.24, 1.47), (.24, 1.47), (.20, 1.60), (.13, 1.64), (-.13, 1.64), (-.20, 1.60)], -.150, -.040, 'rot_d', .018, 3), box((0, .150, 1.170), (.300, .040, .130), 'rahmen', .012), box((0, -.230, 1.30), (.300, .080, .300), 'rot_d', .018), box((0, -.275, 1.33), (.160, .012, .160), 'rahmen', .006)]
    for x in (-1, 1): r.append(box((x * .285, .0, 1.530), (.170, .230, .090), 'rot', .024, rot=(0, x * 20, 0), seg=3))
    b = {'knie_' + n: [box((s * .12, .092, .330), (.130, .036, .330), 'rot_d', .012, rot=(-3, 0, 0), oben=(1.1, 1)), box((s * .12, .112, .330), (.080, .010, .240), 'rahmen', .004, rot=(-3, 0, 0))] for s, n in ((-1, 'L'), (1, 'R'))}
    ausruesten('schott', {'schild': s, 'kopf': k, 'rumpf': r, **b})

def nadel():
    """Scharfschütze: Kapuze und Umhang aus Planenstoff, ein großes Auge statt des Visierschlitzes, hohe Antenne"""
    reset(); k = []
    haube = dreh([(.150, 1.585), (.172, 1.640), (.176, 1.730), (.160, 1.815), (.115, 1.890), (.050, 1.930), (.012, 1.938)], 'plane', 28, 0, (0, -.018, 0), 'Z')
    for v in haube.data.vertices: # Gesicht frei: vorn nach hinten drücken, Stoff nach hinten auslaufen lassen
        if v.co.y > .07 and v.co.z < 1.86: v.co.y = .070 + (v.co.y - .07) * .2; v.co.x *= 1.10
        if v.co.y < -.08 and v.co.z > 1.80: v.co.y -= .035
        v.co.x += .004 * math.sin(v.co.z * 70 + v.co.y * 40); v.co.y += .004 * math.sin(v.co.z * 55 + v.co.x * 60)
    k += [haube, box((0, .122, 1.737), (.212, .026, .056), 'rahmen', .006), rohr((0, .085, 1.737), (0, .165, 1.737), .058, 'rahmen', r2=.050, n=28, fase=.005), rohr((0, .160, 1.737), (0, .176, 1.737), .054, 'brueniert', n=28, fase=.004), rohr((0, .1755, 1.737), (0, .1775, 1.737), .038, 'glut', n=28), rohr((0, .1770, 1.737), (0, .1785, 1.737), .013, 'schwarz', n=20)]
    for w in (90, 210, 330): k.append(box((math.cos(math.radians(w)) * .054, .150, 1.737 + math.sin(math.radians(w)) * .054), (.018, .050, .018), 'stahl', .003, rot=(0, -w, 0)))
    r = []
    for lage, (o, u, z0, z1, st) in enumerate([(.200, .330, 1.585, 1.300, 'plane'), (.170, .270, 1.620, 1.440, 'plane_h')]):
        n = 40; v, f = [], []
        for j in range(7):
            t = j / 6; R = o + (u - o) * t ** .8; z = z0 + (z1 - z0) * t
            for i in range(n + 1):
                w = math.radians(-128 + 256 * i / n) - math.pi / 2; falte = 1 + .055 * t * math.sin(i * 1.55 + lage) + .03 * t * math.sin(i * .7 + 2)
                v.append((math.cos(w) * R * falte * 1.12, math.sin(w) * R * falte * .82, z - .05 * t * (i % 5 == 2) - .022 * t * math.sin(i * 1.1)))
        f = [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(6) for i in range(n)]; c = netz('c', v, f); md = c.modifiers.new('d', 'SOLIDIFY'); md.thickness = .010; r.append(fertig(c, st))
    r += [rohr((-.10, -.18, 1.45), (-.135, -.24, 2.12), .0055, 'gummi', n=8), rohr((-.135, -.24, 2.12), (-.1355, -.241, 2.145), .011, 'glut', n=10), box((-.10, -.175, 1.44), (.05, .05, .09), 'rahmen', .008), box((0, .165, 1.225), (.150, .040, .060), 'stoff', .008)]
    for i in range(4): r.append(rohr((-.055 + i * .036, .190, 1.200), (-.055 + i * .036, .190, 1.262), .0095, 'messing', r2=.006, n=12))
    b = [box((-.265, .10, 1.36), (.115, .13, .012), 'weiss', .003, rot=(-40, -16, 0))]
    ausruesten('nadel', {'kopf': k, 'rumpf': r, 'arm_L': b})

def koloss():
    """Brocken jeder fünften Welle: Panzerplatten, Kragen, glühender Akku am Rücken (Schwachstelle), schweres Maschinengewehr"""
    reset(); r = [quer([(-.150, 1.020), (.150, 1.020), (.255, 1.160), (.290, 1.360), (.240, 1.520), (-.240, 1.520), (-.290, 1.360), (-.255, 1.160)], .085, .215, 'rot', .026, 4, .84), quer([(-.110, 1.200), (.110, 1.200), (.150, 1.330), (.120, 1.450), (-.120, 1.450), (-.150, 1.330)], .205, .240, 'weiss', .008, 3, .9), box((0, .240, 1.325), (.150, .020, .150), 'rot_d', .006, oben=(1.2, 1))]
    for i in range(3): r.append(box((0, .252, 1.285 + i * .040), (.110, .008, .014), 'rahmen', .002))
    r += [quer([(-.260, 1.500), (.260, 1.500), (.225, 1.665), (.160, 1.720), (.150, 1.640), (-.150, 1.640), (-.160, 1.720), (-.225, 1.665)], -.160, .120, 'rot_d', .020, 3)]
    for s in (-1, 1):
        r += [box((s * .400, -.005, 1.600), (.290, .340, .130), 'rot', .040, rot=(0, s * 20, 0), oben=(.72, .74), seg=4), box((s * .420, -.005, 1.545), (.250, .300, .050), 'rahmen', .012, rot=(0, s * 20, 0)), box((s * .425, .0, 1.672), (.130, .180, .014), 'weiss', .004, rot=(0, s * 20, 0))]
        for y in (-.10, .10): r += schraube((s * .335, y, 1.690), (s * .34, 0, .94), .013, 'stahl', .008)
    # Akku: Gehäuse, zwei glühende Zellen, Kühlrippen
    r += [box((0, -.260, 1.300), (.400, .170, .440), 'rahmen', .024, oben=(.86, .8), schub=(0, .015))]
    for s in (-1, 1):
        r += [rohr((s * .095, -.360, 1.140), (s * .095, -.360, 1.440), .064, 'glut', n=24, fase=.004), rohr((s * .095, -.360, 1.440), (s * .095, -.360, 1.490), .072, 'stahl', n=24, fase=.008), rohr((s * .095, -.360, 1.090), (s * .095, -.360, 1.140), .072, 'stahl', n=24, fase=.008), schlauch([(s * .16, -.33, 1.48), (s * .24, -.28, 1.56), (s * .27, -.16, 1.52), (s * .24, -.05, 1.42)], .018, 'gummi', 12, 10)]
        r += [rohr((s * .095, -.360, 1.195 + i * .062), (s * .095, -.360, 1.207 + i * .062), .069, 'brueniert', n=24, fase=.002) for i in range(4)]
    k = [profil([(-.170, 1.620), (-.180, 1.790), (-.110, 1.890), (.040, 1.890), (.150, 1.820), (.165, 1.772), (.120, 1.768), (.110, 1.705), (.165, 1.700), (.150, 1.610), (.02, 1.590)], .250, 'rot', .020, seg=3), box((0, .138, 1.737), (.200, .020, .022), 'glut', .003)]
    for s in (-1, 1): k += [box((s * .130, .02, 1.740), (.030, .170, .130), 'rot_d', .010), box((s * .075, .165, 1.650), (.030, .016, .060), 'rahmen', .004)]
    b = {}
    for s, n in ((-1, 'L'), (1, 'R')):
        b['bein_' + n] = [box((s * .145, .055, .760), (.190, .120, .300), 'rot', .024, rot=(3, 0, 0), oben=(1.08, 1.1), seg=3), box((s * .145, .122, .790), (.090, .012, .150), 'weiss', .004, rot=(3, 0, 0))]
        b['knie_' + n] = [box((s * .13, .055, .320), (.180, .120, .340), 'rot', .024, rot=(-3, 0, 0), oben=(1.12, 1.05), seg=3), box((s * .13, .090, .545), (.140, .080, .130), 'rot_d', .020, oben=(.8, .8)), box((s * .13, .055, .050), (.170, .340, .080), 'rahmen', .018, oben=(.86, .8), schub=(0, -.02))]
        b['arm_' + n] = [box((s * .272, .100, 1.330), (.130, .180, .130), 'rot_d', .024, rot=(-48, 0, s * 6), seg=3)]
    # Schweres MG: Laufbündel, Kasten, Trommel
    w = [box((0, .02, .000), (.110, .340, .130), 'lack', .014, seg=3), box((0, -.03, .078), (.070, .200, .030), 'brueniert', .006), profil([(-.045, -.05), (-.095, -.05), (-.112, -.140), (-.060, -.145)], .036, 'gummi', .008, seg=3), rohr((-.085, .04, -.075), (.085, .04, -.075), .100, 'rot_d', n=32, fase=.010), rohr((-.088, .04, -.075), (.088, .04, -.075), .060, 'weiss', n=28, fase=.004), box((0, .210, -.030), (.080, .070, .070), 'rahmen', .010)]
    for i in range(5): a = math.radians(72 * i + 90); w.append(rohr((math.cos(a) * .034, .18, .010 + math.sin(a) * .034), (math.cos(a) * .034, .640, .010 + math.sin(a) * .034), .0125, 'brueniert', n=14, fase=.002))
    w += [rohr((0, y, .010), (0, y + .024, .010), .056, 'stahl', n=26, fase=.004) for y in (.20, .40, .600)] + [rohr((0, .19, .010), (0, .62, .010), .012, 'stahl', n=12)]
    ausruesten('koloss', {'rumpf': r, 'kopf': k, **b}, 1024, (w, (0, .650, .010)))

for f in (hauer, dorn, senkblei, bot, kartusche, bolzengeraet, hammer, sprengladung, daempfer, koeder, echolot, stimmgabel, blende, projektor, schranke, brennglas, kern, ramme, schott, nadel, koloss):
    if not NUR or f.__name__ in NUR: f()
