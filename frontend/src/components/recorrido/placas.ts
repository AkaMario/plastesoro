// Placas nítidas para el punto de canje. El modelo viene de un generador de IA y sus textos, logo y
// pantallas salen borrosos o ilegibles; estas placas se dibujan en canvas a alta resolución y se ponen
// justo encima de cada superficie. Coordenadas del modelo en glTF (Y arriba), medidas en Blender.
import * as THREE from "three";

export type Placa = {
  nombre: string;
  /** Centro de la placa. */
  pos: [number, number, number];
  /** Ancho y alto en metros. */
  tam: [number, number];
  /** Giro en Y (0 = mira hacia +Z, π/2 = mira hacia +X). */
  ry: number;
  /** Píxeles por metro del canvas. */
  ppm: number;
  dibujar: (c: CanvasRenderingContext2D, w: number, h: number, f: Fuentes) => void;
};
type Fuentes = { marca: string; titular: string; texto: string };

const VERDE_HOJA = "#9be59a";
const NEON = "#b9ffb0";

// --------------------------------------------------------------------------------- utilidades
function redondeado(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}
/** La «P» de Plastesoro (flecha de reciclaje), en el sistema de la viewBox 52×64. */
function simboloP(c: CanvasRenderingContext2D, x: number, y: number, alto: number, color: string) {
  const k = alto / 64;
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  c.strokeStyle = color;
  c.fillStyle = color;
  c.lineWidth = 11;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.stroke(new Path2D("M11 58 V26 A16 16 0 1 1 29.6 41.8"));
  c.fill(new Path2D("M31.6 29.4 L35.6 54.2 L18.6 44.6 Z"));
  c.restore();
}
function neon(c: CanvasRenderingContext2D, pintar: () => void, color = NEON) {
  c.save();
  c.shadowColor = color;
  for (const blur of [60, 30, 12]) {
    c.shadowBlur = blur;
    pintar();
  }
  c.shadowBlur = 0;
  pintar();
  c.restore();
}

