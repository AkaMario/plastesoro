// Las tres historias del recorrido, paso a paso. Cada paso dice DÓNDE pasa (garita 3D, punto de canje
// 3D, mapa o panel), desde qué vista se mira, qué se anima y a qué módulo real de la plataforma lleva.
// Las cifras son de ejemplo y coinciden con el modelo de negocio (REPARTO de la intro, bono +20 %).

export type Lugar = "garita" | "canje" | "mapa" | "panel";
export type Eleccion = "CASH" | "VOUCHER";

/** Vistas de cámara (coordenadas glTF: Y arriba). */
export type Vista = "garitaLejos" | "garitaPantalla" | "garitaBoca" | "garitaRayos" | "garitaAtras" | "canjeLejos" | "canjeEntrada" | "canjeMostrador" | "canjeImpresora";

export type Ruta = "aCanje" | "aAliado" | "driverACaneca" | "aPunto2";
export type Panel = "punto2" | "reparto" | "certificado" | "suscripcion" | "aliado" | "liquidacion" | "ganan" | "orden";
export type Capa =
  | "kioscoInicio"
  | "kioscoAcepta"
  | "kioscoRechazo"
  | "bloques"
  | "elegir"
  | "tiquete"
  | "cajero"
  | "pago"
  | "token"
  | "precinto";

export type Paso = {
  id: string;
  titulo: string;
  texto: string;
  lugar: Lugar;
  vista?: Vista;
  /** Segundos que dura la animación del paso (luego queda quieto en su estado final). */
  dur: number;
  /** Garita: tramo de fotogramas de la animación de Blender y modo rayos X. */
  garita?: { f: [number, number]; rayos?: number };
  /** Punto de canje: avance de la persona desde la puerta (0) hasta el mostrador (1), y efectos. */
  canje?: { cliente: [number, number]; recibo?: "mano" | "mostrador"; laser?: boolean; bono?: boolean; caja?: boolean };
  mapa?: { ruta: Ruta };
  panel?: Panel;
  capa?: Capa;
  /** Solo se muestra si la persona eligió esa opción. */
  soloSi?: Eleccion;
  modulo?: { href: string; texto: string };
};

export type Historia = { id: string; titulo: string; quien: string; pasos: Paso[] };

export const RECIBO_EJEMPLO = { code: "R-7KQ4-M2XP", valor: 1240, envases: 8, gramos: 400 };
export const BONO_EJEMPLO = { code: "B-6PQR-2KDA", valor: Math.round(RECIBO_EJEMPLO.valor * 1.2) };

