# Plastesoro - caneca inteligente (1,60 m), construida por piezas.
# Ejecutar: blender -b --factory-startup -P build_caneca.py
# Unidades: metros. Frente de la caneca mirando a -Y. Puerta de servicio en +Y.
import bpy, bmesh, math, os, random
from mathutils import Matrix, Vector

OUT = os.path.dirname(os.path.abspath(__file__))
REF_GLB = r"C:\Users\Usuario\Downloads\plastesoro.glb"
random.seed(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene
scn.unit_settings.system = 'METRIC'

# ---------------- colecciones ----------------
def col(name, parent=None):
    c = bpy.data.collections.new(name)
    (parent or scn.collection).children.link(c)
    return c

ROOTC = col("Plastesoro_Caneca")
C = {k: col(n, ROOTC) for k, n in [
    ("est", "01_Estructura"), ("solar", "02_Panel_Solar"), ("frente", "03_Frente_Escaneo"),
    ("comp", "04_Compuerta_Boca"), ("int", "05_Interior_Tolva_Sensores"), ("lock", "06_Lockers"),
    ("can", "07_Canecas_Internas"), ("puerta", "08_Puerta_Trasera"), ("anc", "09_Anclajes"),
    ("bot", "10_Botellas_Demo"), ("logo", "11_Logo")]}
C["cut"] = col("90_Cortadores_NoExportar")
C["ref"] = col("00_Referencia_Tripo")
C["esc"] = col("99_Escena_Luces_Camara")

# ---------------- materiales ----------------
def mat(name, rgb, rough=0.5, metal=0.0, emit=None, estr=0.0, alpha=1.0, trans=0.0, speck=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = estr
    if trans:
        b.inputs["Transmission Weight"].default_value = trans
    if alpha < 1:
        b.inputs["Alpha"].default_value = alpha
        try: m.surface_render_method = 'BLENDED'
        except Exception: pass
    if speck:  # textura de plástico reciclado: solo relieve, el color base queda limpio para glTF
        n = nt.nodes.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 180
        bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = 0.08
        nt.links.new(n.outputs["Fac"], bp.inputs["Height"]); nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])
    m.diffuse_color = (*rgb, alpha)
    return m

M = {
 "azul": mat("Plastico_Azul", (0.025, 0.10, 0.30), 0.55, speck=True),
 "azul_osc": mat("Plastico_Azul_Oscuro", (0.012, 0.04, 0.12), 0.5, speck=True),
 "verde": mat("Plastico_Verde", (0.015, 0.26, 0.09), 0.5, speck=True),
 "gris": mat("Plastico_Gris", (0.06, 0.065, 0.07), 0.7, speck=True),
 "blanco": mat("Plastico_Blanco_Cajon", (0.85, 0.87, 0.88), 0.3, alpha=0.5),
 "alu": mat("Metal_Aluminio", (0.78, 0.8, 0.82), 0.28, 1.0),
 "acero": mat("Metal_Acero", (0.45, 0.47, 0.5), 0.35, 1.0),
 "negro": mat("Plastico_Negro", (0.015, 0.016, 0.02), 0.4),
 "pantalla": mat("Pantalla_Fondo", (0.01, 0.03, 0.06), 0.15, emit=(0.02, 0.07, 0.14), estr=1.5),
 "pant_blanco": mat("Pantalla_Blanco", (0.95, 0.97, 1), 0.3, emit=(0.95, 0.97, 1), estr=2.0),
 "qr_negro": mat("QR_Negro", (0.0, 0.0, 0.0), 0.5),
 "led_azul": mat("LED_Azul_Escaneo", (0.3, 0.7, 1), 0.2, emit=(0.3, 0.75, 1), estr=12),
 "led_verde": mat("LED_Verde_OK", (0.2, 1, 0.4), 0.2, emit=(0.2, 1, 0.45), estr=10),
 "led_rojo": mat("LED_Rojo_Rechazo", (1, 0.1, 0.05), 0.2, emit=(1, 0.08, 0.04), estr=0.0),
 "lente": mat("Vidrio_Lente", (0.01, 0.01, 0.015), 0.05, 0.0),
 "solar": mat("Celdas_Solares", (0.01, 0.025, 0.09), 0.35, 0.4),
 "pet": mat("Botella_PET", (0.55, 0.78, 0.92), 0.1, alpha=0.75),
 "tapa": mat("Botella_Tapa", (0.05, 0.25, 0.65), 0.4),
 "et_pet": mat("Etiqueta_PET", (0.06, 0.32, 0.7), 0.5),
 "et_hdpe": mat("Etiqueta_HDPE", (0.05, 0.45, 0.2), 0.5),
 "et_pp": mat("Etiqueta_PP", (0.85, 0.5, 0.05), 0.5),
 "suelo": mat("Suelo_Estudio", (0.35, 0.36, 0.38), 0.8),
}
# fondo del pantallazo: brillo suave
M["pantalla"].diffuse_color = (0.02, 0.06, 0.12, 1)

