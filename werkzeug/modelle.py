import bpy, math, sys, os
from mathutils import Vector, Euler
OUT = sys.argv[sys.argv.index('--')+1]
os.makedirs(OUT, exist_ok=True)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

MATS = {}
def mat(name, rgb, rough=0.5, metal=0.0, emit=None, alpha=1.0):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = 3.0
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
        m.blend_method = 'BLEND' if hasattr(m,'blend_method') else None
    MATS[name] = m
    return m

def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(((x+0.055)/1.055)**2.4 if x>0.04045 else x/12.92 for x in c)

def finish(o, m, bevel=0.0, seg=2, parent=None):
    o.data.materials.append(m)
    if bevel > 0:
        md = o.modifiers.new('bev','BEVEL'); md.width = bevel; md.segments = seg
        md.limit_method = 'ANGLE'
    for p in o.data.polygons: p.use_smooth = False
    if parent: par(o, parent)
    return o

def box(name, c, s, m, bevel=0.004, rot=(0,0,0), parent=None, seg=2):
    bpy.ops.mesh.primitive_cube_add(size=1, location=c, rotation=[math.radians(r) for r in rot])
    o = bpy.context.object; o.name = name; o.scale = s
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(o, m, bevel, seg, parent)

def cyl(name, c, r, depth, m, axis='Y', verts=16, bevel=0.002, parent=None):
    rot = {'Y':(math.radians(90),0,0),'X':(0,math.radians(90),0),'Z':(0,0,0)}[axis]
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=c, rotation=rot)
    o = bpy.context.object; o.name = name
    o2 = finish(o, m, bevel, 1, parent)
    for p in o.data.polygons: p.use_smooth = True
    md = o.modifiers.new('ws','WEIGHTED_NORMAL') if False else None
    return o2

def sphere(name, c, r, m, parent=None, scale=(1,1,1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=r, location=c)
    o = bpy.context.object; o.name = name; o.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    finish(o, m, 0, 1, parent)
    for p in o.data.polygons: p.use_smooth = True
    return o

def capsule(name, a, b, r, m, parent=None):
    a, b = Vector(a), Vector(b)
    d = b - a; L = d.length
    bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=r, depth=L, location=(a+b)/2)
    o = bpy.context.object; o.name = name
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((0,0,1)).rotation_difference(d.normalized())
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    finish(o, m, 0, 1, None)
    for p in o.data.polygons: p.use_smooth = True
    parts = [o]
    for pnt in (a, b):
        s = sphere(name+'_k', pnt, r, m); parts.append(s)
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts: p.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.join()
    if parent: par(o, parent)
    return o

def par(c, p):
    bpy.context.view_layer.update()
    mw = c.matrix_world.copy(); c.parent = p; c.matrix_world = mw

def empty(name, c, parent=None):
    e = bpy.data.objects.new(name, None); e.location = c
    bpy.context.collection.objects.link(e)
    if parent: par(e, parent)
    return e

def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    for o in objs:
        for md in list(o.modifiers):
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier=md.name)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join(); objs[0].name = name
    return objs[0]

def set_origin(o, p):
    cur = bpy.context.scene.cursor.location.copy()
    bpy.context.scene.cursor.location = p
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    bpy.context.scene.cursor.location = cur

def fix_parents():
    bpy.context.view_layer.update()
    for o in bpy.data.objects:
        pass

def export(fn):
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, fn), export_format='GLB',
        export_apply=True, export_yup=True, use_selection=False, export_extras=False)

# Palette Vowfire
GUN = srgb('#2a2d31'); POLY = srgb('#17191b'); STEEL = srgb('#5d6166'); ORANGE = srgb('#ff6a1a')
CRIM = srgb('#b0122b'); CRIM_D = srgb('#5e0a18'); VISOR = srgb('#ffd2a0')

