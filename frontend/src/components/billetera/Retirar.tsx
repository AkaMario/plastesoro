"use client";
// Pedir un retiro: monto (con atajos), medio de pago y confirmación. POST /users/:id/payouts.
// La API exige identidad verificada y saldo retirable; aquí se avisa antes para no fallar a ciegas.
import Link from "next/link";
import { useState } from "react";
import { CheckCircle2, CreditCard, ShieldCheck } from "lucide-react";
import { api, nuevaClave } from "@/lib/api";
import { mutar, useConsulta } from "@/lib/consulta";
import { useUsuario } from "@/lib/sesion";
import { MEDIO_NOMBRE, cop } from "@/lib/formato";
import type { Billetera, MedioPago, Retiro } from "@/lib/tipos";
import { Boton, BotonLink, CajaError, Cifra, Encabezado, Esqueleto, Tarjeta, Vacio, useAccion } from "@/components/ui";
import s from "./billetera.module.css";

export default function Retirar({ base }: { base: string }) {
  const u = useUsuario();
  const billetera = useConsulta<Billetera>(`/users/${u.id}/wallet`);
  const medios = useConsulta<MedioPago[]>(`/users/${u.id}/payout-methods`);
  const [monto, setMonto] = useState("");
  const [medio, setMedio] = useState<string | null>(null);
  const [clave] = useState(nuevaClave);
  const [hecho, setHecho] = useState<Retiro | null>(null);
  const pedir = useAccion((cuerpo: { amountCop: number; methodId: string }) => api.post<Retiro>(`/users/${u.id}/payouts`, cuerpo, clave));

  const max = billetera.datos?.retirableCop ?? 0;
  const valor = Math.floor(Number(monto.replace(/\D/g, "")) || 0);
  const elegido = medio ?? medios.datos?.[0]?.id ?? null;
  const errorMonto = valor > max ? `Máximo ${cop(max)}` : valor > 0 && valor < 1000 ? "El mínimo es $1.000" : null;

  if (hecho)
    return (
      <div className={s.exito}>
        <CheckCircle2 size={56} />
        <h1>Retiro solicitado</h1>
        <p>
          Pediste <strong>{cop(hecho.amount_cop)}</strong>. Te avisamos en notificaciones cuando llegue.
        </p>
        <BotonLink href={`${base}/billetera`} ancho tamano="grande">
          Volver a la billetera
        </BotonLink>
      </div>
    );

  return (
    <div className={s.pila}>
      <Encabezado titulo="Retirar" volver={{ href: `${base}/billetera`, texto: "Billetera" }} />

      {!u.verified && (
        <Tarjeta className={s.bloqueo}>
          <Vacio icono={<ShieldCheck size={22} />} titulo="Primero verifica tu identidad" texto="Por seguridad, solo pagamos a cuentas de personas verificadas. Toma un minuto.">
            <BotonLink href={`${base}/verificacion`}>Verificar ahora</BotonLink>
          </Vacio>
        </Tarjeta>
      )}

      <Tarjeta>
        <span className={s.etiqueta}>¿Cuánto quieres retirar?</span>
        <div className={s.monto} data-error={!!errorMonto || undefined}>
          <span>$</span>
          <input
            inputMode="numeric"
            value={valor ? valor.toLocaleString("es-CO") : ""}
            onChange={(e) => setMonto(e.target.value)}
            placeholder="0"
            aria-label="Monto en pesos"
          />
        </div>
        <p className={s.disponible}>
          {billetera.datos ? (
            <>
              Disponible para retirar: <strong>{cop(max)}</strong>
            </>
          ) : (
            <Esqueleto alto={14} ancho={180} />
          )}
          {errorMonto && <em> · {errorMonto}</em>}
        </p>
        <div className={s.chips}>
          {[0.25, 0.5, 1].map((f) => (
            <button key={f} type="button" onClick={() => setMonto(String(Math.floor(max * f)))} disabled={!max}>
              {f === 1 ? "Todo" : `${f * 100}%`}
            </button>
          ))}
        </div>
      </Tarjeta>

      <Tarjeta titulo="¿A dónde?" accion={<Link href={`${base}/billetera/medios`}>Administrar</Link>}>
        {medios.cargando ? (
          <Esqueleto alto={60} />
        ) : medios.datos?.length ? (
          <div className={s.medios} role="radiogroup" aria-label="Medio de pago">
            {medios.datos.map((m) => (
              <button key={m.id} type="button" role="radio" aria-checked={m.id === elegido} onClick={() => setMedio(m.id)} className={s.medio}>
                <span className={s.medioLogo} data-tipo={m.type}>
                  {MEDIO_NOMBRE[m.type].slice(0, 1)}
                </span>
                <span>
                  <strong>{MEDIO_NOMBRE[m.type]}</strong>
                  <small>
                    {m.holder_name} · {m.destination_masked}
                  </small>
                </span>
                <i />
              </button>
            ))}
          </div>
        ) : (
          <Vacio icono={<CreditCard size={22} />} titulo="Sin medios de pago" texto="Agrega tu Nequi, Daviplata o cuenta para recibir el dinero.">
            <BotonLink href={`${base}/billetera/medios`} variante="secundario">
              Agregar medio
            </BotonLink>
          </Vacio>
        )}
      </Tarjeta>

      <CajaError error={pedir.error ? new Error(pedir.error) : null} titulo="No se pudo pedir el retiro" />

      <div className={s.resumen}>
        <span>Vas a recibir</span>
        <Cifra className={s.resumenCifra}>{cop(valor)}</Cifra>
      </div>
      <Boton
        tamano="grande"
        ancho
        variante="acento"
        disabled={!u.verified || !valor || !!errorMonto || !elegido}
        cargando={pedir.enviando}
        onClick={async () => {
          const r = await pedir.ejecutar({ amountCop: valor, methodId: elegido! });
          if (r) {
            mutar(`/users/${u.id}/`);
            setHecho(r);
          }
        }}
      >
        Confirmar retiro
      </Boton>
    </div>
  );
}
