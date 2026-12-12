import Link from "next/link";
import { MapPinOff } from "lucide-react";
import EstadoPagina from "@/components/marca/EstadoPagina";

export default function NoEncontrada() {
  return (
    <EstadoPagina titulo="Página no encontrada" icono={<MapPinOff size={38} />}
      descripcion="Revisa la dirección o vuelve al inicio de Plastesoro.">
      <Link href="/">Volver al inicio</Link>
    </EstadoPagina>
  );
}
