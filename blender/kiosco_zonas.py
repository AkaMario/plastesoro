# Clasifica cada cara del cuarto por zona (centroide y normal en mundo) -> material_index.
import bpy, numpy as np
ZONAS = ["Piso","Paredes","Letrero","Mapa","Estantes","Vitrina","Mostrador","Equipos","Cajera","Cliente","Caneca","Decoracion",
         "Cliente_PiernaIzq","Cliente_PiernaDer","Cliente_Brazo"]
def clasificar(o):
    me=o.data; n=len(me.polygons)
    c=np.zeros(n*3); me.polygons.foreach_get("center",c); c=c.reshape(-1,3)
    nr=np.zeros(n*3); me.polygons.foreach_get("normal",nr); nr=nr.reshape(-1,3)
    M=np.array(o.matrix_world); w=(np.c_[c,np.ones(n)]@M.T)[:,:3]
    nw=nr@np.array(o.matrix_world.to_3x3()).T
    x,y,z=w[:,0],w[:,1],w[:,2]; nx,ny,nz=nw[:,0],nw[:,1],nw[:,2]
    D=ZONAS.index("Decoracion"); idx=np.full(n,D)
    def poner(mask,nombre): idx[mask&(idx==D)]=ZONAS.index(nombre)
    B=lambda a,lo,hi:(a>lo)&(a<hi)
    # la persona que llega (se anima caminando): sin el frente del mostrador ni las baldosas del piso
    frente_mostrador=(y>-0.236)&(z<-0.17)
    baldosa=(nz>0.85)&(z<-0.455)
    cliente=B(x,0.17,0.53)&B(y,-0.46,-0.16)&(z>-0.50)&~frente_mostrador&~baldosa
    # partes para la caminata: piernas (bajo la cadera) y el brazo que cuelga; el resto es el torso
    poner(cliente&(z<-0.30)&(x<0.315),"Cliente_PiernaIzq")
    poner(cliente&(z<-0.30)&(x>=0.315),"Cliente_PiernaDer")
    poner(cliente&(x<0.226)&B(z,-0.31,-0.06),"Cliente_Brazo")
    poner(cliente,"Cliente")
    poner(B(x,0.27,0.54)&B(y,0.11,0.45)&(z>-0.46),"Cajera")
    poner(B(x,0.74,0.98)&B(y,0.54,0.83)&B(z,-0.50,0.0),"Caneca")
    poner(z<-0.49,"Piso")
    pared=(x<-0.905)|(y>0.852)|(x>0.975)|(y<-0.875)|((y>0.836)&(ny<-0.85))|((x<-0.89)&(nx>0.85))
    poner(pared,"Paredes")
    poner((y>0.74)&(z>0.12)&(x>-0.35),"Letrero")
    poner((y>0.72)&B(x,0.28,0.96)&B(z,-0.32,0.12),"Mapa")
    poner(B(x,-0.02,0.97)&B(y,-0.26,0.50)&(z<-0.176),"Mostrador")
    poner(B(x,-0.02,0.97)&B(y,-0.26,0.50)&(z>=-0.176),"Equipos")
    poner((x<-0.55)&(y<0.50),"Estantes")
    poner((y>0.42)&B(x,-0.40,0.10)&(z<0.20),"Vitrina")
    poner(y>0.70,"Paredes")
    return idx