// --------------------------------------------------------------------------------- placas
export const PLACAS: Placa[] = [
  {
    nombre: "Placa_Letrero",
    pos: [0.005, 0.33, -0.765],
    tam: [1.2, 0.34],
    ry: 0,
    ppm: 1800,
    dibujar: (c, w, h, f) => {
      // panel acrílico oscuro sobre la pared
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#0b4a2d");
      g.addColorStop(1, "#083a23");
      c.fillStyle = g;
      redondeado(c, 0, 0, w, h, h * 0.08);
      c.fill();
      c.strokeStyle = "rgba(185,255,176,0.18)";
      c.lineWidth = h * 0.012;
      c.stroke();
      // logo: P + «lastesoro», medido para que quepa completo y centrado (80 % del ancho)
      const palabra = "lastesoro";
      let tam = h * 0.42;
      c.font = `900 ${tam}px ${f.marca}`;
      const relP = 0.86; // ancho de la P respecto a la altura del texto
      const hueco = 0.06;
      const ancho = (t: number) => {
        c.font = `900 ${t}px ${f.marca}`;
        return t * (relP + hueco) + c.measureText(palabra).width;
      };
      tam = Math.min(tam, (tam * w * 0.8) / ancho(tam));
      const total = ancho(tam);
      const x0 = (w - total) / 2;
      const yBase = h * 0.56;
      c.textBaseline = "alphabetic";
      neon(c, () => {
        simboloP(c, x0, yBase - tam * 0.98, tam * 1.06, NEON);
        c.fillStyle = NEON;
        c.fillText(palabra, x0 + tam * (relP + hueco), yBase);
      });
      c.font = `800 ${h * 0.12}px ${f.marca}`;
      c.textAlign = "center";
      c.fillStyle = "#eaf7ea";
      c.letterSpacing = `${h * 0.03}px`;
      c.fillText("PUNTO DE CANJE", w / 2, h * 0.84);
    },
  },
  {
    nombre: "Placa_Mapa",
    pos: [0.546, 0.002, -0.746],
    tam: [0.5, 0.252],
    ry: 0,
    ppm: 2000,
    dibujar: (c, w, h, f) => {
      c.fillStyle = "#0f1412";
      c.fillRect(0, 0, w, h);
      const m = h * 0.04;
      // mar
      c.fillStyle = "#cfe9ee";
      c.fillRect(m, m, w - 2 * m, h - 2 * m);
      // tierra
      c.fillStyle = "#f4f1e6";
      c.beginPath();
      c.moveTo(w * 0.42, m);
      c.lineTo(w - m, m);
      c.lineTo(w - m, h - m);
      c.lineTo(w * 0.62, h - m);
      c.bezierCurveTo(w * 0.55, h * 0.75, w * 0.5, h * 0.6, w * 0.56, h * 0.5);
      c.bezierCurveTo(w * 0.62, h * 0.42, w * 0.6, h * 0.34, w * 0.52, h * 0.3);
      c.bezierCurveTo(w * 0.46, h * 0.26, w * 0.43, h * 0.15, w * 0.42, m);
      c.fill();
      // península
      c.beginPath();
      c.moveTo(w * 0.48, h * 0.28);
      c.bezierCurveTo(w * 0.4, h * 0.45, w * 0.32, h * 0.6, w * 0.28, h * 0.78);
      c.lineTo(w * 0.32, h * 0.8);
      c.bezierCurveTo(w * 0.38, h * 0.62, w * 0.46, h * 0.46, w * 0.53, h * 0.32);
      c.fill();
      // calles
      c.strokeStyle = "#ddd8c8";
      c.lineWidth = h * 0.012;
      for (let i = 1; i < 6; i++) {
        c.beginPath();
        c.moveTo(w * 0.55, m + i * h * 0.15);
        c.lineTo(w - m, m + i * h * 0.15 - h * 0.04);
        c.stroke();
        c.beginPath();
        c.moveTo(w * (0.6 + i * 0.07), m);
        c.lineTo(w * (0.58 + i * 0.07), h - m);
        c.stroke();
      }
      const pin = (x: number, y: number, color: string) => {
        c.fillStyle = color;
        c.beginPath();
        c.arc(x * w, y * h, h * 0.035, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = "#fff";
        c.lineWidth = h * 0.012;
        c.stroke();
      };
      [[0.62, 0.3], [0.7, 0.55], [0.82, 0.4], [0.36, 0.62], [0.9, 0.7], [0.58, 0.18]].forEach(([x, y]) => pin(x, y, "#2f9e44"));
      [[0.66, 0.42], [0.78, 0.25], [0.86, 0.58], [0.74, 0.75], [0.52, 0.42]].forEach(([x, y]) => pin(x, y, "#e8a93a"));
      c.fillStyle = "rgba(255,255,255,0.92)";
      redondeado(c, m * 2, m * 2, w * 0.3, h * 0.2, h * 0.03);
      c.fill();
      c.fillStyle = "#10231a";
      c.font = `800 ${h * 0.07}px ${f.marca}`;
      c.fillText("MAPA DE", m * 3.2, m * 2 + h * 0.09);
      c.fillText("CARTAGENA", m * 3.2, m * 2 + h * 0.17);
    },
  },
  {
    nombre: "Placa_ComoFunciona",
    pos: [-0.926, 0.3, -0.014],
    tam: [0.78, 0.3],
    ry: Math.PI / 2,
    ppm: 1800,
    dibujar: (c, w, h, f) => {
      // fondo del color de la pared: tapa por completo el letrero borroso del modelo
      c.fillStyle = "#14583a";
      c.fillRect(0, 0, w, h);
      // tablero blanco con pestaña verde
      c.fillStyle = "#f7f5ee";
      redondeado(c, 0, h * 0.14, w, h * 0.86, h * 0.07);
      c.fill();
      c.strokeStyle = "#1d6b43";
      c.lineWidth = h * 0.02;
      c.stroke();
      c.fillStyle = "#1d6b43";
      redondeado(c, w * 0.3, 0, w * 0.4, h * 0.25, h * 0.05);
      c.fill();
      c.fillStyle = "#fff";
      c.font = `900 ${h * 0.12}px ${f.marca}`;
      c.textAlign = "center";
      c.fillText("CÓMO FUNCIONA", w / 2, h * 0.17);
      const cy = h * 0.55;
      const s = h * 0.24;
      // botella
      const bx = w * 0.17;
      c.fillStyle = "#4aa3d8";
      redondeado(c, bx - s * 0.22, cy - s * 0.35, s * 0.44, s * 0.85, s * 0.12);
      c.fill();
      c.fillRect(bx - s * 0.1, cy - s * 0.55, s * 0.2, s * 0.22);
      c.fillStyle = "#2f8a1f";
      c.fillRect(bx - s * 0.12, cy - s * 0.62, s * 0.24, s * 0.09);
      // recibo
      const rx = w * 0.5;
      c.fillStyle = "#fff";
      c.strokeStyle = "#555";
      c.lineWidth = h * 0.012;
      redondeado(c, rx - s * 0.3, cy - s * 0.55, s * 0.6, s * 1.05, s * 0.05);
      c.fill();
      c.stroke();
      c.fillStyle = "#999";
      for (let i = 0; i < 4; i++) c.fillRect(rx - s * 0.2, cy - s * 0.38 + i * s * 0.16, s * 0.4, s * 0.05);
      c.fillStyle = "#222";
      for (let i = 0; i < 9; i++) c.fillRect(rx - s * 0.2 + i * s * 0.045, cy + s * 0.28, s * (i % 3 ? 0.02 : 0.035), s * 0.14);
      // billete
      const mx = w * 0.83;
      c.fillStyle = "#58b368";
      redondeado(c, mx - s * 0.55, cy - s * 0.3, s * 1.1, s * 0.62, s * 0.06);
      c.fill();
      c.fillStyle = "#e9f7e6";
      c.beginPath();
      c.arc(mx, cy, s * 0.18, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#2f8a1f";
      c.font = `900 ${s * 0.28}px ${f.marca}`;
      c.fillText("$", mx, cy + s * 0.1);
      // flechas
      c.strokeStyle = "#1d6b43";
      c.lineWidth = h * 0.025;
      c.lineCap = "round";
      for (const x of [w * 0.32, w * 0.65]) {
        c.beginPath();
        c.moveTo(x - w * 0.04, cy);
        c.lineTo(x + w * 0.04, cy);
        c.moveTo(x + w * 0.015, cy - h * 0.05);
        c.lineTo(x + w * 0.04, cy);
        c.lineTo(x + w * 0.015, cy + h * 0.05);
        c.stroke();
      }
      c.fillStyle = "#1d3b2c";
      c.font = `800 ${h * 0.085}px ${f.marca}`;
      c.fillText("Botella", bx, h * 0.93);
      c.fillText("Recibo", rx, h * 0.93);
      c.fillText("Efectivo o bono", mx, h * 0.93);
    },
  },
  {
    nombre: "Placa_Monitor",
    pos: [0.081, -0.055, -0.33],
    tam: [0.25, 0.145],
    ry: Math.PI / 2,
    ppm: 3200,
    dibujar: (c, w, h, f) => {
      c.fillStyle = "#f5f7f4";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#1d6b43";
      c.fillRect(0, 0, w, h * 0.16);
      c.fillStyle = "#fff";
      c.font = `800 ${h * 0.09}px ${f.marca}`;
      c.fillText("Plastesoro · Cobrar recibos", w * 0.04, h * 0.11);
      c.fillStyle = "#e3f4dc";
      redondeado(c, w * 0.04, h * 0.24, w * 0.92, h * 0.3, h * 0.04);
      c.fill();
      c.fillStyle = "#10231a";
      c.font = `700 ${h * 0.085}px ui-monospace, monospace`;
      c.fillText("R-7KQ4-M2XP", w * 0.08, h * 0.36);
      c.fillStyle = "#2f8a1f";
      c.font = `800 ${h * 0.085}px ${f.marca}`;
      c.fillText("✓ Válido", w * 0.62, h * 0.36);
      c.fillStyle = "#10231a";
      c.font = `900 ${h * 0.12}px ${f.marca}`;
      c.fillText("$ 1.240", w * 0.08, h * 0.49);
      c.fillStyle = "#2f8a1f";
      redondeado(c, w * 0.04, h * 0.64, w * 0.92, h * 0.24, h * 0.04);
      c.fill();
      c.fillStyle = "#fff";
      c.font = `800 ${h * 0.1}px ${f.marca}`;
      c.textAlign = "center";
      c.fillText("Entregar efectivo", w / 2, h * 0.795);
    },
  },
  {
    nombre: "Placa_Mostrador",
    pos: [0.43, -0.3275, 0.18],
    tam: [0.8, 0.235],
    ry: 0,
    ppm: 1400,
    dibujar: (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#125232");
      g.addColorStop(1, "#0c4429");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // la P del frente, como en el diseño
      simboloP(c, w * 0.66, h * 0.16, h * 0.62, "#bfe9c1");
      c.fillStyle = "rgba(155,229,154,0.5)";
      c.fillRect(0, h * 0.95, w, h * 0.05);
    },
  },
];

/** Crea las mallas de las placas. Se dibujan cuando las fuentes de la página ya cargaron. */
export function crearPlacas(anisotropia: number) {
  const grupo = new THREE.Group();
  grupo.name = "Placas";
  const estilo = getComputedStyle(document.body);
  const fuentes: Fuentes = {
    marca: `${estilo.getPropertyValue("--f-marca").trim() || "Nunito"}, system-ui, sans-serif`,
    titular: `${estilo.getPropertyValue("--f-titular").trim() || "serif"}, serif`,
    texto: "system-ui, sans-serif",
  };
  const pendientes: (() => void)[] = [];
  for (const p of PLACAS) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(p.tam[0] * p.ppm);
    canvas.height = Math.round(p.tam[1] * p.ppm);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = anisotropia;
    const pintar = () => {
      const c = canvas.getContext("2d")!;
      // estado limpio en cada repintado (alineación, sombras, espaciado no se arrastran)
      c.reset();
      p.dibujar(c, canvas.width, canvas.height, fuentes);
      tex.needsUpdate = true;
    };
    pintar();
    pendientes.push(pintar);
    const malla = new THREE.Mesh(
      new THREE.PlaneGeometry(p.tam[0], p.tam[1]),
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, }),
    );
    malla.name = p.nombre;
    malla.position.set(...p.pos);
    malla.rotation.y = p.ry;
    grupo.add(malla);
  }
  // repinta cuando las fuentes web terminan de cargar (si no, el canvas usa la fuente de respaldo)
  document.fonts?.ready.then(() => pendientes.forEach((f) => f()));
  return grupo;
}

export { VERDE_HOJA };