# ---------------- utilidades de geometría ----------------
def obj_from_bm(name, bm, c, pivot=(0, 0, 0), m=None, smooth=False):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    if smooth:
        for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new(name, me)
    c.objects.link(o)
    o.location = pivot
    if m: me.materials.append(m)
    return o

def bm_box(bm, size, center):
    r = bmesh.ops.create_cube(bm, size=1.0)
    for v in r["verts"]:
        v.co = Vector((v.co.x * size[0] + center[0], v.co.y * size[1] + center[1], v.co.z * size[2] + center[2]))
    return r["verts"]

def box(name, size, center, c, m, pivot=(0, 0, 0), bevel=0.0, seg=2):
    bm = bmesh.new()
    rel = [center[i] - pivot[i] for i in range(3)]
    bm_box(bm, size, rel)
    o = obj_from_bm(name, bm, c, pivot, m)
    if bevel: add_bevel(o, bevel, seg)
    return o

def add_bevel(o, w, seg=2):
    b = o.modifiers.new("Bisel", 'BEVEL'); b.width = w; b.segments = seg
    b.limit_method = 'ANGLE'; b.harden_normals = False
    return b

def bm_cyl(bm, r, h, seg=32, r2=None, mtx=Matrix()):
    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg,
                                radius1=r, radius2=r if r2 is None else r2, depth=h, matrix=mtx)
    return res["verts"]

def cyl(name, r, h, loc, c, m, axis='Z', seg=32, r2=None, pivot=None, smooth=True):
    rot = {'Z': Matrix(), 'X': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'Y': Matrix.Rotation(math.pi / 2, 4, 'X')}[axis]
    piv = pivot or loc
    off = Matrix.Translation(Vector(loc) - Vector(piv))
    bm = bmesh.new(); bm_cyl(bm, r, h, seg, r2, off @ rot)
    o = obj_from_bm(name, bm, c, piv, m)
    if smooth: smooth_sides(o)
    return o

def smooth_sides(o):
    me = o.data
    for p in me.polygons:
        p.use_smooth = len(p.vertices) == 4

def boolean(o, cutter, name="Corte"):
    md = o.modifiers.new(name, 'BOOLEAN'); md.operation = 'DIFFERENCE'; md.object = cutter; md.solver = 'EXACT'
    # el bisel va después del corte
    for mm in list(o.modifiers):
        if mm.type == 'BEVEL':
            idx = list(o.modifiers).index(mm)
            o.modifiers.move(idx, len(o.modifiers) - 1)
    return md

def cutter(name, size, center, rot=None):
    o = box(name, size, center, C["cut"], None)
    if rot: o.rotation_euler = rot
    o.display_type = 'WIRE'; o.hide_render = True
    return o

def text_mesh(name, body, size, loc, rot, c, m, align='CENTER', extrude=0.0008):
    cu = bpy.data.curves.new(name + "_curva", 'FONT'); cu.body = body; cu.size = size
    cu.align_x = align; cu.align_y = 'CENTER'; cu.extrude = extrude
    tmp = bpy.data.objects.new(name + "_tmp", cu); scn.collection.objects.link(tmp)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    bpy.data.objects.remove(tmp); bpy.data.curves.remove(cu)
    me.name = name
    o = bpy.data.objects.new(name, me); c.objects.link(o)
    o.location = loc; o.rotation_euler = rot
    me.materials.append(m)
    return o

def parent_to(ch, par):
    bpy.context.view_layer.update()
    mw = ch.matrix_world.copy()
    ch.parent = par
    ch.matrix_world = mw

FRONT = (math.pi / 2, 0, 0)          # texto mirando a -Y
BACK = (math.pi / 2, 0, math.pi)     # texto mirando a +Y

# ---------------- dimensiones principales ----------------
W, D = 0.70, 0.60           # ancho (X) y fondo (Y)
Z0, ZT = 0.05, 1.42         # base del cuerpo y tope del cuerpo
T = 0.02                    # espesor de pared
YF, YB = -D / 2, D / 2

