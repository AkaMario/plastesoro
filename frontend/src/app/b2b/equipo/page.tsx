"use client";
// Equipo de la empresa: conductores y operadores de flota. La empresa solo puede crear esos dos roles.
import { useState } from "react";
import { BadgeCheck, Plus, UserPlus } from "lucide-react";
import { api } from "@/lib/api";
import { mutar } from "@/lib/consulta";
import { ROL_NOMBRE, fecha } from "@/lib/formato";
import { useSesion } from "@/lib/sesion";
import { Avatar, Boton, CajaError, Campo, Encabezado, Entrada, Esqueleto, Hoja, Insignia, Segmentos, Tarjeta, useAccion } from "@/components/ui";
import { usePersonal } from "@/components/b2b/useNombres";
import c from "@/components/consola/consola.module.css";
import s from "@/components/b2b/b2b.module.css";

export default function Equipo() {
  const { usuario } = useSesion();
  const personal = usePersonal();
  const [hoja, setHoja] = useState(false);
  const lista = personal.datos ?? [];
  return (
    <div className={c.pila}>
      <Encabezado
        titulo="Equipo"
        sub="Quienes operan tus canecas y tu flota. Cada uno entra con su propio usuario."
        accion={
          usuario?.role === "B2B_ADMIN" && (
            <Boton icono={<UserPlus size={17} />} onClick={() => setHoja(true)}>
              Invitar persona
            </Boton>
          )
        }
      />
      <CajaError error={personal.error} reintentar={personal.recargar} />
      <Tarjeta relleno={false} className={c.tarjetaTabla}>
        {personal.cargando ? (
          <div className={c.relleno}>
            <Esqueleto alto={200} />
          </div>
        ) : (
          <div className={c.tablaCaja}>
            <table className={c.tabla}>
              <thead>
                <tr>
                  <th>Persona</th>
                  <th>Rol</th>
                  <th>Contacto</th>
                  <th>Verificación</th>
                  <th>Disponible</th>
                  <th>Desde</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                        <Avatar nombre={u.full_name} tamano={30} />
                        <strong>{u.full_name}</strong>
                      </span>
                    </td>
                    <td>{ROL_NOMBRE[u.role]}</td>
                    <td className={c.tenue}>{u.email ?? u.phone ?? "—"}</td>
                    <td>
                      {u.verified ? (
                        <Insignia tono="exito">
                          <BadgeCheck size={13} /> Verificado
                        </Insignia>
                      ) : (
                        <Insignia tono="aviso">Pendiente</Insignia>
                      )}
                    </td>
                    <td>{u.role === "DRIVER" ? <Insignia tono={u.available ? "exito" : "neutro"} punto>{u.available ? "En turno" : "Fuera"}</Insignia> : <span className={c.tenue}>—</span>}</td>
                    <td className={c.tenue}>{fecha(u.created_at, false)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {lista.length === 0 && <p className={c.tablaVacia}>Aún no hay personas en tu equipo.</p>}
          </div>
        )}
      </Tarjeta>
      <HojaPersona abierta={hoja} onCerrar={() => setHoja(false)} />
    </div>
  );
}

function HojaPersona({ abierta, onCerrar }: { abierta: boolean; onCerrar: () => void }) {
  const [rol, setRol] = useState<"DRIVER" | "FLEET_OPERATOR">("DRIVER");
  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [tel, setTel] = useState("");
  const crear = useAccion(
    async () => {
      await api.post("/users", { role: rol, fullName: nombre.trim(), ...(correo.trim() ? { email: correo.trim() } : {}), ...(tel.trim() ? { phone: tel.trim() } : {}) });
      mutar("/users");
      setNombre("");
      setCorreo("");
      setTel("");
      onCerrar();
    },
    { ok: "Persona agregada. Debe verificar su identidad antes de recibir pagos." },
  );
  return (
    <Hoja abierta={abierta} onCerrar={onCerrar} titulo="Invitar persona">
      <div className={s.form}>
        <Segmentos
          etiqueta="Rol"
          valor={rol}
          onCambio={setRol}
          opciones={[
            { valor: "DRIVER", texto: "Conductor" },
            { valor: "FLEET_OPERATOR", texto: "Operador de flota" },
          ]}
        />
        <Campo etiqueta="Nombre completo">
          <Entrada value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </Campo>
        <div className={s.fila2}>
          <Campo etiqueta="Correo">
            <Entrada type="email" value={correo} onChange={(e) => setCorreo(e.target.value)} />
          </Campo>
          <Campo etiqueta="Celular">
            <Entrada type="tel" value={tel} onChange={(e) => setTel(e.target.value)} />
          </Campo>
        </div>
        <Boton ancho icono={<Plus size={17} />} disabled={nombre.trim().length < 2} cargando={crear.enviando} onClick={() => crear.ejecutar()}>
          Agregar al equipo
        </Boton>
      </div>
    </Hoja>
  );
}