# ---------- Sturmgewehr Hauer ----------
def hauer():
    reset(); MATS.clear()
    mg = mat('Waffe_Metall', GUN, 0.38, 0.75); mp = mat('Waffe_Kunststoff', POLY, 0.7, 0.0)
    ms = mat('Waffe_Stahl', STEEL, 0.3, 0.9); mo = mat('Waffe_Akzent', ORANGE, 0.45, 0.1)
    mgl = mat('Visier_Glas', srgb('#9fd8ff'), 0.05, 0.0, alpha=0.25)
    mdot = mat('Visier_Punkt', srgb('#ff3b1f'), 0.4, 0, emit=srgb('#ff3b1f'))
    body = []
    body.append(box('rec', (0,0.03,0), (0.056,0.32,0.085), mg, 0.006))
    body.append(box('rec_low', (0,0.06,-0.05), (0.05,0.2,0.03), mg, 0.005))
    body.append(box('rail', (0,0.05,0.053), (0.026,0.34,0.016), ms, 0.002))
    for i in range(14):
        body.append(box('rib%d'%i, (0,-0.1+i*0.022,0.063), (0.03,0.008,0.006), ms, 0.0))
    body.append(box('hg', (0,0.305,0.0), (0.066,0.25,0.074), mp, 0.008, seg=3))
    for i in range(5):
        for sx in (-1,1):
            body.append(box('vent%d%d'%(i,sx), (sx*0.0335,0.22+i*0.04,0.01), (0.004,0.026,0.018), mg, 0.0))
    body.append(box('hg_top', (0,0.305,0.045), (0.024,0.25,0.012), ms, 0.002))
    body.append(cyl('barrel', (0,0.5,0.008), 0.011, 0.16, ms))
    body.append(cyl('brake', (0,0.6,0.008), 0.019, 0.06, mg, verts=8))
    body.append(cyl('brake_ring', (0,0.572,0.008), 0.0205, 0.008, mo, verts=8))
    body.append(box('stock_tube', (0,-0.19,0.012), (0.03,0.14,0.03), mg, 0.004))
    body.append(box('stock', (0,-0.29,-0.012), (0.046,0.16,0.085), mp, 0.01, seg=3))
    body.append(box('stock_cut', (0,-0.27,-0.012), (0.05,0.07,0.03), mg, 0.004))
    body.append(box('butt', (0,-0.38,-0.02), (0.052,0.03,0.13), mp, 0.008))
    body.append(box('butt_acc', (0,-0.395,-0.02), (0.054,0.006,0.11), mo, 0.002))
    body.append(box('grip', (0,-0.055,-0.1), (0.034,0.045,0.115), mp, 0.008, rot=(-18,0,0), seg=3))
    body.append(box('tguard', (0,0.0,-0.085), (0.012,0.09,0.008), mg, 0.002))
    body.append(box('trig', (0,-0.005,-0.07), (0.006,0.008,0.025), ms, 0.0, rot=(15,0,0)))
    body.append(box('port', (0.029,0.06,0.012), (0.004,0.07,0.024), POLYm if False else mp, 0.0))
    body.append(box('stripe', (0.0285,-0.02,-0.02), (0.003,0.1,0.006), mo, 0.0))
    body.append(box('stripe2', (-0.0285,-0.02,-0.02), (0.003,0.1,0.006), mo, 0.0))
    body.append(box('magwell', (0,0.115,-0.065), (0.044,0.07,0.04), mg, 0.004))
    # Visier (Rahmen + Glas)
    body.append(box('sight_base', (0,0.02,0.072), (0.036,0.07,0.012), mg, 0.003))
    body.append(box('sight_L', (-0.019,0.02,0.1), (0.005,0.06,0.05), mg, 0.002))
    body.append(box('sight_R', (0.019,0.02,0.1), (0.005,0.06,0.05), mg, 0.002))
    body.append(box('sight_T', (0,0.02,0.127), (0.043,0.06,0.006), mg, 0.002))
    body.append(box('sight_hood', (0,0.045,0.127), (0.043,0.01,0.008), mo, 0.001))
    body.append(box('front_post', (0,0.415,0.06), (0.008,0.012,0.03), mg, 0.001))
    gun = join(body, 'hauer')
    glas = box('visier_glas', (0,0.015,0.1), (0.033,0.002,0.046), mgl, 0.0)
    par(glas, gun)
    mag = join([box('mag', (0,0.12,-0.14), (0.032,0.06,0.13), mp, 0.006, rot=(14,0,0)),
                box('mag_base', (0,0.105,-0.205), (0.038,0.07,0.015), mo, 0.004, rot=(14,0,0)),
                box('mag_rib', (0.0165,0.12,-0.135), (0.003,0.03,0.09), mg, 0.0, rot=(14,0,0))], 'magazin')
    set_origin(mag, (0,0.115,-0.085)); par(mag, gun)
    vs = box('verschluss', (0.036,0.07,0.03), (0.016,0.022,0.012), ms, 0.003)
    par(vs, gun)
    empty('muendung', (0,0.64,0.008), gun)
    empty('auswurf', (0.032,0.06,0.014), gun)
    export('hauer.glb')

