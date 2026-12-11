"use client";
// Piezas del driver: tarjeta de orden y la ruta completa (paradas, puerta trasera, precintos y entrega).
import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Check,
  ChevronRight,
  CircleDot,
  DoorOpen,
  Flag,
  KeyRound,
  LocateFixed,
  MapPin,
  Navigation,
  Package,
  PackageCheck,
  ScanLine,
  Truck,
} from "lucide-react";
import { api, mensajeDe, nuevaClave } from "@/lib/api";
import { mutar } from "@/lib/consulta";
import { useUsuario } from "@/lib/sesion";
import { useUbicacion } from "@/lib/ubicacion";
import { ESTADO_ORDEN, POLIMERO, distancia, fecha, haceCuanto, metrosEntre, peso } from "@/lib/formato";
import type { DetalleOrden, LoteOrden, Orden, ParadaRuta, TokenPuerta } from "@/lib/tipos";
import { Boton, Hoja, Insignia, Tarjeta, useAccion, useAviso, Entrada, Campo } from "@/components/ui";
import type { PuntoMapa } from "@/components/mapa/Mapa";
import s from "./driver.module.css";

const Mapa = dynamic(() => import("@/components/mapa/Mapa"), { ssr: false, loading: () => <div className={s.mapaCarga} /> });

/** Geocerca de la API (GEOFENCE_METERS): fuera de ella no se abre la puerta ni se recoge. */
const GEOCERCA_M = 100;

/* ------------------------------------------------------------------ tarjeta de orden */
export function TarjetaOrden({ o, destacada }: { o: Orden; destacada?: boolean }) {
  const e = ESTADO_ORDEN[o.status];
  return (
    <Link href={`/driver/ordenes/${o.id}`} className={s.orden} data-destacada={destacada || undefined}>
      <span className={s.ordenIcono}>
        <Truck size={20} />
      </span>
      <span className={s.ordenTexto}>
        <span className={s.ordenArriba}>
          <strong>
            {o.node_ids.length} {o.node_ids.length === 1 ? "parada" : "paradas"}
          </strong>
          <Insignia tono={e?.tono} punto>
            {e?.etiqueta ?? o.status}
          </Insignia>
        </span>
        <span>
          {o.channel === "OPEN_NETWORK" ? "Red abierta" : "Flota propia"} ·{" "}
          {o.status === "DELIVERED" ? `entregada ${haceCuanto(o.delivered_at)}` : `creada ${haceCuanto(o.created_at)}`}
        </span>
      </span>
      <ChevronRight size={18} className={s.flecha} />
    </Link>
  );
}