export const HISTORIAS: Historia[] = [
  {
    id: "recicla",
    titulo: "Quien recicla",
    quien: "Reciclador o cualquier persona, sin celular ni cuenta",
    pasos: [
      {
        id: "llega",
        titulo: "Llega a la garita",
        texto: "La caneca está en la playa o en el barrio. La pantalla invita a depositar: no hace falta cuenta, celular ni QR.",
        lugar: "garita",
        vista: "garitaLejos",
        dur: 2,
        garita: { f: [1, 1] },
        capa: "kioscoInicio",
        modulo: { href: "/garita", texto: "Abrir el kiosco real de la garita" },
      },
      {
        id: "ingresa",
        titulo: "Ingresa un plástico",
        texto: "La botella entra por la boca. Los sensores descartan metal y líquidos y la cámara reconoce el tipo de plástico.",
        lugar: "garita",
        vista: "garitaBoca",
        dur: 5,
        garita: { f: [1, 26], rayos: 0.8 },
        capa: "kioscoAcepta",
      },
      {
        id: "rechazo",
        titulo: "Si no es apto, lo devuelve",
        texto: "Una lata o un vidrio no pasa: la compuerta se cierra de 3 a 5 segundos y la pantalla explica por qué.",
        lugar: "garita",
        vista: "garitaPantalla",
        dur: 2,
        garita: { f: [1, 1] },
        capa: "kioscoRechazo",
      },
      {
        id: "clasifica",
        titulo: "La caneca lo clasifica",
        texto: "Por dentro, el tambor y el clasificador llevan cada envase a su bloque: PET, HDPE, PP o LDPE. Cada bloque mide su nivel de llenado.",
        lugar: "garita",
        vista: "garitaRayos",
        dur: 4,
        garita: { f: [26, 72], rayos: 1 },
        capa: "bloques",
      },
      {
        id: "elige",
        titulo: "Elige: dinero o bono",
        texto: "La pantalla suma lo que lleva. La persona elige efectivo o un bono un 20 % mayor para restaurantes y tiendas aliadas.",
        lugar: "garita",
        vista: "garitaPantalla",
        dur: 1.5,
        garita: { f: [72, 72] },
        capa: "elegir",
      },
      {
        id: "tiquete",
        titulo: "La garita imprime el recibo",
        texto: "Sale un tiquete con el valor y un código de barras R-XXXX-XXXX. Vale 20 días. Ese papel es todo lo que necesita.",
        lugar: "garita",
        vista: "garitaPantalla",
        dur: 2.5,
        garita: { f: [72, 72] },
        capa: "tiquete",
      },
      {
        id: "camina",
        titulo: "Va al punto de canje",
        texto: "Con el recibo en la mano camina al punto de canje más cercano. El mapa de la garita y de /recibo le muestra cuáles hay.",
        lugar: "mapa",
        dur: 5,
        mapa: { ruta: "aCanje" },
        modulo: { href: "/recibo/R-7KQ4-M2XP", texto: "Consultar un recibo y ver dónde cobrar" },
      },
      {
        id: "entra",
        titulo: "Llega al punto de canje",
        texto: "Un local de Plastesoro en el barrio: mostrador, escáner, impresora de bonos y productos para cambiar.",
        lugar: "canje",
        vista: "canjeEntrada",
        dur: 4,
        canje: { cliente: [0, 1], recibo: "mano" },
      },
      {
        id: "escanea",
        titulo: "La cajera escanea y valida",
        texto: "El recibo pasa por el escáner. El sistema confirma que es auténtico, que no está cobrado ni vencido, y muestra cuánto vale.",
        lugar: "canje",
        vista: "canjeMostrador",
        dur: 3.5,
        canje: { cliente: [1, 1], recibo: "mostrador", laser: true },
        capa: "cajero",
        modulo: { href: "/canje", texto: "Abrir el módulo real del punto de canje" },
      },
      {
        id: "efectivo",
        titulo: "Recibe su dinero",
        texto: "La cajera entrega el efectivo. El recibo queda cobrado: si alguien intenta usarlo otra vez, el sistema lo rechaza.",
        lugar: "canje",
        vista: "canjeMostrador",
        dur: 2.5,
        soloSi: "CASH",
        canje: { cliente: [1, 1], recibo: "mostrador", caja: true },
        capa: "pago",
      },
      {
        id: "bono",
        titulo: "Recibe su bono +20 %",
        texto: "La impresora entrega un bono con código B-XXXX-XXXX, un 20 % mayor que el efectivo, para usar en comercios aliados.",
        lugar: "canje",
        vista: "canjeImpresora",
        dur: 3,
        soloSi: "VOUCHER",
        canje: { cliente: [1, 1], recibo: "mostrador", bono: true },
        capa: "pago",
      },
      {
        id: "usaBono",
        titulo: "Lo cambia en un restaurante",
        texto: "En un restaurante aliado escanean el bono desde el celular y lo cambian por comida o mercado.",
        lugar: "mapa",
        dur: 4,
        soloSi: "VOUCHER",
        mapa: { ruta: "aAliado" },
        modulo: { href: "/aliado", texto: "Abrir el módulo real del comercio aliado" },
      },
    ],
  },
  {
    id: "logistica",
    titulo: "Logística y empresa",
    quien: "Driver, Punto 2 y la empresa que paga la caneca",
    pasos: [
      {
        id: "llena",
        titulo: "Un bloque se llena",
        texto: "Cada bloque mide su nivel. Al llegar al 80 % se sella solo y la caneca avisa a la plataforma.",
        lugar: "garita",
        vista: "garitaRayos",
        dur: 3,
        garita: { f: [26, 72], rayos: 1 },
        capa: "bloques",
      },
      {
        id: "orden",
        titulo: "Se crea la orden de recogida",
        texto: "La plataforma agrupa las canecas llenas cercanas en una sola ruta y la ofrece a la flota de la empresa o a la red de drivers.",
        lugar: "panel",
        panel: "orden",
        dur: 2,
        modulo: { href: "/b2b/ordenes", texto: "Ver las órdenes en la consola de la empresa" },
      },
      {
        id: "va",
        titulo: "El driver va en camino",
        texto: "Un driver acepta la orden desde su celular y sigue la ruta hasta la caneca.",
        lugar: "mapa",
        dur: 5,
        mapa: { ruta: "driverACaneca" },
        modulo: { href: "/driver", texto: "Abrir el módulo real del driver" },
      },
      {
        id: "abre",
        titulo: "Abre la puerta trasera",
        texto: "La cerradura solo abre si el driver tiene la orden asignada y un token válido. Saca el saco del bloque lleno.",
        lugar: "garita",
        vista: "garitaAtras",
        dur: 7,
        garita: { f: [72, 165] },
        capa: "token",
      },
      {
        id: "precinto",
        titulo: "Saco sellado con precinto",
        texto: "El saco sale con un precinto único. Desde aquí el lote está EN TRÁNSITO y todo cambio queda registrado.",
        lugar: "garita",
        vista: "garitaAtras",
        dur: 2,
        garita: { f: [165, 165] },
        capa: "precinto",
      },
      {
        id: "viaja",
        titulo: "Lo lleva al Punto 2",
        texto: "El driver entrega el saco en el Punto 2, el centro de acopio que pesa y audita.",
        lugar: "mapa",
        dur: 5,
        mapa: { ruta: "aPunto2" },
      },
      {
        id: "pesa",
        titulo: "Punto 2 pesa y audita",
        texto: "El operario pesa el lote, revisa el precinto y la calidad del plástico, y lo aprueba o lo rechaza.",
        lugar: "panel",
        panel: "punto2",
        dur: 3,
        modulo: { href: "/p2", texto: "Abrir el módulo real del Punto 2" },
      },
      {
        id: "paga",
        titulo: "Se libera el pago a todos",
        texto: "Al aprobar, el ledger reparte el valor del kilo: quien recicló, el driver, el Punto 2 y la plataforma. Nada se puede borrar.",
        lugar: "panel",
        panel: "reparto",
        dur: 3,
      },
      {
        id: "certifica",
        titulo: "La empresa recibe su certificado",
        texto: "Con los kilos aprobados la empresa obtiene su certificado Ley REP, verificable por cualquiera con su código.",
        lugar: "panel",
        panel: "certificado",
        dur: 2,
        modulo: { href: "/b2b/certificados", texto: "Ver los certificados en la consola de la empresa" },
      },
    ],
  },
  {
    id: "comercial",
    titulo: "Cómo circula el dinero",
    quien: "Empresa, comercios aliados y Plastesoro",
    pasos: [
      {
        id: "suscripcion",
        titulo: "La empresa paga por sus canecas",
        texto: "Las empresas obligadas por la Ley REP pagan una suscripción mensual por cada caneca y reciben plástico trazable y certificados.",
        lugar: "panel",
        panel: "suscripcion",
        dur: 2,
        modulo: { href: "/b2b/facturacion", texto: "Ver la facturación de la empresa" },
      },
      {
        id: "bonoAliado",
        titulo: "El comercio recibe bonos",
        texto: "Restaurantes y tiendas del barrio reciben los bonos: ganan clientes nuevos que llegan con el bono en la mano.",
        lugar: "panel",
        panel: "aliado",
        dur: 2,
        modulo: { href: "/aliado", texto: "Abrir el módulo real del comercio aliado" },
      },
      {
        id: "liquida",
        titulo: "Plastesoro le paga al comercio",
        texto: "Cada semana se le paga al comercio el valor de los bonos recibidos. El 20 % extra lo pone el comercio a cambio de esos clientes.",
        lugar: "panel",
        panel: "liquidacion",
        dur: 2,
      },
      {
        id: "ganan",
        titulo: "Qué gana cada uno",
        texto: "Quien recicla cobra sin intermediarios, el driver tiene rutas pagas, la empresa cumple la ley y el barrio recupera su playa.",
        lugar: "panel",
        panel: "ganan",
        dur: 2,
      },
    ],
  },
];

export function pasosVisibles(h: Historia, eleccion: Eleccion) {
  return h.pasos.filter((p) => !p.soloSi || p.soloSi === eleccion);
}
