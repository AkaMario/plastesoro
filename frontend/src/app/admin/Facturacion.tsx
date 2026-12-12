"use client";

import { useState } from "react";
import { Boton, Campo, Encabezado, Entrada, Tarjeta, useAccion } from "@/components/ui";
import { api } from "@/lib/api";
import { mutar, useConsulta } from "@/lib/consulta";
import { fecha } from "@/lib/formato";
import { Lectura, Tabla } from "./piezas";
import s from "./admin.module.css";

type Corrida = { period: string; created: number };
type Registro = { id: string; actor_label: string; action: string; target_table: string; target_id: string | null; created_at: string };

export function Facturacion() {
  const [periodo, setPeriodo] = useState("");
  const [corrida, setCorrida] = useState<Corrida | null>(null);
  const ejecutar = useAccion(async () => {
    setCorrida(await api.post<Corrida>("/billing/run-monthly", { period: periodo }));
    mutar("/billing");
    mutar("/admin/actions");
  });

  return (
    <div className={s.pila}>
      <Encabezado titulo="Facturación mensual" />
      <Tarjeta titulo="Generar cargos mensuales">
        <form className={s.formulario} onSubmit={(e) => { e.preventDefault(); void ejecutar.ejecutar(); }}>
          <Campo etiqueta="Periodo (AAAA-MM)" ayuda="Se genera un cargo por cada garita elegible para el periodo. Puedes volver a ejecutarlo sin duplicar cargos.">
            <Entrada type="month" required pattern="[0-9]{4}-(0[1-9]|1[0-2])" value={periodo} onChange={(e) => setPeriodo(e.target.value)} />
          </Campo>
          <div><Boton type="submit" cargando={ejecutar.enviando} disabled={!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)}>Generar cargos</Boton></div>
          {corrida && <output>Periodo {corrida.period} · {corrida.created} {corrida.created === 1 ? "cargo nuevo" : "cargos nuevos"}.</output>}
        </form>
      </Tarjeta>
    </div>
  );
}

export function Bitacora() {
  const acciones = useConsulta<Registro[]>("/admin/actions", { cadaMs: 15000 });
  return (
    <div className={s.pila}>
      <Encabezado titulo="Bitácora de operación" />
      <Tarjeta titulo="Acciones administrativas recientes">
        <Lectura consulta={acciones}>{(datos) => datos.length ? (
          <Tabla columnas={["Fecha", "Acción", "Actor", "Recurso"]}>
            {datos.map((a) => <tr key={a.id}><td>{fecha(a.created_at)}</td><td>{a.action}</td>
              <td>{a.actor_label}</td><td>{a.target_table}{a.target_id && <><br />{a.target_id}</>}</td></tr>)}
          </Tabla>
        ) : <p>Todavía no se han registrado acciones administrativas.</p>}</Lectura>
      </Tarjeta>
    </div>
  );
}
