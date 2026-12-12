import type { Metadata, Viewport } from "next";
import { Fraunces, JetBrains_Mono, Manrope, Nunito } from "next/font/google";
import "./globals.css";
import Proveedores from "@/components/Proveedores";

// Titulares editoriales (serif con itálica), texto de interfaz, cifras tipo instrumento y la marca.
const fraunces = Fraunces({ variable: "--f-titular", subsets: ["latin"], style: ["normal", "italic"], axes: ["opsz", "SOFT"] });
const manrope = Manrope({ variable: "--f-texto", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--f-mono", subsets: ["latin"] });
const nunito = Nunito({ variable: "--f-marca", subsets: ["latin"], weight: ["800", "900"] });

export const metadata: Metadata = {
  title: "Plastesoro · Lo que el mar trae, Cartagena lo convierte en tesoro",
  description:
    "Canecas inteligentes que reciben el plástico de playas, caños y zonas turísticas de Cartagena, lo validan con visión artificial, lo hacen trazable y le pagan a quien lo recoge.",
};

export const viewport: Viewport = {
  themeColor: "#03301f",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${fraunces.variable} ${manrope.variable} ${mono.variable} ${nunito.variable}`}>
      <body>
        <Proveedores>{children}</Proveedores>
      </body>
    </html>
  );
}
