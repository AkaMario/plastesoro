# Plastesoro - caneca inteligente v2 (fiel a la imagen de referencia).
# Ejecutar: blender -b --factory-startup -P build_caneca_v2.py
# Metros. Frente mirando a -Y. Puerta de servicio en +Y.
import bpy, bmesh, math, os, random
from mathutils import Matrix, Vector

OUT = os.path.dirname(os.path.abspath(__file__))
REF_GLB = r"C:\Users\Usuario\Downloads\plastesoro.glb"
random.seed(11)
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene

# ---------------- colecciones ----------------
def col(name, parent=None):
    c = bpy.data.collections.new(name); (parent or scn.collection).children.link(c); return c
ROOTC = col("Plastesoro_Caneca")
C = {k: col(n, ROOTC) for k, n in [
    ("est", "01_Estructura"), ("solar", "02_Panel_Solar"), ("frente", "03_Frente_Pantalla_Escaneo"),
    ("comp", "04_Compuerta_Boca"), ("int", "05_Interior_Tolva_Sensores"), ("lock", "06_Lockers"),
    ("can", "07_Canecas_Internas"), ("puerta", "08_Puerta_Trasera"), ("anc", "09_Anclajes"),
    ("bot", "10_Botellas"), ("logo", "11_Logo")]}
C["cut"] = col("90_Cortadores_NoExportar")
C["ref"] = col("00_Referencia_Tripo")
C["esc"] = col("99_Escena_Luces_Camara")

# ---------------- materiales ----------------
def mat(name, rgb, rough=0.5, metal=0.0, emit=None, estr=0.0, alpha=1.0, speck=0.0, coat=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if coat:
        b.inputs["Coat Weight"].default_value = coat; b.inputs["Coat Roughness"].default_value = 0.15
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1); b.inputs["Emission Strength"].default_value = estr
    if alpha < 1:
        b.inputs["Alpha"].default_value = alpha
        try: m.surface_render_method = 'BLENDED'
        except Exception: pass
    if speck:  # grano del plástico rotomoldeado (solo relieve: el color base queda limpio para la web)
        n = nt.nodes.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 420; n.inputs["Detail"].default_value = 6
        bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = speck; bp.inputs["Distance"].default_value = 0.0004
        nt.links.new(n.outputs["Fac"], bp.inputs["Height"]); nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])
    m.diffuse_color = (*rgb, alpha)
    return m

M = {
 "azul": mat("Plastico_Azul", (0.015, 0.075, 0.22), 0.42, speck=0.35, coat=0.15),
 "azul_osc": mat("Plastico_Azul_Oscuro", (0.012, 0.05, 0.14), 0.45, speck=0.3),
 "verde": mat("Plastico_Verde", (0.012, 0.19, 0.06), 0.42, speck=0.35, coat=0.15),
 "gris": mat("Plastico_Gris_Caneca", (0.07, 0.075, 0.08), 0.62, speck=0.4),
 "gris_claro": mat("Plastico_Gris_Claro", (0.55, 0.57, 0.6), 0.45),
 "cajon": mat("Plastico_Cajon_Translucido", (0.82, 0.86, 0.9), 0.25, alpha=0.72),
 "cromo": mat("Metal_Cromado", (0.86, 0.87, 0.89), 0.16, 1.0),
 "acero": mat("Metal_Acero", (0.45, 0.47, 0.5), 0.35, 1.0),
 "negro": mat("Plastico_Negro", (0.012, 0.013, 0.016), 0.35),
 "vidrio": mat("Pantalla_Vidrio", (0.004, 0.008, 0.014), 0.06, emit=(0.01, 0.03, 0.06), estr=1.0),
 "blanco": mat("Pantalla_Blanco", (0.95, 0.97, 1.0), 0.3, emit=(0.95, 0.97, 1.0), estr=2.5),
 "ui_verde": mat("Pantalla_Verde", (0.15, 0.95, 0.4), 0.3, emit=(0.15, 0.95, 0.4), estr=4.0),
 "qr": mat("QR_Negro", (0.0, 0.0, 0.0), 0.5),
 "led_azul": mat("LED_Azul_Escaneo", (0.35, 0.75, 1.0), 0.2, emit=(0.35, 0.75, 1.0), estr=18),
 "led_verde": mat("LED_Verde_OK", (0.2, 1.0, 0.45), 0.2, emit=(0.2, 1.0, 0.45), estr=14),
 "led_rojo": mat("LED_Rojo_Rechazo", (0.6, 0.04, 0.03), 0.2, emit=(1.0, 0.06, 0.03), estr=0.0),
 "lente": mat("Vidrio_Lente", (0.005, 0.005, 0.008), 0.03),
 "solar": mat("Celdas_Solares", (0.012, 0.03, 0.1), 0.22, 0.5),
 "pet": mat("Botella_PET", (0.62, 0.82, 0.95), 0.06, alpha=0.55),
 "tapa": mat("Botella_Tapa_Azul", (0.03, 0.18, 0.6), 0.35),
 "hdpe": mat("Envase_HDPE", (0.9, 0.9, 0.86), 0.5),
 "pp": mat("Envase_PP", (0.85, 0.55, 0.12), 0.45),
 "et_pet": mat("Etiqueta_PET", (0.04, 0.25, 0.65), 0.5),
 "et_hdpe": mat("Etiqueta_HDPE", (0.03, 0.4, 0.15), 0.5),
 "et_pp": mat("Etiqueta_PP", (0.85, 0.45, 0.03), 0.5),
 "interior": mat("Interior_Carcasa", (0.03, 0.12, 0.3), 0.6),
 "suelo": mat("Suelo_Estudio", (0.6, 0.61, 0.63), 0.75),
}

# ---------------- utilidades ----------------
def link(name, bm, c, pivot=(0, 0, 0), m=None, smooth=False):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    if smooth:
        for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new(name, me); c.objects.link(o); o.location = pivot
    if m: me.materials.append(m)
    return o

def bm_box(bm, size, center):
    r = bmesh.ops.create_cube(bm, size=1.0)
    for v in r["verts"]:
        v.co = Vector((v.co.x * size[0] + center[0], v.co.y * size[1] + center[1], v.co.z * size[2] + center[2]))
    return r["verts"]

