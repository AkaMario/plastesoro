# Corrige dos detalles de la animación de la caneca (idempotente):
#  1. La botella entraba girando de lado y su largo atravesaba el marco de la boca: ahora entra derecha
#     (eje a lo largo del túnel) hasta quedar adentro, y solo entonces gira hacia el tambor.
#  2. La canasta PET (0,54 m) era más ancha que la puerta trasera (0,465 m) y se salía por los lados al
#     sacarla: se angosta a 0,42 m (con sus botellas y etiqueta, que son hijas).
# Uso: blender -b blender/plastesoro_caneca.blend -P blender/corregir_animacion_caneca.py
import bpy

bot = bpy.data.objects["Botella_Demo_Animacion"]
# fotograma 14: la botella ya cruzó la boca (su cola queda detrás del frente, y = -0,306) sin girar
bot.location = (0.0, -0.17, 1.045)
bot.rotation_euler = (-1.5708, 0.0, 0.0)
bot.keyframe_insert("location", frame=14)
bot.keyframe_insert("rotation_euler", frame=14)
# al girar de lado (fotogramas 20-34) queda dentro del tambor (eje en x, centro x=-0,022, y=-0,23);
# antes quedaba corrida a x=-0,12 y una punta atravesaba la carcasa
for f in (20, 34):
    bpy.context.scene.frame_set(f)
    bot.location.x = -0.022
    bot.keyframe_insert("location", index=0, frame=f)
bpy.context.scene.frame_set(20)
bot.location.y = -0.23
bot.keyframe_insert("location", index=1, frame=20)

canasta = bpy.data.objects["Locker_1_PET"]
ANCHO_OBJETIVO = 0.42
ancho = canasta.dimensions.x
if ancho > ANCHO_OBJETIVO + 0.005:
    canasta.scale.x *= ANCHO_OBJETIVO / ancho
print("CANASTA", round(canasta.dimensions.x, 3))
bpy.ops.wm.save_mainfile()
