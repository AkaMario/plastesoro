// Estado que comparten la página (DOM) y la escena 3D. Se muta en cada scroll y se lee en cada
// frame de la escena, sin re-renderizar React.
export type EstadoIntro = {
  /** capítulo continuo: 2.4 = 40 % del paso del capítulo 2 al 3 */
  cap: number;
  /** avance dentro de "La caneca" (0..1) */
  parte: number;
  /** avance dentro de "El recorrido" (0..1) */
  recorrido: number;
  /** puntero normalizado (-1..1) para el paralaje */
  px: number;
  py: number;
  /** color de fondo actual (0..1), para que el horizonte del mar se funda con la página */
  fondo: [number, number, number];
  /** tinte de rayos X según el capítulo (0 = sobre fondo claro, 1 = sobre fondo oscuro) */
  oscuro: number;
  /** punto de anclaje de la ficha de la parte en pantalla (px) */
  ancla: { x: number; y: number };
  /** la escena se duerme al final; la página la despierta al volver a subir */
  despertar?: () => void;
};

export const crearEstado = (): EstadoIntro => ({
  cap: 0,
  parte: 0,
  recorrido: 0,
  px: 0,
  py: 0,
  fondo: [0.84, 0.89, 0.82],
  oscuro: 0,
  ancla: { x: 0, y: 0 },
});

export const limitar = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const escalon = (a: number, b: number, v: number) => {
  const t = limitar((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mezclar = (a: number, b: number, t: number) => a + (b - a) * t;
/** campana: sube de a→b, se mantiene, baja de c→d */
export const ventana = (a: number, b: number, c: number, d: number, v: number) => escalon(a, b, v) * (1 - escalon(c, d, v));