# ---------- Bot ----------
def bot():
    reset(); MATS.clear()
    mc = mat('Bot_Rot', CRIM, 0.55, 0.1); md = mat('Bot_Dunkel', CRIM_D, 0.6, 0.2)
    mj = mat('Bot_Gelenk', srgb('#1b1c1f'), 0.5, 0.6); mv = mat('Bot_Visier', VISOR, 0.2, 0, emit=srgb('#ffb066'))
    root = empty('bot', (0,0,0))
    hip = join([box('becken', (0,0,0.98), (0.34,0.22,0.16), mj, 0.03, seg=3),
                box('becken_p', (0,0.0,0.92), (0.3,0.2,0.08), md, 0.02)], 'becken')
    par(hip, root)
    torso = join([box('brust', (0,0,1.32), (0.48,0.3,0.46), mc, 0.05, seg=3),
                  box('bauch', (0,0,1.09), (0.36,0.24,0.18), md, 0.03, seg=2),
                  box('ruecken', (0,-0.2,1.32), (0.36,0.12,0.38), md, 0.03),
                  box('brustplatte', (0,0.155,1.36), (0.3,0.02,0.2), md, 0.01),
                  box('schulterL', (-0.28,0,1.5), (0.14,0.24,0.1), md, 0.03),
                  box('schulterR', (0.28,0,1.5), (0.14,0.24,0.1), md, 0.03),
                  box('hals', (0,0,1.58), (0.12,0.12,0.08), mj, 0.02)], 'rumpf')
    set_origin(torso, (0,0,1.0)); par(torso, root)
    head = join([box('helm', (0,0,1.72), (0.26,0.28,0.26), mc, 0.07, seg=4),
                 box('visier', (0,0.135,1.73), (0.2,0.03,0.07), mv, 0.012, seg=2),
                 box('kinn', (0,0.08,1.62), (0.16,0.1,0.06), md, 0.02),
                 box('antenne', (0.11,-0.08,1.86), (0.015,0.015,0.08), mj, 0.004)], 'kopf')
    set_origin(head, (0,0,1.6)); par(head, torso)
    for s, nm in ((-1,'L'),(1,'R')):
        ober = join([capsule('ob', (s*0.12,0,0.93), (s*0.12,0.0,0.56), 0.09, mc),
                     box('knie', (s*0.12,0.085,0.53), (0.12,0.06,0.12), mj, 0.02)], 'bein_'+nm)
        set_origin(ober, (s*0.12,0,0.95)); par(ober, root)
        unter = join([capsule('ub', (s*0.12,0,0.5), (s*0.12,0,0.12), 0.075, md),
                      box('fuss', (s*0.12,0.06,0.04), (0.13,0.28,0.08), mj, 0.02)], 'knie_'+nm)
        set_origin(unter, (s*0.12,0,0.52)); par(unter, ober)
        # Arme in Halteposition (Gewehr vorn)
        sh = Vector((s*0.3,0,1.45))
        el = Vector((s*0.24,0.22,1.25))
        hd = Vector((s*0.06 if s>0 else -0.02, 0.42 if s<0 else 0.2, 1.24))
        arm = join([capsule('oa', sh, el, 0.07, mc), capsule('ua', el, hd, 0.06, md),
                    sphere('hand', hd, 0.065, mj)], 'arm_'+nm)
        set_origin(arm, sh); par(arm, torso)
    empty('waffe_halter', (0.05,0.2,1.27), torso)
    export('bot.glb')

