import { notFound } from "next/navigation";
import Identidad from "../Identidad";
import { Kyc, Retiros } from "../Revisiones";
import Zonas from "../Zonas";
import { Bitacora, Facturacion } from "../Facturacion";

const SECCIONES = {
  identidad: Identidad,
  kyc: Kyc,
  retiros: Retiros,
  zonas: Zonas,
  facturacion: Facturacion,
  bitacora: Bitacora,
};

export function generateStaticParams() {
  return Object.keys(SECCIONES).map((seccion) => ({ seccion }));
}

export default async function Pagina({ params }: PageProps<"/admin/[seccion]">) {
  const { seccion } = await params;
  if (!Object.hasOwn(SECCIONES, seccion)) notFound();
  const Vista = SECCIONES[seccion as keyof typeof SECCIONES];
  return <Vista />;
}