/* ------------------------------------------------------------------ ruta completa */
export function Ruta({ orden }: { orden: DetalleOrden }) {
  const u = useUsuario();
  const aviso = useAviso();
  const gps = useUbicacion();
  // En la demo el driver no está en la calle: este interruptor lo "ubica" en la parada actual.
  const [simular, setSimular] = useState(true);
  const [paradaSel, setParadaSel] = useState<string | null>(null);

  const mia = orden.driver_user_id === u.id;
  const activa = orden.status === "ASSIGNED" || orden.status === "IN_PROGRESS";
  const pendientes = orden.stops.filter((p) => p.status === "PENDING");
  const actual = orden.stops.find((p) => p.id === paradaSel && p.status === "PENDING") ?? pendientes[0] ?? null;
  const lotesPorNodo = useMemo(() => {
    const m = new Map<string, LoteOrden[]>();
    for (const l of orden.lots) m.set(l.node_id, [...(m.get(l.node_id) ?? []), l]);
    return m;
  }, [orden.lots]);
  const porRecoger = orden.lots.filter((l) => l.state === "BLOCK_LOCKED_AWAITING_PICKUP").length;
  const pesoTotal = orden.lots.reduce((a, l) => a + Number(l.estimated_weight_g ?? 0), 0);

  const yo = simular && actual ? { lat: actual.lat, lng: actual.lng } : gps;
  const aParada = actual ? metrosEntre(yo, actual) : null;
  const dentro = aParada !== null && aParada <= GEOCERCA_M;

  const refrescar = () => {
    mutar(`/pickup-orders`);
    mutar(`/users/${u.id}`);
  };

  const aceptar = useAccion(
    async () => {
      await api.post(`/pickup-orders/${orden.id}/accept`, { driverId: u.id });
      refrescar();
    },
    { ok: "Orden aceptada. ¡Buena ruta!" },
  );
  const entregar = useAccion(
    async () => {
      await api.post(`/pickup-orders/${orden.id}/deliver`, { driverId: u.id });
      refrescar();
    },
    { ok: "Entrega registrada en el Punto 2" },
  );

  const puntos: PuntoMapa[] = orden.stops.map((p) => ({
    id: p.id,
    lat: p.lat,
    lng: p.lng,
    html: `<span>${p.status === "COLLECTED" ? "✓" : p.seq}</span>`,
    activo: p.id === actual?.id,
  }));

  return (
    <div className={s.ruta}>
      <div className={s.mapa}>
        <Mapa puntos={puntos} yo={yo} onPunto={(id) => setParadaSel(id)} />
      </div>

      <Tarjeta className={s.resumen}>
        <div className={s.resumenFila}>
          <div>
            <span className={s.etiqueta}>Orden #{orden.id.slice(0, 6)}</span>
            <h2>
              {orden.status === "DELIVERED"
                ? "Ruta entregada"
                : porRecoger === 0 && orden.status === "IN_PROGRESS"
                  ? "Lleva la carga al Punto 2"
                  : `${pendientes.length} ${pendientes.length === 1 ? "parada pendiente" : "paradas pendientes"}`}
            </h2>
          </div>
          <Insignia tono={ESTADO_ORDEN[orden.status]?.tono} punto>
            {ESTADO_ORDEN[orden.status]?.etiqueta}
          </Insignia>
        </div>
        <div className={s.cifras}>
          <span>
            <b>{orden.stops.length}</b> paradas
          </span>
          <span>
            <b>{orden.lots.length}</b> sacos
          </span>
          <span>
            <b>{peso(pesoTotal)}</b> estimados
          </span>
        </div>
        {orden.status === "PENDING" && (
          <Boton ancho icono={<Check size={18} />} cargando={aceptar.enviando} onClick={() => aceptar.ejecutar()}>
            Tomar esta orden
          </Boton>
        )}
        {orden.status === "ASSIGNED" && mia && !orden.accepted_at && (
          <Boton ancho icono={<Check size={18} />} cargando={aceptar.enviando} onClick={() => aceptar.ejecutar()}>
            Confirmar orden asignada
          </Boton>
        )}
        {orden.status === "IN_PROGRESS" && porRecoger === 0 && (
          <Boton ancho icono={<Flag size={18} />} cargando={entregar.enviando} onClick={() => entregar.ejecutar()}>
            Entregar en el Punto 2
          </Boton>
        )}
        {orden.status === "DELIVERED" && (
          <p className={s.nota}>
            Entregada {fecha(orden.delivered_at)}. El flete llega a tus ganancias cuando el Punto 2 audita cada saco.
          </p>
        )}
      </Tarjeta>

      {activa && mia && actual && (
        <label className={s.simular}>
          <input type="checkbox" checked={simular} onChange={(e) => setSimular(e.target.checked)} />
          <span>
            <strong>Demo: estoy en la parada</strong>
            <small>{simular ? "Usa la ubicación de la garita" : gps.real ? `GPS real · ${distancia(aParada ?? 0)} de la parada` : "Sin GPS: activa la ubicación"}</small>
          </span>
          <LocateFixed size={18} />
        </label>
      )}

      <ol className={s.paradas}>
        {orden.stops.map((p) => (
          <Parada
            key={p.id}
            p={p}
            lotes={lotesPorNodo.get(p.node_id) ?? []}
            actual={p.id === actual?.id}
            habilitada={activa && mia}
            yo={yo}
            dentro={p.id === actual?.id ? dentro : metrosEntre(yo, p) <= GEOCERCA_M}
            ordenId={orden.id}
            onElegir={() => setParadaSel(p.id)}
            onListo={() => {
              refrescar();
              aviso("Saco recogido");
            }}
          />
        ))}
      </ol>
    </div>
  );
}