def bevel_bm(bm, r, seg=6, axis=None, verts=None):
    """Redondea aristas. axis='Y' redondea solo las aristas paralelas a Y (esquinas de una placa frontal)."""
    vs = set(verts) if verts else None
    es = []
    for e in bm.edges:
        if vs and not (e.verts[0] in vs and e.verts[1] in vs): continue
        d = (e.verts[0].co - e.verts[1].co).normalized()
        if axis is None or abs(d["XYZ".index(axis)]) > 0.99: es.append(e)
    bmesh.ops.bevel(bm, geom=es, offset=r, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)

def rbox(name, size, center, c, m, r=0.01, seg=4, axis=None, pivot=(0, 0, 0), smooth=True):
    bm = bmesh.new(); bm_box(bm, size, [center[i] - pivot[i] for i in range(3)])
    if r: bevel_bm(bm, r, seg, axis)
    o = link(name, bm, c, pivot, m)
    if smooth and r: smooth_by_angle(o)
    return o

def smooth_by_angle(o, ang=35):
    me = o.data
    bm = bmesh.new(); bm.from_mesh(me)
    for f in bm.faces: f.smooth = True
    lim = math.radians(ang)
    for e in bm.edges:
        if len(e.link_faces) == 2 and e.calc_face_angle(0) > lim: e.smooth = False
    bm.to_mesh(me); bm.free()

def cyl(name, r, h, loc, c, m, axis='Z', seg=32, r2=None, pivot=None):
    rot = {'Z': Matrix(), 'X': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'Y': Matrix.Rotation(math.pi / 2, 4, 'X')}[axis]
    piv = pivot or loc
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h,
                          matrix=Matrix.Translation(Vector(loc) - Vector(piv)) @ rot)
    o = link(name, bm, c, piv, m); smooth_by_angle(o, 40); return o

def modboolean(o, cutter, op='DIFFERENCE', name="Corte", on=True):
    md = o.modifiers.new(name, 'BOOLEAN'); md.operation = op; md.object = cutter; md.solver = 'EXACT'
    md.show_viewport = md.show_render = on
    return md

def cutter(name, size, center, r=0.0, seg=4, axis=None):
    o = rbox(name, size, center, C["cut"], None, r, seg, axis, smooth=False)
    o.display_type = 'WIRE'; o.hide_render = True
    return o

def parent_to(ch, par):
    bpy.context.view_layer.update(); mw = ch.matrix_world.copy(); ch.parent = par; ch.matrix_world = mw

def text(name, body, size, loc, c, m, align='LEFT', rot=(math.pi / 2, 0, 0), ext=0.0006, bold=False):
    cu = bpy.data.curves.new(name, 'FONT'); cu.body = body; cu.size = size; cu.align_x = align; cu.align_y = 'CENTER'; cu.extrude = ext
    if bold: cu.space_character = 1.05
    tmp = bpy.data.objects.new(name + "_tmp", cu); scn.collection.objects.link(tmp)
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(tmp); bpy.data.curves.remove(cu); me.name = name
    o = bpy.data.objects.new(name, me); c.objects.link(o); o.location = loc; o.rotation_euler = rot
    me.materials.append(m); return o

def solidify(o, t, off=-1):
    s = o.modifiers.new("Espesor", 'SOLIDIFY'); s.thickness = t; s.offset = off; s.use_even_offset = True; return s

# ---------------- medidas ----------------
W, D = 0.64, 0.58           # cabeza y parte alta del cuerpo
ZB, ZL, ZT = 0.085, 0.80, 1.55   # base del cuerpo, tope del cuerpo inferior, tope de la cabeza
WB, YFB = 0.58, -0.26       # ancho y frente del cuerpo en la base (cuerpo cónico tipo caneca)
R = 0.06                    # radio de las aristas verticales
T = 0.016                   # espesor de pared
YF, YB = -D / 2, D / 2
ZM = 1.025                  # centro de la boca
ZP = 1.305                  # centro de la pantalla
ZG0 = 0.855                 # unión cuerpo / cabeza (empieza el verde)
INCL = math.atan((-YFB - D / 2 + 0.0) / (ZL - ZB)) if False else math.atan(0.03 / (ZL - ZB))  # inclinación de las caras cónicas
def yfront(z): return YFB - (D / 2 + YFB) * (z - ZB) / (ZL - ZB)
def xside(z): return WB / 2 + (W - WB) / 2 * (z - ZB) / (ZL - ZB)

def tub_bm(g=0.0):
    bm = bmesh.new(); vs = bm_box(bm, (W + 2 * g, D + 2 * g, ZL - ZB), (0, 0, (ZB + ZL) / 2))
    for v in vs:
        if v.co.z < ZB + 0.001:
            v.co.x *= (WB + 2 * g) / (W + 2 * g)
            if v.co.y < 0: v.co.y = YFB - g
    bevel_bm(bm, R + g, 6, 'Z')
    bmesh.ops.bevel(bm, geom=[e for e in bm.edges if e.verts[0].co.z < ZB + 0.001 and e.verts[1].co.z < ZB + 0.001],
                    offset=0.014, segments=2, profile=0.5, affect='EDGES', clamp_overlap=True)
    return bm

def head_bm(g=0.0):
    bm = bmesh.new(); bm_box(bm, (W + 2 * g, D + 2 * g, ZT - ZG0 + g), (0, 0, (ZG0 + ZT + g) / 2))
    bevel_bm(bm, R + g, 6, 'Z')
    top = ZT + g
    bmesh.ops.bevel(bm, geom=[e for e in bm.edges if abs(e.verts[0].co.z - top) < 1e-4 and abs(e.verts[1].co.z - top) < 1e-4],
                    offset=0.075, segments=1, profile=0.5, affect='EDGES', clamp_overlap=True)   # techo biselado (facetado)
    bmesh.ops.bevel(bm, geom=[e for e in bm.edges if abs(e.verts[0].co.z - ZG0) < 1e-4 and abs(e.verts[1].co.z - ZG0) < 1e-4],
                    offset=0.008, segments=1, profile=0.5, affect='EDGES', clamp_overlap=True)
    return bm

def pocket_cutter(name, size, center, rot, r=0.045):
    o = rbox(name, size, center, C["cut"], None, r, 6, 'Y' if size[1] < size[0] else 'X', pivot=center, smooth=False)
    o.rotation_euler = rot; o.display_type = 'WIRE'; o.hide_render = True
    return o