# ---------- Werkzeuge Rebar ----------
def tools():
    for fn in (kart, bolzen, hammer, ladung):
        reset(); MATS.clear(); fn()

def kart():
    mg = mat('Grau', srgb('#8b8f93'), 0.6); mo = mat('Orange', ORANGE, 0.45); mk = mat('Schwarz', POLY, 0.7)
    o = join([cyl('k', (0,0,0), 0.04, 0.2, mg, verts=20),
              cyl('k2', (0,0.07,0), 0.042, 0.03, mo, verts=20),
              cyl('k3', (0,-0.07,0), 0.042, 0.03, mo, verts=20),
              cyl('d', (0,0.13,0), 0.015, 0.06, mk, verts=12),
              box('ring', (0,-0.11,0), (0.05,0.012,0.05), mk, 0.004)], 'kartusche')
    export('kartusche.glb')

def bolzen():
    mg = mat('Metall', GUN, 0.4, 0.7); mo = mat('Orange', ORANGE, 0.45); mk = mat('Schwarz', POLY, 0.7); ms = mat('Stahl', STEEL, 0.3, 0.9)
    o = join([box('body', (0,0.03,0), (0.07,0.24,0.09), mo, 0.012, seg=3),
              box('griff', (0,-0.05,-0.09), (0.045,0.06,0.13), mk, 0.01, rot=(-15,0,0)),
              cyl('lauf', (0,0.2,0.0), 0.022, 0.14, mg, verts=12),
              cyl('spitze', (0,0.29,0.0), 0.01, 0.06, ms, verts=8),
              cyl('spule', (0.05,0.0,0.0), 0.04, 0.03, ms, axis='X', verts=18),
              box('deckel', (0,0.03,0.055), (0.05,0.18,0.02), mg, 0.005)], 'bolzengeraet')
    empty('spitze_punkt', (0,0.33,0), o)
    export('bolzengeraet.glb')

def hammer():
    mg = mat('Metall', STEEL, 0.35, 0.85); mo = mat('Orange', ORANGE, 0.45); mk = mat('Schwarz', POLY, 0.7)
    o = join([cyl('stiel', (0,0,0.0), 0.018, 0.7, mk, axis='Z', verts=10),
              cyl('griffband', (0,0,-0.25), 0.022, 0.18, mo, axis='Z', verts=10),
              box('kopf', (0,0,0.38), (0.22,0.09,0.09), mg, 0.012, seg=2)], 'hammer')
    export('hammer.glb')

def ladung():
    mg = mat('Metall', GUN, 0.45, 0.6); mo = mat('Orange', ORANGE, 0.45); mk = mat('Schwarz', POLY, 0.7)
    md = mat('Anzeige', srgb('#ff2a1a'), 0.3, 0, emit=srgb('#ff2a1a'))
    o = join([box('block', (0,0,0), (0.2,0.06,0.14), mo, 0.01, seg=2),
              box('band1', (-0.06,0.0,0), (0.02,0.065,0.145), mk, 0.002),
              box('band2', (0.06,0.0,0), (0.02,0.065,0.145), mk, 0.002),
              box('zuender', (0,0.04,0.02), (0.08,0.03,0.06), mg, 0.006),
              box('anzeige', (0,0.056,0.03), (0.05,0.004,0.022), md, 0.0),
              cyl('ant', (0.07,0.04,0.09), 0.004, 0.08, mk, axis='Z', verts=6)], 'sprengladung')
    export('sprengladung.glb')

hauer(); bot(); tools()
print('OK', os.listdir(OUT))
