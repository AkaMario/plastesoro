// Pantalla provisional para las zonas que está construyendo el equipo (/app, /b2b, /driver).
import Link from "next/link";
import Logo from "./Logo";
import styles from "./construccion.module.css";

export default function EnConstruccion({ zona, descripcion }: { zona: string; descripcion: string }) {
  return (
    <main className={styles.pantalla}>
      <Logo tamano={40} />
      <span className={styles.zona}>{zona}</span>
      <h1>{descripcion}</h1>
      <p>Esta zona la está construyendo el equipo. Muy pronto vas a poder usarla aquí.</p>
      <Link href="/" className={styles.volver}>
        ← Volver a la intro
      </Link>
    </main>
  );
}