# ================= 01 ESTRUCTURA =================
bm = bmesh.new(); bm_box(bm, (W, D, ZT - Z0), (0, 0, (Z0 + ZT) / 2))
bm.faces.ensure_lookup_table()
back = [f for f in bm.faces if f.normal.y > 0.9]
bmesh.ops.delete(bm, geom=back, context='FACES')   # sin pared trasera: ahí va la puerta
cuerpo = obj_from_bm("Cuerpo_Carcasa", bm, C["est"], m=M["azul"])
so = cuerpo.modifiers.new("Espesor", 'SOLIDIFY'); so.thickness = T; so.offset = -1; so.use_even_offset = True
cut_boca = cutter("Cortador_Boca", (0.40, 0.2, 0.14), (0, YF, 1.17))
boolean(cuerpo, cut_boca)
add_bevel(cuerpo, 0.012, 3)

# zócalo inferior un poco más ancho
box("Zocalo_Base", (W + 0.03, D + 0.03, 0.06), (0, 0, Z0 + 0.03), C["est"], M["azul_osc"], bevel=0.01, seg=3)

# panel frontal en bajorrelieve (donde va el logo)
box("Panel_Frontal_Inferior", (W - 0.14, 0.012, 0.62), (0, YF - 0.004, 0.52), C["est"], M["azul"], bevel=0.02, seg=4)
# nervaduras laterales (rigidez del rotomoldeo)
for sx in (-1, 1):
    for z in (0.32, 0.62):
        box(f"Nervadura_Lateral_{'I' if sx<0 else 'D'}_{int(z*100)}", (0.012, D - 0.12, 0.05), (sx * (W / 2 + 0.004), 0, z), C["est"], M["azul"], bevel=0.005)

# franja verde superior: envuelve frente y laterales, baja en diagonal hacia atrás
bm = bmesh.new()
o_ = 0.008
xs, yf, yb = W / 2 + o_, YF - o_, YB - 0.004
zbF, ztF, zbB, ztB = 0.97, 1.30, 0.90, 1.12
vF = [bm.verts.new(p) for p in [(-xs, yf, zbF), (xs, yf, zbF), (xs, yf, ztF), (-xs, yf, ztF)]]
vB = [bm.verts.new(p) for p in [(-xs, yb, zbB), (xs, yb, zbB), (xs, yb, ztB), (-xs, yb, ztB)]]
bm.faces.new([vF[0], vF[1], vF[2], vF[3]])            # frente
bm.faces.new([vF[1], vB[1], vB[2], vF[2]])            # lateral derecho
bm.faces.new([vB[0], vF[0], vF[3], vB[3]])            # lateral izquierdo
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
franja = obj_from_bm("Franja_Verde", bm, C["est"], m=M["verde"])
so = franja.modifiers.new("Espesor", 'SOLIDIFY'); so.thickness = 0.012; so.offset = 1
boolean(franja, cut_boca)
add_bevel(franja, 0.004, 2)

# techo tipo garita (troncopiramidal) con alero
bm = bmesh.new(); vs = bm_box(bm, (W + 0.04, D + 0.04, 0.15), (0, 0, ZT + 0.075))
for v in vs:
    if v.co.z > ZT + 0.07:
        v.co.x *= 0.80; v.co.y *= 0.80
techo = obj_from_bm("Techo_Garita", bm, C["est"], m=M["azul"]); add_bevel(techo, 0.012, 3)
box("Alero_Techo", (W + 0.05, D + 0.05, 0.02), (0, 0, ZT + 0.005), C["est"], M["verde"], bevel=0.006)

# ================= 02 PANEL SOLAR =================
ZS = ZT + 0.25            # centro del panel
tilt = math.radians(14)   # más alto atrás, como la referencia
solar_root = bpy.data.objects.new("Panel_Solar", None); C["solar"].objects.link(solar_root)
solar_root.empty_display_type = 'PLAIN_AXES'; solar_root.empty_display_size = 0.1
solar_root.location = (0, 0.02, ZS); solar_root.rotation_euler = (tilt, 0, 0)
piezas = [box("Panel_Solar_Marco", (0.56, 0.46, 0.028), (0, 0, 0), C["solar"], M["alu"], bevel=0.004),
          box("Panel_Solar_Celdas", (0.53, 0.43, 0.006), (0, 0, 0.0145), C["solar"], M["solar"])]
for i in range(1, 6):
    piezas.append(box(f"Panel_Solar_Linea_V{i}", (0.003, 0.43, 0.002), (-0.265 + i * 0.53 / 6, 0, 0.018), C["solar"], M["alu"]))
for j in range(1, 4):
    piezas.append(box(f"Panel_Solar_Linea_H{j}", (0.53, 0.003, 0.002), (0, -0.215 + j * 0.43 / 4, 0.018), C["solar"], M["alu"]))
for o in piezas:
    o.parent = solar_root   # coordenadas ya son locales al panel
