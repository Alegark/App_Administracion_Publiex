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
        <h1 id="login-title">Inicia sesión con tu correo y contraseña</h1>
        <p className="login-card__description">
          Al continuar se abrirá el acceso seguro de Publiex para que ingreses tu correo (usuario) y
          contraseña. Si la olvidaste, podrás restablecerla desde esa misma pantalla.
        </p>
        {error ? (
          <p className="login-card__error" role="alert">
            {error}
          </p>
        ) : null}
        <a className="publiex-button publiex-button--primary login-card__button" href="/auth/login">
          Continuar al acceso
        </a>
        <p className="login-card__note">
          Solo puede acceder la cuenta propietaria. El registro de usuarios está cerrado.
        </p>
      </section>
    </main>
  );
}
