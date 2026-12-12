"use client";
// Consulta pública de recibos (R-…) y bonos (B-…): estado, valor, vencimiento y mapa de dónde cobrar.
import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Search } from "lucide-react";
import { useConsulta } from "@/lib/consulta";
import { cop, fecha } from "@/lib/formato";
import type { Bono, Recibo } from "@/lib/tipos";
import { Boton, CajaError, Entrada, Esqueleto, Insignia } from "@/components/ui";
import Logo from "@/components/marca/Logo";
import Tiquete from "@/components/recibo/Tiquete";
import MapaCanje from "@/components/canje/MapaCanje";
import { normalizarCodigo } from "@/components/canje/Escaner";
import s from "./recibo.module.css";

const ESTADO_BONO: Record<Bono["status"], { t: string; tono: "exito" | "neutro" | "peligro" }> = {
  ISSUED: { t: "Vigente", tono: "exito" },
  REDEEMED: { t: "Usado", tono: "neutro" },
  EXPIRED: { t: "Vencido", tono: "peligro" },
};

export default function Consulta() {
  const params = useParams<{ codigo?: string }>();
  const router = useRouter();
  const codigo = params.codigo ? normalizarCodigo(decodeURIComponent(params.codigo)) : null;
  const esBono = codigo?.startsWith("B-");
  const recibo = useConsulta<Recibo>(codigo && !esBono ? `/receipts/${codigo}` : null);
  const bono = useConsulta<Bono>(codigo && esBono ? `/vouchers/${codigo}` : null);
  const [texto, setTexto] = useState("");
  const [malo, setMalo] = useState(false);

  return (
    <main className={s.pagina}>
      <header className={s.barra}>
        <Link href="/" aria-label="Plastesoro">
          <Logo tamano={28} className={s.logo} />
        </Link>
      </header>

      <section className={s.buscar}>
        <h1>Consulta tu recibo o bono</h1>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const c = normalizarCodigo(texto);
            setMalo(!c);
            if (c) router.push(`/recibo/${c}`);
          }}
        >
          <Entrada value={texto} onChange={(e) => setTexto(e.target.value.toUpperCase())} placeholder="R-XXXX-XXXX" aria-label="Código del recibo" className={s.entrada} />
          <Boton type="submit" icono={<Search size={16} />}>
            Consultar
          </Boton>
        </form>
        {(malo || (params.codigo && !codigo)) && <p className={s.error}>Ese código no tiene la forma R-XXXX-XXXX o B-XXXX-XXXX.</p>}
      </section>

      {codigo && (
        <section className={s.resultado}>
          <CajaError error={recibo.error ?? bono.error} titulo="No encontramos ese código" />
          {(recibo.cargando || bono.cargando) && <Esqueleto alto={360} ancho={300} radio={8} />}
          {recibo.datos && (
            <div className={s.par}>
              <Tiquete recibo={recibo.datos} />
              <div className={s.explica}>
                <h2>{recibo.datos.redeemable ? `Vale ${cop(recibo.datos.payoutCop)}` : recibo.datos.status === "REDEEMED" ? "Ya fue cobrado" : "Este recibo venció"}</h2>
                <p>
                  {recibo.datos.redeemable
                    ? `Llévalo a cualquier punto de canje antes del ${fecha(recibo.datos.expiresAt, false)}. ${recibo.datos.choice === "VOUCHER" ? "Te dan un bono para comercios aliados." : "Te pagan en efectivo."}`
                    : recibo.datos.status === "REDEEMED"
                      ? `Se cobró el ${fecha(recibo.datos.redeemedAt)}.`
                      : "Los recibos se cobran dentro de los 20 días siguientes a su impresión."}
                </p>
              </div>
            </div>
          )}
          {bono.datos && (
            <div className={s.explica}>
              <Insignia tono={ESTADO_BONO[bono.datos.status].tono}>{ESTADO_BONO[bono.datos.status].t}</Insignia>
              <h2>Bono {bono.datos.code} por {cop(bono.datos.valueCop)}</h2>
              <p>
                {bono.datos.redeemable
                  ? `Úsalo en un comercio aliado antes del ${fecha(bono.datos.expiresAt, false)}.`
                  : bono.datos.status === "REDEEMED"
                    ? `Usado el ${fecha(bono.datos.redeemedAt)}${bono.datos.merchantName ? ` en ${bono.datos.merchantName}` : ""}.`
                    : "Este bono venció."}
              </p>
            </div>
          )}
        </section>
      )}

      <section className={s.mapa}>
        <h2>Dónde cobrar y dónde usar los bonos</h2>
        <MapaCanje inicial={esBono ? "aliados" : "puntos"} />
      </section>
    </main>
  );
}
