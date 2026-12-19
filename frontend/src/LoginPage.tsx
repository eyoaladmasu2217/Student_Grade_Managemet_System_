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
        <section className="login-aside" aria-label="About this workspace">
          <div className="login-aside-inner">
            <h1 className="login-aside-title">
              Grade records, kept clear.
            </h1>
            <p className="login-aside-lead">
              One workspace for academic administrators, instructors, and
              students to manage results with care.
            </p>
            <dl className="login-facts">
              <div className="login-fact">
                <dt>For administrators</dt>
                <dd>Set up terms, courses, sections, and the grade scale.</dd>
              </div>
              <div className="login-fact">
                <dt>For instructors</dt>
                <dd>Record scores, release grades, and handle correction requests.</dd>
              </div>
              <div className="login-fact">
                <dt>For students</dt>
                <dd>See released results and acknowledge instructor feedback.</dd>
              </div>
            </dl>
            <p className="login-aside-foot">BITS College · Academic services office</p>
          </div>
        </section>

        <section id="login-main" className="login-card" aria-labelledby="login-title" tabIndex={-1}>
          <div className="login-card-inner">
            <h2 id="login-title">Sign in</h2>
            <p className="login-description">
              Use the college account provided by your administrator.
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
                  autoFocus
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
              <button className="primary-button login-submit" type="submit" disabled={submitting}>
                {submitting ? "Signing in..." : "Sign in"}
              </button>
            </form>
            <div className="login-foot">
              <p className="login-footnote">
                Need an account? Contact your academic administrator.
              </p>
              <div className="login-toolbar">
                <ThemeToggle />
              </div>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
