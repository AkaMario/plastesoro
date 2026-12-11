"use client";
// Lotes de las canecas de la empresa, de la garita a la liquidación.
import ListaLotes from "@/components/consola/ListaLotes";

export default function Lotes() {
  return (
    <ListaLotes
      base="/b2b"
      sub="Cada saco sellado en tus canecas: dónde está, cuánto pesó en el Punto 2 y si ya cuenta para tu certificado."
      vistas={[
        { valor: "BLOCK_LOCKED_AWAITING_PICKUP", texto: "Por recoger", vacio: "No hay sacos esperando recolección." },
        { valor: "IN_TRANSIT", texto: "En camino", vacio: "No hay sacos en camino al Punto 2." },
        { valor: "AUDITED_APPROVED", texto: "Auditados", vacio: "No hay lotes por liquidar." },
        { valor: "SETTLED", texto: "Liquidados", vacio: "Aún no hay lotes liquidados." },
        { valor: "DISPUTED", texto: "Disputas", vacio: "No hay disputas." },
        { valor: "REJECTED", texto: "Rechazados", vacio: "No hay lotes rechazados." },
      ]}
    />
  );
}