# ================= 01 ESTRUCTURA =================
cut_puerta = cutter("Cortador_Hueco_Puerta", (0.47, 0.12, 1.37), (0, YB, 0.115 + 1.37 / 2), r=0.03, axis='Y')
cut_boca = cutter("Cortador_Boca", (0.38, 0.25, 0.15), (0, YF, ZM), r=0.03, axis='Y')

# cuerpo inferior cónico (como una caneca), hueco
bm = tub_bm(); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z > 0.95], context='FACES')
tub = link("Cuerpo_Inferior", bm, C["est"], m=M["azul"]); smooth_by_angle(tub, 30); tub.data.materials.append(M["interior"])
solidify(tub, T).material_offset = 1
# paneles hundidos: frente y laterales (rotomoldeo)
pf = pocket_cutter("Cortador_Panel_Frontal", (0.46, 0.03, 0.56), (0, yfront(0.44) - 0.008, 0.44), (INCL, 0, 0))
modboolean(tub, pf, name="Panel_Frontal")
for sx, nm in ((-1, "I"), (1, "D")):
    pl = pocket_cutter(f"Cortador_Panel_Lateral_{nm}", (0.03, 0.40, 0.52), (sx * (xside(0.44) + 0.008), 0.03, 0.44), (0, sx * INCL, 0))
    modboolean(tub, pl, name=f"Panel_Lateral_{nm}")
modboolean(tub, cut_puerta, name="Hueco_Puerta")

# labio de unión entre el cuerpo y la cabeza
bm = bmesh.new(); bm_box(bm, (W + 0.03, D + 0.03, 0.06), (0, 0, ZL + 0.027)); bevel_bm(bm, R + 0.015, 6, 'Z')
bmesh.ops.delete(bm, geom=[f for f in bm.faces if abs(f.normal.z) > 0.95], context='FACES')
labio = link("Labio_Union", bm, C["est"], m=M["azul"]); smooth_by_angle(labio, 30)
solidify(labio, 0.022, -1); modboolean(labio, cut_puerta, name="Hueco_Puerta")
b_ = labio.modifiers.new("Bisel", 'BEVEL'); b_.width = 0.005; b_.segments = 2; b_.limit_method = 'ANGLE'

# cabeza con techo biselado, hueca
bm = head_bm(); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -0.95], context='FACES')
cuerpo = link("Cuerpo_Cabeza", bm, C["est"], m=M["azul"]); smooth_by_angle(cuerpo, 30); cuerpo.data.materials.append(M["interior"])
solidify(cuerpo, T).material_offset = 1
modboolean(cuerpo, cut_boca); modboolean(cuerpo, cut_puerta, name="Hueco_Puerta")

# banda verde: superficie de la cabeza cortada por dos planos diagonales (frente completo, banda en los costados)
def plane_through(y1, z1, y2, z2):
    d = Vector((0, y2 - y1, z2 - z1)); n = Vector((0, -d.z, d.y)).normalized()
    return Vector((0, y1, z1)), (n if n.z > 0 else -n)
bm = head_bm(0.004)
co, no = plane_through(YF - 0.01, ZG0 - 0.002, YB + 0.01, 1.00)
bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, clear_inner=True)
co, no = plane_through(YF - 0.01, 1.455, YB + 0.01, 1.10)
bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, clear_outer=True)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().y > YB - 0.02 and f.normal.y > 0.5], context='FACES')
franja = link("Carcasa_Verde", bm, C["est"], m=M["verde"]); smooth_by_angle(franja, 30)
solidify(franja, 0.007, 1); modboolean(franja, cut_boca)

# zócalo con patas
zoc = rbox("Zocalo_Base", (WB + 0.035, D + 0.035 - (D / 2 + YFB), 0.09), (0, (YFB + YB) / 2, 0.045), C["est"], M["azul"], r=0.03, seg=5)
cut_pf = cutter("Cortador_Patas_Frente", (WB - 0.16, D + 0.2, 0.045), (0, 0, 0.0), r=0.015, axis='Y')
cut_pl = cutter("Cortador_Patas_Lado", (WB + 0.2, D - 0.18, 0.045), (0, 0.015, 0.0), r=0.015, axis='X')
modboolean(zoc, cut_pf, name="Patas_Frente"); modboolean(zoc, cut_pl, name="Patas_Lado")

# ================= 02 PANEL SOLAR =================
tilt = math.radians(16)
solar = bpy.data.objects.new("Panel_Solar", None); C["solar"].objects.link(solar)
solar.empty_display_type = 'PLAIN_AXES'; solar.empty_display_size = 0.1
solar.location = (0.0, 0.0, ZT + 0.06); solar.rotation_euler = (tilt, 0, math.radians(-4))
pz = [rbox("Panel_Solar_Marco", (0.46, 0.36, 0.024), (0, 0, 0), C["solar"], M["cromo"], r=0.004, seg=2),
      rbox("Panel_Solar_Celdas", (0.44, 0.34, 0.004), (0, 0, 0.0125), C["solar"], M["solar"], r=0)]
for i in range(1, 6):
    pz.append(rbox(f"Panel_Solar_Linea_V{i}", (0.0025, 0.34, 0.0015), (-0.22 + i * 0.44 / 6, 0, 0.0148), C["solar"], M["cromo"], r=0))
for j in range(1, 4):
    pz.append(rbox(f"Panel_Solar_Linea_H{j}", (0.44, 0.0025, 0.0015), (0, -0.17 + j * 0.34 / 4, 0.0148), C["solar"], M["cromo"], r=0))
for o in pz: o.parent = solar
for i, (x, yl) in enumerate([(-0.17, -0.12), (0.17, -0.12), (-0.17, 0.12), (0.17, 0.12)], 1):
    zu = ZT + 0.06 + yl * math.sin(tilt) - 0.013; yw = yl * math.cos(tilt); h = zu - (ZT - 0.005)
    cyl(f"Soporte_Solar_{i}", 0.008, h, (x, yw, ZT - 0.005 + h / 2), C["solar"], M["acero"], seg=12)