ROOF_TOP = ZT + 0.15
for i, (x, yl) in enumerate([(-0.19, -0.14), (0.19, -0.14), (-0.19, 0.14), (0.19, 0.14)], 1):
    z_under = ZS + yl * math.sin(tilt) - 0.014
    y_w = 0.02 + yl * math.cos(tilt)
    h = z_under - ROOF_TOP
    cyl(f"Soporte_Solar_{i}", 0.009, h, (x, y_w, ROOF_TOP + h / 2), C["solar"], M["acero"], seg=12)
    box(f"Soporte_Solar_{i}_Base", (0.04, 0.04, 0.006), (x, y_w, ROOF_TOP + 0.003), C["solar"], M["acero"], bevel=0.002)

# ================= 03 FRENTE: PANTALLA Y ESCANEO =================
ZP = 1.355
box("Pantalla_Marco", (0.44, 0.05, 0.17), (0, YF - 0.015, ZP), C["frente"], M["azul_osc"], bevel=0.012, seg=3)
pant = box("Pantalla_Display", (0.38, 0.004, 0.125), (0, YF - 0.041, ZP), C["frente"], M["pantalla"])
text_mesh("Pantalla_Texto_Alojar", "Alojar producto", 0.018, (-0.165, YF - 0.0435, ZP + 0.042), FRONT, C["frente"], M["pant_blanco"], align='LEFT')
text_mesh("Pantalla_Texto_Escanea", "Escanea con tu app", 0.011, (0.03, YF - 0.0435, ZP - 0.045), FRONT, C["frente"], M["pant_blanco"], align='LEFT')
# QR: fondo blanco + módulos negros (geometría real, se ve igual en la web)
qs, n = 0.078, 21
box("Pantalla_QR_Fondo", (qs + 0.01, 0.002, qs + 0.01), (-0.115, YF - 0.044, ZP - 0.008), C["frente"], M["pant_blanco"])
bm = bmesh.new(); cell = qs / n
def finder(ix, iy):
    return (ix < 7 and iy < 7) or (ix > 13 and iy < 7) or (ix < 7 and iy > 13)
for ix in range(n):
    for iy in range(n):
        on = False
        if finder(ix, iy):
            lx, ly = ix % 14 if ix > 13 else ix, iy % 14 if iy > 13 else iy
            lx = ix - 14 if ix > 13 else ix; ly = iy - 14 if iy > 13 else iy
            on = lx in (0, 6) or ly in (0, 6) or (2 <= lx <= 4 and 2 <= ly <= 4)
        else:
            on = random.random() < 0.48
        if on:
            cx = -0.115 - qs / 2 + (ix + 0.5) * cell; cz = ZP - 0.008 + qs / 2 - (iy + 0.5) * cell
            bm_box(bm, (cell, 0.001, cell), (cx, YF - 0.0455, cz))
obj_from_bm("Pantalla_QR_Modulos", bm, C["frente"], m=M["qr_negro"])
# barra de estado y botón de app
box("Pantalla_Barra_Llenado", (0.14, 0.001, 0.012), (0.10, YF - 0.0435, ZP + 0.035), C["frente"], M["led_verde"])
box("Pantalla_Barra_Fondo", (0.15, 0.001, 0.018), (0.10, YF - 0.0432, ZP + 0.035), C["frente"], M["azul_osc"])
box("Pantalla_Icono_Celular", (0.035, 0.001, 0.06), (0.10, YF - 0.0435, ZP - 0.008), C["frente"], M["pant_blanco"], bevel=0.004)

# cámara Edge AI y sensores de pureza, a la derecha de la boca
cam_h = box("Camara_EdgeAI_Carcasa", (0.06, 0.035, 0.13), (0.25, YF - 0.022, 1.17), C["frente"], M["negro"], bevel=0.008, seg=3)
cyl("Camara_EdgeAI_Lente", 0.012, 0.012, (0.25, YF - 0.042, 1.15), C["frente"], M["lente"], axis='Y')
cyl("Camara_EdgeAI_Aro", 0.017, 0.006, (0.25, YF - 0.039, 1.15), C["frente"], M["alu"], axis='Y')
cyl("LED_Estado_Verde", 0.005, 0.006, (0.25, YF - 0.041, 1.205), C["frente"], M["led_verde"], axis='Y', seg=16)
cyl("LED_Estado_Rojo", 0.005, 0.006, (0.25, YF - 0.041, 1.19), C["frente"], M["led_rojo"], axis='Y', seg=16)
box("Sensor_Pureza_Ventana", (0.04, 0.003, 0.012), (0.25, YF - 0.041, 1.115), C["frente"], M["lente"])

