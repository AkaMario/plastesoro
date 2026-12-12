# Hornea la oclusión ambiental (AO) de la caneca y exporta un GLB liviano para la web.
#   blender -b blender/plastesoro_caneca.blend -P blender/bake_web.py -- <salida.glb>
# - Aplica modificadores (biseles, espesores, booleanos) para que la malla sea la final.
# - Dos atlas de AO de 2048 px: carcasa por fuera y mecanismo por dentro.
# - La AO va como "occlusionTexture" de glTF (en three.js queda como aoMap).
# - Comprime la geometría con Draco y las texturas en JPEG.
import bpy, sys, re, os

salida = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else os.path.join(os.path.dirname(bpy.data.filepath), "caneca_web.glb")
scn = bpy.context.scene
raiz = bpy.data.collections["Plastesoro_Caneca"] if "Plastesoro_Caneca" in bpy.data.collections else None

def col(n):
    return bpy.data.collections[n]

GRUPOS = {
    "Exterior": ["01_Estructura", "02_Panel_Solar", "03_Frente_Pantalla_Escaneo", "04_Compuerta_Boca", "08_Puerta_Trasera", "09_Anclajes", "11_Logo"],
    "Interior": ["05_Interior_Tolva_Sensores", "06_Lockers", "07_Canecas_Internas"],
}
# piezas que no vale la pena hornear: diminutas, emisivas, vidrio o texto
SIN_AO = re.compile(r"(QR_Modulos|Texto|LED|Vidrio|Punto_|Esquina|Botella|Icono|Celdas|Lente|Pantalla_UI_|Impresora_T_|Impresora_Barras|Impresora_Linea|Impresora_Etiqueta)", re.I)

# ---------------------------------------------------------------- 1. malla final
exportables = [o for o in (raiz.all_objects if raiz else scn.objects) if o.visible_get() or o.type == 'EMPTY']
mallas = [o for o in exportables if o.type == 'MESH']
for o in mallas:
    for m in list(o.modifiers):
        if m.name == "Vista_Corte":
            o.modifiers.remove(m)
bpy.ops.object.select_all(action='DESELECT')
for o in mallas:
    if o.data.users > 1:
        o.data = o.data.copy()
    o.select_set(True)
bpy.context.view_layer.objects.active = mallas[0]
bpy.ops.object.convert(target='MESH')
print("modificadores aplicados en", len(mallas), "mallas")

# ---------------------------------------------------------------- 2. nodo de salida glTF
ng = bpy.data.node_groups.get("glTF Material Output")
if not ng:
    ng = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
    ng.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    ng.interface.new_socket("Thickness", in_out="INPUT", socket_type="NodeSocketFloat")

# ---------------------------------------------------------------- 3. hornear por grupo
w = scn.world or bpy.data.worlds.new("Mundo")
scn.world = w
w.light_settings.distance = 0.22
scn.render.engine = 'CYCLES'
scn.cycles.device = 'CPU'
scn.cycles.samples = 64
scn.render.bake.margin = 8
scn.render.bake.use_clear = True

for nombre, cols in GRUPOS.items():
    objs = []
    for c in cols:
        for o in col(c).all_objects:
            if o.type == 'MESH' and o in mallas and not SIN_AO.search(o.name) and len(o.data.polygons) > 0:
                objs.append(o)
    print(nombre, len(objs), "objetos")
    # UV única "AO" para todo el grupo (atlas compartido)
    for o in objs:
        while o.data.uv_layers:
            o.data.uv_layers.remove(o.data.uv_layers[0])
        o.data.uv_layers.new(name="AO")
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.004, area_weight=0.0, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')

    img = bpy.data.images.new(f"AO_{nombre}", 2048, 2048, alpha=False)
    img.generated_color = (1, 1, 1, 1)
    # materiales propios del grupo con el nodo de imagen activo
    copias = {}
    for o in objs:
        for s in o.material_slots:
            if not s.material:
                continue
            base = s.material
            if base.name not in copias:
                m = base.copy()
                m.name = f"{base.name}_{nombre}"
                nt = m.node_tree
                uv = nt.nodes.new("ShaderNodeUVMap"); uv.uv_map = "AO"
                tex = nt.nodes.new("ShaderNodeTexImage"); tex.image = img; tex.interpolation = 'Linear'
                nt.links.new(uv.outputs["UV"], tex.inputs["Vector"])
                sep = nt.nodes.new("ShaderNodeSeparateColor")
                nt.links.new(tex.outputs["Color"], sep.inputs["Color"])
                grp = nt.nodes.new("ShaderNodeGroup"); grp.node_tree = ng
                nt.links.new(sep.outputs[0], grp.inputs["Occlusion"])
                nt.nodes.active = tex
                copias[base.name] = m
            s.material = copias[base.name]
    bpy.ops.object.bake(type='AO')
    img.filepath_raw = os.path.join(os.path.dirname(salida), f"_ao_{nombre}.png")
    img.file_format = 'PNG'
    img.save()
    img.pack()
    print("horneado", nombre)

# ---------------------------------------------------------------- 4. exportar
bpy.ops.object.select_all(action='DESELECT')
for o in exportables:
    o.select_set(True)
kw = dict(filepath=salida, use_selection=True, export_apply=True, export_extras=True, export_yup=True, export_animations=True,
          export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
          export_draco_position_quantization=14, export_draco_normal_quantization=10, export_draco_texcoord_quantization=12,
          export_image_format='JPEG')
try:
    bpy.ops.export_scene.gltf(**kw, export_animation_mode='SCENE', export_jpeg_quality=86)
except TypeError:
    bpy.ops.export_scene.gltf(**kw, export_animation_mode='SCENE')
print("RES exportado", salida, os.path.getsize(salida))
