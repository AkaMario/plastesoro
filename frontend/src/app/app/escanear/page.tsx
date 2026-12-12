"use client";
// Escanear el QR de la caneca → POST /nodes/qr/claim abre una sesión de 120 s en ese nodo.
// Mientras la sesión está abierta, los depósitos que manda la garita aparecen en vivo
// (consulta GET /deposits cada 2,5 s). Sin cámara se puede pegar el código o, en la demo,
// simular el escaneo de una garita activa.
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import jsQR from "jsqr";
import { Camera, CameraOff, CheckCircle2, Flame, Gem, Keyboard, MapPin, Shell, Sparkles, Sprout, Timer, Trees, Trophy, Turtle, Waves, XCircle, type LucideIcon } from "lucide-react";
import { api, mensajeDe } from "@/lib/api";
import { mutar, useConsulta } from "@/lib/consulta";
import { useUsuario } from "@/lib/sesion";
import { cop, infoPolimero, peso } from "@/lib/formato";
import type { Deposito, Nodo, QrNodo, Racha, SesionNodo } from "@/lib/tipos";
import { Boton, BotonLink, CajaError, Entrada, Insignia, Selector, Tarjeta } from "@/components/ui";
import s from "./escanear.module.css";

/** El QR trae el token solo o dentro de un enlace (…?t=<token>). */
function tokenDe(texto: string) {
  const t = texto.trim();
  try {
    const u = new URL(t);
    return u.searchParams.get("t") ?? u.searchParams.get("token") ?? t;
  } catch {
    return t;
  }
}

export default function Escanear() {
  const u = useUsuario();
  const [sesion, setSesion] = useState<SesionNodo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reclamando, setReclamando] = useState(false);

  const reclamar = useCallback(
    async (texto: string) => {
      if (reclamando) return;
      setReclamando(true);
      setError(null);
      try {
        setSesion(await api.post<SesionNodo>("/nodes/qr/claim", { token: tokenDe(texto), userId: u.id }));
      } catch (e) {
        setError(mensajeDe(e));
      } finally {
        setReclamando(false);
      }
    },
    [reclamando, u.id],
  );

  // Si se abrió desde la cámara del celular (QR de la garita → /app/escanear?t=…), reclama solo.
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("t");
    if (!t) return;
    const id = window.setTimeout(() => {
      window.history.replaceState(null, "", window.location.pathname);
      void reclamar(t);
    }, 0);
    return () => window.clearTimeout(id);
    // Solo al abrir la página.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (sesion) return <SesionActiva sesion={sesion} onTerminar={() => setSesion(null)} />;

  return (
    <div className={s.pila}>
      <header className={s.cabeza}>
        <h1>Escanea la caneca</h1>
        <p>Apunta al código QR de la pantalla de la garita. Cambia cada 30 segundos.</p>
      </header>
      <Lector onCodigo={reclamar} pausado={reclamando} />
      {error && <CajaError error={new Error(error)} titulo="No se abrió la sesión" />}
      <Alternativas onCodigo={reclamar} cargando={reclamando} />
    </div>
  );
}

