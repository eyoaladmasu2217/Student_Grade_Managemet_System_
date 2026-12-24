import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { ApiError, apiRequest, User } from "./api";
import ConnectionBanner from "./ConnectionBanner";
import { titleForRole } from "./documentTitle";
import LoginPage from "./LoginPage";
import PasswordChangeForm from "./PasswordChangeForm";
import ScrollToTop from "./ScrollToTop";
import ThemeToggle from "./ThemeToggle";
import useScrollProgress from "./useScrollProgress";

const AdminDashboard = lazy(() => import("./AdminDashboard"));
const InstructorDashboard = lazy(() => import("./InstructorDashboard"));
const StudentDashboard = lazy(() => import("./StudentDashboard"));

type SessionState = "loading" | "signed-out" | "signed-in" | "unavailable";

const roleLabels: Record<User["role"], string> = {
  admin: "academic administrator",
  instructor: "instructor",
  student: "student",
};

const railLinks: Record<User["role"], { href: string; label: string }[]> = {
  admin: [
    { href: "#admin-years", label: "years" },
    { href: "#admin-terms", label: "terms" },
    { href: "#admin-accounts", label: "accounts" },
    { href: "#admin-courses", label: "courses" },
    { href: "#admin-enrollment", label: "enrollment" },
    { href: "#admin-scale", label: "grade scale" },
    { href: "#admin-approvals", label: "approvals" },
    { href: "#admin-audit", label: "audit trail" },
  ],
  instructor: [
    { href: "#instructor-categories", label: "categories" },
    { href: "#instructor-scores", label: "scores" },
    { href: "#instructor-feedback", label: "feedback" },
    { href: "#instructor-changes", label: "changes" },
  ],
  student: [
    { href: "#student-grades", label: "my grades" },
    { href: "#what-if-title", label: "what-if" },
    { href: "#effort-title", label: "effort plan" },
  ],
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
  const [accountOpen, setAccountOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [activeHash, setActiveHash] = useState("");
  const accountRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const scrollProgress = useScrollProgress();

  useEffect(() => {
    const onHashChange = () => {
      setActiveHash(window.location.hash);
      setNavOpen(false);
    };
    onHashChange();
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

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

  useEffect(() => {
    if (!accountOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setAccountOpen(false);
    }
    function onPointerDown(event: MouseEvent) {
      if (!accountRef.current?.contains(event.target as Node)) {
        setAccountOpen(false);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [accountOpen]);

  useEffect(() => {
    if (!navOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setNavOpen(false);
        menuButtonRef.current?.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [navOpen]);

  async function signOut() {
    try {
      await apiRequest<void>("/api/auth/logout", { method: "POST" });
      setUser(null);
      setSessionState("signed-out");
      setError("");
      setAccountOpen(false);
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
      setAccountOpen(false);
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
          <p className="loading-copy">Opening your workspace...</p>
          <div className="tile-band" aria-hidden="true">
            {[0, 1, 2, 3].map((index) => (
              <span className="skeleton skeleton-stat" key={index} />
            ))}
          </div>
        </div>
      </main>
    );
  }

  if (sessionState === "unavailable") {
    return (
      <main id="main-content" className="loading-screen">
        <section className="notice-card">
          <h1>We could not load your workspace.</h1>
          <p>{error}</p>
          <button className="primary-button" onClick={() => window.location.reload()}>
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
      <div className="app-frame">
        {navOpen && (
          <button
            type="button"
            className="rail-backdrop"
            aria-label="Close navigation"
            onClick={() => setNavOpen(false)}
          />
        )}
        <aside
          id="app-rail"
          className={`app-rail${navOpen ? " is-open" : ""}`}
          aria-label="Workspace navigation"
        >
          <div className="rail-head">
            <a className="brand" href="/" aria-label="BITS College gradebook home">
              <span className="brand-mark" aria-hidden="true">B</span>
              <span className="brand-copy">
                <strong>bits college</strong>
                <small>grade console</small>
              </span>
            </a>
            <button
              type="button"
              className="rail-close"
              aria-label="Close navigation"
              onClick={() => {
                setNavOpen(false);
                menuButtonRef.current?.focus();
              }}
            >
              <svg viewBox="0 0 16 16" width="18" height="18" fill="none" aria-hidden="true">
                <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.8" />
              </svg>
            </button>
          </div>
          <nav className="rail-nav" aria-label={`${roleLabels[user.role]} sections`}>
            <span className="rail-nav__label">{roleLabels[user.role]}</span>
            {railLinks[user.role].map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="rail-nav__link"
                aria-current={activeHash === link.href ? "location" : undefined}
                onClick={() => setNavOpen(false)}
              >
                {link.label}
              </a>
            ))}
          </nav>
          <p className="rail-foot">academic services</p>
        </aside>

        <main id="main-content" className="app-shell">
          <header className="topbar">
            <div className="topbar-leading">
              <button
                ref={menuButtonRef}
                type="button"
                className="rail-toggle"
                aria-label="Open navigation"
                aria-expanded={navOpen}
                aria-controls="app-rail"
                onClick={() => setNavOpen((open) => !open)}
              >
                <svg viewBox="0 0 18 18" width="20" height="20" fill="none" aria-hidden="true">
                  <path d="M2 4h14M2 9h14M2 14h14" stroke="currentColor" strokeWidth="1.8" />
                </svg>
              </button>
              <div className="topbar-context">
                <span className="topbar-word">
                  {user.role === "admin"
                    ? "academic setup"
                    : user.role === "instructor"
                      ? "gradebooks"
                      : "my results"}
                </span>
                <span className="topbar-role">{roleLabels[user.role]}</span>
              </div>
            </div>
            <div className="account-menu" ref={accountRef}>
              <button
                type="button"
                className="account-chip"
                aria-expanded={accountOpen}
                aria-haspopup="menu"
                onClick={() => {
                  setAccountMessage("");
                  setAccountOpen((open) => !open);
                }}
              >
                <span className="avatar" aria-hidden="true">{initialsOf(user.full_name)}</span>
                <span className="account-details">
                  <strong>{user.full_name}</strong>
                  <small>{roleLabels[user.role]}</small>
                </span>
                <svg className="account-chevron" viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
                  <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.8" />
                </svg>
              </button>
              {accountOpen && (
                <div className="account-popover" role="menu" aria-label="Account actions">
                  <div className="account-popover__theme">
                    <span>Appearance</span>
                    <ThemeToggle />
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    className="account-popover__item"
                    onClick={() => {
                      setAccountOpen(false);
                      setAccountMessage("");
                      setChangingPassword((isOpen) => !isOpen);
                    }}
                  >
                    Change password
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="account-popover__item"
                    onClick={() => void signOut()}
                  >
                    Sign out
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="account-popover__item account-popover__item--danger"
                    onClick={() => {
                      if (window.confirm("Sign out of all devices?")) {
                        void signOutEverywhere();
                      }
                    }}
                  >
                    Sign out everywhere
                  </button>
                </div>
              )}
            </div>
            <div className="topbar-progress" aria-hidden="true">
              <span
                className={`topbar-progress__bar${scrollProgress > 0 ? " is-active" : ""}`}
                style={{ transform: `scaleX(${scrollProgress})` }}
              />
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
      </div>
    </>
  );
}
