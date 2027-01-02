import { FormEvent, useState } from "react";
import { apiRequest, jsonBody, User } from "./api";
import PasswordInput from "./PasswordInput";
import ThemeToggle from "./ThemeToggle";

interface LoginPageProps {
  onLogin: (user: User) => void;
}

export default function LoginPage({ onLogin }: LoginPageProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const user = await apiRequest<User>("/api/auth/login", {
        method: "POST",
        body: jsonBody({ email, password }),
      });
      onLogin(user);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to sign in. Try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <a className="skip-link" href="#login-main">
        Skip to sign in
      </a>
      <main className="login-layout">
        <div className="login-frame">
          <header className="login-masthead">
            <div className="login-masthead-left">
              <p className="login-brand">
                <span className="login-brand-mark" aria-hidden="true">B</span>
                <span className="login-brand-name">BITS College</span>
              </p>
              <p className="login-system-name">Gradebook</p>
            </div>
            <div className="login-toolbar">
              <ThemeToggle />
            </div>
          </header>

          <section id="login-main" className="login-card" aria-labelledby="login-title" tabIndex={-1}>
            <div className="login-card-inner">
              <h1 id="login-title" className="login-title">Sign in</h1>
              <p className="login-description">
                Use the email address and password issued for your BITS College account.
              </p>
              <form className="form-stack" onSubmit={submit}>
                <label htmlFor="login-email">
                  College email
                  <input
                    id="login-email"
                    type="email"
                    name="email"
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                    aria-describedby={error ? "login-error" : undefined}
                  />
                </label>
                <label htmlFor="login-password">
                  Password
                  <PasswordInput
                    id="login-password"
                    name="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    aria-describedby={error ? "login-error" : undefined}
                  />
                </label>
                {error && <p id="login-error" className="form-error" role="alert">{error}</p>}
                <button
                  className={`primary-button login-submit${submitting ? " is-submitting" : ""}`}
                  type="submit"
                  disabled={submitting}
                  aria-busy={submitting}
                >
                  {submitting ? "Signing in..." : "Sign in"}
                </button>
              </form>
              <p className="login-footnote">
                Need an account? Contact your academic administrator.
              </p>
            </div>
          </section>

          <footer className="login-footer">
            <span>BITS College</span>
            <span className="login-footer-rule" aria-hidden="true" />
            <span>Academic records</span>
          </footer>
        </div>
      </main>
    </>
  );
}
