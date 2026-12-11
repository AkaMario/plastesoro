"use client";
// Lotes por estado: la cola de trabajo del Punto 2.
import ListaLotes from "@/components/consola/ListaLotes";

export default function Lotes() {
  return (
    <ListaLotes
      base="/p2"
      sub="Cada lote es un saco sellado de un bloque de la garita, con todos sus depósitos adentro."
      vistas={[
        { valor: "IN_TRANSIT", texto: "Por auditar", vacio: "No hay sacos por auditar." },
        { valor: "AUDITED_APPROVED", texto: "Por liquidar", vacio: "Todo lo aprobado ya se liquidó." },
        { valor: "DISPUTED", texto: "Disputas", vacio: "No hay disputas abiertas." },
        { valor: "SETTLED", texto: "Pagados", vacio: "Aún no hay lotes pagados." },
        { valor: "REJECTED", texto: "Rechazados", vacio: "No hay lotes rechazados." },
      ]}
    />
  );
}