# ================= 03 FRENTE: PANTALLA =================
pod = rbox("Pantalla_Carcasa", (0.42, 0.075, 0.25), (0, YF - 0.012, ZP), C["frente"], M["azul"], r=0.035, seg=8)
smooth_by_angle(pod, 30)
rbox("Pantalla_Bisel", (0.36, 0.006, 0.19), (0, YF - 0.049, ZP), C["frente"], M["negro"], r=0.014, seg=4, axis='Y')
rbox("Pantalla_Vidrio", (0.345, 0.003, 0.175), (0, YF - 0.0525, ZP), C["frente"], M["vidrio"], r=0.01, seg=4, axis='Y')
YS = YF - 0.0545   # plano del contenido de la pantalla
text("Pantalla_Texto_Alojar", "Alojar producto", 0.019, (-0.155, YS, ZP + 0.062), C["frente"], M["blanco"])
text("Pantalla_Texto_App", "Escanea con tu app", 0.0105, (0.075, YS, ZP - 0.068), C["frente"], M["blanco"], align='CENTER')
# divisor vertical
rbox("Pantalla_Divisor", (0.0015, 0.001, 0.15), (0.015, YS, ZP), C["frente"], M["gris_claro"], r=0)
# QR (geometría real) + esquinas verdes de escaneo
qs, n, qx, qz = 0.088, 21, -0.085, ZP - 0.012
rbox("Pantalla_QR_Fondo", (qs + 0.012, 0.001, qs + 0.012), (qx, YS + 0.0003, qz), C["frente"], M["blanco"], r=0)
bm = bmesh.new(); cell = qs / n
for ix in range(n):
    for iy in range(n):
        fx = ix - 14 if ix > 13 else ix; fy = iy - 14 if iy > 13 else iy
        fnd = (ix < 7 and iy < 7) or (ix > 13 and iy < 7) or (ix < 7 and iy > 13)
        on = (fx in (0, 6) or fy in (0, 6) or (2 <= fx <= 4 and 2 <= fy <= 4)) if fnd else random.random() < 0.47
        if on: bm_box(bm, (cell, 0.0008, cell), (qx - qs / 2 + (ix + .5) * cell, YS - 0.0005, qz + qs / 2 - (iy + .5) * cell))
link("Pantalla_QR_Modulos", bm, C["frente"], m=M["qr"])
for k, (sx, sz) in enumerate([(-1, 1), (1, 1), (-1, -1), (1, -1)], 1):
    cx, cz = qx + sx * 0.062, qz + sz * 0.062
    rbox(f"Pantalla_Esquina_{k}a", (0.018, 0.001, 0.0025), (cx - sx * 0.008, YS, cz), C["frente"], M["ui_verde"], r=0)
    rbox(f"Pantalla_Esquina_{k}b", (0.0025, 0.001, 0.018), (cx, YS, cz - sz * 0.008), C["frente"], M["ui_verde"], r=0)
# barra de puntos verdes (nivel / conexión) y celular
for i in range(9):
    rbox(f"Pantalla_Punto_{i+1}", (0.0075, 0.001, 0.005), (0.045 + i * 0.0105, YS, ZP + 0.065), C["frente"], M["ui_verde"], r=0)
rbox("Pantalla_Celular", (0.042, 0.001, 0.072), (0.095, YS, ZP - 0.008), C["frente"], M["blanco"], r=0.007, seg=3, axis='Y')
rbox("Pantalla_Celular_Interior", (0.034, 0.0012, 0.058), (0.095, YS - 0.0004, ZP - 0.008), C["frente"], M["vidrio"], r=0.004, seg=3, axis='Y')
cyl("Pantalla_Celular_Icono", 0.008, 0.0013, (0.095, YS - 0.0006, ZP - 0.008), C["frente"], M["ui_verde"], axis='Y', seg=20)

# ================= 04 BOCA Y COMPUERTA =================
# túnel interior de la boca (para que no se vea el hueco de la carcasa)
bm = bmesh.new(); bm_box(bm, (0.38, 0.11, 0.15), (0, YF + 0.04, ZM)); bevel_bm(bm, 0.03, 5, 'Y')
bmesh.ops.delete(bm, geom=[f for f in bm.faces if abs(f.normal.y) > 0.95], context='FACES')
tunel = link("Boca_Tunel", bm, C["comp"], m=M["azul_osc"]); solidify(tunel, 0.005, 1); smooth_by_angle(tunel)
marco_b = rbox("Boca_Marco", (0.42, 0.02, 0.19), (0, YF - 0.006, ZM), C["comp"], M["verde"], r=0.045, seg=6, axis='Y')
modboolean(marco_b, cutter("Cortador_Marco_Boca", (0.38, 0.1, 0.15), (0, YF, ZM), r=0.03, axis='Y'))
b2 = marco_b.modifiers.new("Bisel", 'BEVEL'); b2.width = 0.005; b2.segments = 3; b2.limit_method = 'ANGLE'
rbox("LED_Escaneo_Barra", (0.30, 0.006, 0.006), (-0.02, YF + 0.005, ZM + 0.068), C["comp"], M["led_azul"], r=0.002, seg=2)
# tambor cromado con cuchara: gira en X para soltar el producto adentro
tambor = cyl("Compuerta_Tambor", 0.064, 0.33, (-0.022, YF + 0.06, ZM - 0.005), C["comp"], M["cromo"], axis='X', seg=64)
cuch = cutter("Cortador_Cuchara", (0.31, 0.08, 0.06), (-0.022, YF + 0.06 - 0.045, ZM - 0.005 + 0.04))
parent_to(cuch, tambor); modboolean(tambor, cuch)
tambor["eje_giro"] = "X local: 0 = cuchara hacia el usuario, -180 = suelta el producto adentro"
rbox("Compuerta_Labio", (0.30, 0.012, 0.006), (-0.022, YF + 0.003, ZM - 0.062), C["comp"], M["cromo"], r=0.002, seg=2)
# cámara Edge AI dentro del marco, a la derecha
rbox("Camara_EdgeAI_Cuerpo", (0.032, 0.03, 0.14), (0.165, YF + 0.01, ZM), C["comp"], M["negro"], r=0.008, seg=3)
cyl("Camara_EdgeAI_Lente", 0.0085, 0.006, (0.165, YF - 0.007, ZM - 0.03), C["comp"], M["lente"], axis='Y')
cyl("Camara_EdgeAI_Aro", 0.012, 0.004, (0.165, YF - 0.0055, ZM - 0.03), C["comp"], M["cromo"], axis='Y')
rbox("LED_Estado_Verde", (0.006, 0.004, 0.012), (0.165, YF - 0.006, ZM + 0.035), C["comp"], M["led_verde"], r=0.002, seg=2)
rbox("LED_Estado_Rojo", (0.006, 0.004, 0.012), (0.165, YF - 0.006, ZM + 0.017), C["comp"], M["led_rojo"], r=0.002, seg=2)
rbox("Sensor_Pureza", (0.018, 0.004, 0.006), (0.165, YF - 0.006, ZM - 0.055), C["comp"], M["lente"], r=0.001, seg=1)