# ================= 04 COMPUERTA Y BOCA =================
marco_boca = box("Boca_Marco", (0.46, 0.05, 0.19), (0, YF - 0.012, 1.17), C["comp"], M["verde"], bevel=0.01, seg=3)
cut_marco = cutter("Cortador_Marco_Boca", (0.40, 0.2, 0.14), (0, YF, 1.17))
boolean(marco_boca, cut_marco)
box("LED_Escaneo_Barra", (0.36, 0.006, 0.006), (0, YF - 0.035, 1.245), C["comp"], M["led_azul"])
# tambor giratorio con cuchara: el producto entra a la cuchara y el tambor gira para soltarlo adentro
tambor = cyl("Compuerta_Tambor", 0.066, 0.38, (0, YF + 0.04, 1.165), C["comp"], M["alu"], axis='X', seg=48)
cut_cuchara = cutter("Cortador_Cuchara_Tambor", (0.36, 0.09, 0.09), (0, YF + 0.04 - 0.045, 1.165 + 0.045))
parent_to(cut_cuchara, tambor)
boolean(tambor, cut_cuchara)
tambor["eje_giro"] = "X; 0 = cuchara abierta al usuario, 180 = suelta el producto adentro"
for sx in (-1, 1):
    cyl(f"Compuerta_Eje_{'I' if sx<0 else 'D'}", 0.012, 0.03, (sx * 0.205, YF + 0.04, 1.165), C["comp"], M["acero"], axis='X', seg=16)
box("Compuerta_Motor", (0.06, 0.07, 0.07), (0.255, YF + 0.06, 1.165), C["comp"], M["negro"], bevel=0.006)

# ================= 05 INTERIOR: TOLVA, SENSORES, ELECTRÓNICA =================
tolva = box("Tolva_Rampa", (0.60, 0.30, 0.008), (0, -0.08, 1.115), C["int"], M["alu"])
tolva.rotation_euler = (math.radians(-12), 0, 0)
for sx in (-1, 1):
    box(f"Tolva_Pared_{'I' if sx<0 else 'D'}", (0.006, 0.30, 0.06), (sx * 0.30, -0.08, 1.14), C["int"], M["alu"])
desv = box("Desviador_Clasificador", (0.58, 0.004, 0.12), (0, 0.06, 1.12), C["int"], M["alu"], pivot=(0, 0.06, 1.18))
box("Caja_Electronica_ESP32", (0.20, 0.06, 0.10), (0, YF + 0.06, 1.33), C["int"], M["negro"], bevel=0.005)
box("Bateria_Solar", (0.18, 0.12, 0.07), (0.0, 0.18, 1.36), C["int"], M["gris"], bevel=0.005)
box("Repisa_Canecas", (W - 2 * T, D - 0.04, 0.012), (0, -0.01, 0.43), C["int"], M["gris"])

# ================= 06 LOCKERS (cajones extraíbles hacia atrás) =================
LOCK = [("Locker_1_PET", 0.90, "PET", M["et_pet"]),
        ("Locker_2_HDPE", 0.685, "HDPE", M["et_hdpe"]),
        ("Locker_3_PP", 0.47, "PP", M["et_pp"])]
LW, LD, LH = 0.62, 0.50, 0.175
for i, (name, zb, tipo, mt) in enumerate(LOCK, 1):
    bm = bmesh.new(); bm_box(bm, (LW, LD, LH), (0, 0, LH / 2))
    top = [f for f in bm.faces if f.normal.z > 0.9]
    bmesh.ops.delete(bm, geom=top, context='FACES')
    # pivote: centro del fondo del cajón -> se desliza en +Y
    cj = obj_from_bm(name, bm, C["lock"], pivot=(0, 0.02, zb), m=M["blanco"])
    so = cj.modifiers.new("Espesor", 'SOLIDIFY'); so.thickness = 0.006; so.offset = -1
    add_bevel(cj, 0.006, 2)
    cj["tipo_plastico"] = tipo
    cj["recorrido_apertura_m"] = 0.42
    cj["eje_apertura"] = "Y positivo (sale por la puerta trasera)"
    # frente trasero del cajón con manija y etiqueta de color
    fr = box(f"{name}_Frente", (LW + 0.01, 0.015, LH + 0.01), (0, 0.02 + LD / 2 + 0.008, zb + LH / 2), C["lock"], M["gris"], bevel=0.004)
    mj = box(f"{name}_Manija", (0.16, 0.02, 0.022), (0, 0.02 + LD / 2 + 0.025, zb + LH / 2 + 0.03), C["lock"], M["acero"], bevel=0.006)
    et = box(f"{name}_Etiqueta", (0.12, 0.003, 0.05), (0, 0.02 + LD / 2 + 0.017, zb + LH / 2 - 0.03), C["lock"], mt)
    tx = text_mesh(f"{name}_Texto", tipo, 0.03, (0, 0.02 + LD / 2 + 0.0195, zb + LH / 2 - 0.03), BACK, C["lock"], M["pant_blanco"])
    for o in (fr, mj, et, tx):
        parent_to(o, cj)
    # guías laterales fijas
    for sx in (-1, 1):
        box(f"Guia_{i}_{'I' if sx<0 else 'D'}", (0.015, LD + 0.02, 0.012), (sx * (LW / 2 + 0.0075), 0.02, zb + 0.006), C["lock"], M["acero"])
    # cerrojo del módulo de bloqueo secuencial
    box(f"Cerrojo_Locker_{i}", (0.025, 0.04, 0.03), (W / 2 - T - 0.012, 0.20, zb + LH - 0.02), C["lock"], M["negro"], bevel=0.003)
    cyl(f"Cerrojo_Locker_{i}_Pasador", 0.005, 0.02, (W / 2 - T - 0.03, 0.20, zb + LH - 0.02), C["lock"], M["acero"], axis='X', seg=12)
    # sensor ultrasónico de llenado sobre cada cajón
    sz = zb + LH + 0.02
    box(f"Sensor_Llenado_{i}", (0.06, 0.03, 0.016), (-0.2, 0.0, sz), C["int"], M["azul_osc"], bevel=0.003)
    for dx in (-0.014, 0.014):
        cyl(f"Sensor_Llenado_{i}_Transductor{'A' if dx<0 else 'B'}", 0.008, 0.006, (-0.2 + dx, 0.0, sz - 0.011), C["int"], M["alu"], seg=16)

