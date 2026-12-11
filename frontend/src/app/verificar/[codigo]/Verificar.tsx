"use client";
// Certificado Ley REP verificable: la API recalcula el hash del contenido y lo compara con el sellado.
import { useParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, Printer, ShieldAlert } from "lucide-react";
import { useConsulta } from "@/lib/consulta";
import { POLIMERO, fecha, num } from "@/lib/formato";
import type { Certificado, Polimero } from "@/lib/tipos";
import { Boton, CajaError, Esqueleto } from "@/components/ui";
import Logo from "@/components/marca/Logo";
import s from "./verificar.module.css";

const TIPO_ZONA: Record<string, string> = { PLAYA: "Playa", CANO: "Caño", ESTABLECIMIENTO: "Establecimiento", SIN_ZONA: "Sin zona" };

export default function Verificar() {
  const { codigo } = useParams<{ codigo: string }>();
  const codigoLimpio = decodeURIComponent(codigo ?? "").toUpperCase();
  const formatoOk = /^REP-\d{6}-[0-9A-F]{8}$/.test(codigoLimpio);
  const r = useConsulta<{ valid: boolean; certificate: Certificado }>(formatoOk ? `/compliance/certificates/verify/${codigoLimpio}` : null);
  const cert = r.datos?.certificate;
  const k = cert?.content;
  const total = k?.totalKg ?? 0;

  return (
    <main className={s.pagina}>
      <header className={s.barra}>
        <Link href="/" aria-label="Plastesoro">
          <Logo tamano={28} className={s.logo} />
        </Link>
        {cert && (
          <Boton variante="secundario" tamano="chico" icono={<Printer size={15} />} onClick={() => window.print()}>
            Imprimir
          </Boton>
        )}
      </header>

      {!formatoOk && (
        <section className={s.hoja}>
          <div className={s.sello} data-ok="false">
            <ShieldAlert size={28} />
            <span>
              <strong>Código no válido</strong>
              <small>Los códigos tienen la forma REP-AAAAMM-XXXXXXXX.</small>
            </span>
          </div>
        </section>
      )}
      {formatoOk && r.cargando && (
        <section className={s.hoja}>
          <Esqueleto alto={420} radio={16} />
        </section>
      )}
      {formatoOk && r.error != null && (
        <section className={s.hoja}>
          <CajaError error={r.error} titulo="No encontramos ese certificado" />
        </section>
      )}

      {cert && k && (
        <article className={s.hoja}>
          <div className={s.sello} data-ok={r.datos!.valid}>
            {r.datos!.valid ? <CheckCircle2 size={28} /> : <ShieldAlert size={28} />}
            <span>
              <strong>{r.datos!.valid ? "Certificado auténtico" : "El contenido no coincide con el sellado"}</strong>
              <small>{r.datos!.valid ? "El hash del contenido coincide con el que se selló al emitirlo." : "Este certificado fue alterado después de emitirse. No lo aceptes."}</small>
            </span>
          </div>

          <p className={s.tipo}>Certificado de aprovechamiento · Ley REP</p>
          <h1 className={s.org}>{k.organizacion.nombre}</h1>
          <p className={s.meta}>
            {k.organizacion.nit && <>NIT {k.organizacion.nit} · </>}
            Periodo {new Date(`${k.periodo}-15`).toLocaleDateString("es-CO", { month: "long", year: "numeric" })} · {num(k.lotes)} lotes auditados
          </p>

          <div className={s.cifra}>
            <strong>{num(total)}</strong>
            <span>kg de envases plásticos recuperados, auditados en báscula y liquidados</span>
          </div>

          <div className={s.columnas}>
            <section>
              <h2>Por material</h2>
              <ul className={s.barras}>
                {Object.entries(k.kgPorPolimero).map(([p, kg]) => (
                  <li key={p}>
                    <span>{POLIMERO[p as Polimero]?.nombre ?? p}</span>
                    <i>
                      <b style={{ width: `${(kg / Math.max(total, 0.001)) * 100}%`, background: POLIMERO[p as Polimero]?.color }} />
                    </i>
                    <strong>{num(kg)} kg</strong>
                  </li>
                ))}
              </ul>
            </section>
            <section>
              <h2>Por zona</h2>
              <ul className={s.barras}>
                {Object.entries(k.kgPorZona).map(([z, v]) => (
                  <li key={z}>
                    <span>
                      {z} <small>{TIPO_ZONA[v.kind] ?? v.kind}</small>
                    </span>
                    <i>
                      <b style={{ width: `${(v.kg / Math.max(total, 0.001)) * 100}%` }} />
                    </i>
                    <strong>{num(v.kg)} kg</strong>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <dl className={s.pie}>
            <div>
              <dt>Código</dt>
              <dd>{cert.verification_code}</dd>
            </div>
            <div>
              <dt>Emitido</dt>
              <dd>{fecha(cert.issued_at)}</dd>
            </div>
            <div>
              <dt>Marco legal</dt>
              <dd>{k.marcoLegal.join(" · ")}</dd>
            </div>
            <div className={s.ancho}>
              <dt>Hash del contenido (SHA-256)</dt>
              <dd>{cert.content_hash}</dd>
            </div>
            {k.ledgerHash && (
              <div className={s.ancho}>
                <dt>Cabeza del ledger al emitir</dt>
                <dd>{k.ledgerHash}</dd>
              </div>
            )}
          </dl>
        </article>
      )}
      <p className={s.nota}>Plastesoro · infraestructura de recuperación de plástico en Cartagena</p>
    </main>
  );
}