# ================= 05 INTERIOR =================
# tolva: rampa con paredes que lleva el producto del tambor al cajón superior
bm = bmesh.new(); bm_box(bm, (0.50, 0.30, 0.10), (0, 0, 0))
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z > 0.9 or f.normal.y > 0.9], context='FACES')
tolva = link("Tolva", bm, C["int"], m=M["gris_claro"]); solidify(tolva, 0.004, 1)
tolva.location = (0, YF + 0.22, ZM - 0.07); tolva.rotation_euler = (math.radians(-22), 0, 0)
desv = rbox("Desviador_Clasificador", (0.46, 0.006, 0.11), (0, 0.06, 0.885), C["int"], M["gris_claro"], r=0.002, seg=1, pivot=(0, 0.06, 0.94))
desv["eje_giro"] = "X: inclina para mandar el producto al cajón de su tipo"
rbox("Caja_Electronica_ESP32", (0.22, 0.05, 0.12), (0, YF + 0.10, ZP), C["int"], M["negro"], r=0.006)
rbox("Bateria_Solar", (0.2, 0.12, 0.06), (0, 0.12, ZT - 0.07), C["int"], M["gris"], r=0.006)
rbox("Repisa_Canecas", (0.555, 0.50, 0.012), (0, 0.015, 0.43), C["int"], M["gris"], r=0.003, seg=1)
# panel verde de sensores en la pared lateral izquierda (como la referencia)
rbox("Panel_Sensores", (0.008, 0.34, 0.22), (-W / 2 + T + 0.004, 0.05, 1.02), C["int"], M["verde"], r=0.01, seg=3, axis='X')

# ================= 06 LOCKERS =================
LW, LD, LH = 0.54, 0.46, 0.15
LOCK = [("Locker_1_PET", 0.78, "PET", M["et_pet"]), ("Locker_2_HDPE", 0.615, "HDPE", M["et_hdpe"]), ("Locker_3_PP", 0.45, "PP", M["et_pp"])]
for i, (name, zb, tipo, mt) in enumerate(LOCK, 1):
    bm = bmesh.new(); bm_box(bm, (LW, LD, LH), (0, 0, LH / 2)); bevel_bm(bm, 0.012, 3, 'Z')
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z > 0.9], context='FACES')
    cj = link(name, bm, C["lock"], pivot=(0, 0.02, zb), m=M["cajon"]); solidify(cj, 0.005, -1); smooth_by_angle(cj)
    # agarradera: muesca en la pared trasera (la que da a la puerta)
    nm = cutter(f"Cortador_Muesca_{i}", (0.16, 0.05, 0.06), (0, 0.02 + LD / 2, zb + LH), r=0.025, axis='Y')
    parent_to(nm, cj); modboolean(cj, nm)
    lab = rbox(f"{name}_Etiqueta", (0.10, 0.003, 0.035), (0, 0.02 + LD / 2 + 0.002, zb + 0.045), C["lock"], mt, r=0.004, seg=2, axis='Y')
    tx = text(f"{name}_Texto", tipo, 0.022, (0, 0.02 + LD / 2 + 0.0039, zb + 0.045), C["lock"], M["blanco"], align='CENTER', rot=(math.pi / 2, 0, math.pi))
    for o in (lab, tx): parent_to(o, cj)
    cj["tipo_plastico"] = tipo; cj["recorrido_apertura_m"] = 0.40; cj["eje_apertura"] = "+Y en Blender (sale por la puerta trasera)"
    for sx, nmx in ((-1, "I"), (1, "D")):
        rbox(f"Guia_{i}_{nmx}", (0.018, LD + 0.04, 0.01), (sx * (LW / 2 + 0.009), 0.02, zb - 0.005), C["lock"], M["acero"], r=0.002, seg=1)
    rbox(f"Cerrojo_Locker_{i}", (0.022, 0.04, 0.03), (0.262, 0.20, zb + LH - 0.03), C["lock"], M["negro"], r=0.003, seg=2)
    cyl(f"Cerrojo_Locker_{i}_Pasador", 0.005, 0.02, (0.245, 0.20, zb + LH - 0.03), C["lock"], M["acero"], axis='X', seg=12)
    sz = zb + LH + 0.012
    rbox(f"Sensor_Llenado_{i}", (0.055, 0.028, 0.014), (-0.17, 0.10, sz), C["int"], M["azul_osc"], r=0.003, seg=2)
    for dx in (-0.013, 0.013):
        cyl(f"Sensor_Llenado_{i}_Transductor_{'A' if dx < 0 else 'B'}", 0.0075, 0.005, (-0.17 + dx, 0.10, sz - 0.009), C["int"], M["cromo"], seg=16)

# ================= 07 CANECAS INTERNAS =================
for k, sx in (("A", -1), ("B", 1)):
    bm = bmesh.new(); vs = bm_box(bm, (0.245, 0.44, 0.30), (0, 0, 0.15))
    for v in vs:
        if v.co.z < 0.01: v.co.x *= 0.86; v.co.y *= 0.9
    bevel_bm(bm, 0.02, 4, 'Z')
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z > 0.9], context='FACES')
    cn = link(f"Caneca_Interna_{k}", bm, C["can"], pivot=(sx * 0.13, 0.03, 0.103), m=M["gris"]); solidify(cn, 0.007, -1); smooth_by_angle(cn)
    lip = rbox(f"Caneca_Interna_{k}_Borde", (0.258, 0.455, 0.014), (sx * 0.13, 0.03, 0.103 + 0.30), C["can"], M["gris"], r=0.006, seg=2)
    parent_to(lip, cn)

