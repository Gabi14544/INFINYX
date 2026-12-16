import Backup from "../../security/Backup";
import ChangeKeys from "../../security/ChangeKeys";
import { useState } from "react";
import { useAuthStore } from "../stores/useAuthStore";
import ThemeToggle from "../../../shared/components/ThemeToggle";
export default function AuthCard() {
  const auth = useAuthStore();
  const [register, tab] = useState(new URLSearchParams(location.search).has("registro"));
  const [email, setEmail] = useState(auth.user?.email ?? "");
  const [password, pass] = useState("");
  const [otp, code] = useState("");
  const [factor, totp] = useState("");
  const [visible, show] = useState(false);
  const [resent, notify] = useState(false);
  const waiting = auth.isAwaitingOtp;
  function selectTab(create: boolean) {
    tab(create);
    const url = new URL(location.href);
    if (create) url.searchParams.set("registro", "");
    else url.searchParams.delete("registro");
    history.replaceState(history.state, "", url);
    show(false);
    pass("");
    totp("");
    code("");
    notify(false);
  }
  const strength = Math.min(4, Math.floor(password.length / 6) + Number(/\d/.test(password) && /[^a-z0-9]/i.test(password)));
  return (
    <main className="login">
      <aside>
        <a className="brand" href="/">
          <img width="42" src="/favicon.svg" alt="" />
          INFINYX
        </a>
        <h1>
          Privado desde
          <br />
          <em>el origen.</em>
        </h1>
        <p>El contenido se cifra en tu dispositivo. La clave de la bóveda se usa en la memoria de esta pestaña.</p>
      </aside>
      <div className="fixed right-5 top-5">
        <ThemeToggle />
      </div>
      <div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            auth.clearError();
            if (waiting) {
              if (await auth.verifySignUpOtp(otp)) selectTab(false);
              code("");
              return;
            }
            if (register) {
              const normalized = email.trim().toLowerCase();
              setEmail(normalized);
              notify(false);
              if ((await auth.signUp(normalized, password)) === "existing") selectTab(false);
            } else await auth.signIn(email, password, factor);
            pass("");
            totp("");
          }}
        >
          <small>INFINYX / ACCESO</small>
          <h2>
            {waiting
              ? "Confirma tu correo"
              : register
                ? "Crea tu bóveda"
                : auth.user
                  ? "Desbloquea tu bóveda"
                  : "Acceso a la bóveda"}
          </h2>
          {waiting ? (
            <>
              <p>Introduce el código de confirmación de {auth.otpEmail}. Si tu cuenta ya está activa, inicia sesión.</p>
              <label>
                Código de confirmación
                <input
                  required
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6,8}"
                  value={otp}
                  onChange={(e) => code(e.target.value.replace(/\D/g, "").slice(0, 8))}
                />
              </label>
              <button type="button" onClick={async () => notify(await auth.resendSignUpOtp())}>
                Reenviar código
              </button>
              <button type="button" onClick={() => auth.cancelOtpFlow()}>
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  auth.cancelOtpFlow();
                  selectTab(false);
                }}
              >
                Ya tengo cuenta. Iniciar sesión
              </button>
              {resent && <p role="status">Correo reenviado</p>}
            </>
          ) : (
            <>
              <div className="tools" role="tablist" aria-label="Acceso">
                {[false, true].map((v) => (
                  <button
                    type="button"
                    role="tab"
                    key={String(v)}
                    aria-selected={v === register}
                    disabled={auth.isLoading}
                    onClick={() => {
                      selectTab(v);
                      auth.clearError();
                    }}
                  >
                    {v ? "Crear cuenta" : "Iniciar Sesión"}
                  </button>
                ))}
              </div>
              <label>
                Email corporativo
                <input
                  type="email"
                  required
                  value={email}
                  autoComplete="username"
                  disabled={auth.isLoading}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    auth.clearError();
                  }}
                />
              </label>
              <label>
                Contraseña maestra
                <input
                  type={visible ? "text" : "password"}
                  value={password}
                  required
                  minLength={register ? 15 : 1}
                  maxLength={1024}
                  autoComplete={register ? "new-password" : "current-password"}
                  onChange={(e) => pass(e.target.value)}
                />
              </label>
              <button type="button" onClick={() => show(!visible)}>
                {visible ? "Ocultar" : "Mostrar"} contraseña
              </button>
              {register ? (
                <>
                  <meter aria-label="Fortaleza estimada" value={strength} max={4} />
                  <p>Usa al menos 15 caracteres. Guarda tu contraseña en un lugar seguro. Sin ella puedes perder el acceso.</p>
                </>
              ) : (
                <details>
                  <summary>Uso un autenticador</summary>
                  <label>
                    Código TOTP
                    <input
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={factor}
                      onChange={(e) => totp(e.target.value)}
                    />
                  </label>
                </details>
              )}
            </>
          )}
          {auth.error && <p role="alert">{auth.error}</p>}
          {auth.authSuccessMessage && <p role="status">{auth.authSuccessMessage}</p>}
          <button className="primary" type="submit" disabled={auth.isLoading}>
            {auth.isLoading ? "Verificando…" : waiting ? "Confirmar" : register ? "Crear mi bóveda" : "Desbloquear bóveda"}
          </button>
          <a href="/ayuda">Ayuda con el acceso →</a>
        </form>
        <ChangeKeys mode="recover" />
        <Backup />
      </div>
    </main>
  );
}
