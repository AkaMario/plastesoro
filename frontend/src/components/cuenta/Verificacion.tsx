"use client";
// Verificación de identidad (KYC). La API guarda solo el hash del documento y los últimos 4 dígitos
// (Ley 1581). La foto se sube directo a Supabase Storage (bucket privado "kyc") cuando el login está
// encendido; en modo demo se envía sin foto y la revisión la hace el admin igual.
import { useState } from "react";
import { BadgeCheck, Clock, FileImage, Lock, ShieldCheck, XCircle } from "lucide-react";
import { api } from "@/lib/api";
import { mutar, useConsulta } from "@/lib/consulta";
import { useSesion, useUsuario } from "@/lib/sesion";
import { fecha } from "@/lib/formato";
import type { Verificacion as TVerificacion } from "@/lib/tipos";
import { Boton, CajaError, Campo, Encabezado, Entrada, Esqueleto, Insignia, Selector, Tarjeta, useAccion } from "@/components/ui";
import s from "./cuenta.module.css";

const DOCS = [
  { v: "CC", t: "Cédula de ciudadanía" },
  { v: "CE", t: "Cédula de extranjería" },
  { v: "PPT", t: "Permiso por Protección Temporal" },
  { v: "PASAPORTE", t: "Pasaporte" },
];

export default function Verificacion({ base }: { base: string }) {
  const u = useUsuario();
  const { refrescar } = useSesion();
  const clave = `/users/${u.id}/verifications`;
  const { datos, error, cargando, recargar } = useConsulta<TVerificacion[]>(clave, { cadaMs: 15000 });
  const ultima = datos?.[0];
  const [tipo, setTipo] = useState("CC");
  const [numero, setNumero] = useState("");
  const [nombre, setNombre] = useState(u.full_name);
  const enviar = useAccion((c: object) => api.post(clave, c), { ok: "Enviamos tus datos a revisión" });

  const estado = u.verified ? "APPROVED" : ultima?.status;

  return (
    <div className={s.pila}>
      <Encabezado titulo="Verifica tu identidad" sub="Necesaria para retirar dinero. La revisamos en menos de un día hábil." volver={{ href: `${base}/perfil`, texto: "Perfil" }} />
      <CajaError error={error} reintentar={recargar} />

      {cargando ? (
        <Esqueleto alto={140} radio={20} />
      ) : estado === "APPROVED" ? (
        <section className={s.estadoKyc} data-tono="exito">
          <BadgeCheck size={40} />
          <h2>Identidad verificada</h2>
          <p>Ya puedes retirar a tus medios de pago.{ultima ? ` Documento terminado en ${ultima.document_last4}.` : ""}</p>
        </section>
      ) : estado === "PENDING" ? (
        <section className={s.estadoKyc} data-tono="aviso">
          <Clock size={40} />
          <h2>Estamos revisando tus datos</h2>
          <p>
            Enviaste tu {ultima?.document_type} terminado en {ultima?.document_last4} el {fecha(ultima?.created_at)}. Te avisaremos por notificación.
          </p>
        </section>
      ) : (
        <>
          {ultima?.status === "REJECTED" && (
            <section className={s.estadoKyc} data-tono="peligro">
              <XCircle size={34} />
              <h2>No pudimos verificarte</h2>
              <p>{ultima.rejection_reason ?? "Revisa los datos y vuelve a intentarlo."}</p>
            </section>
          )}
          <Tarjeta>
            <form
              className={s.form}
              onSubmit={async (e) => {
                e.preventDefault();
                const r = await enviar.ejecutar({ documentType: tipo, documentNumber: numero.trim(), fullName: nombre.trim() });
                if (r) {
                  mutar(clave);
                  void refrescar();
                }
              }}
            >
              <Campo etiqueta="Tipo de documento">
                <Selector value={tipo} onChange={(e) => setTipo(e.target.value)}>
                  {DOCS.map((d) => (
                    <option key={d.v} value={d.v}>
                      {d.t}
                    </option>
                  ))}
                </Selector>
              </Campo>
              <Campo etiqueta="Número de documento" ayuda="Solo guardamos los últimos 4 dígitos visibles.">
                <Entrada value={numero} onChange={(e) => setNumero(e.target.value)} inputMode="numeric" autoComplete="off" />
              </Campo>
              <Campo etiqueta="Nombre completo, como aparece en el documento">
                <Entrada value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="name" />
              </Campo>
              <div className={s.foto}>
                <FileImage size={22} />
                <div className={s.fotoTexto}>
                  <strong>Foto del documento</strong>
                  Se habilita con el inicio de sesión: la foto va a un almacenamiento privado que solo ve el equipo de revisión.
                </div>
                <Insignia>Pronto</Insignia>
              </div>
              <Boton type="submit" tamano="grande" ancho icono={<ShieldCheck size={18} />} disabled={numero.trim().length < 5 || nombre.trim().length < 3} cargando={enviar.enviando}>
                Enviar a revisión
              </Boton>
            </form>
          </Tarjeta>
        </>
      )}
      <p className={s.seguro}>
        <Lock size={14} /> Protegemos tus datos según la Ley 1581 de 2012.
      </p>
    </div>
  );
}