# ================= 07 CANECAS INTERNAS =================
for k, sx in (("A", -1), ("B", 1)):
    bm = bmesh.new(); vs = bm_box(bm, (0.30, 0.48, 0.34), (0, 0, 0.17))
    for v in vs:
        if v.co.z < 0.01: v.co.x *= 0.88; v.co.y *= 0.9
    top = [f for f in bm.faces if f.normal.z > 0.9]
    bmesh.ops.delete(bm, geom=top, context='FACES')
    cn = obj_from_bm(f"Caneca_Interna_{k}", bm, C["can"], pivot=(sx * 0.162, 0.0, Z0 + 0.03), m=M["gris"])
    so = cn.modifiers.new("Espesor", 'SOLIDIFY'); so.thickness = 0.008; so.offset = -1
    add_bevel(cn, 0.01, 2)
    lip = box(f"Caneca_Interna_{k}_Borde", (0.31, 0.49, 0.015), (sx * 0.162, 0, Z0 + 0.03 + 0.335), C["can"], M["gris"], bevel=0.004)
    parent_to(lip, cn)

# ================= 08 PUERTA TRASERA =================
hinge = (-W / 2 + 0.005, YB, Z0 + 0.04)
PH = ZT - Z0 - 0.06
puerta = box("Puerta_Trasera", (W - 0.01, 0.022, PH), (0, YB + 0.011, Z0 + 0.04 + PH / 2), C["puerta"], M["azul"], pivot=hinge, bevel=0.008, seg=3)
puerta["apertura_max_grados"] = 105
puerta["eje_giro"] = "Z positivo (bisagra a la izquierda vista desde atras)"
partes = []
partes.append(box("Puerta_Panel_Relieve_Sup", (W - 0.14, 0.01, 0.45), (0, YB + 0.026, 1.0), C["puerta"], M["azul"], bevel=0.015, seg=3))
partes.append(box("Puerta_Panel_Relieve_Inf", (W - 0.14, 0.01, 0.55), (0, YB + 0.026, 0.42), C["puerta"], M["azul"], bevel=0.015, seg=3))
partes.append(box("Cerradura_Electronica", (0.07, 0.03, 0.13), (W / 2 - 0.08, YB + 0.035, 0.78), C["puerta"], M["negro"], bevel=0.008, seg=3))
partes.append(box("Cerradura_Lector_NFC", (0.045, 0.004, 0.045), (W / 2 - 0.08, YB + 0.051, 0.80), C["puerta"], M["led_azul"]))
partes.append(cyl("Cerradura_LED", 0.004, 0.004, (W / 2 - 0.08, YB + 0.051, 0.745), C["puerta"], M["led_verde"], axis='Y', seg=12))
partes.append(box("Puerta_Manija", (0.03, 0.035, 0.16), (W / 2 - 0.08, YB + 0.04, 0.60), C["puerta"], M["acero"], bevel=0.008, seg=3))
partes.append(box("Puerta_Sello_Precinto", (0.03, 0.004, 0.03), (W / 2 - 0.08, YB + 0.051, 0.69), C["puerta"], M["et_pp"]))
for o in partes:
    parent_to(o, puerta)
