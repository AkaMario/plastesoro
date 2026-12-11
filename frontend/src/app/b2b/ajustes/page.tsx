"use client";
// Ajustes de la empresa: razón social, NIT y si usa flota propia. El precio por kg lo pacta la
// plataforma (solo PLATFORM_ADMIN lo cambia).
import { useState } from "react";
import { Save } from "lucide-react";
import { api } from "@/lib/api";
import { mutar, useConsulta } from "@/lib/consulta";
import { cop, fecha } from "@/lib/formato";
import type { Organizacion } from "@/lib/tipos";
import { Boton, CajaError, Campo, Encabezado, Entrada, Esqueleto, Tarjeta, useAccion } from "@/components/ui";
import { useOrgId } from "@/components/b2b/piezas";
import c from "@/components/consola/consola.module.css";
import s from "@/components/b2b/b2b.module.css";

export default function Ajustes() {
  const org = useOrgId();
  const o = useConsulta<Organizacion>(`/organizations/${org}`);
  return (
    <div className={c.pila}>
      <Encabezado titulo="Ajustes" sub="Datos de tu empresa como aparecen en facturas y certificados." />
      <CajaError error={o.error} reintentar={o.recargar} />
      {o.cargando && <Esqueleto alto={260} radio={20} />}
      {o.datos && <Formulario key={o.datos.id} o={o.datos} />}
    </div>
  );
}

function Formulario({ o }: { o: Organizacion }) {
  const [nombre, setNombre] = useState(o.name);
  const [nit, setNit] = useState(o.nit ?? "");
  const [flota, setFlota] = useState(o.uses_own_fleet);
  const guardar = useAccion(
    async () => {
      await api.patch(`/organizations/${o.id}`, { name: nombre.trim(), ...(nit.trim() ? { nit: nit.trim() } : {}), usesOwnFleet: flota });
      mutar(`/organizations/${o.id}`);
    },
    { ok: "Cambios guardados" },
  );
  const cambio = nombre.trim() !== o.name || nit.trim() !== (o.nit ?? "") || flota !== o.uses_own_fleet;
  return (
    <div className={c.columnas}>
      <Tarjeta titulo="Empresa">
        <div className={s.form}>
          <div className={s.fila2}>
            <Campo etiqueta="Razón social">
              <Entrada value={nombre} onChange={(e) => setNombre(e.target.value)} />
            </Campo>
            <Campo etiqueta="NIT">
              <Entrada value={nit} onChange={(e) => setNit(e.target.value)} className={c.mono} />
            </Campo>
          </div>
          <label className={s.check}>
            <input type="checkbox" checked={flota} onChange={(e) => setFlota(e.target.checked)} />
            Usamos flota propia: las recolecciones de nuestras canecas van primero a nuestros conductores
          </label>
          <div>
            <Boton icono={<Save size={17} />} disabled={!cambio || nombre.trim().length < 2} cargando={guardar.enviando} onClick={() => guardar.ejecutar()}>
              Guardar cambios
            </Boton>
          </div>
        </div>
      </Tarjeta>
      <Tarjeta titulo="Contrato">
        <dl className={s.datos}>
          <div>
            <dt>Precio por kg</dt>
            <dd>{cop(o.price_per_kg_cop)}</dd>
          </div>
          <div>
            <dt>Cliente desde</dt>
            <dd>{fecha(o.created_at, false)}</dd>
          </div>
        </dl>
        <p className={c.tenue} style={{ margin: "14px 0 0" }}>
          El precio por kg lo pacta Plastesoro contigo. Para cambiarlo, escríbele a tu contacto comercial.
        </p>
      </Tarjeta>
    </div>
  );
}
