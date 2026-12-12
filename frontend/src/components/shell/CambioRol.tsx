"use client";
// Botón «Demo» de las barras: cambia de usuario sin pasar por /entrar, para mostrar el mismo lote
// desde varios roles en una presentación. Solo existe mientras el login está apagado.
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Repeat } from "lucide-react";
import { useSesion, useUsuario } from "@/lib/sesion";
import { PUERTAS, USUARIOS_DEMO, ZONA } from "@/lib/demo";
import { ROL_NOMBRE } from "@/lib/formato";
import { Avatar, Hoja, useAviso } from "@/components/ui";
import s from "./shell.module.css";

export default function CambioRol() {
  const actual = useUsuario();
  const { entrar, loginReal } = useSesion();
  const router = useRouter();
  const avisar = useAviso();
  const [abierta, setAbierta] = useState(false);
  const [cambiando, setCambiando] = useState<string | null>(null);

  async function cambiar(id: string) {
    setCambiando(id);
    try {
      const u = await entrar(id);
      setAbierta(false);
      router.push(ZONA[u.role]);
    } catch {
      avisar("No pudimos cambiar de usuario", "error");
    } finally {
      setCambiando(null);
    }
  }

  // Con login real cada quien entra con su cuenta: no hay cambio rápido de usuario.
  if (loginReal) return null;

  const lista = PUERTAS.flatMap((p) => USUARIOS_DEMO.filter((u) => p.roles.includes(u.rol)).map((u) => ({ ...u, puerta: p })));

  return (
    <>
      <button type="button" className={s.demoChip} onClick={() => setAbierta(true)} title="Cambiar de usuario (modo demo)">
        <Repeat size={13} /> Demo
      </button>
      <Hoja abierta={abierta} onCerrar={() => setAbierta(false)} titulo="Ver como otro rol">
        <div className={s.cambio}>
          <p>Todos trabajan sobre los mismos lotes: cambia de rol para seguir un envase de punta a punta.</p>
          {lista.map((u) => (
            <button
              key={u.id}
              type="button"
              className={s.cambioFila}
              aria-current={u.id === actual.id}
              disabled={!!cambiando || u.id === actual.id}
              onClick={() => cambiar(u.id)}
            >
              <Avatar nombre={u.nombre} tamano={34} />
              <span>
                <strong>{u.nombre}</strong>
                <small>
                  {ROL_NOMBRE[u.rol]}
                  {!u.puerta.lista && " · en construcción"}
                </small>
              </span>
              <code>{u.id === actual.id ? "estás aquí" : cambiando === u.id ? "entrando…" : ZONA[u.rol]}</code>
            </button>
          ))}
          <div className={s.cambioPie}>
            <Link href="/garita" onClick={() => setAbierta(false)}>
              Pantalla de la garita →
            </Link>
            <Link href="/entrar" onClick={() => setAbierta(false)}>
              Todas las puertas →
            </Link>
          </div>
        </div>
      </Hoja>
    </>
  );
}
