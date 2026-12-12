// Proxy de la garita (solo servidor). En la demo la pantalla del kiosco y su simulador de hardware
// corren en un navegador, que no puede guardar la llave HMAC de la caneca. Este proxy firma cada
// llamada como lo haría la caneca real (x-node-id / x-node-timestamp / x-node-signature, y la
// firma del depósito) con NODE_HMAC_MASTER_KEY, que vive solo en el servidor de Next.
//
// Seguridad: firmar en nombre de la caneca permite registrar depósitos. Por eso solo funciona si
// GARITA_SIMULADOR=true y solo para las rutas de la caneca. En producción la caneca física firma
// sola y este proxy se apaga.
import { createHash, createHmac } from "node:crypto";
import type { NextRequest } from "next/server";

const API = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000").replace(/\/$/, "");
const MASTER = process.env.NODE_HMAC_MASTER_KEY ?? "";
const HABILITADO = process.env.GARITA_SIMULADOR === "true" || process.env.NODE_ENV !== "production";

const UUID = "[0-9a-f-]{36}";
const PERMITIDAS: [string, RegExp][] = [
  ["GET", new RegExp(`^/nodes/${UUID}$`)],
  ["GET", new RegExp(`^/nodes/${UUID}/events$`)],
  ["GET", new RegExp(`^/nodes/${UUID}/receipt$`)],
  ["POST", new RegExp(`^/nodes/${UUID}/receipt/close$`)],
  ["POST", new RegExp(`^/nodes/${UUID}/telemetry$`)],
  ["POST", new RegExp(`^/nodes/${UUID}/rear-door/verify$`)],
  ["POST", /^\/deposits$/],
];

const llave = (nodeId: string) => createHmac("sha256", MASTER).update(`node:${nodeId}`).digest();

/** Misma cadena que depositSigningPayload de @plastesoro/contracts. */
function firmaDeposito(e: Record<string, unknown>) {
  const texto = [e.idempotencyKey, e.nodeId, e.blockId ?? "", e.userId ?? "", e.accepted ? "1" : "0", e.polymer ?? "", e.weightGrams ?? "", e.capturedAt].join("|");
  return createHmac("sha256", llave(String(e.nodeId))).update(texto).digest("hex");
}

async function reenviar(req: NextRequest, { params }: { params: Promise<{ ruta: string[] }> }) {
  if (!HABILITADO) return Response.json({ statusCode: 403, message: "Simulador de garita apagado" }, { status: 403 });
  const ruta = "/" + (await params).ruta.join("/");
  const metodo = req.method.toUpperCase();
  if (!PERMITIDAS.some(([m, re]) => m === metodo && re.test(ruta))) {
    return Response.json({ statusCode: 404, message: "Ruta no disponible para la garita" }, { status: 404 });
  }

  let cuerpo = metodo === "GET" ? "" : await req.text();
  let nodeId = ruta.match(new RegExp(UUID))?.[0] ?? "";
  if (ruta === "/deposits" && cuerpo) {
    const e = JSON.parse(cuerpo) as Record<string, unknown>;
    nodeId = String(e.nodeId ?? "");
    if (MASTER) cuerpo = JSON.stringify({ ...e, signature: firmaDeposito(e) });
  }

  // La firma cubre la ruta con su query, igual que originalUrl en la API.
  const completa = ruta + req.nextUrl.search;
  const headers: Record<string, string> = { Accept: "application/json" };
  if (cuerpo) headers["Content-Type"] = "application/json";
  const clave = req.headers.get("idempotency-key");
  if (clave) headers["Idempotency-Key"] = clave;
  if (MASTER && nodeId) {
    const ts = String(Date.now());
    const sha = createHash("sha256").update(cuerpo).digest("hex");
    headers["x-node-id"] = nodeId;
    headers["x-node-timestamp"] = ts;
    headers["x-node-signature"] = createHmac("sha256", llave(nodeId)).update(`${metodo}\n${completa}\n${ts}\n${sha}`).digest("hex");
  }

  const r = await fetch(API + completa, { method: metodo, headers, body: cuerpo || undefined, cache: "no-store" });
  return new Response(await r.text(), { status: r.status, headers: { "Content-Type": r.headers.get("content-type") ?? "application/json" } });
}

export const GET = reenviar;
export const POST = reenviar;
