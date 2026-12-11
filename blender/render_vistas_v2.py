# Vistas de revisión: frente, corte (como la imagen), trasera abierta y detalle.
import bpy, math, os
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "renders")
scn = bpy.context.scene; cam = scn.camera; O = bpy.data.objects
scn.render.resolution_x, scn.render.resolution_y = 800, 950
def shot(n, loc, rot, lens=55):
    cam.data.lens = lens; cam.location = loc; cam.rotation_euler = [math.radians(a) for a in rot]
    scn.render.filepath = os.path.join(OUT, n); bpy.ops.render.render(write_still=True)
def corte(on):
    for n in scn["objetos_con_vista_corte"].split(","):
        md = O[n].modifiers.get("Vista_Corte"); md.show_viewport = md.show_render = on
    for n in scn["objetos_ocultos_en_corte"].split(","):
        if n:
            O[n].hide_render = on
            for ch in O[n].children_recursive: ch.hide_render = on
def demo(v):
    for o in [O["Botella_Demo_Animacion"]] + list(O["Botella_Demo_Animacion"].children): o.hide_render = not v
scn.frame_set(1)
demo(False)
shot("1_frente.png", (-1.75, -3.35, 1.45), (84, 0, -27.5))
corte(True)
shot("2_corte.png", (1.35, -3.4, 1.45), (84, 0, 22))
corte(False)
scn.frame_set(165); demo(True)
shot("3_trasera_driver.png", (2.3, 3.2, 1.55), (80, 0, 145))
scn.frame_set(1); demo(False)
scn.render.resolution_x, scn.render.resolution_y = 1000, 800
shot("4_detalle_pantalla_boca.png", (-0.45, -1.45, 1.22), (90, 0, -16), 60)
scn.render.resolution_x, scn.render.resolution_y = 1000, 600
shot("5_detalle_logo.png", (-0.25, -1.25, 0.62), (85, 0, -11), 60)