# ================= 08 PUERTA TRASERA =================
PW, PH = 0.465, 1.36
hinge = (-PW / 2, YB, 0.11)
puerta = rbox("Puerta_Trasera", (PW, 0.018, PH), (0, YB - 0.009 + 0.004, 0.11 + PH / 2), C["puerta"], M["azul"], r=0.006, seg=2, pivot=hinge)
puerta["apertura_max_grados"] = 105; puerta["eje_giro"] = "Z positivo en Blender (bisagra izquierda vista desde atrás)"
pp = [rbox("Puerta_Relieve_Sup", (PW - 0.1, 0.01, 0.42), (0, YB + 0.008, 1.12), C["puerta"], M["azul"], r=0.04, seg=6, axis='Y'),
      rbox("Puerta_Relieve_Inf", (PW - 0.1, 0.01, 0.56), (0, YB + 0.008, 0.46), C["puerta"], M["azul"], r=0.04, seg=6, axis='Y'),
      rbox("Cerradura_Electronica", (0.06, 0.03, 0.12), (PW / 2 - 0.06, YB + 0.02, 0.86), C["puerta"], M["negro"], r=0.008, seg=3),
      rbox("Cerradura_Lector_NFC", (0.04, 0.003, 0.04), (PW / 2 - 0.06, YB + 0.0355, 0.88), C["puerta"], M["led_azul"], r=0.005, seg=2, axis='Y'),
      cyl("Cerradura_LED", 0.004, 0.003, (PW / 2 - 0.06, YB + 0.0355, 0.83), C["puerta"], M["led_verde"], axis='Y', seg=12),
      rbox("Puerta_Manija", (0.028, 0.03, 0.15), (PW / 2 - 0.06, YB + 0.025, 0.68), C["puerta"], M["acero"], r=0.01, seg=3),
      text("Puerta_Texto_Servicio", "SOLO DRIVERS AUTORIZADOS", 0.018, (0, YB + 0.014, 1.37), C["puerta"], M["blanco"], align='CENTER', rot=(math.pi / 2, 0, math.pi))]
for o in pp: parent_to(o, puerta)
for i, z in enumerate((0.30, 0.80, 1.30), 1):
    cyl(f"Bisagra_{i}", 0.011, 0.08, (hinge[0] - 0.004, YB + 0.006, z), C["puerta"], M["acero"], seg=20)

# ================= 09 ANCLAJES =================
for i, (sx, sy) in enumerate([(-1, -1), (1, -1), (-1, 1), (1, 1)], 1):
    x, y = sx * (W / 2 + 0.035), sy * (D / 2 - 0.06)
    rbox(f"Anclaje_{i}_Placa", (0.06, 0.06, 0.006), (x + sx * 0.012, y, 0.003), C["anc"], M["acero"], r=0.003, seg=1)
    rbox(f"Anclaje_{i}_Escuadra", (0.005, 0.06, 0.05), (x - sx * 0.012, y, 0.025), C["anc"], M["acero"], r=0.002, seg=1)
    cyl(f"Anclaje_{i}_Perno", 0.008, 0.012, (x + sx * 0.022, y, 0.011), C["anc"], M["cromo"], seg=6)

# ================= 10 BOTELLAS =================
PROF = [(0, 0), (0.028, 0), (0.032, 0.006), (0.032, 0.05), (0.029, 0.058), (0.032, 0.066), (0.032, 0.13),
        (0.026, 0.165), (0.015, 0.195), (0.0125, 0.21), (0.0125, 0.222)]
def botella(name, s=1.0, mb=None, mc=None):
    bm = bmesh.new(); vs = [bm.verts.new((r * s, 0, z * s)) for r, z in PROF]
    es = [bm.edges.new((vs[i], vs[i + 1])) for i in range(len(vs) - 1)]
    bmesh.ops.spin(bm, geom=vs + es, cent=(0, 0, 0), axis=(0, 0, 1), angle=2 * math.pi, steps=24, use_merge=True)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = link(name, bm, C["bot"], m=mb or M["pet"], smooth=True)
    tp = cyl(name + "_Tapa", 0.0145 * s, 0.016 * s, (0, 0, 0.23 * s), C["bot"], mc or M["tapa"], seg=20); parent_to(tp, o)
    return o
for name, zb, tipo, mt in LOCK:
    cj = bpy.data.objects[name]
    mb = M["pet"] if tipo == "PET" else (M["hdpe"] if tipo == "HDPE" else M["pp"])
    for k in range(6):
        s = random.uniform(0.85, 1.0)
        b = botella(f"Botella_{tipo}_{k+1}", s, mb, M["tapa"] if tipo == "PET" else mt)
        b.rotation_euler = (math.radians(90 + random.uniform(-8, 8)), random.uniform(0, 6.28), math.radians(random.uniform(-35, 35) + (180 if k % 2 else 0)))
        b.location = (-0.17 + (k % 3) * 0.17 + random.uniform(-0.02, 0.02), 0.02 + (0.10 if k % 2 == 0 else -0.10), zb + 0.035 + (0.05 if k >= 3 else 0))
        parent_to(b, cj)
# botella de la animación del depósito (no va dentro de un cajón)
demo = botella("Botella_Demo_Animacion")
demo["uso"] = "animacion del deposito (linea de tiempo 1-165)"

# ================= 11 LOGO PLASTESORO =================
# Placa verde oscura con la "P" de flecha (verde claro) y "lastesoro" (crema), como el logo de la empresa.
M["logo_fondo"] = mat("Logo_Fondo_Verde_Oscuro", (0.004, 0.035, 0.016), 0.5, coat=0.3)
M["logo_p"] = mat("Logo_P_Verde_Claro", (0.13, 0.48, 0.05), 0.45)
M["logo_txt"] = mat("Logo_Texto_Crema", (0.86, 0.83, 0.77), 0.45)
LZ = 0.47
LY = yfront(LZ) + 0.007 - 0.002
placa = rbox("Logo_Placa", (0.46, 0.008, 0.15), (0, LY - 0.002, LZ), C["logo"], M["logo_fondo"], r=0.03, seg=6, axis='Y')
# "P" de flecha: trazo grueso que sube por el tallo, da la vuelta por la panza y termina en flecha hacia el tallo
U = 0.105            # alto total de la P (m)
WS = 0.23 * U        # grosor del trazo
cx0, cz0 = 0.0, 0.0  # base del tallo (local)
Rb = 0.27 * U        # radio de la panza (eje del trazo)
zc = U - WS / 2 - Rb # centro de la panza
pts = [(cx0, cz0 + WS / 2 * 0.0), (cx0, zc)]
for k in range(0, 49):
    ang = math.radians(180 - k * 5.4)          # de 180° a -79°: vuelta en sentido horario
    pts.append((cx0 + Rb + Rb * math.cos(ang), zc + Rb * math.sin(ang)))