for i, z in enumerate((0.25, 0.75, 1.25), 1):
    cyl(f"Bisagra_{i}", 0.012, 0.09, (-W / 2 + 0.005, YB + 0.012, z), C["puerta"], M["acero"], seg=20)
parent_to(text_mesh("Puerta_Texto_Servicio", "SOLO DRIVERS AUTORIZADOS", 0.022, (0, YB + 0.0315, 1.32), BACK, C["puerta"], M["pant_blanco"]), puerta)

# ================= 09 ANCLAJES =================
for i, (sx, sy) in enumerate([(-1, -1), (1, -1), (-1, 1), (1, 1)], 1):
    x, y = sx * (W / 2 + 0.03), sy * (D / 2 - 0.08)
    box(f"Anclaje_{i}_Placa", (0.07, 0.07, 0.006), (x + sx * 0.015, y, 0.003), C["anc"], M["acero"], bevel=0.003)
    box(f"Anclaje_{i}_Escuadra", (0.006, 0.07, 0.06), (x - sx * 0.012, y, 0.03), C["anc"], M["acero"], bevel=0.002)
    cyl(f"Anclaje_{i}_Perno", 0.009, 0.014, (x + sx * 0.025, y, 0.012), C["anc"], M["alu"], seg=6, smooth=False)

# ================= 10 BOTELLAS DEMO (hijas de cada cajón) =================
def botella(name, c, m_body, m_cap, s=1.0):
    bm = bmesh.new()
    bm_cyl(bm, 0.032 * s, 0.15 * s, 24, mtx=Matrix.Translation((0, 0, 0.075 * s)))
    bm_cyl(bm, 0.032 * s, 0.05 * s, 24, r2=0.013 * s, mtx=Matrix.Translation((0, 0, 0.175 * s)))
    bm_cyl(bm, 0.013 * s, 0.03 * s, 16, mtx=Matrix.Translation((0, 0, 0.215 * s)))
    o = obj_from_bm(name, bm, c, m=m_body); smooth_sides(o)
    cap = cyl(name + "_Tapa", 0.015 * s, 0.018 * s, (0, 0, 0.238 * s), c, m_cap, seg=16)
    parent_to(cap, o)
    return o
for name, zb, tipo, mt in LOCK:
    cj = bpy.data.objects[name]
    for k in range(4 if tipo == "PET" else 3):
        b = botella(f"Botella_{tipo}_{k+1}", C["bot"], M["pet"] if tipo == "PET" else M["blanco"], M["tapa"] if tipo == "PET" else mt, 0.82 if tipo == "PET" else 0.9)
        b.location = (-0.21 + k * 0.14 + random.uniform(-0.015, 0.015), random.uniform(0.10, 0.17), zb + 0.035)
        b.rotation_euler = (math.radians(90), 0, math.radians(random.uniform(-25, 25)))
        parent_to(b, cj)
# una botella entrando por la boca
entra = botella("Botella_Entrando", C["bot"], M["pet"], M["tapa"])
entra.location = (0.02, YF - 0.33, 1.20); entra.rotation_euler = (math.radians(-80), 0, math.radians(8))
entra["uso"] = "animacion de deposito; oculta por defecto"
for o_b in [entra] + list(entra.children):
    o_b.hide_render = True; o_b.hide_set(True) if False else None; o_b.hide_viewport = True

# ================= 11 LOGO (garita + flechas de reciclaje) =================
LZ, LY = 0.50, YF - 0.012
ring = bpy.data.meshes.new("Logo_Anillo")
bm = bmesh.new()
bmesh.ops.create_circle(bm, segments=64, radius=0.105, cap_ends=False)
bm.free()
bm = bmesh.new()
segs = 96
for a0 in (0, 120, 240):
    pts_o, pts_i = [], []
    for s in range(0, 21):
        a = math.radians(a0 + 10 + s * 4.5)
        pts_o.append(bm.verts.new((math.cos(a) * 0.115, 0, math.sin(a) * 0.115)))
        pts_i.append(bm.verts.new((math.cos(a) * 0.095, 0, math.sin(a) * 0.095)))
    for s in range(20):
        bm.faces.new([pts_o[s], pts_o[s + 1], pts_i[s + 1], pts_i[s]])
    a = math.radians(a0 + 10 + 20 * 4.5)
    tip = math.radians(a0 + 10 + 20 * 4.5 + 9)
    bm.faces.new([bm.verts.new((math.cos(a) * 0.13, 0, math.sin(a) * 0.13)), bm.verts.new((math.cos(tip) * 0.105, 0, math.sin(tip) * 0.105)), bm.verts.new((math.cos(a) * 0.08, 0, math.sin(a) * 0.08))])
