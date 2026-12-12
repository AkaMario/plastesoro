// Recorrido visual: qué pasa con un envase, paso a paso (público, para presentar la plataforma).
import type { Metadata } from "next";
import Recorrido from "@/components/recorrido/Recorrido";

export const metadata: Metadata = { title: "Recorrido · Plastesoro", description: "Del envase al pago: el recorrido completo de Plastesoro, paso a paso." };

export default function Pagina() {
  return <Recorrido />;
}
