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

export function LoginPage() {
  const error = authErrorMessage();

  return (
    <main className="login-page">
      <section className="login-card" aria-labelledby="login-title">
        <div className="login-card__brand" aria-label="Publiex">
          Publiex
        </div>
        <p className="login-card__eyebrow">Administrativo</p>
        <h1 id="login-title">Inicia sesión para continuar</h1>
        <p className="login-card__description">
          Accede al panel de Publiex mediante el inicio de sesión seguro.
        </p>
        {error ? (
          <p className="login-card__error" role="alert">
            {error}
          </p>
        ) : null}
        <a className="publiex-button publiex-button--primary login-card__button" href="/auth/login">
          Iniciar sesión
        </a>
        <p className="login-card__note">El registro de usuarios está cerrado.</p>
      </section>
    </main>
  );
}
