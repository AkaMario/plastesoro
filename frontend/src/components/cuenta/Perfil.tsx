"use client";
// Perfil: datos personales (PATCH /users/:id), confianza, verificación y cambio de usuario.
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  BadgeCheck,
  ChevronRight,
  CreditCard,
  LogOut,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { api } from "@/lib/api";
import { useSesion, useUsuario } from "@/lib/sesion";
import { ROL_NOMBRE, fecha } from "@/lib/formato";
import {
  Avatar,
  Boton,
  Campo,
  Entrada,
  Fila,
  Insignia,
  Lista,
  Tarjeta,
  useAccion,
} from "@/components/ui";
import s from "./cuenta.module.css";

export default function Perfil({
  base,
  conBilletera = true,
}: {
  base: string;
  conBilletera?: boolean;
}) {
  const u = useUsuario();
  const { salir, refrescar } = useSesion();
  const router = useRouter();
  const [nombre, setNombre] = useState(u.full_name);
  const [telefono, setTelefono] = useState(u.phone ?? "");
  const [correo, setCorreo] = useState(u.email ?? "");
  const guardar = useAccion((c: object) => api.patch(`/users/${u.id}`, c), {
    ok: "Datos guardados",
  });
  const cambio =
    nombre.trim() !== u.full_name ||
    telefono.trim() !== (u.phone ?? "") ||
    correo.trim() !== (u.email ?? "");
  const confianza = Math.max(0, Math.min(100, Number(u.trust_score)));

  return (
    <div className={s.pila}>
      <section className={s.perfilCabeza}>
        <Avatar nombre={u.full_name} tamano={76} />
        <h1>{u.full_name}</h1>
        <div className={s.perfilInsignias}>
          <Insignia tono="marca">{ROL_NOMBRE[u.role]}</Insignia>
          {u.verified ? (
            <Insignia tono="exito">
              <BadgeCheck size={13} /> Verificado
            </Insignia>
          ) : (
            <Insignia tono="aviso">Sin verificar</Insignia>
          )}
        </div>
        <small>Desde {fecha(u.created_at, false)}</small>
      </section>

      <Tarjeta titulo="Nivel de confianza">
        <div className={s.confianza}>
          <div className={s.confianzaBarra}>
            <span style={{ width: `${confianza}%` }} />
            {u.role === "CITIZEN" && (
              <i style={{ left: "70%" }} title="Mínimo para adelantos" />
            )}
          </div>
          <strong>{confianza}</strong>
        </div>
        <p className={s.nota}>
          {u.role !== "CITIZEN"
            ? "Sube con entregas completas y precintos que coinciden; baja con rechazos y disputas."
            : confianza >= 70
              ? "Recibes adelanto del 60 % apenas depositas. Mantenlo depositando plástico limpio."
              : "Con 70 puntos o más recibes adelanto del 60 % al depositar. Sube depositando plástico limpio y sin rechazos."}
        </p>
      </Tarjeta>

      <Tarjeta titulo="Tus datos">
        <form
          className={s.form}
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await guardar.ejecutar({
              fullName: nombre.trim(),
              phone: telefono.trim() || undefined,
              email: correo.trim() || undefined,
            });
            if (r) await refrescar();
          }}
        >
          <Campo etiqueta="Nombre">
            <Entrada
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              autoComplete="name"
            />
          </Campo>
          <Campo etiqueta="Celular">
            <Entrada
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              inputMode="tel"
              placeholder="+57 300 000 0000"
              autoComplete="tel"
            />
          </Campo>
          <Campo etiqueta="Correo">
            <Entrada
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              type="email"
              placeholder="tu@correo.com"
              autoComplete="email"
            />
          </Campo>
          <Boton
            type="submit"
            variante="secundario"
            disabled={!cambio || nombre.trim().length < 2}
            cargando={guardar.enviando}
          >
            Guardar cambios
          </Boton>
        </form>
      </Tarjeta>

      <Tarjeta relleno={false} className={s.menu}>
        <Lista>
          <Fila
            href={`${base}/verificacion`}
            icono={
              u.verified ? <ShieldCheck size={18} /> : <ShieldAlert size={18} />
            }
            titulo="Verificación de identidad"
            sub={u.verified ? "Aprobada" : "Necesaria para retirar"}
            derecha={<ChevronRight size={18} />}
          />
          {conBilletera && (
            <Fila
              href={`${base}/billetera/medios`}
              icono={<CreditCard size={18} />}
              titulo="Medios de pago"
              sub="Nequi, Daviplata, banco o Bre-B"
              derecha={<ChevronRight size={18} />}
            />
          )}
          <Fila
            onClick={() => {
              salir();
              router.replace("/entrar");
            }}
            icono={<LogOut size={18} />}
            titulo="Cambiar de usuario"
            sub="Volver al selector de la demo"
          />
        </Lista>
      </Tarjeta>
    </div>
  );
}
