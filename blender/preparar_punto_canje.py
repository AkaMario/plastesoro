# Prepara el cuarto «punto de canje» (recycling_kiosk.glb, generado por IA: una sola malla de 1M de
# triángulos con iluminación horneada en la textura) para animarlo en la web:
#   1. Clasifica cada cara por zona (kiosco_zonas.py) y separa un objeto por zona.
#   2. Pone cada objeto en su colección (Estructura, Muebles, Mostrador, Personas, Animables).
#   3. Reduce la geometría (decimate) y la textura a 2048 px.
#   4. Agrega piezas limpias para animar (recibo, láser, bono) y anclas para pantallas HTML.
#   5. Guarda blender/punto_canje.blend y exporta frontend/public/modelos/punto_canje.glb (Draco).
# Uso: blender -b -P blender/preparar_punto_canje.py -- <ruta a recycling_kiosk.glb>
import bpy, sys, os, numpy as np
AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, AQUI)
from kiosco_zonas import clasificar, ZONAS
RAIZ = os.path.dirname(AQUI)
ORIGEN = sys.argv[-1]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=ORIGEN)
o = bpy.context.scene.objects[0]
bpy.context.view_layer.objects.active = o; o.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
mat_textura = o.data.materials[0]

# --- 1. separar por zona (material temporal por zona) ---------------------------------------
idx = clasificar(o)
o.data.materials.clear()
for z in ZONAS:
    o.data.materials.append(bpy.data.materials.new("tmp_" + z))
o.data.polygons.foreach_set("material_index", idx.astype(np.int32)); o.data.update()
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.separate(type='MATERIAL'); bpy.ops.object.mode_set(mode='OBJECT')

# --- 2. nombrar, devolver la textura, reducir y agrupar en colecciones ----------------------
COLECCION = {"Piso": "Estructura", "Paredes": "Estructura", "Letrero": "Estructura", "Mapa": "Estructura",
             "Estantes": "Muebles", "Vitrina": "Muebles", "Decoracion": "Muebles", "Caneca": "Muebles",
             "Mostrador": "Mostrador", "Equipos": "Mostrador", "Cajera": "Personas", "Cliente": "Personas",
             "Cliente_PiernaIzq": "Personas", "Cliente_PiernaDer": "Personas", "Cliente_Brazo": "Personas"}
REDUCCION = {"Piso": 0.12, "Paredes": 0.12, "Letrero": 0.3, "Mapa": 0.3, "Estantes": 0.2, "Vitrina": 0.2,
             "Decoracion": 0.4, "Caneca": 0.4, "Mostrador": 0.3, "Equipos": 0.5, "Cajera": 0.5, "Cliente": 0.5,
             "Cliente_PiernaIzq": 0.6, "Cliente_PiernaDer": 0.6, "Cliente_Brazo": 0.6}
# pivotes (coordenadas de Blender) de las partes que se mueven al caminar
PIVOTES = {"Cliente_PiernaIzq": (0.283, -0.34, -0.29), "Cliente_PiernaDer": (0.348, -0.34, -0.29), "Cliente_Brazo": (0.214, -0.345, -0.09)}
cols = {}
def coleccion(nombre):
    if nombre not in cols:
        c = bpy.data.collections.new(nombre); bpy.context.scene.collection.children.link(c); cols[nombre] = c
    return cols[nombre]
tris = 0
for ob in list(bpy.context.scene.objects):
    if ob.type != 'MESH' or not ob.data.materials: continue
    zona = ob.data.materials[0].name.replace("tmp_", "").split(".")[0]
    ob.name = ob.data.name = "Kiosco_" + zona
    ob.data.materials.clear(); ob.data.materials.append(mat_textura)
    m = ob.modifiers.new("reducir", 'DECIMATE'); m.ratio = REDUCCION[zona]
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=m.name)
    # origen en la base del objeto (para mover a la persona desde la puerta)
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True)
    bpy.ops.object.origin_set(type='ORIGIN_GEOMETRY', center='BOUNDS')
    zmin = min((ob.matrix_world @ v.co).z for v in ob.data.vertices)
    cur = bpy.context.scene.cursor
    cur.location = PIVOTES.get(zona, (ob.location.x, ob.location.y, zmin))
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    for c in ob.users_collection: c.objects.unlink(ob)
    coleccion(COLECCION[zona]).objects.link(ob)
    tris += sum(len(p.vertices) - 2 for p in ob.data.polygons)
