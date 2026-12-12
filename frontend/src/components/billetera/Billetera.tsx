"use client";
// Billetera (reciclador y driver): saldo, movimientos del ledger y retiros.
import Link from "next/link";
import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight, ChevronRight, CreditCard, Landmark, ReceiptText } from "lucide-react";
import { api } from "@/lib/api";
import { mutar, useConsulta } from "@/lib/consulta";
import { useUsuario } from "@/lib/sesion";
import { MEDIO_NOMBRE, MOVIMIENTO, RETIRO_ESTADO, cop, fecha } from "@/lib/formato";
import type { Billetera as TBilletera, Movimiento, Retiro } from "@/lib/tipos";
import { Boton, CajaError, Encabezado, Esqueleto, Fila, Insignia, Lista, Segmentos, Tarjeta, Vacio, useAccion } from "@/components/ui";
import { TarjetaSaldo } from "@/components/reciclador/piezas";
import s from "./billetera.module.css";

const CUENTA: Record<string, string> = { EN_VALIDACION: "En validación", ADELANTO: "Adelanto", DISPONIBLE: "Disponible" };

export default function Billetera({ base }: { base: string }) {
  const u = useUsuario();
  const [vista, setVista] = useState<"movimientos" | "retiros">("movimientos");
  const billetera = useConsulta<TBilletera>(`/users/${u.id}/wallet`, { cadaMs: 15000 });

  return (
    <div className={s.pila}>
      <Encabezado titulo="Billetera" sub="Tu dinero pasa por validación, adelanto y disponible." />
      <CajaError error={billetera.error} reintentar={billetera.recargar} />

      <div className={s.columnas}>
        <div className={s.columna}>
          <TarjetaSaldo billetera={billetera.datos} base={base} />

          <Link href={`${base}/billetera/medios`} className={s.atajo}>
            <span>
              <CreditCard size={19} />
            </span>
            <strong>Medios de pago</strong>
            <small>Nequi, Daviplata, banco o Bre-B</small>
            <ChevronRight size={18} />
          </Link>
        </div>

        <div className={s.columna}>
          <Segmentos
            etiqueta="Ver"
            valor={vista}
            onCambio={setVista}
            opciones={[
              { valor: "movimientos", texto: "Movimientos" },
              { valor: "retiros", texto: "Retiros" },
            ]}
          />
          {vista === "movimientos" ? <Movimientos /> : <Retiros />}
        </div>
      </div>
    </div>
  );
}

function Movimientos() {
  const u = useUsuario();
  const { datos, error, cargando, recargar } = useConsulta<Movimiento[]>(`/users/${u.id}/ledger?limit=60`, { cadaMs: 20000 });
  if (error) return <CajaError error={error} reintentar={recargar} />;
  return (
    <Tarjeta>
      {cargando ? (
        <Esqueleto alto={220} />
      ) : datos?.length ? (
        <Lista>
          {datos.map((m, i) => {
            const entra = Number(m.amount_cop) >= 0;
            return (
              <Fila
                key={`${m.transaction_id}-${m.account_kind}-${i}`}
                icono={entra ? <ArrowDownLeft size={18} color="var(--exito)" /> : <ArrowUpRight size={18} color="var(--texto-2)" />}
                titulo={MOVIMIENTO[m.type] ?? m.type}
                sub={`${CUENTA[m.account_kind] ?? m.account_kind} · ${fecha(m.created_at)}`}
                derecha={<span style={{ color: entra ? "var(--exito)" : "var(--texto)" }}>{(entra ? "+" : "−") + cop(Math.abs(Number(m.amount_cop)))}</span>}
              />
            );
          })}
        </Lista>
      ) : (
        <Vacio icono={<ReceiptText size={22} />} titulo="Sin movimientos" texto="Cuando deposites, aquí verás cada peso: retenido, adelantado y liberado." />
      )}
    </Tarjeta>
  );
}

function Retiros() {
  const u = useUsuario();
  const { datos, error, cargando, recargar } = useConsulta<Retiro[]>(`/users/${u.id}/payouts`, { cadaMs: 10000 });
  const cancelar = useAccion((id: string) => api.post(`/payouts/${id}/cancel`), { ok: "Retiro cancelado. El saldo volvió a tu billetera." });
  if (error) return <CajaError error={error} reintentar={recargar} />;
  return (
    <Tarjeta>
      {cargando ? (
        <Esqueleto alto={160} />
      ) : datos?.length ? (
        <Lista>
          {datos.map((r) => {
            const e = RETIRO_ESTADO[r.status];
            return (
              <Fila
                key={r.id}
                icono={<Landmark size={18} />}
                titulo={cop(r.amount_cop)}
                sub={`${r.method_type ? MEDIO_NOMBRE[r.method_type] : "Retiro"} ${r.destination_masked ?? ""} · ${fecha(r.created_at)}${r.failure_reason ? ` · ${r.failure_reason}` : ""}`}
                derecha={
                  <>
                    <Insignia tono={e?.tono} punto>
                      {e?.etiqueta ?? r.status}
                    </Insignia>
                    {r.status === "REQUESTED" && (
                      <Boton
                        variante="fantasma"
                        tamano="chico"
                        cargando={cancelar.enviando}
                        onClick={async () => {
                          if (await cancelar.ejecutar(r.id)) {
                            mutar(`/users/${u.id}/`);
                          }
                        }}
                      >
                        Cancelar
                      </Boton>
                    )}
                  </>
                }
              />
            );
          })}
        </Lista>
      ) : (
        <Vacio icono={<Landmark size={22} />} titulo="Aún no has retirado" texto="Cuando tengas saldo para retirar, pídelo a tu Nequi, Daviplata o cuenta." />
      )}
    </Tarjeta>
  );
}
