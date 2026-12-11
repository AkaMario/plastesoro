// Logo de Plastesoro: la "P" es una flecha de reciclaje que vuelve al tallo, y sigue "lastesoro".
// `dibujar` anima el trazo de la P (se usa en la precarga).
import styles from "./logo.module.css";

type Props = {
  tamano?: number;
  texto?: boolean;
  dibujar?: boolean;
  className?: string;
};

export function SimboloP({ tamano = 40, dibujar = false }: { tamano?: number; dibujar?: boolean }) {
  return (
    <svg
      className={`${styles.simbolo} ${dibujar ? styles.dibujar : ""}`}
      width={tamano * 0.8}
      height={tamano}
      viewBox="0 0 52 64"
      aria-hidden="true"
    >
      {/* tallo + panza: un solo trazo que sube y da la vuelta en sentido horario */}
      <path className={styles.trazo} d="M11 58 V26 A16 16 0 1 1 29.6 41.8" pathLength={100} />
      {/* punta de flecha que apunta de vuelta al tallo */}
      <path className={styles.punta} d="M31.6 29.4 L35.6 54.2 L18.6 44.6 Z" />
    </svg>
  );
}

export default function Logo({ tamano = 30, texto = true, dibujar = false, className }: Props) {
  return (
    <span className={`${styles.logo} ${className ?? ""}`} style={{ fontSize: tamano }} aria-label="Plastesoro">
      <SimboloP tamano={tamano * 1.06} dibujar={dibujar} />
      {texto && <span className={styles.palabra}>lastesoro</span>}
    </span>
  );
}