/* ------------------------------------------------------------------ lector con cámara */
function Lector({ onCodigo, pausado }: { onCodigo: (t: string) => void; pausado: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const [estado, setEstado] = useState<"pidiendo" | "activa" | "sin-camara">("pidiendo");
  const ultimo = useRef("");
  const pausadoRef = useRef(pausado);
  const codigoRef = useRef(onCodigo);
  useEffect(() => {
    pausadoRef.current = pausado;
    codigoRef.current = onCodigo;
  }, [pausado, onCodigo]);

  useEffect(() => {
    let flujo: MediaStream | null = null;
    let raf = 0;
    let vivo = true;
    (async () => {
      try {
        flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (!vivo || !video.current) return;
        video.current.srcObject = flujo;
        await video.current.play();
        setEstado("activa");
        const ctx = lienzo.current!.getContext("2d", { willReadFrequently: true })!;
        const leer = () => {
          const v = video.current;
          if (!vivo || !v) return;
          if (v.readyState >= 2 && !pausadoRef.current) {
            const w = 360;
            const h = Math.round((v.videoHeight / v.videoWidth) * w) || 360;
            lienzo.current!.width = w;
            lienzo.current!.height = h;
            ctx.drawImage(v, 0, 0, w, h);
            const r = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "dontInvert" });
            if (r?.data && r.data !== ultimo.current) {
              ultimo.current = r.data;
              navigator.vibrate?.(60);
              codigoRef.current(r.data);
            }
          }
          raf = requestAnimationFrame(leer);
        };
        raf = requestAnimationFrame(leer);
      } catch {
        if (vivo) setEstado("sin-camara");
      }
    })();
    return () => {
      vivo = false;
      cancelAnimationFrame(raf);
      flujo?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <div className={s.visor} data-estado={estado}>
      <video ref={video} muted playsInline />
      <canvas ref={lienzo} hidden />
      <div className={s.marco} aria-hidden>
        <span />
        <span />
        <span />
        <span />
        {estado === "activa" && <i className={s.barrido} />}
      </div>
      {estado !== "activa" && (
        <div className={s.visorAviso}>
          {estado === "pidiendo" ? <Camera size={28} /> : <CameraOff size={28} />}
          <strong>{estado === "pidiendo" ? "Abriendo la cámara…" : "No hay cámara disponible"}</strong>
          <span>{estado === "pidiendo" ? "Acepta el permiso del navegador." : "Usa una de las opciones de abajo."}</span>
        </div>
      )}
      {pausado && (
        <div className={s.visorAviso}>
          <span className={s.giro} />
          <strong>Abriendo sesión…</strong>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ sin cámara: código o demo */
function Alternativas({ onCodigo, cargando }: { onCodigo: (t: string) => void; cargando: boolean }) {
  const [codigo, setCodigo] = useState("");
  const [nodo, setNodo] = useState("");
  const [pidiendoQr, setPidiendoQr] = useState(false);
  const [errorDemo, setErrorDemo] = useState<string | null>(null);
  const nodos = useConsulta<Nodo[]>("/nodes?status=ACTIVE");

  async function simular() {
    if (!nodo) return;
    setPidiendoQr(true);
    setErrorDemo(null);
    try {
      // Solo para la demo: pide el QR vigente como lo mostraría la pantalla de la garita.
      const qr = await api.get<QrNodo>(`/nodes/${nodo}/qr`);
      onCodigo(qr.token);
    } catch (e) {
      setErrorDemo(mensajeDe(e));
    } finally {
      setPidiendoQr(false);
    }
  }

  return (
    <>
      <Tarjeta titulo={<h2 className={s.tituloIcono}><Keyboard size={17} /> Escribir el código</h2>}>
        <form
          className={s.fila}
          onSubmit={(e) => {
            e.preventDefault();
            if (codigo.trim()) onCodigo(codigo);
          }}
        >
          <Entrada value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="Pega el código del QR" aria-label="Código del QR" />
          <Boton type="submit" variante="secundario" cargando={cargando && !pidiendoQr} disabled={!codigo.trim()}>
            Abrir
          </Boton>
        </form>
      </Tarjeta>

      <Tarjeta className={s.demo} titulo={<h2 className={s.tituloIcono}><Sparkles size={17} /> Simular escaneo</h2>} accion={<Insignia tono="aviso">Demo</Insignia>}>
        <p className={s.nota}>Elige una garita activa: se pide su QR vigente y se abre la sesión como si lo hubieras escaneado.</p>
        <div className={s.fila}>
          <Selector value={nodo} onChange={(e) => setNodo(e.target.value)} aria-label="Garita">
            <option value="">{nodos.cargando ? "Cargando garitas…" : "Elige una garita"}</option>
            {nodos.datos?.map((n) => (
              <option key={n.id} value={n.id}>
                {n.code} · {n.name}
              </option>
            ))}
          </Selector>
          <Boton onClick={simular} cargando={pidiendoQr} disabled={!nodo || cargando}>
            Escanear
          </Boton>
        </div>
        {errorDemo && <p className={s.errorChico}>{errorDemo}</p>}
      </Tarjeta>
    </>
  );
}

const INSIGNIA: Record<string, LucideIcon> = { semilla: Sprout, ola: Waves, caracol: Shell, tortuga: Turtle, manglar: Trees, tesoro: Gem };

type Logro = Racha["achievements"][number];

/* ------------------------------------------------------------------ sesión activa */
function SesionActiva({ sesion, onTerminar }: { sesion: SesionNodo; onTerminar: () => void }) {
  const u = useUsuario();
  const fin = new Date(sesion.expires_at).getTime();
  const inicio = new Date(sesion.opened_at).getTime();
  const total = Math.max(1, (fin - inicio) / 1000);
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setAhora(Date.now()), 250);
    return () => window.clearInterval(t);
  }, []);
  const quedan = Math.max(0, Math.ceil((fin - ahora) / 1000));
  const abierta = quedan > 0;

  const nodo = useConsulta<Nodo>(`/nodes/${sesion.node_id}`);
  const deps = useConsulta<Deposito[]>(`/deposits?userId=${u.id}&nodeId=${sesion.node_id}&limit=50`, { cadaMs: abierta ? 2500 : undefined });
  const racha = useConsulta<Racha>(`/users/${u.id}/streak`, { cadaMs: abierta ? 4000 : undefined });
  const enSesion = (deps.datos ?? []).filter((d) => new Date(d.captured_at).getTime() >= inicio - 2000);
  const aceptados = enSesion.filter((d) => d.accepted);
  const valor = aceptados.reduce((a, d) => a + Number(d.value_cop), 0);
  const adelanto = aceptados.reduce((a, d) => a + Number(d.advance_cop), 0);

  // Detecta insignias de racha desbloqueadas durante esta sesión y las muestra en una capa.
  const logrosIniciales = useRef<Set<number> | null>(null);
  const logrosCelebrados = useRef<Set<number>>(new Set());
  const [celebrando, setCelebrando] = useState<Logro | null>(null);

  useEffect(() => {
    const lista = racha.datos?.achievements;
    if (!lista) return;
    if (!logrosIniciales.current) {
      // Cualquier insignia anterior a la sesión queda como base; si ya llegó una recién ganada
      // en los últimos segundos de esta sesión, se celebra igual.
      logrosIniciales.current = new Set(lista.filter((a) => new Date(a.achievedAt).getTime() < inicio - 5000).map((a) => a.days));
    }
    const nueva = lista.find((a) => !logrosIniciales.current!.has(a.days) && !logrosCelebrados.current.has(a.days));
    if (nueva) {
      logrosCelebrados.current.add(nueva.days);
      setCelebrando(nueva);
    }
  }, [racha.datos, inicio]);

  useEffect(() => {
    if (!celebrando) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCelebrando(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [celebrando]);

  useEffect(() => {
    if (!abierta) {
      mutar(`/users/${u.id}/`);
      mutar("/deposits");
    }
  }, [abierta, u.id]);

  const radio = 54;
  const circ = 2 * Math.PI * radio;

  return (
    <div className={s.pila}>
      {celebrando && <CelebracionInsignia logro={celebrando} dias={racha.datos?.displayedDays ?? celebrando.days} onCerrar={() => setCelebrando(null)} />}
      <section className={s.sesion} data-abierta={abierta || undefined}>
        <div className={s.sesionNodo}>
          <MapPin size={15} />
          {nodo.datos ? `${nodo.datos.code} · ${nodo.datos.name}` : "Garita"}
        </div>
        <div className={s.reloj}>
          <svg viewBox="0 0 120 120" aria-hidden>
            <circle cx="60" cy="60" r={radio} className={s.relojFondo} />
            <circle cx="60" cy="60" r={radio} className={s.relojArco} strokeDasharray={circ} strokeDashoffset={circ * (1 - quedan / total)} />
          </svg>
          <div>
            <strong>{abierta ? `${Math.floor(quedan / 60)}:${String(quedan % 60).padStart(2, "0")}` : "Fin"}</strong>
            <span>{abierta ? "para depositar" : "sesión cerrada"}</span>
          </div>
        </div>
        <h1>{abierta ? "Deposita tus envases" : aceptados.length ? "¡Gracias por reciclar!" : "La sesión terminó"}</h1>
        <p>
          {abierta
            ? "La compuerta está abierta para ti. Mete un envase a la vez: la cámara lo valida y lo manda al bloque de su tipo."
            : aceptados.length
              ? "Tu plástico queda en validación hasta que Punto 2 lo pese. Puedes seguirlo desde tu billetera."
              : "No registramos envases en esta sesión. Vuelve a escanear para intentarlo de nuevo."}
        </p>
        <div className={s.totales}>
          <div>
            <span>Envases</span>
            <strong>{aceptados.length}</strong>
          </div>
          <div>
            <span>En validación</span>
            <strong>{cop(valor)}</strong>
          </div>
          <div>
            <span>Adelanto</span>
            <strong>{cop(adelanto)}</strong>
          </div>
        </div>
      </section>

      <Tarjeta titulo={<h2 className={s.tituloIcono}><Timer size={17} /> En esta sesión</h2>}>
        {enSesion.length === 0 ? (
          <p className={s.esperando}>
            <span className={s.puntos}>
              <i />
              <i />
              <i />
            </span>
            Esperando tu primer envase…
          </p>
        ) : (
          <ul className={s.envases}>
            {enSesion.map((d) => (
              <li key={d.id} data-rechazado={!d.accepted || undefined}>
                {d.accepted ? <CheckCircle2 size={20} /> : <XCircle size={20} />}
                <span>
                  <strong>{d.accepted ? `${infoPolimero(d.polymer).nombre} · ${peso(d.weight_g)}` : "Rechazado"}</strong>
                  <small>{d.accepted ? infoPolimero(d.polymer).ejemplo : (d.rejection_reason ?? "Objeto no apto")}</small>
                </span>
                {d.accepted && <b>{cop(d.value_cop)}</b>}
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>

      {!abierta && (
        <div className={s.botones}>
          <BotonLink href="/app/billetera" ancho tamano="grande">
            Ver mi billetera
          </BotonLink>
          <Boton variante="secundario" ancho tamano="grande" onClick={onTerminar}>
            Escanear otra vez
          </Boton>
        </div>
      )}
      {abierta && (
        <Link href="/app" className={s.salir}>
          Salir sin depositar
        </Link>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ celebración de insignia */
function CelebracionInsignia({ logro, dias, onCerrar }: { logro: Logro; dias: number; onCerrar: () => void }) {
  const Icono = INSIGNIA[logro.badge] ?? Trophy;
  return (
    <div className={s.celebracion} role="dialog" aria-modal="true" aria-labelledby="titulo-insignia" onClick={onCerrar}>
      <div className={s.celebracionCaja} onClick={(e) => e.stopPropagation()}>
        <div className={s.celebracionChispas} aria-hidden>
          <span />
          <span />
          <span />
          <span />
          <span />
          <span />
        </div>
        <div className={s.celebracionMedalla}>
          <Icono size={42} strokeWidth={1.8} />
        </div>
        <span className={s.celebracionEtiqueta}>
          <Flame size={14} /> ¡Nueva insignia!
        </span>
        <h2 id="titulo-insignia">{logro.name}</h2>
        <p>
          Completaste <strong>{dias} días seguidos</strong> reciclando en Cartagena. Tu constancia mantiene las playas limpias.
        </p>
        <div className={s.celebracionAcciones}>
          <Boton variante="acento" ancho tamano="grande" onClick={onCerrar}>
            Seguir en la sesión
          </Boton>
          <BotonLink href="/app/racha" variante="secundario" ancho>
            Ver mis insignias
          </BotonLink>
        </div>
      </div>
    </div>
  );
}
