"use client";
// Vista de inicio de sesión de una puerta. Con login real: correo y contraseña de Supabase y el perfil
// sale de GET /auth/me. En modo demo (sin llaves de Supabase en el front): usuarios de prueba del rol.
// Al entrar va a ?siguiente= si el rol puede verla; si no, a la zona de su rol.
import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Eye, EyeOff, LogIn, Monitor, Smartphone } from "lucide-react";
import Logo, { SimboloP } from "@/components/marca/Logo";
import { Avatar, Boton, CajaError, Campo, Entrada, Insignia } from "@/components/ui";
import { PUERTAS, USUARIOS_DEMO, ZONA, destinoPara } from "@/lib/demo";
import { ROL_NOMBRE } from "@/lib/formato";
import { useSesion } from "@/lib/sesion";
import { ICONO, rutaSegura } from "../Entrar";
import s from "../entrar.module.css";

export default function IniciarSesion() {
  const { entrar, entrarConClave, loginReal, usuario } = useSesion();
  const router = useRouter();
  const params = useSearchParams();
  const siguiente = rutaSegura(params.get("siguiente"));
  const puerta = PUERTAS.find((p) => p.zona === params.get("zona"));
  const [correo, setCorreo] = useState("");
  const [clave, setClave] = useState("");
  const [ver, setVer] = useState(false);
  const [entrando, setEntrando] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  const volver = `/entrar${siguiente ? `?siguiente=${encodeURIComponent(siguiente)}` : ""}`;
  const destino = siguiente ?? puerta?.zona ?? null;

  async function conClave(e: React.FormEvent) {
    e.preventDefault();
    setEntrando("clave");
    setError(null);
    try {
      const u = await entrarConClave(correo, clave);
      router.replace(destinoPara(u.role, destino));
    } catch (err) {
      setError(err);
      setEntrando(null);
    }
  }

  async function comoDemo(id: string) {
    setEntrando(id);
    setError(null);
    try {
      const u = await entrar(id);
      router.replace(destinoPara(u.role, destino));
    } catch (err) {
      setError(err);
      setEntrando(null);
    }
  }

  if (!puerta) {
    return (
      <main className={s.sesion}>
        <div className={s.sesionCaja}>
          <h1>Elige primero tu puerta</h1>
          <Link href="/entrar" className={s.sesionVolver}>
            <ArrowLeft size={16} /> Ver las puertas
          </Link>
        </div>
      </main>
    );
  }

  const Icono = ICONO[puerta.zona];
  const Disp = puerta.dispositivo === "Celular" ? Smartphone : Monitor;
  const demo = USUARIOS_DEMO.filter((u) => puerta.roles.includes(u.rol));

  return (
    <main className={s.sesion}>
      <section className={s.sesionForm}>
        <Link href="/" aria-label="Plastesoro, volver al inicio" className={s.sesionMarca}>
          <Logo tamano={36} className={s.sesionLogo} />
        </Link>

        <div className={s.sesionCaja}>
          <Link href={volver} className={s.sesionVolver}>
            <ArrowLeft size={15} /> Cambiar de puerta
          </Link>
          <div className={s.sesionRol}>
            <span className={s.puertaIcono}>{Icono && <Icono size={22} />}</span>
            <div>
              <small>Iniciar sesión</small>
              <h1>{puerta.titulo}</h1>
            </div>
          </div>
          <div className={s.puertaMeta}>
            <span>
              <Disp size={14} /> {puerta.dispositivo}
            </span>
            {puerta.pantallas.map((x) => (
              <span key={x}>{x}</span>
            ))}
          </div>

          {usuario && (
            <button type="button" className={s.continuar} onClick={() => router.push(destinoPara(usuario.role, destino))}>
              <Avatar nombre={usuario.full_name} tamano={40} />
              <span>
                <strong>Continuar como {usuario.full_name}</strong>
                <small>
                  {ROL_NOMBRE[usuario.role]} · {destinoPara(usuario.role, destino)}
                </small>
              </span>
              <ArrowRight size={18} />
            </button>
          )}

        <CajaError error={error} titulo="No pudimos iniciar sesión" />

        {loginReal ? (
          <form className={s.login} onSubmit={conClave}>
            <Campo etiqueta="Correo">
              <Entrada type="email" autoComplete="username" required autoFocus value={correo} onChange={(e) => setCorreo(e.target.value)} placeholder="nombre@empresa.co" />
            </Campo>
            <Campo etiqueta="Contraseña">
              <div className={s.clave}>
                <Entrada type={ver ? "text" : "password"} autoComplete="current-password" required value={clave} onChange={(e) => setClave(e.target.value)} />
                <button type="button" onClick={() => setVer((v) => !v)} aria-label={ver ? "Ocultar contraseña" : "Mostrar contraseña"}>
                  {ver ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </Campo>
            <Boton type="submit" tamano="grande" ancho cargando={entrando === "clave"} icono={<LogIn size={17} />}>
              Iniciar sesión
            </Boton>
            <p className={s.sesionAyuda}>¿No tienes cuenta o la olvidaste? Pídela a operación de Plastesoro.</p>
          </form>
        ) : (
          <div className={s.login}>
            <Insignia tono="aviso" punto>
              Modo demo · login apagado
            </Insignia>
            <p className={s.sesionAyuda}>Mientras el login no esté configurado, entra con un usuario de prueba de este rol.</p>
            {demo.map((u) => (
              <button key={u.id} type="button" className={s.usuario} onClick={() => comoDemo(u.id)} disabled={!!entrando} data-cargando={entrando === u.id || undefined}>
                <Avatar nombre={u.nombre} tamano={38} />
                <span className={s.usuarioTexto}>
                  <strong>Entrar como {u.nombre}</strong>
                  <small>{u.quien}</small>
                </span>
                <span className={s.usuarioDestino}>
                  {ZONA[u.rol]} <ArrowRight size={16} />
                </span>
              </button>
            ))}
            {demo.length === 0 && <p className={s.sesionAyuda}>Esta zona aún no tiene usuario de prueba.</p>}
          </div>
        )}
        </div>
      </section>

      <section className={s.sesionArte} aria-hidden="true">
        <svg className={s.sesionOla} viewBox="0 0 120 800" preserveAspectRatio="none">
          <path d="M0 0 H70 C20 90 110 170 60 270 C10 370 100 450 55 560 C20 650 95 720 50 800 H0 Z" />
        </svg>
        <i className={s.burbuja} style={{ width: 150, height: 150, top: "9%", right: "12%" }} />
        <i className={s.burbuja} style={{ width: 90, height: 90, top: "58%", left: "18%" }} />
        <i className={s.burbuja} style={{ width: 260, height: 260, bottom: "-4%", right: "8%" }} />
        <i className={s.burbuja} style={{ width: 46, height: 46, top: "34%", right: "40%" }} />
        <div className={s.sesionSello}>
          <span className={s.sesionHalo} />
          <SimboloP tamano={120} />
          <Logo tamano={54} className={s.sesionLogoGrande} />
          <span className={s.sesionCiudad}>Recuperación circular · Cartagena</span>
        </div>
        <div className={s.sesionLema}>
          <h2>
            Lo que el mar trae, <em>Cartagena</em> lo convierte en tesoro.
          </h2>
          <p>{puerta.hace}</p>
        </div>
      </section>
    </main>
  );
}
