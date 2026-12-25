# Standbild fürs Hauptmenü: Rebars Werkzeug auf einer Betonkante im Abendlicht (Cycles, eigene Modelle und Texturen)
# /opt/bpyenv/bin/python werkzeug/menuebild.py -- assets [Strahlen] [Größe in %] [Zieldatei] [rebar|hush|glare]
import bpy, sys, os, math
from mathutils import Vector, Matrix
A = sys.argv[sys.argv.index('--') + 1:]; W = os.path.abspath(A[0]); N = int(A[1]) if len(A) > 1 else 72; HELD = A[4] if len(A) > 4 else 'rebar'
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.world = bpy.data.worlds.new('w'); S.world.use_nodes = True; S.world.node_tree.nodes['Background'].inputs[0].default_value = (.20, .27, .40, 1); S.world.node_tree.nodes['Background'].inputs[1].default_value = .22
def bild(n, farbe): i = bpy.data.images.load(f'{W}/{n}.webp'); i.colorspace_settings.name = 'sRGB' if farbe else 'Non-Color'; return i
def stoff(n, mass, ton=1.0):
    m = bpy.data.materials.new(n); m.use_nodes = True; t = m.node_tree; p = t.nodes['Principled BSDF']; L = t.links.new; co = t.nodes.new('ShaderNodeTexCoord'); mp = t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / mass,) * 3; L(co.outputs['Object'], mp.inputs[0])
    def tex(i): x = t.nodes.new('ShaderNodeTexImage'); x.image = i; x.projection = 'BOX'; x.projection_blend = .15; L(mp.outputs[0], x.inputs[0]); return x
    f = tex(bild(n, True)); hs = t.nodes.new('ShaderNodeHueSaturation'); hs.inputs['Value'].default_value = ton; L(f.outputs[0], hs.inputs['Color']); L(hs.outputs[0], p.inputs['Base Color'])
    s = t.nodes.new('ShaderNodeSeparateColor'); L(tex(bild(n + '_n', False)).outputs[0], s.inputs[0]); L(s.outputs[2], p.inputs['Roughness'])
    bw = t.nodes.new('ShaderNodeRGBToBW'); L(f.outputs[0], bw.inputs[0]); b = t.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value = .35; b.inputs['Distance'].default_value = .01; L(bw.outputs[0], b.inputs['Height']); L(b.outputs[0], p.inputs['Normal']); return m
def kasten(c, g, m, fase=.02):
    bpy.ops.mesh.primitive_cube_add(size=1, location=c); o = bpy.context.object; o.scale = g; bpy.ops.object.transform_apply(location=False, rotation=False); o.data.materials.append(m)
    if fase: md = o.modifiers.new('f', 'BEVEL'); md.width = fase; md.segments = 3
    return o
beton = stoff('beton', 1.7); estrich = stoff('estrich', 1.5, .9)
kasten((0, .15, -.25), (5, 1.5, .5), estrich, .015); kasten((0, 2.6, 1), (9, .3, 5), beton); kasten((-1.75, .95, .7), (.5, .5, 3.4), beton)
def modell(n, ort, rot, gr=1.0):
    vor = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{W}/{n}.glb'); neu = [o for o in bpy.data.objects if o not in vor]; e = bpy.data.objects.new(n, None); S.collection.objects.link(e)
    for o in neu:
        if o.parent is None: o.parent = e
        if o.type == 'MESH' and 'Visier' in o.active_material.name: o.hide_render = True
    for m in {s.material for o in neu if o.type == 'MESH' for s in o.material_slots}:  # Leuchten sitzt im roten Kanal
        t = m.node_tree if m.use_nodes else None; p = next((x for x in t.nodes if x.type == 'BSDF_PRINCIPLED'), None) if t else None
        if not p or not p.inputs['Roughness'].links: continue
        sep = p.inputs['Roughness'].links[0].from_node; mu = t.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = 5; t.links.new(sep.outputs[0], mu.inputs[0]); t.links.new(mu.outputs[0], p.inputs['Emission Strength']); t.links.new(p.inputs['Base Color'].links[0].from_socket, p.inputs['Emission Color'])
    e.location = ort; e.rotation_euler = [math.radians(x) for x in rot]; e.scale = (gr,) * 3; bpy.context.view_layer.update()
    # auf die Fläche stellen
    dg = bpy.context.evaluated_depsgraph_get(); z = min((o.matrix_world @ v.co).z for o in neu if o.type == 'MESH' for v in o.data.vertices); e.location.z += ort[2] - z; return e
