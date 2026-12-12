# Pantalla con recibo impreso (sin QR). Modifica plastesoro_caneca.blend en el sitio:
#   blender -b blender/plastesoro_caneca.blend -P blender/actualizar_pantalla_recibo.py
# - Quita el QR, las esquinas de escaneo, el celular y los textos de «Escanea con tu app».
# - Pone en la pantalla lo que lleva la persona (LLEVAS $ 1.240 · 8 envases) y dos botones:
#   DINERO (verde) y BONO +20 % (dorado).
# - Añade la impresora térmica bajo la pantalla: ranura y un recibo saliendo, con texto y código de barras.
# Es idempotente: si ya se aplicó, borra lo anterior y lo vuelve a crear.
import bpy, bmesh, math
from mathutils import Vector

scn = bpy.context.scene
col = bpy.data.collections["03_Frente_Pantalla_Escaneo"]
raiz = bpy.data.objects["Plastesoro_Caneca_Raiz"]

def limites(nombre):
    o = bpy.data.objects[nombre]
    bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
    return [min(v[i] for v in bb) for i in range(3)], [max(v[i] for v in bb) for i in range(3)]

# Se mide sobre el modelo (cada versión del .blend tiene la pantalla a otra profundidad).
(vx0, vy0, vz0), (vx1, vy1, vz1) = limites("Pantalla_Vidrio")
(cx0, cy0, cz0), (cx1, cy1, cz1) = limites("Pantalla_Carcasa")
YS = vy0 - 0.0008         # plano del contenido: justo delante del vidrio
ZP = (vz0 + vz1) / 2      # centro de la pantalla
YC = cy0                  # frente de la carcasa de la pantalla

# ---------------------------------------------------------------- 1. quitar lo viejo
VIEJO = ("Pantalla_QR", "Pantalla_Esquina", "Pantalla_Celular", "Pantalla_Texto", "Pantalla_Punto", "Pantalla_Divisor",
         "Pantalla_UI_", "Impresora_")
for o in [o for o in bpy.data.objects if o.name.startswith(VIEJO)]:
    bpy.data.objects.remove(o, do_unlink=True)
for me in [m for m in bpy.data.meshes if m.users == 0]:
    bpy.data.meshes.remove(me)

# ---------------------------------------------------------------- 2. materiales
def mat(name, rgb, rough=0.4, emit=None, estr=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = estr
    else:
        b.inputs["Emission Strength"].default_value = 0.0
    m.diffuse_color = (*rgb, 1)
    return m

BLANCO = bpy.data.materials["Pantalla_Blanco"]
VERDE = bpy.data.materials["Pantalla_Verde"]
NEGRO = bpy.data.materials["Plastico_Negro"]
ORO = mat("Pantalla_Oro", (0.95, 0.68, 0.12), 0.3, emit=(0.95, 0.68, 0.12), estr=3.5)
TINTA_UI = mat("Pantalla_Tinta", (0.0, 0.012, 0.006), 0.5)
BOTON_VERDE = mat("Pantalla_Boton_Verde", (0.12, 0.75, 0.3), 0.35, emit=(0.12, 0.75, 0.3), estr=0.9)
BOTON_ORO = mat("Pantalla_Boton_Oro", (0.9, 0.58, 0.06), 0.35, emit=(0.9, 0.58, 0.06), estr=0.9)
TENUE = mat("Pantalla_Tenue", (0.55, 0.7, 0.62), 0.4, emit=(0.55, 0.7, 0.62), estr=1.2)
PAPEL = mat("Impresora_Papel", (0.93, 0.92, 0.87), 0.7)
TINTA = mat("Impresora_Tinta", (0.03, 0.03, 0.035), 0.6)

# ---------------------------------------------------------------- 3. utilidades
def caja(name, size, center, m, rot=None):
    bm = bmesh.new()
    r = bmesh.ops.create_cube(bm, size=1.0)
    for v in r["verts"]:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); col.objects.link(o)
    o.location = center
    if rot: o.rotation_euler = rot
    me.materials.append(m)
    o.parent = raiz
    return o

def texto(name, body, size, loc, m, align='CENTER', rot=(math.pi / 2, 0, 0), ext=0.0004):
    cu = bpy.data.curves.new(name, 'FONT'); cu.body = body; cu.size = size
    cu.align_x = align; cu.align_y = 'CENTER'; cu.extrude = ext
    tmp = bpy.data.objects.new(name + "_tmp", cu); scn.collection.objects.link(tmp)
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(tmp); bpy.data.curves.remove(cu); me.name = name
    o = bpy.data.objects.new(name, me); col.objects.link(o)
    o.location = loc; o.rotation_euler = rot
    me.materials.append(m)
    o.parent = raiz
    return o

