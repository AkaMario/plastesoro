"use client";

import { Activity, RefreshCw } from "lucide-react";
import { Boton, Encabezado, Insignia } from "@/components/ui";
import { useConsulta } from "@/lib/consulta";
import { Lectura, type Salud } from "./piezas";
import s from "./admin.module.css";

export default function EstadoSistema() {
  const salud = useConsulta<Salud>("/health", { cadaMs: 15000 });
  return (
    <div className={s.pila}>
      <Encabezado titulo="Estado del sistema" accion={
        <Boton variante="secundario" icono={<RefreshCw size={16} />} cargando={salud.refrescando} onClick={salud.recargar}>
          Actualizar
        </Boton>
      } />
      <Lectura consulta={salud}>{(d) => (
        <section className={s.estado}>
          <div className={s.estadoTitulo}>
            <Activity size={26} aria-hidden />
            <h2>API de Plastesoro</h2>
            <Insignia punto tono={d.status === "ok" ? "exito" : "aviso"}>{d.status === "ok" ? "Operativa" : d.status}</Insignia>
          </div>
          <dl className={s.indicadores}>
            <div><dt>Base de datos</dt><dd>{d.db.latencyMs} ms</dd><dd>PostGIS {d.db.postgis} · migración {d.db.migration}</dd></div>
            <div><dt>Cola de tareas</dt><dd>{d.queue === "inline" ? "En línea" : d.queue}</dd></div>
            <div><dt>MQTT</dt><dd>{d.mqtt === "configured" ? "Configurado" : "Desactivado"}</dd></div>
            <div><dt>Autenticación</dt><dd>{d.auth === "enabled" ? "Activada" : "Desactivada"}</dd></div>
            <div><dt>Retiros</dt><dd>{d.payouts.provider} · {d.payouts.live ? "En vivo" : "Pruebas"}</dd></div>
          </dl>
        </section>
      )}</Lectura>
    </div>
  );
}
