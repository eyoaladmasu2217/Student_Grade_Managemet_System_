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
        <header className="login-aside">
          <div className="login-brand">
            <svg width="38" height="38" viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M3 6Q12 4 20 10Q28 4 37 6V31Q28 29 20 35Q12 29 3 31ZM20 10V35M8 12L15 14M8 18L15 20M32 12L25 14M32 18L25 20" />
            </svg>
            BITS College
          </div>
          <h1>Gradebook</h1>
        </header>

        <section id="login-main" className="login-card" aria-labelledby="login-title" tabIndex={-1}>
          <div className="login-card-inner">
            <div className="login-toolbar">
              <ThemeToggle />
            </div>
            <h2 id="login-title">Sign in</h2>
            <p className="login-description">
              Enter your BITS College email and password.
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
            <div className="login-foot">
              <p className="login-footnote">
                Need an account? Contact your academic administrator.
              </p>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
