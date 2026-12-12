// Personal del seed (backend/services/api/seeds/cartagena.sql) para entrar sin login mientras
// AUTH_ENABLED=false. Quien recicla no necesita cuenta: la garita le imprime un recibo. Cuando el login con Supabase esté encendido, el rol sale de GET /auth/me.
import type { Rol } from "./tipos";

export const ORG_DEMO = "0f000000-0000-4000-8000-000000000001";

export const USUARIOS_DEMO: { id: string; nombre: string; rol: Rol; quien: string }[] = [
  { id: "0a000000-0000-4000-8000-000000000001", nombre: "Ana", rol: "CITIZEN", quien: "Recicla seguido: saldo, racha, mapa de canecas y retiros desde el celular." },
  { id: "0a000000-0000-4000-8000-000000000003", nombre: "Carlos", rol: "DRIVER", quien: "Recoge los bloques llenos y los lleva al Punto 2." },
  { id: "0a000000-0000-4000-8000-000000000004", nombre: "Operaria P2", rol: "VALIDATOR_P2", quien: "Pesa, audita y libera los pagos en el Punto 2." },
  { id: "0a000000-0000-4000-8000-000000000005", nombre: "Admin Bebidas", rol: "B2B_ADMIN", quien: "Bebidas del Caribe: canecas, flota y certificados Ley REP." },
  { id: "0a000000-0000-4000-8000-000000000007", nombre: "Cajera Punto Centro", rol: "REDEMPTION_CASHIER", quien: "Escanea recibos y entrega efectivo o bonos." },
  { id: "0a000000-0000-4000-8000-000000000008", nombre: "Fritos de la Esquina", rol: "MERCHANT", quien: "Restaurante aliado: recibe bonos a cambio de comida." },
  { id: "0a000000-0000-4000-8000-000000000006", nombre: "Operación Plastesoro", rol: "PLATFORM_ADMIN", quien: "KYC, retiros, zonas y bitácora de toda la plataforma." },
];

/** Zona de cada rol. FLEET_OPERATOR comparte la consola de empresa con menú reducido. */
export const ZONA: Record<Rol, string> = {
  CITIZEN: "/app",
  DRIVER: "/driver",
  VALIDATOR_P2: "/p2",
  B2B_ADMIN: "/b2b",
  FLEET_OPERATOR: "/b2b",
  PLATFORM_ADMIN: "/admin",
  SYSTEM_NODE: "/garita",
  REDEMPTION_CASHIER: "/canje",
  MERCHANT: "/aliado",
};

/** Las puertas de entrada: una por zona, con quién entra y desde qué dispositivo. */
export type Puerta = {
  zona: string;
  titulo: string;
  roles: Rol[];
  dispositivo: "Celular" | "Computador" | "Pantalla de la garita";
  hace: string;
  pantallas: string[];
  lista: boolean;
};

export const PUERTAS: Puerta[] = [
  {
    zona: "/app",
    titulo: "Reciclador",
    roles: ["CITIZEN"],
    dispositivo: "Celular",
    hace: "Para quien recicla seguido: ve su saldo y su racha, encuentra canecas y retira a Nequi o Daviplata.",
    pantallas: ["Inicio", "Mapa", "Escanear", "Billetera", "Racha"],
    lista: true,
  },
  {
    zona: "/driver",
    titulo: "Driver",
    roles: ["DRIVER"],
    dispositivo: "Celular",
    hace: "Toma órdenes, abre la puerta trasera, recoge sacos sellados y entrega en el Punto 2.",
    pantallas: ["Órdenes", "Ruta", "Ganancias"],
    lista: true,
  },
  {
    zona: "/p2",
    titulo: "Punto 2",
    roles: ["VALIDATOR_P2"],
    dispositivo: "Computador",
    hace: "Pesa y audita cada lote; al aprobar se liberan los pagos de todos.",
    pantallas: ["Lotes por auditar", "Auditoría", "Disputas"],
    lista: true,
  },
  {
    zona: "/b2b",
    titulo: "Empresa",
    roles: ["B2B_ADMIN", "FLEET_OPERATOR"],
    dispositivo: "Computador",
    hace: "Sus canecas en el mapa, flota, facturación y certificados Ley REP.",
    pantallas: ["Canecas en el mapa", "Inteligencia de ubicación", "Flota", "Certificados Ley REP"],
    lista: true,
  },
  {
    zona: "/canje",
    titulo: "Punto de canje",
    roles: ["REDEMPTION_CASHIER"],
    dispositivo: "Computador",
    hace: "Escanea o digita los recibos impresos, entrega el efectivo o emite el bono.",
    pantallas: ["Cobrar recibos", "Canjes de hoy", "Puntos y aliados"],
    lista: true,
  },
  {
    zona: "/aliado",
    titulo: "Comercio aliado",
    roles: ["MERCHANT"],
    dispositivo: "Celular",
    hace: "Restaurantes y tiendas del barrio: validan el bono y lo cambian por comida o mercado.",
    pantallas: ["Recibir bono", "Bonos recibidos"],
    lista: true,
  },
  {
    zona: "/admin",
    titulo: "Operación",
    roles: ["PLATFORM_ADMIN"],
    dispositivo: "Computador",
    hace: "Gestiona verificaciones de identidad, retiros, zonas y facturación.",
    pantallas: ["Estado del sistema", "KYC", "Retiros", "Zonas", "Facturación", "Bitácora"],
    lista: true,
  },
];

/** Puerta a la que pertenece una ruta (por prefijo). */
export const puertaDe = (ruta: string | null | undefined) => PUERTAS.find((p) => ruta === p.zona || ruta?.startsWith(p.zona + "/"));

/** Destino tras entrar: la ruta pedida si el rol puede verla; si no, la zona del rol. */
export function destinoPara(rol: Rol, siguiente: string | null) {
  const p = puertaDe(siguiente);
  if (siguiente && p && (rol === "PLATFORM_ADMIN" || p.roles.includes(rol))) return siguiente;
  return ZONA[rol];
}