bm = bmesh.new(); L, Rr = [], []
for i, (x, z) in enumerate(pts):
    if i == 0: dx, dz = pts[1][0] - x, pts[1][1] - z
    elif i == len(pts) - 1: dx, dz = x - pts[i - 1][0], z - pts[i - 1][1]
    else: dx, dz = pts[i + 1][0] - pts[i - 1][0], pts[i + 1][1] - pts[i - 1][1]
    ln = math.hypot(dx, dz); nx, nz = -dz / ln, dx / ln
    L.append(bm.verts.new((x + nx * WS / 2, 0, z + nz * WS / 2))); Rr.append(bm.verts.new((x - nx * WS / 2, 0, z - nz * WS / 2)))
for i in range(len(pts) - 1):
    bm.faces.new([L[i], Rr[i], Rr[i + 1], L[i + 1]])
# punta de flecha al final del trazo
ex_, ez_ = pts[-1]; dx, dz = ex_ - pts[-2][0], ez_ - pts[-2][1]; ln = math.hypot(dx, dz); tx, tz = dx / ln, dz / ln; nx, nz = -tz, tx
hw, hl = WS * 1.05, WS * 1.0
bm.faces.new([bm.verts.new((ex_ + nx * hw, 0, ez_ + nz * hw)), bm.verts.new((ex_ - nx * hw, 0, ez_ - nz * hw)), bm.verts.new((ex_ + tx * hl, 0, ez_ + tz * hl))])
# extremo inferior del tallo redondeado
cap = [bm.verts.new((cx0 + math.cos(math.radians(a)) * WS / 2, 0, cz0 + math.sin(math.radians(a)) * WS / 2)) for a in range(180, 361, 15)]
bm.faces.new(cap)
ext = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
for v in [g for g in ext["geom"] if isinstance(g, bmesh.types.BMVert)]: v.co.y -= 0.004
bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-6)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
XL = -0.185          # posición del logo en la placa
logo_p = link("Logo_P_Flecha", bm, C["logo"], pivot=(XL, LY - 0.006, LZ - U / 2 + 0.004), m=M["logo_p"])
# texto "lastesoro"
fnt = None
for fp in (r"C:\Windows\Fonts\seguibl.ttf", r"C:\Windows\Fonts\segoeuib.ttf", r"C:\Windows\Fonts\arialbd.ttf"):
    if os.path.exists(fp): fnt = bpy.data.fonts.load(fp); break
cu = bpy.data.curves.new("Logo_Texto", 'FONT'); cu.body = "lastesoro"; cu.size = 0.1; cu.extrude = 0.002
cu.align_x = 'LEFT'; cu.align_y = 'BOTTOM_BASELINE'; cu.space_character = 0.96
if fnt: cu.font = fnt
tmp = bpy.data.objects.new("tmp_logo", cu); scn.collection.objects.link(tmp)
me = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get()))
bpy.data.objects.remove(tmp); bpy.data.curves.remove(cu); me.name = "Logo_Texto_Plastesoro"
ltxt = bpy.data.objects.new("Logo_Texto_Plastesoro", me); C["logo"].objects.link(ltxt); me.materials.append(M["logo_txt"])
# escalar el texto para que la "l" mida lo mismo que la P y ubicarlo a su derecha
zs = [v.co.y for v in me.vertices]; xs_ = [v.co.x for v in me.vertices]
hh = max(zs) - min(zs); k = (U * 0.97) / hh
ltxt.scale = (k, k, 1)
ltxt.rotation_euler = (math.pi / 2, 0, 0)
ltxt.location = (XL + Rb * 2 + WS * 0.55 - min(xs_) * k, LY - 0.0045, LZ - U / 2 + 0.004 - min(zs) * k)
# centrar el conjunto en la placa
bpy.context.view_layer.update()
xmax = max((ltxt.matrix_world @ Vector(c)).x for c in ltxt.bound_box)
xmin = XL - WS / 2
shift = -(xmin + xmax) / 2
logo_p.location.x += shift; ltxt.location.x += shift
# ajustar el conjunto al 86 % del ancho de la placa, escalando alrededor del centro de la placa
f = 0.39 / (xmax - xmin)
zmid = LZ
for o in (logo_p, ltxt):
    o.scale = (o.scale[0] * f, o.scale[1] * f if o is ltxt else o.scale[1], o.scale[2] * f if o is logo_p else o.scale[2])
    o.location.x *= f
    o.location.z = zmid + (o.location.z - zmid) * f
ltxt.location.y = LY - 0.0085
logo_p.location.y = LY - 0.0065
logo_piv = bpy.data.objects.new("Logo_Pivote", None); C["logo"].objects.link(logo_piv)
logo_piv.location = (0, LY + 0.002, LZ)
for o in [placa, logo_p, ltxt]: parent_to(o, logo_piv)
logo_piv.rotation_euler = (INCL, 0, 0)
# ================= RAÍZ =================
raiz = bpy.data.objects.new("Plastesoro_Caneca_Raiz", None); ROOTC.objects.link(raiz); raiz.empty_display_size = 0.3
for c in C.values():
    if c in (C["ref"], C["esc"]): continue
    for o in c.objects:
        if o.parent is None: o.parent = raiz
lcs = bpy.context.view_layer.layer_collection.children
lcs["90_Cortadores_NoExportar"].hide_viewport = True

# ================= VISTA EN CORTE (modificadores apagados; se encienden para la vista interna) =================
cut_v = cutter("Cortador_Vista_Corte", (0.6, 0.62, 2.2), (0.255, -0.08, 0.9))
CORTE, OCULTOS = [], []
for c in (C["est"], C["frente"], C["comp"], C["logo"]):
    for o in c.objects:
        if o.type != 'MESH' or o.name.startswith("Pantalla_QR"): continue
        bpy.context.view_layer.update()
        xs = [(o.matrix_world @ Vector(v)).x for v in o.bound_box]
        if min(xs) > -0.045:
            OCULTOS.append(o.name)          # queda entera del lado cortado: se oculta
        elif max(xs) > -0.045:
            md = modboolean(o, cut_v, name="Vista_Corte", on=False); md.use_hole_tolerant = True; CORTE.append(o.name)
