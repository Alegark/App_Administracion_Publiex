import { LoginPage } from "./LoginPage";
import type { SessionStatus } from "./useSession";

interface SessionGateProps {
  readonly status: Exclude<SessionStatus, "authorized">;
}

function SessionCheckingPage() {
  return (
    <main className="auth-checking" aria-busy="true">
      <p className="auth-checking__message" role="status" aria-live="polite">
        Comprobando sesión…
      </p>
    </main>
  );
}

export function SessionGate({ status }: SessionGateProps) {
  if (status === "checking") return <SessionCheckingPage />;
  return <LoginPage />;
}