/* ------------------------------------------------------------------ una parada */
function Parada({
  p,
  lotes,
  actual,
  habilitada,
  yo,
  dentro,
  ordenId,
  onElegir,
  onListo,
}: {
  p: ParadaRuta;
  lotes: LoteOrden[];
  actual: boolean;
  habilitada: boolean;
  yo: { lat: number; lng: number };
  dentro: boolean;
  ordenId: string;
  onElegir: () => void;
  onListo: () => void;
}) {
  const u = useUsuario();
  const [puerta, setPuerta] = useState<TokenPuerta | null>(null);
  const [abierta, setAbierta] = useState(false);
  const [precinto, setPrecinto] = useState<LoteOrden | null>(null);
  const hecha = p.status === "COLLECTED";
  const abierto = actual && habilitada && !hecha;

  const pedirToken = useAccion(async () => {
    setPuerta(await api.post<TokenPuerta>(`/pickup-orders/${ordenId}/rear-door-token`, { driverId: u.id, nodeId: p.node_id, lat: yo.lat, lng: yo.lng }));
  });
  // Demo: la garita valida el token como lo haría la cerradura (un solo uso).
  const simularGarita = useAccion(async () => {
    if (!puerta) return;
    await api.post(`/nodes/${p.node_id}/rear-door/verify`, { token: puerta.token });
    setAbierta(true);
    setPuerta(null);
  });

  return (
    <li className={s.parada} data-estado={hecha ? "hecha" : actual ? "actual" : "pendiente"}>
      <button type="button" className={s.paradaCabeza} onClick={onElegir} disabled={hecha}>
        <span className={s.paradaNum}>{hecha ? <Check size={16} /> : p.seq}</span>
        <span className={s.paradaTexto}>
          <strong>{p.node_name}</strong>
          <small>
            {p.node_code} · {lotes.length} {lotes.length === 1 ? "saco" : "sacos"}
            {hecha && p.collected_at ? ` · recogido ${haceCuanto(p.collected_at)}` : ""}
          </small>
        </span>
        {!hecha && (
          <a
            className={s.navegar}
            href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            aria-label="Cómo llegar"
          >
            <Navigation size={16} />
          </a>
        )}
      </button>

      {abierto && (
        <div className={s.paradaCuerpo}>
          {!dentro && (
            <p className={s.fuera}>
              <MapPin size={16} /> Acércate a menos de {GEOCERCA_M} m de la garita para abrir la puerta.
            </p>
          )}

          <div className={s.paso} data-hecho={abierta || undefined}>
            <span className={s.pasoIcono}>{abierta ? <Check size={16} /> : <DoorOpen size={16} />}</span>
            <div>
              <strong>1. Abrir la puerta trasera</strong>
              {abierta ? (
                <small>Puerta abierta. Saca los sacos sellados.</small>
              ) : puerta ? (
                <TokenVivo t={puerta} onVencido={() => setPuerta(null)} onSimular={() => simularGarita.ejecutar()} cargando={simularGarita.enviando} />
              ) : (
                <Boton variante="secundario" tamano="chico" icono={<KeyRound size={15} />} disabled={!dentro} cargando={pedirToken.enviando} onClick={() => pedirToken.ejecutar()}>
                  Pedir llave de 2 minutos
                </Boton>
              )}
            </div>
          </div>

          <div className={s.paso}>
            <span className={s.pasoIcono}>
              <ScanLine size={16} />
            </span>
            <div>
              <strong>2. Escanear el precinto de cada saco</strong>
              <ul className={s.sacos}>
                {lotes.map((l) => (
                  <li key={l.id} data-recogido={l.state !== "BLOCK_LOCKED_AWAITING_PICKUP" || undefined}>
                    <i style={{ background: POLIMERO[l.polymer]?.color }} />
                    <span>
                      <b>{POLIMERO[l.polymer]?.nombre}</b> · {peso(l.estimated_weight_g)}
                    </span>
                    {l.state === "BLOCK_LOCKED_AWAITING_PICKUP" ? (
                      <Boton tamano="chico" icono={<Package size={15} />} disabled={!dentro} onClick={() => setPrecinto(l)}>
                        Recoger
                      </Boton>
                    ) : (
                      <Insignia tono="exito">
                        <PackageCheck size={13} /> En camión
                      </Insignia>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      <HojaPrecinto
        lote={precinto}
        yo={yo}
        onCerrar={() => setPrecinto(null)}
        onListo={() => {
          setPrecinto(null);
          onListo();
        }}
      />
    </li>
  );
}

function TokenVivo({ t, onVencido, onSimular, cargando }: { t: TokenPuerta; onVencido: () => void; onSimular: () => void; cargando: boolean }) {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const i = window.setInterval(() => setAhora(Date.now()), 500);
    return () => window.clearInterval(i);
  }, []);
  const quedan = Math.max(0, Math.ceil((new Date(t.expiresAt).getTime() - ahora) / 1000));
  useEffect(() => {
    if (quedan === 0) onVencido();
  }, [quedan, onVencido]);
  return (
    <div className={s.token}>
      <span className={s.tokenCodigo}>
        <CircleDot size={14} /> Llave activa · {Math.floor(quedan / 60)}:{String(quedan % 60).padStart(2, "0")}
      </span>
      <small>Acerca el celular al lector de la garita.</small>
      <Boton tamano="chico" variante="secundario" icono={<DoorOpen size={15} />} cargando={cargando} onClick={onSimular}>
        Demo: la garita lee la llave
      </Boton>
    </div>
  );
}

function HojaPrecinto({ lote, yo, onCerrar, onListo }: { lote: LoteOrden | null; yo: { lat: number; lng: number }; onCerrar: () => void; onListo: () => void }) {
  const u = useUsuario();
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  async function recoger() {
    if (!lote) return;
    setCargando(true);
    setError(null);
    try {
      await api.post(`/lots/${lote.id}/collect`, { driverId: u.id, sealCode: codigo.trim(), lat: yo.lat, lng: yo.lng }, nuevaClave());
      setCodigo("");
      onListo();
    } catch (e) {
      setError(mensajeDe(e));
    } finally {
      setCargando(false);
    }
  }

  return (
    <Hoja
      abierta={!!lote}
      onCerrar={() => {
        setCodigo("");
        setError(null);
        onCerrar();
      }}
      titulo="Precinto del saco"
    >
      {lote && (
        <div className={s.hojaPrecinto}>
          <p>
            Escribe el código del precinto de <b>{POLIMERO[lote.polymer]?.nombre}</b> ({peso(lote.estimated_weight_g)}). Si no coincide con el sellado
            por la garita, el saco no se puede recoger.
          </p>
          <Campo etiqueta="Código del precinto" error={error ?? undefined}>
            <Entrada value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="Ej. SEAL-…" autoCapitalize="characters" className={s.mono} />
          </Campo>
          {lote.seal_code && (
            <button type="button" className={s.enlace} onClick={() => setCodigo(lote.seal_code ?? "")}>
              Demo: usar el precinto del saco ({lote.seal_code})
            </button>
          )}
          <Boton ancho icono={<PackageCheck size={18} />} cargando={cargando} disabled={codigo.trim().length < 4} onClick={recoger}>
            Confirmar recolección
          </Boton>
        </div>
      )}
    </Hoja>
  );
}
