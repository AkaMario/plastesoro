"use client";
// Lector de códigos de recibo y bono. Funciona de tres maneras:
//  1. Lector de código de barras USB/Bluetooth: escribe el código y da Enter en el campo (siempre enfocado).
//  2. Cámara del equipo: BarcodeDetector (Chrome/Edge/Android) lee el Code 39 impreso.
//  3. A mano: el cajero digita el código. Se normaliza a R-XXXX-XXXX (sin guiones también sirve).
import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, CornerDownLeft } from "lucide-react";
import { Boton, Entrada } from "@/components/ui";
import s from "./canje.module.css";

const ALFABETO = /[^2-9A-HJ-NP-Z]/g;

/** «r7kq4m2xp», «R 7KQ4 M2XP» o «R-7KQ4-M2XP» → «R-7KQ4-M2XP». Null si no tiene la forma. */
export function normalizarCodigo(texto: string, prefijos = "RB"): string | null {
  const t = texto.toUpperCase().replace(/O/g, "0").replace(/I/g, "1").trim();
  const p = t[0];
  if (!p || !prefijos.includes(p)) return null;
  const resto = t.slice(1).replace(ALFABETO, "");
  if (resto.length !== 8) return null;
  return `${p}-${resto.slice(0, 4)}-${resto.slice(4)}`;
}

type Detector = { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
const detectorDisponible = () => (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;

export default function Escaner({ onCodigo, prefijos = "RB", placeholder }: { onCodigo: (c: string) => void; prefijos?: string; placeholder: string }) {
  const [texto, setTexto] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const [camara, setCamara] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const alCodigo = useRef(onCodigo);
  useEffect(() => {
    alCodigo.current = onCodigo;
  }, [onCodigo]);

  function enviar(valor: string) {
    const c = normalizarCodigo(valor, prefijos);
    if (!c) {
      setAviso(`Código inválido. Tiene la forma ${prefijos[0]}-XXXX-XXXX.`);
      return;
    }
    setAviso(null);
    setTexto("");
    alCodigo.current(c);
    entrada.current?.focus();
  }

  useEffect(() => {
    if (!camara) return;
    const BD = detectorDisponible();
    if (!BD) return;
    const detector = new BD({ formats: ["code_39", "code_128", "qr_code"] });
    let flujo: MediaStream | null = null;
    let vivo = true;
    let ultimo = "";
    (async () => {
      try {
        flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (!video.current || !vivo) return;
        video.current.srcObject = flujo;
        await video.current.play();
        while (vivo && video.current) {
          const hallados = await detector.detect(video.current).catch(() => []);
          const c = hallados.map((h) => normalizarCodigo(h.rawValue, prefijos)).find(Boolean);
          if (c && c !== ultimo) {
            ultimo = c;
            alCodigo.current(c);
          }
          await new Promise((r) => setTimeout(r, 250));
        }
      } catch {
        setAviso("No se pudo abrir la cámara. Revisa el permiso del navegador.");
        setCamara(false);
      }
    })();
    return () => {
      vivo = false;
      flujo?.getTracks().forEach((t) => t.stop());
    };
  }, [camara, prefijos]);

  return (
    <div className={s.escaner}>
      <form
        className={s.lector}
        onSubmit={(e) => {
          e.preventDefault();
          enviar(texto);
        }}
      >
        <Entrada
          ref={entrada}
          autoFocus
          value={texto}
          onChange={(e) => setTexto(e.target.value.toUpperCase())}
          placeholder={placeholder}
          aria-label="Código"
          autoComplete="off"
          spellCheck={false}
          className={s.codigoEntrada}
        />
        <Boton type="submit" icono={<CornerDownLeft size={16} />} disabled={!texto.trim()}>
          Agregar
        </Boton>
        <Boton type="button" variante="secundario" icono={camara ? <CameraOff size={16} /> : <Camera size={16} />} onClick={() => {
            if (!camara && !detectorDisponible()) {
              setAviso("Este navegador no lee códigos con la cámara. Usa un lector USB o digita el código.");
              return;
            }
            setCamara((c) => !c);
          }}>
          {camara ? "Cerrar cámara" : "Cámara"}
        </Boton>
      </form>
      {aviso && <p className={s.aviso}>{aviso}</p>}
      {camara && (
        <div className={s.video}>
          <video ref={video} muted playsInline />
          <i />
        </div>
      )}
    </div>
  );
}
