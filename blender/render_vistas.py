# Renderiza tres vistas de revisión: frente, interior (sin carcasa) y trasera con puerta y cajón abiertos.
import bpy, math, os
OUT = os.path.dirname(os.path.abspath(__file__))
scn = bpy.context.scene
scn.render.resolution_x, scn.render.resolution_y = 700, 800
cam = scn.camera
O = bpy.data.objects

def shot(name, loc, rot):
    cam.location = loc; cam.rotation_euler = [math.radians(a) for a in rot]
    scn.render.filepath = os.path.join(OUT, "vistas", name)
    bpy.ops.render.render(write_still=True)

shot("1_frente.png", (2.3, -3.6, 1.55), (84, 0, 32.5))
# interior: oculta la carcasa exterior
oc = ["Cuerpo_Carcasa", "Franja_Verde", "Panel_Frontal_Inferior", "Puerta_Trasera", "Logo_Flechas_Reciclaje", "Logo_Texto_Plastesoro",
      "Logo_Garita_Torre", "Logo_Garita_Cornisa", "Logo_Garita_Ventana", "Logo_Garita_Cupula", "Boca_Marco", "Nervadura_Lateral_D_32", "Nervadura_Lateral_D_62"]
for n in oc:
    o = O[n]; o.hide_render = True
    for ch in o.children_recursive: ch.hide_render = True
shot("2_interior.png", (2.6, -2.6, 1.6), (78, 0, 45))
for n in oc:
    o = O[n]; o.hide_render = False
    for ch in o.children_recursive: ch.hide_render = False
O["Puerta_Trasera"].rotation_euler.z = math.radians(100)
O["Locker_2_HDPE"].location.y += 0.30
shot("3_trasera.png", (2.4, 3.4, 1.5), (82, 0, 145))

O["Puerta_Trasera"].rotation_euler.z = 0
O["Locker_2_HDPE"].location.y -= 0.30
scn.render.resolution_x, scn.render.resolution_y = 900, 700
shot("4_detalle_frente.png", (0.55, -1.55, 1.42), (88, 0, 19))
