"use client";
// Todos mis depósitos con el estado de su lote (toca uno para seguirlo).
import { useState } from "react";
import { Recycle } from "lucide-react";
import { useUsuario } from "@/lib/sesion";
import { useConsulta } from "@/lib/consulta";
import { cop, peso } from "@/lib/formato";
import type { Deposito } from "@/lib/tipos";
import { CajaError, Encabezado, Esqueleto, Lista, Segmentos, Tarjeta, Vacio } from "@/components/ui";
import { FilaDeposito, useLotes } from "@/components/reciclador/piezas";
import s from "../app.module.css";

export default function Depositos() {
  const u = useUsuario();
  const [filtro, setFiltro] = useState<"todos" | "aceptados" | "rechazados">("todos");
  const { datos, error, cargando, recargar } = useConsulta<Deposito[]>(`/deposits?userId=${u.id}&limit=100`, { cadaMs: 20000 });
  const lista = (datos ?? []).filter((d) => (filtro === "todos" ? true : filtro === "aceptados" ? d.accepted : !d.accepted));
  const lotes = useLotes(lista.slice(0, 40).map((d) => d.lot_id), 30000);
  const aceptados = (datos ?? []).filter((d) => d.accepted);
  const gramos = aceptados.reduce((a, d) => a + Number(d.weight_g ?? 0), 0);
  const valor = aceptados.reduce((a, d) => a + Number(d.value_cop), 0);

  return (
    <div className={s.pila}>
      <Encabezado titulo="Mis depósitos" volver={{ href: "/app", texto: "Inicio" }} />
      <div className={s.resumen3}>
        <div>
          <span>Envases</span>
          <strong>{aceptados.length}</strong>
        </div>
        <div>
          <span>Reciclado</span>
          <strong>{peso(gramos)}</strong>
        </div>
        <div>
          <span>Valor</span>
          <strong>{cop(valor)}</strong>
        </div>
      </div>
      <Segmentos
        etiqueta="Filtro"
        valor={filtro}
        onCambio={setFiltro}
        opciones={[
          { valor: "todos", texto: "Todos" },
          { valor: "aceptados", texto: "Aceptados" },
          { valor: "rechazados", texto: "Rechazados" },
        ]}
      />
      <CajaError error={error} reintentar={recargar} />
      <Tarjeta>
        {cargando ? (
          <Esqueleto alto={260} />
        ) : lista.length ? (
          <Lista>
            {lista.map((d) => (
              <FilaDeposito key={d.id} d={d} lote={d.lot_id ? lotes[d.lot_id] : undefined} base="/app" />
            ))}
          </Lista>
        ) : (
          <Vacio icono={<Recycle size={22} />} titulo="Nada por aquí" texto="Cuando deposites en una caneca, cada envase aparece en esta lista." />
        )}
      </Tarjeta>
    </div>
  );
}