ext = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
for v in [e for e in ext["geom"] if isinstance(e, bmesh.types.BMVert)]:
    v.co.y -= 0.006
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
flechas = obj_from_bm("Logo_Flechas_Reciclaje", bm, C["logo"], pivot=(0, LY, LZ), m=M["verde"])
# garita: torre, cornisa, cúpula y ventana
g = [box("Logo_Garita_Torre", (0.05, 0.006, 0.075), (0, LY - 0.003, LZ - 0.02), C["logo"], M["pant_blanco"]),
     box("Logo_Garita_Cornisa", (0.07, 0.006, 0.012), (0, LY - 0.003, LZ + 0.022), C["logo"], M["pant_blanco"]),
     box("Logo_Garita_Ventana", (0.016, 0.003, 0.022), (0, LY - 0.0065, LZ - 0.01), C["logo"], M["azul_osc"])]
dome = cyl("Logo_Garita_Cupula", 0.026, 0.03, (0, LY - 0.003, LZ + 0.042), C["logo"], M["pant_blanco"], axis='Z', seg=24, r2=0.004)
dome.scale = (1, 0.12, 1)
text_mesh("Logo_Texto_Plastesoro", "PLASTESORO", 0.045, (0, LY - 0.004, LZ - 0.19), FRONT, C["logo"], M["pant_blanco"], extrude=0.002)

# ================= RAÍZ: todo cuelga de un vacío para mover la caneca entera =================
raiz = bpy.data.objects.new("Plastesoro_Caneca_Raiz", None); ROOTC.objects.link(raiz)
raiz.empty_display_type = 'PLAIN_AXES'; raiz.empty_display_size = 0.3
for c in C.values():
    if c in (C["ref"], C["esc"]): continue
    for o in c.objects:
        if o.parent is None:
            o.parent = raiz
C["cut"].hide_render = True
lc = bpy.context.view_layer.layer_collection.children["Plastesoro_Caneca"]
# (los cortadores quedan visibles en alambre solo si se activan)
bpy.context.view_layer.layer_collection.children["90_Cortadores_NoExportar"].hide_viewport = True

# ================= 00 REFERENCIA TRIPO (oculta) =================
if os.path.exists(REF_GLB):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=REF_GLB)
    for o in set(bpy.data.objects) - before:
        for c in o.users_collection: c.objects.unlink(o)
        C["ref"].objects.link(o)
        o.name = "Referencia_Tripo_Original"
        o.location.x += 1.6
        o.hide_render = True
    bpy.context.view_layer.layer_collection.children["00_Referencia_Tripo"].exclude = True

# ================= ESCENA =================
suelo = box("Suelo", (8, 8, 0.01), (0, 0, -0.005), C["esc"], M["suelo"])
w = bpy.data.worlds.new("Mundo"); scn.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.78, 0.8, 0.83, 1)
w.node_tree.nodes["Background"].inputs[1].default_value = 0.35
def light(name, kind, loc, rot, energy, size=1.0):
    ld = bpy.data.lights.new(name, kind); ld.energy = energy
    if kind == 'AREA': ld.size = size
    lo = bpy.data.objects.new(name, ld); C["esc"].objects.link(lo); lo.location = loc; lo.rotation_euler = rot
    return lo
light("Luz_Principal", 'AREA', (-2.0, -2.4, 2.8), (math.radians(55), 0, math.radians(-40)), 450, 2.0)
light("Luz_Relleno", 'AREA', (2.6, -1.6, 1.6), (math.radians(70), 0, math.radians(55)), 140, 2.5)
light("Luz_Contra", 'AREA', (0.5, 2.8, 2.6), (math.radians(-55), 0, math.radians(170)), 260, 2.0)
cd = bpy.data.cameras.new("Camara"); cd.lens = 50
cam = bpy.data.objects.new("Camara_Frontal", cd); C["esc"].objects.link(cam)
cam.location = (2.3, -3.6, 1.55); cam.rotation_euler = (math.radians(84), 0, math.radians(32.5))
scn.camera = cam
for eng in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
    try:
        scn.render.engine = eng; break
    except Exception: pass
scn.render.resolution_x, scn.render.resolution_y = 1400, 1600
scn.view_settings.view_transform = 'AgX' if 'AgX' in [i.identifier for i in scn.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Filmic'

scn.view_settings.exposure = -0.3
try: scn.view_settings.look = 'AgX - Medium High Contrast'
except Exception: pass
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "plastesoro_caneca.blend"))
for o in bpy.data.objects: o.select_set(False)
for o in ROOTC.all_objects:
    if o.name.startswith("Botella_Entrando"): continue
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "plastesoro_caneca_web.glb"), use_selection=True, export_apply=True, export_extras=True, export_yup=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "plastesoro_caneca.blend"))
print("RES ok", len([o for o in bpy.data.objects]))