for m in bpy.data.materials:
    if m.name.startswith("tmp_"): bpy.data.materials.remove(m)
print("TRIS", tris)
# las partes del personaje cuelgan del torso: al moverlo, se mueven con él
torso = bpy.data.objects["Kiosco_Cliente"]
for zona in PIVOTES:
    parte = bpy.data.objects["Kiosco_" + zona]
    parte.parent = torso
    parte.matrix_parent_inverse = torso.matrix_world.inverted()

# textura a 4096 px (nitidez) y sin el mapa metálico (en la web se pinta sin luces: la luz ya está horneada)
for img in list(bpy.data.images):
    if img.name.startswith("metallic"):
        bpy.data.images.remove(img)
nt = mat_textura.node_tree
for n in list(nt.nodes):
    if n.type == 'TEX_IMAGE' and n.image is None: nt.nodes.remove(n)

# --- 4. piezas animables y anclas -----------------------------------------------------------
anim = coleccion("Animables")
def material(nombre, color, emision=0.0):
    m = bpy.data.materials.new(nombre); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1); b.inputs["Roughness"].default_value = 0.6
    if emision:
        b.inputs["Emission Color"].default_value = (*color, 1); b.inputs["Emission Strength"].default_value = emision
    return m
def plano(nombre, w, h, loc, rot, mat):
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc, rotation=rot)
    p = bpy.context.object; p.name = p.data.name = nombre; p.scale = (w, h, 1)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); p.data.materials.append(mat)
    for c in p.users_collection: c.objects.unlink(p)
    anim.objects.link(p); return p
TOPE = -0.172   # altura de la tapa del mostrador
plano("Anim_Recibo", 0.035, 0.085, (0.47, -0.22, TOPE + 0.004), (0, 0, 0.3), material("recibo", (0.97, 0.96, 0.92)))
plano("Anim_Bono", 0.04, 0.07, (0.80, 0.13, TOPE + 0.06), (1.2, 0, 0), material("bono", (0.91, 0.69, 0.29), 0.4))
bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=0.018, radius2=0.002, depth=0.16, location=(0.40, 0.05, TOPE + 0.06), rotation=(1.0, 0, 3.4))
l = bpy.context.object; l.name = l.data.name = "Anim_Laser"; l.data.materials.append(material("laser", (1, 0.05, 0.05), 6))
for c in l.users_collection: c.objects.unlink(l)
anim.objects.link(l)
ANCLAS = {"Ancla_Monitor": (0.05, 0.32, -0.02), "Ancla_Display": (0.25, -0.09, -0.11), "Ancla_Impresora": (0.80, 0.13, -0.08),
          "Ancla_Mapa": (0.62, 0.80, -0.08), "Ancla_Puerta": (0.36, -0.95, -0.47), "Ancla_Mostrador": (0.40, -0.10, TOPE)}
for nombre, loc in ANCLAS.items():
    e = bpy.data.objects.new(nombre, None); e.location = loc; anim.objects.link(e)

# --- 5. guardar y exportar -----------------------------------------------------------------
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(AQUI, "punto_canje.blend"), compress=True)
bpy.ops.export_scene.gltf(filepath=os.path.join(RAIZ, "frontend", "public", "modelos", "punto_canje.glb"),
    export_format='GLB', export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
    export_image_format='JPEG', export_image_quality=88, export_extras=True, export_apply=True)
print("RES exportado")