if HELD != 'rebar':
    if HELD == 'hush': modell('hauer', (.44, -.10, 0), (0, 88, 66), 1.0); modell('koeder', (.08, .36, 0), (0, 0, 28), 1.25); modell('daempfer', (.40, .42, 0), (0, 0, 20), 1.15); modell('daempfer', (.66, .60, 0), (0, 0, 70), 1.15); modell('echolot', (.86, .34, 0), (62, 0, 150), .95); modell('stimmgabel', (-.17, .02, 0), (90, 0, 62), 1.0)
    else: modell('hauer', (.44, -.10, 0), (0, 88, 66), 1.0); modell('schranke', (.10, .34, 0), (0, 0, 205), 1.2); modell('schranke', (-.15, .10, 0), (90, 0, 30), 1.1); modell('blende', (.36, .44, 0), (0, 0, 20), 1.25); modell('blende', (.54, .66, 0), (90, 0, 50), 1.25); modell('projektor', (.80, .56, 0), (0, 0, 215), 1.05); modell('brennglas', (.74, .22, 0), (76, 0, 60), 1.05)
    for m in bpy.data.materials:  # orange Lackteile der Waffe in der Farbe des Helden
        if not m.name.startswith('hauer'): continue
        t = m.node_tree; p = next(x for x in t.nodes if x.type == 'BSDF_PRINCIPLED'); q = p.inputs['Base Color'].links[0].from_socket; se = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(q, se.inputs[0]); d = t.nodes.new('ShaderNodeMath'); d.operation = 'SUBTRACT'; t.links.new(se.outputs[0], d.inputs[0]); t.links.new(se.outputs[1], d.inputs[1]); g = t.nodes.new('ShaderNodeMath'); g.operation = 'GREATER_THAN'; g.inputs[1].default_value = .25; t.links.new(d.outputs[0], g.inputs[0]); mi = t.nodes.new('ShaderNodeMix'); mi.data_type = 'RGBA'; mi.inputs[7].default_value = (.028, .42, .34, 1) if HELD == 'hush' else (.17, .09, .62, 1); t.links.new(g.outputs[0], mi.inputs[0]); t.links.new(q, mi.inputs[6]); t.links.new(mi.outputs[2], p.inputs['Base Color'])
else: modell('hauer', (.44, -.10, 0), (0, 88, 66), 1.0); modell('sprengladung', (.84, .40, 0), (90, 0, -24), 1.1); modell('kartusche', (.02, .30, 0), (90, 0, 20), 1.15); modell('kartusche', (.20, .47, 0), (90, 0, 70), 1.15); modell('hammer', (.50, .66, 0), (90, 0, 80), 1.0)
# Sonne durch ein Fenster: Blende mit Sprossen
sd = bpy.data.lights.new('s', 'SUN'); sd.energy = 11; sd.color = (1, .58, .27); sd.angle = .012; so = bpy.data.objects.new('s', sd); S.collection.objects.link(so); ri = Vector((-.80, .52, -.42)).normalized(); so.rotation_euler = ri.to_track_quat('-Z', 'Y').to_euler()
schw = bpy.data.materials.new('b'); mitte = Vector((.35, .25, .1)) - ri * 4; q = ri.to_track_quat('-Z', 'Y').to_matrix().to_4x4()
def blende(x, y, b, h): o = kasten((0, 0, 0), (b, h, .02), schw, 0); o.matrix_world = Matrix.Translation(mitte) @ q @ Matrix.Translation((x, y, 0)); o.visible_camera = False
blende(-2.62, 0, 4, 9); blende(2.62, 0, 4, 9); blende(0, 2.42, 9, 4); blende(0, -2.36, 9, 4); blende(-.12, 0, .05, 3); blende(0, .16, 4, .035)
fl = bpy.data.lights.new('f', 'AREA'); fl.energy = 20; fl.size = 2.5; fl.color = (.55, .70, 1); fo = bpy.data.objects.new('f', fl); S.collection.objects.link(fo); fo.location = (-2.4, -1.8, 2.2); fo.rotation_euler = (Vector((.4, .2, .1)) - fo.location).to_track_quat('-Z', 'Y').to_euler()
k = bpy.data.cameras.new('k'); k.lens = 58; ko = bpy.data.objects.new('k', k); S.collection.objects.link(ko); ko.location = (-.05, -2.30, 1.18); ko.rotation_euler = (Vector((.06, .16, .10)) - ko.location).to_track_quat('-Z', 'Y').to_euler(); k.dof.use_dof = True; k.dof.focus_distance = 2.45; k.dof.aperture_fstop = 5.6; S.camera = ko
R = S.render; R.engine = 'CYCLES'; S.cycles.samples = N; S.cycles.use_denoising = True; S.cycles.max_bounces = 6; R.resolution_x, R.resolution_y = 1920, 1080; R.resolution_percentage = int(A[2]) if len(A) > 2 else 100
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = .35
R.image_settings.file_format = 'WEBP'; R.image_settings.quality = 86; R.image_settings.color_mode = 'RGB'; R.filepath = (A[3] if len(A) > 3 else f'{W}/menue.webp'); bpy.ops.render.render(write_still=True); print(os.path.getsize(R.filepath) // 1024, 'KB')
