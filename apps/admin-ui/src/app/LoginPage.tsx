import { useEffect, useRef, useState } from "react";

import {
  AUTH_LOGIN_PATH,
  clearLogoutIntent,
  hasLogoutIntent,
  redirectToAuthLogin,
} from "./auth-navigation";

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  invalid_callback: "La sesión no pudo validarse. Intenta de nuevo.",
  login_failed: "No se pudo completar el inicio de sesión.",
  service_unavailable: "El servicio de autenticación no está disponible.",
};

function authErrorMessage(): string | undefined {
  if (typeof window === "undefined") return undefined;
  const code = new URLSearchParams(window.location.search).get("auth_error");
  return code ? (AUTH_ERROR_MESSAGES[code] ?? "No se pudo iniciar sesión.") : undefined;
}

function LoginRedirect() {
  const redirected = useRef(false);

  useEffect(() => {
    if (redirected.current) return;
    redirected.current = true;
    redirectToAuthLogin(window.location);
  }, []);

  return (
    <main className="login-redirect">
      <p className="login-redirect__message" role="status" aria-live="polite">
        Abriendo el acceso seguro…
      </p>
      <a
        className="publiex-button publiex-button--secondary login-redirect__fallback"
        href={AUTH_LOGIN_PATH}
      >
        Abrir inicio de sesión
      </a>
    </main>
  );
}

function LoginFeedbackPage({
  message,
  variant = "error",
}: {
  readonly message: string;
  readonly variant?: "error" | "success";
}) {
  return (
    <main className="login-page">
      <section className="login-card" aria-labelledby="login-title">
        <div className="login-card__brand" aria-label="Publiex">
          Publiex
        </div>
        <p className="login-card__eyebrow">Administrativo</p>
        <h1 id="login-title">Inicia sesión con tu correo y contraseña</h1>
        <p className="login-card__description">
          Al continuar se abrirá el acceso seguro de Publiex para que ingreses tu correo (usuario) y
          contraseña. Si la olvidaste, podrás restablecerla desde esa misma pantalla.
        </p>
        <p
          className={`login-card__feedback login-card__feedback--${variant}`.trim()}
          role={variant === "error" ? "alert" : "status"}
        >
          {message}
        </p>
        <a
          className="publiex-button publiex-button--primary login-card__button"
          href={AUTH_LOGIN_PATH}
        >
          Continuar al acceso
        </a>
        <p className="login-card__note">
          Solo puede acceder la cuenta propietaria. El registro de usuarios está cerrado.
        </p>
      </section>
    </main>
  );
}

export function LoginPage() {
  const error = authErrorMessage();
  const [returnedFromLogout] = useState(hasLogoutIntent);

  useEffect(() => {
    if (returnedFromLogout) clearLogoutIntent();
  }, [returnedFromLogout]);

  if (error) return <LoginFeedbackPage message={error} />;
  if (returnedFromLogout) {
    return (
      <LoginFeedbackPage
        message="Sesión cerrada correctamente. Puedes volver a iniciar sesión cuando quieras."
        variant="success"
      />
    );
  }
  return <LoginRedirect />;
}
