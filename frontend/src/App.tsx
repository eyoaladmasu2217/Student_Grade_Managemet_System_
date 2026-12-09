import { lazy, Suspense, useEffect, useState } from "react";
import { ApiError, apiRequest, User } from "./api";
import ConnectionBanner from "./ConnectionBanner";
import { titleForRole } from "./documentTitle";
import LoginPage from "./LoginPage";
import PasswordChangeForm from "./PasswordChangeForm";
import ScrollToTop from "./ScrollToTop";
import ThemeToggle from "./ThemeToggle";

const AdminDashboard = lazy(() => import("./AdminDashboard"));
const InstructorDashboard = lazy(() => import("./InstructorDashboard"));
const StudentDashboard = lazy(() => import("./StudentDashboard"));

type SessionState = "loading" | "signed-out" | "signed-in" | "unavailable";

const roleLabels: Record<User["role"], string> = {
  admin: "Academic administrator",
  instructor: "Instructor",
  student: "Student",
};

function initialsOf(fullName: string): string {
  return fullName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [sessionState, setSessionState] = useState<SessionState>("loading");
  const [error, setError] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [accountMessage, setAccountMessage] = useState("");

  useEffect(() => {
    document.title = titleForRole(user?.role);
  }, [user]);

  useEffect(() => {
    let active = true;
    apiRequest<User>("/api/auth/me")
      .then((currentUser) => {
        if (active) {
          setUser(currentUser);
          setSessionState("signed-in");
        }
      })
      .catch((requestError: unknown) => {
        if (!active) {
          return;
        }
        if (requestError instanceof ApiError && requestError.status === 401) {
          setSessionState("signed-out");
          return;
        }
        setError(
          requestError instanceof Error
            ? requestError.message
            : "The API could not be reached.",
        );
        setSessionState("unavailable");
      });

    return () => {
      active = false;
    };
  }, []);

  async function signOut() {
    try {
      await apiRequest<void>("/api/auth/logout", { method: "POST" });
      setUser(null);
      setSessionState("signed-out");
      setError("");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to sign out. Try again.",
      );
    }
  }

  async function signOutEverywhere() {
    try {
      await apiRequest<void>("/api/auth/logout-all", { method: "POST" });
      setUser(null);
      setSessionState("signed-out");
      setError("");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to sign out all devices. Try again.",
      );
    }
  }

  if (sessionState === "loading") {
    return (
      <main
        id="main-content"
        className="loading-screen"
        aria-live="polite"
        aria-busy="true"
      >
        <div className="loading-shell">
          <span className="loading-indicator" aria-hidden="true" />
          <p className="loading-copy">Loading your workspace...</p>
          <div className="skeleton-grid" aria-hidden="true">
            <span className="skeleton skeleton-stat" />
            <span className="skeleton skeleton-stat" />
            <span className="skeleton skeleton-stat" />
          </div>
          <div className="skeleton-grid skeleton-grid--panels" aria-hidden="true">
            <span className="skeleton skeleton-panel" />
            <span className="skeleton skeleton-panel" />
          </div>
        </div>
      </main>
    );
  }

  if (sessionState === "unavailable") {
    return (
      <main id="main-content" className="loading-screen">
        <section className="notice-card">
          <p className="eyebrow">CONNECTION ISSUE</p>
          <h1>We could not load your workspace.</h1>
          <p>{error}</p>
          <button className="secondary-button" onClick={() => window.location.reload()}>
            Try again
          </button>
        </section>
      </main>
    );
  }

  if (!user) {
    return (
      <LoginPage
        onLogin={(signedInUser) => {
          setUser(signedInUser);
          setSessionState("signed-in");
        }}
      />
    );
  }

  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      <main id="main-content" className="app-shell">
        <header className="topbar">
          <a className="brand" href="/" aria-label="BITS College gradebook home">
            <span className="brand-mark" aria-hidden="true">B</span>
            <span className="brand-copy">
              <strong>BITS College</strong>
              <small>Academic services</small>
            </span>
          </a>
          <div className="account-menu">
            <span className="account-chip">
              <span className="avatar" aria-hidden="true">{initialsOf(user.full_name)}</span>
              <span className="account-details">
                <strong>{user.full_name}</strong>
                <small>{roleLabels[user.role]}</small>
              </span>
            </span>
            <div className="account-actions">
              <ThemeToggle />
              <button
                className="secondary-button secondary-button--compact"
                onClick={() => {
                  setAccountMessage("");
                  setChangingPassword((isOpen) => !isOpen);
                }}
              >
                Change password
              </button>
              <button
                className="secondary-button secondary-button--compact"
                onClick={signOut}
              >
                Sign out
              </button>
              <button
                className="secondary-button secondary-button--compact"
                onClick={() => {
                  if (window.confirm("Sign out of all devices?")) {
                    void signOutEverywhere();
                  }
                }}
              >
                Sign out everywhere
              </button>
            </div>
          </div>
        </header>

        <ConnectionBanner />
        {error && <p className="form-error global-error" role="alert">{error}</p>}
        {accountMessage && <p className="success-message global-error" role="status">{accountMessage}</p>}
        {changingPassword && (
          <PasswordChangeForm
            onCancel={() => setChangingPassword(false)}
            onComplete={() => {
              setChangingPassword(false);
              setAccountMessage("Password updated. Other active sessions have been signed out.");
            }}
          />
        )}
        <Suspense
          fallback={
            <div className="dashboard-layout" aria-busy="true" aria-live="polite">
              <p className="visually-hidden" role="status">Loading your workspace...</p>
            </div>
          }
        >
          {user.role === "admin" && <AdminDashboard />}
          {user.role === "instructor" && <InstructorDashboard />}
          {user.role === "student" && <StudentDashboard />}
        </Suspense>
        <ScrollToTop />
        <footer className="app-footer">
          <span>BITS College · Student Grade Management System</span>
          <span>For account help, contact your academic administrator.</span>
        </footer>
      </main>
    </>
  );
}
