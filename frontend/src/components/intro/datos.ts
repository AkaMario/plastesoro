// Contenido de la intro. Las cifras de dinero vienen del modelo de negocio del blueprint
// y son supuestos por validar con bodegas y transformadores locales.

export const CAPITULOS = ["Inicio", "El problema", "La caneca", "El recorrido", "Quién gana", "Entra"] as const;

/** Paleta por capítulo: fondo arriba, fondo abajo, acento, tinta (texto). */
export const PALETAS: [string, string, string, string][] = [
  ["#eef0e6", "#d6e2cc", "#2f8a1f", "#10231a"],
  ["#dcebe8", "#9fc9c5", "#0d6b72", "#0c2326"],
  ["#f1efe7", "#dde5d3", "#2f8a1f", "#10231a"],
  ["#0b3b29", "#03301f", "#8fd65c", "#f3efe6"],
  ["#f3efe6", "#e2e9d6", "#2f8a1f", "#10231a"],
  ["#053a26", "#021f14", "#8fd65c", "#f3efe6"],
];

export const PROBLEMAS = [
  {
    t: "Está disperso",
    d: "Una botella en la arena, otra en el caño. Juntar un kilo cuesta horas de trabajo que nadie paga.",
  },
  {
    t: "Nadie lo ve",
    d: "Sin registro de dónde salió ni quién lo recogió, la industria no puede comprarlo como material trazable.",
  },
  {
    t: "Llega sucio y mezclado",
    d: "Sin clasificar, el plástico de playa vale menos y termina otra vez en el relleno o en el mar.",
  },
];

/** Partes de la caneca que la cámara recorre en el capítulo 02. */
export const PARTES = [
  {
    id: "solar",
    t: "Panel solar",
    d: "Funciona sola en la playa: sin cables, con batería para la noche.",
    dato: ["ENERGÍA", "Solar + batería"],
    specs: [["Panel", "40 W"], ["Autonomía", "≈ 3 días nublados"], ["Cables", "Ninguno"]],
  },
  {
    id: "pantalla",
    t: "Pantalla con QR",
    d: "Escaneas el QR con la app y el depósito queda en tu cuenta.",
    dato: ["CUENTA", "Escanea y deposita"],
    specs: [["Pantalla", "7\" anti-reflejo"], ["Ingreso", "QR de la app"], ["Sin app", "Código de 6 dígitos"]],
  },
  {
    id: "boca",
    t: "Boca con visión artificial",
    d: "La cámara revisa cada envase. Si no sirve, la compuerta se cierra unos segundos y pita.",
    dato: ["VALIDACIÓN", "Edge AI en el nodo"],
    specs: [["Respuesta", "< 2 s por envase"], ["Rechazo", "Compuerta + aviso"], ["Datos", "Se procesan en la caneca"]],
  },
  {
    id: "lockers",
    t: "Lockers por polímero",
    d: "PET, HDPE y PP caen en cajones separados que se bloquean solos cuando se llenan.",
    dato: ["LOCKERS", "3 · PET · HDPE · PP"],
    specs: [["Cajones", "PET · HDPE · PP"], ["Llenado", "Sensor por cajón"], ["Al llenarse", "Bloqueo y aviso al driver"]],
  },
  {
    id: "puerta",
    t: "Puerta trasera",
    d: "Solo la abre un driver verificado, con token temporal y dentro de la geocerca.",
    dato: ["ACCESO", "Token + geocerca"],
    specs: [["Apertura", "Token de un solo uso"], ["Lugar", "Dentro de la geocerca"], ["Registro", "Peso y fotos del lote"]],
  },
] as const;

/** Pasos del recorrido. `estado` es el estado del lote (packages/contracts) y cómo lo ve el usuario. */
export const PASOS = [
  {
    t: "Escaneas el QR",
    d: "Abres la app, escaneas la pantalla y la caneca sabe que lo que entra es tuyo.",
    estado: "CAPTURED_PENDING_AUDIT",
    billetera: "EN VALIDACIÓN",
  },
  {
    t: "La cámara lo valida",
    d: "Visión artificial revisa el envase en segundos: tipo de plástico, que esté vacío y que sirva.",
    estado: "CAPTURED_PENDING_AUDIT",
    billetera: "EN VALIDACIÓN",
  },
  {
    t: "Cae en su locker",
    d: "El tambor gira y el clasificador lo envía al cajón de su polímero. Lleno, el cajón se bloquea.",
    estado: "BLOCK_LOCKED_AWAITING_PICKUP",
    billetera: "EN VALIDACIÓN",
  },
  {
    t: "Un driver lo recoge",
    d: "La app asigna la ruta. El driver abre la puerta trasera con token y lleva el lote al Punto 2.",
    estado: "IN_TRANSIT",
    billetera: "EN TRÁNSITO",
  },
  {
    t: "Te pagan",
    d: "En el Punto 2 se audita el lote y el pago en custodia se libera a ti, al driver y a la plataforma.",
    estado: "SETTLED",
    billetera: "PAGADO",
  },
] as const;

/** Reparto de COP 2.400 por kg validado (supuesto del blueprint). */
export const REPARTO = [
  { t: "Usuario o reciclador", v: 900, c: "#6cc93a" },
  { t: "Driver", v: 350, c: "#0d6b72" },
  { t: "Punto 2", v: 250, c: "#5a8f7b" },
  { t: "Comisiones", v: 100, c: "#a9b8a4" },
  { t: "Reserva", v: 200, c: "#c9d3c0" },
  { t: "Plataforma", v: 600, c: "#03301f" },
];

export const GANADORES = [
  {
    t: "Quien recicla",
    cifra: 900,
    unidad: "COP por kg",
    d: "Cada envase queda a tu nombre. El pago llega cuando el lote se audita, con bonos por plástico de playa y caño.",
  },
  {
    t: "El driver",
    cifra: 350,
    unidad: "COP por kg",
    d: "Sin jefe fijo: la app te avisa qué canecas están llenas y a dónde llevar cada lote.",
  },
  {
    t: "La empresa",
    cifra: 100,
    unidad: "mil COP por caneca al mes",
    d: "Pone canecas donde las necesita, recibe plástico trazable y certificados para la Ley REP.",
  },
];

export const ROLES = [
  { t: "Reciclo", d: "Escanea, deposita y cobra", href: "/entrar?rol=CITIZEN" },
  { t: "Soy empresa", d: "Canecas, mapa y certificados", href: "/entrar?rol=B2B_ADMIN" },
  { t: "Soy driver", d: "Rutas y recolección", href: "/entrar?rol=DRIVER" },
] as const;