scn["objetos_ocultos_en_corte"] = ",".join(OCULTOS)
scn["objetos_con_vista_corte"] = ",".join(CORTE)

# ================= ANIMACIÓN DEL CICLO (línea de tiempo) =================
scn.render.fps = 24; scn.frame_start, scn.frame_end = 1, 200
def key(o, path, frame, val, idx=None):
    if idx is None: setattr(o, path, val); o.keyframe_insert(path, frame=frame)
    else: getattr(o, path)[idx] = val; o.keyframe_insert(path, index=idx, frame=frame)
# 1-20 la botella entra a la cuchara del tambor
key(demo, "location", 1, Vector((0.0, YF - 0.34, ZM + 0.02))); key(demo, "rotation_euler", 1, Vector((math.radians(-90), 0, 0)))
key(demo, "location", 20, Vector((-0.12, YF + 0.04, ZM + 0.01))); key(demo, "rotation_euler", 20, Vector((math.radians(-90), 0, math.radians(90))))
# 20-24 escaneo; 24-44 el tambor gira y suelta la botella
key(tambor, "rotation_euler", 24, 0.0, 0); key(tambor, "rotation_euler", 44, math.radians(-180), 0)
key(demo, "location", 34, Vector((-0.12, YF + 0.10, ZM - 0.06)))
# 44-70 rueda por la tolva y cae al cajón PET
key(desv, "rotation_euler", 40, 0.0, 0); key(desv, "rotation_euler", 48, math.radians(25), 0); key(desv, "rotation_euler", 70, 0.0, 0)
key(demo, "location", 56, Vector((-0.10, 0.02, 0.97)))
key(demo, "location", 70, Vector((-0.08, 0.06, 0.82))); key(demo, "rotation_euler", 70, Vector((math.radians(-90), 0, math.radians(150))))
# 80-150 llega el driver: abre la puerta y saca el cajón PET (la botella sale con él)
key(tambor, "rotation_euler", 60, math.radians(-180), 0); key(tambor, "rotation_euler", 80, math.radians(-360), 0)
pt = puerta; key(pt, "rotation_euler", 100, 0.0, 2); key(pt, "rotation_euler", 130, math.radians(100), 2)
lk = bpy.data.objects["Locker_1_PET"]; y0 = lk.location.y
key(lk, "location", 135, y0, 1); key(lk, "location", 165, y0 + 0.40, 1)
key(demo, "location", 135, Vector((-0.08, 0.06, 0.82))); key(demo, "location", 165, Vector((-0.08, 0.46, 0.82)))
for name_, f in (("1_Botella_entra", 1), ("2_Escaneo", 20), ("3_Tambor_suelta", 24), ("4_Cae_al_cajon", 44), ("5_Driver_abre_puerta", 100), ("6_Saca_cajon", 135)):
    scn.timeline_markers.new(name_, frame=f)
scn.frame_set(1)

# ================= REFERENCIA TRIPO (oculta) =================
if os.path.exists(REF_GLB):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=REF_GLB)
    for o in set(bpy.data.objects) - before:
        for c in o.users_collection: c.objects.unlink(o)
        C["ref"].objects.link(o); o.name = "Referencia_Tripo_Original"; o.location.x += 1.8; o.hide_render = True
    lcs["00_Referencia_Tripo"].exclude = True

# ================= ESCENA (estudio gris claro como la imagen) =================
rbox("Suelo", (12, 12, 0.01), (0, 0, -0.005), C["esc"], M["suelo"], r=0)
w = bpy.data.worlds.new("Mundo"); scn.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.62, 0.63, 0.66, 1); w.node_tree.nodes["Background"].inputs[1].default_value = 0.55
def light(name, loc, rot, e, size):
    ld = bpy.data.lights.new(name, 'AREA'); ld.energy = e; ld.size = size
    lo = bpy.data.objects.new(name, ld); C["esc"].objects.link(lo); lo.location = loc; lo.rotation_euler = [math.radians(a) for a in rot]
light("Luz_Principal", (-2.2, -2.6, 2.6), (55, 0, -40), 380, 2.5)
light("Luz_Relleno", (2.4, -2.0, 1.4), (75, 0, 50), 120, 3.0)
light("Luz_Contra", (0.4, 2.6, 2.8), (-50, 0, 175), 200, 2.0)
light("Luz_Cenital", (0, 0, 3.2), (0, 0, 0), 120, 3.0)
cd = bpy.data.cameras.new("Camara"); cd.lens = 55
cam = bpy.data.objects.new("Camara_Frontal", cd); C["esc"].objects.link(cam)
cam.location = (-1.75, -3.35, 1.45); cam.rotation_euler = (math.radians(84), 0, math.radians(-27.5)); scn.camera = cam
for eng in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
    try: scn.render.engine = eng; break
    except Exception: pass
try:
    scn.eevee.use_raytracing = True; scn.eevee.use_shadows = True
except Exception: pass
scn.view_settings.view_transform = 'AgX'
try: scn.view_settings.look = 'AgX - Medium High Contrast'
except Exception: pass
scn.view_settings.exposure = -0.1
scn.render.resolution_x, scn.render.resolution_y = 1200, 1400

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "plastesoro_caneca.blend"))

# ================= EXPORTACIÓN GLB (normal y en corte) =================
def export(path, corte):
    for n_ in CORTE:
        md = bpy.data.objects[n_].modifiers.get("Vista_Corte"); md.show_viewport = md.show_render = corte
    for o in bpy.data.objects: o.select_set(False)
    for o in ROOTC.all_objects:
        if corte and (o.name in OCULTOS or (o.parent and o.parent.name in OCULTOS)): continue
        o.select_set(True)
    kw = dict(filepath=path, use_selection=True, export_apply=True, export_extras=True, export_yup=True, export_animations=True)
    try: bpy.ops.export_scene.gltf(**kw, export_animation_mode='SCENE')
    except TypeError: bpy.ops.export_scene.gltf(**kw)
export(os.path.join(OUT, "plastesoro_caneca_web.glb"), False)
export(os.path.join(OUT, "plastesoro_caneca_web_corte.glb"), True)
for n_ in CORTE:
    md = bpy.data.objects[n_].modifiers.get("Vista_Corte"); md.show_viewport = md.show_render = False
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "plastesoro_caneca.blend"))
print("RES ok", len(bpy.data.objects), "corte:", len(CORTE))
