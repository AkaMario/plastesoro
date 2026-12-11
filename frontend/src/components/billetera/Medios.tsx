"use client";
// Medios de pago: lista (destino enmascarado ••••1234), agregar y desactivar.
// El destino completo va cifrado al backend y nunca se vuelve a mostrar.
import { useState } from "react";
import { CreditCard, Lock, Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { mutar, useConsulta } from "@/lib/consulta";
import { useUsuario } from "@/lib/sesion";
import { MEDIO_NOMBRE, fecha } from "@/lib/formato";
import type { MedioPago, TipoMedio } from "@/lib/tipos";
import { Boton, CajaError, Campo, Encabezado, Entrada, Esqueleto, Hoja, Segmentos, Selector, Tarjeta, Vacio, useAccion } from "@/components/ui";
import s from "./billetera.module.css";

const AYUDA: Record<TipoMedio, { etiqueta: string; ejemplo: string }> = {
  NEQUI: { etiqueta: "Celular Nequi", ejemplo: "300 123 4567" },
  DAVIPLATA: { etiqueta: "Celular Daviplata", ejemplo: "310 123 4567" },
  CUENTA_BANCARIA: { etiqueta: "Número de cuenta", ejemplo: "0123456789" },
  BRE_B: { etiqueta: "Llave Bre-B", ejemplo: "Celular, correo o llave alfanumérica" },
};

export default function Medios({ base }: { base: string }) {
  const u = useUsuario();
  const clave = `/users/${u.id}/payout-methods`;
  const { datos, error, cargando, recargar } = useConsulta<MedioPago[]>(clave);
  const [abierta, setAbierta] = useState(false);
  const quitar = useAccion((id: string) => api.delete(`/payout-methods/${id}`), { ok: "Medio de pago eliminado" });

  return (
    <div className={s.pila}>
      <Encabezado
        titulo="Medios de pago"
        sub="A dónde llegan tus retiros."
        volver={{ href: `${base}/billetera`, texto: "Billetera" }}
        accion={
          <Boton tamano="chico" icono={<Plus size={16} />} onClick={() => setAbierta(true)}>
            Agregar
          </Boton>
        }
      />
      <CajaError error={error} reintentar={recargar} />
      {cargando ? (
        <Esqueleto alto={140} radio={20} />
      ) : datos?.length ? (
        <div className={s.tarjetasMedio}>
          {datos.map((m) => (
            <article key={m.id} className={s.tarjetaMedio} data-tipo={m.type}>
              <header>
                <strong>{MEDIO_NOMBRE[m.type]}</strong>
                <button
                  type="button"
                  aria-label="Eliminar"
                  onClick={async () => {
                    if (!confirm(`¿Eliminar ${MEDIO_NOMBRE[m.type]} ${m.destination_masked}?`)) return;
                    if (await quitar.ejecutar(m.id)) mutar(clave);
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </header>
              <span className={s.destino}>{m.destination_masked}</span>
              <footer>
                <span>{m.holder_name}</span>
                <span>Desde {fecha(m.created_at, false)}</span>
              </footer>
            </article>
          ))}
        </div>
      ) : (
        <Tarjeta>
          <Vacio icono={<CreditCard size={22} />} titulo="Aún no tienes medios" texto="Agrega tu Nequi, Daviplata, cuenta bancaria o llave Bre-B.">
            <Boton icono={<Plus size={16} />} onClick={() => setAbierta(true)}>
              Agregar medio
            </Boton>
          </Vacio>
        </Tarjeta>
      )}
      <p className={s.seguro}>
        <Lock size={14} /> Guardamos el número cifrado. Solo verás los últimos 4 dígitos.
      </p>
      <Hoja abierta={abierta} onCerrar={() => setAbierta(false)} titulo="Nuevo medio de pago">
        <FormMedio
          onListo={() => {
            setAbierta(false);
            mutar(clave);
          }}
        />
      </Hoja>
    </div>
  );
}

function FormMedio({ onListo }: { onListo: () => void }) {
  const u = useUsuario();
  const [tipo, setTipo] = useState<TipoMedio>("NEQUI");
  const [titular, setTitular] = useState(u.full_name);
  const [destino, setDestino] = useState("");
  const [banco, setBanco] = useState("");
  const [tipoCuenta, setTipoCuenta] = useState<"AHORROS" | "CORRIENTE">("AHORROS");
  const crear = useAccion((cuerpo: object) => api.post(`/users/${u.id}/payout-methods`, cuerpo), { ok: "Medio de pago agregado" });
  const banca = tipo === "CUENTA_BANCARIA";
  const valido = titular.trim().length >= 3 && destino.trim().length >= 3 && (!banca || banco.trim());

  return (
    <form
      className={s.form}
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await crear.ejecutar({
          type: tipo,
          holderName: titular.trim(),
          destination: destino.replace(/\s/g, ""),
          ...(banca ? { bankCode: banco.trim(), accountType: tipoCuenta } : {}),
        });
        if (r) onListo();
      }}
    >
      <Segmentos
        etiqueta="Tipo"
        valor={tipo}
        onCambio={setTipo}
        opciones={[
          { valor: "NEQUI", texto: "Nequi" },
          { valor: "DAVIPLATA", texto: "Daviplata" },
          { valor: "CUENTA_BANCARIA", texto: "Banco" },
          { valor: "BRE_B", texto: "Bre-B" },
        ]}
      />
      <Campo etiqueta="Titular">
        <Entrada value={titular} onChange={(e) => setTitular(e.target.value)} autoComplete="name" />
      </Campo>
      <Campo etiqueta={AYUDA[tipo].etiqueta} ayuda={AYUDA[tipo].ejemplo}>
        <Entrada value={destino} onChange={(e) => setDestino(e.target.value)} inputMode={tipo === "BRE_B" ? "text" : "numeric"} />
      </Campo>
      {banca && (
        <div className={s.dosCampos}>
          <Campo etiqueta="Banco">
            <Entrada value={banco} onChange={(e) => setBanco(e.target.value)} placeholder="Bancolombia" />
          </Campo>
          <Campo etiqueta="Tipo de cuenta">
            <Selector value={tipoCuenta} onChange={(e) => setTipoCuenta(e.target.value as "AHORROS" | "CORRIENTE")}>
              <option value="AHORROS">Ahorros</option>
              <option value="CORRIENTE">Corriente</option>
            </Selector>
          </Campo>
        </div>
      )}
      <Boton type="submit" tamano="grande" ancho disabled={!valido} cargando={crear.enviando}>
        Guardar
      </Boton>
    </form>
  );
}