# ---------------------------------------------------------------- 4. pantalla: lo que lleva + elegir
Y = YS - 0.0002
texto("Pantalla_UI_Llevas", "LLEVAS", 0.011, (0, Y, ZP + 0.068), TENUE)
texto("Pantalla_UI_Valor", "$ 1.240", 0.04, (0, Y, ZP + 0.035), VERDE, ext=0.0006)
texto("Pantalla_UI_Detalle", "8 envases  -  0,4 kg", 0.0095, (0, Y, ZP + 0.006), BLANCO)
texto("Pantalla_UI_Pregunta", "Como lo quieres?", 0.0095, (0, Y, ZP - 0.016), TENUE)

BX, BZ, BW, BH = 0.079, ZP - 0.056, 0.146, 0.05
caja("Pantalla_UI_Boton_Dinero", (BW, 0.0012, BH), (-BX, YS + 0.0002, BZ), BOTON_VERDE)
texto("Pantalla_UI_Dinero_T", "DINERO", 0.0115, (-BX, Y - 0.0006, BZ + 0.011), TINTA_UI)
texto("Pantalla_UI_Dinero_V", "$ 1.240", 0.0135, (-BX, Y - 0.0006, BZ - 0.01), TINTA_UI)
caja("Pantalla_UI_Boton_Bono", (BW, 0.0012, BH), (BX, YS + 0.0002, BZ), BOTON_ORO)
texto("Pantalla_UI_Bono_T", "BONO +20%", 0.0115, (BX, Y - 0.0006, BZ + 0.011), TINTA_UI)
texto("Pantalla_UI_Bono_V", "$ 1.488", 0.0135, (BX, Y - 0.0006, BZ - 0.01), TINTA_UI)

# ---------------------------------------------------------------- 5. impresora térmica bajo la pantalla
# Entre el borde inferior de la carcasa de la pantalla y el vidrio queda la franja de la ranura.
ZR = (cz0 + vz0) / 2 - 0.002
caja("Impresora_Marco", (0.15, 0.004, 0.02), (0, YC - 0.0015, ZR), NEGRO)
caja("Impresora_Ranura", (0.13, 0.003, 0.004), (0, YC - 0.004, ZR), TINTA)
texto("Impresora_Etiqueta", "TU RECIBO", 0.0065, (0.105, YC - 0.0005, ZR), BLANCO, align='CENTER')

# Recibo saliendo: cuelga de la ranura y se curva un poco hacia afuera.
LARGO, ANCHO = 0.085, 0.072
inclina = math.radians(-12)
rot = (inclina, 0, 0)
cz = ZR - LARGO / 2 * math.cos(inclina)
cy = YC - 0.005 - LARGO / 2 * math.sin(-inclina)
papel = caja("Impresora_Recibo", (ANCHO, 0.0007, LARGO), (0, cy, cz), PAPEL, rot)

# Impresión del recibo, en coordenadas locales del papel (se emparentan al recibo).
def sobre_papel(o, x, z):
    o.parent = papel
    o.location = (x, -0.0006, z)
    o.rotation_euler = (math.pi / 2, 0, 0) if o.type == 'MESH' and o.name.startswith("Impresora_T_") else (0, 0, 0)

renglones = [("PLASTESORO", 0.0058, 0.034), ("RECIBO  -  EFECTIVO", 0.0036, 0.025), ("$ 1.240", 0.009, 0.013)]
for i, (t, s, z) in enumerate(renglones):
    o = texto(f"Impresora_T_{i}", t, s, (0, 0, 0), TINTA, ext=0.0001)
    sobre_papel(o, 0, z)
for i, z in enumerate((0.003, -0.0005)):
    o = caja(f"Impresora_Linea_{i}", (0.05 if i == 0 else 0.04, 0.0002, 0.0012), (0, 0, 0), TINTA)
    sobre_papel(o, 0, z)
# código de barras: barras de ancho alterno
bm = bmesh.new(); x = -0.027
for i in range(36):
    w = 0.0016 if (i * 7) % 3 == 0 else 0.0007
    r = bmesh.ops.create_cube(bm, size=1.0)
    for v in r["verts"]:
        v.co = Vector((v.co.x * w + x + w / 2, v.co.y * 0.0002, v.co.z * 0.014 - 0.017))
    x += w + 0.0007
    if x > 0.027: break
me = bpy.data.meshes.new("Impresora_Barras"); bm.to_mesh(me); bm.free()
barras = bpy.data.objects.new("Impresora_Barras", me); col.objects.link(barras); me.materials.append(TINTA)
barras.parent = papel; barras.location = (0, -0.0006, 0)
o = texto("Impresora_T_Codigo", "R-7KQ4-M2XP", 0.0042, (0, 0, 0), TINTA, ext=0.0001)
sobre_papel(o, 0, -0.033)

bpy.ops.wm.save_mainfile()
print("RES pantalla de recibo lista:", len([o for o in bpy.data.objects if o.name.startswith(("Pantalla_UI_", "Impresora_"))]), "piezas")
