import { FormEvent, useEffect, useMemo, useState } from "react";
import { apiRequest, CorrectionReasonCode, GradeBand, jsonBody } from "./api";
import {
  AdminRefreshScope,
  emptyAdminData,
  loadAdminData,
} from "./adminData";
import {
  ApprovalData,
  loadApprovalData,
  reasonCodeLabels,
  reviewGradeChange,
} from "./approvalData";
import LiveTile from "./LiveTile";
import { useScrollReveal } from "./scrollReveal";
import { jumpToSection, TileTone, WorkflowStation } from "./tileData";
import WorkflowLine from "./WorkflowLine";

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "The request could not be completed.";
}

export default function AdminDashboard() {
  const [data, setData] = useState(emptyAdminData);
  const [refresh, setRefresh] = useState<{ key: number; scope: AdminRefreshScope }>({
    key: 0,
    scope: "all",
  });
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [working, setWorking] = useState(false);
  const [busyAction, setBusyAction] = useState("");
  const [approvalData, setApprovalData] = useState<ApprovalData>({
    requests: [],
    auditTrail: [],
  });
  const [approvalLoading, setApprovalLoading] = useState(false);
  const [approvalError, setApprovalError] = useState("");
  const [reviewNotes, setReviewNotes] = useState<Record<number, string>>({});
  const [reviewing, setReviewing] = useState(false);
  const [userQuery, setUserQuery] = useState("");
  const [showAllSections, setShowAllSections] = useState(false);
  const [approvalSection, setApprovalSection] = useState("");
  const [approvalReason, setApprovalReason] = useState("");
  const [expandedRequests, setExpandedRequests] = useState<Record<number, boolean>>({});
  const [auditEvent, setAuditEvent] = useState("");
  const [auditLimit, setAuditLimit] = useState(8);
  const revealRef = useScrollReveal<HTMLElement>(
    {},
    loading ? "loading" : `ready-${data.sections.length}-${approvalData.requests.length}-${data.users.length}`,
  );

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setLoadError("");
      try {
        const patch = await loadAdminData(refresh.scope);
        if (active) {
          setData((current) => ({ ...current, ...patch }));
          setLastUpdated(new Date());
        }
      } catch (loadError) {
        if (active) {
          setLoadError(messageOf(loadError));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [refresh]);

  useEffect(() => {
    let active = true;
    setApprovalLoading(true);
    setApprovalError("");
    loadApprovalData(data.sections)
      .then((result) => {
        if (active) setApprovalData(result);
      })
      .catch((loadError: unknown) => {
        if (active) setApprovalError(messageOf(loadError));
      })
      .finally(() => {
        if (active) setApprovalLoading(false);
      });
    return () => {
      active = false;
    };
  }, [data.sections, refresh]);

  function refreshAll() {
    setRefresh((current) => ({ key: current.key + 1, scope: "all" }));
  }

  async function save(
    event: FormEvent<HTMLFormElement>,
    action: () => Promise<unknown>,
    successMessage: string,
    resetForm = true,
    scope: AdminRefreshScope = "all",
    busyLabel = "Saving...",
  ) {
    const form = event.currentTarget;
    event.preventDefault();
    setError("");
    setMessage("");
    setWorking(true);
    setBusyAction(busyLabel);
    try {
      await action();
      if (resetForm) form.reset();
      setMessage(successMessage);
      setRefresh((current) => ({ key: current.key + 1, scope }));
    } catch (saveError) {
      setError(messageOf(saveError));
    } finally {
      setWorking(false);
      setBusyAction("");
    }
  }

  async function createYear(event: FormEvent<HTMLFormElement>) {
    const form = new FormData(event.currentTarget);
    const payload = {
      name: String(form.get("name") ?? ""),
      start_date: String(form.get("start_date") ?? ""),
      end_date: String(form.get("end_date") ?? ""),
    };
    await save(
      event,
      () => apiRequest("/api/academic-years", { method: "POST", body: jsonBody(payload) }),
      "Academic year created.",
      true,
      "calendar",
      "Adding year...",
    );
  }

  async function createTerm(event: FormEvent<HTMLFormElement>) {
    const form = new FormData(event.currentTarget);
    const yearId = Number(form.get("academic_year_id"));
    const payload = {
      name: String(form.get("name") ?? ""),
      start_date: String(form.get("start_date") ?? ""),
      end_date: String(form.get("end_date") ?? ""),
    };
    await save(
      event,
      () =>
        apiRequest(`/api/academic-years/${yearId}/terms`, {
          method: "POST",
          body: jsonBody(payload),
        }),
      "Academic term created.",
      true,
      "calendar",
      "Adding term...",
    );
  }

  async function createUser(event: FormEvent<HTMLFormElement>) {
    const form = new FormData(event.currentTarget);
    const payload = {
      full_name: String(form.get("full_name") ?? ""),
      email: String(form.get("email") ?? ""),
      password: String(form.get("password") ?? ""),
      role: String(form.get("role") ?? "student"),
    };
    await save(
      event,
      () => apiRequest("/api/users", { method: "POST", body: jsonBody(payload) }),
      "Account created.",
      true,
      "users",
      "Creating account...",
    );
  }

  async function createCourse(event: FormEvent<HTMLFormElement>) {
    const form = new FormData(event.currentTarget);
    const payload = {
      code: String(form.get("code") ?? ""),
      title: String(form.get("title") ?? ""),
      description: String(form.get("description") ?? ""),
    };
    await save(
      event,
      () => apiRequest("/api/courses", { method: "POST", body: jsonBody(payload) }),
      "Course created.",
      true,
      "catalog",
      "Adding course...",
    );
  }

  async function createSection(event: FormEvent<HTMLFormElement>) {
    const form = new FormData(event.currentTarget);
    const courseId = Number(form.get("course_id"));
    const payload = {
      term_id: Number(form.get("term_id")),
      instructor_id: Number(form.get("instructor_id")),
      section_code: String(form.get("section_code") ?? ""),
    };
    await save(
      event,
      () =>
        apiRequest(`/api/courses/${courseId}/sections`, {
          method: "POST",
          body: jsonBody(payload),
        }),
      "Course section created.",
      true,
      "sections",
      "Adding section...",
    );
  }

  async function enrollStudent(event: FormEvent<HTMLFormElement>) {
    const form = new FormData(event.currentTarget);
    const sectionId = Number(form.get("section_id"));
    const payload = { student_id: Number(form.get("student_id")) };
    await save(
      event,
      () =>
        apiRequest(`/api/sections/${sectionId}/enrollments`, {
          method: "POST",
          body: jsonBody(payload),
        }),
      "Student enrolled.",
      true,
      "sections",
      "Enrolling student...",
    );
  }

  async function saveGradeScale(event: FormEvent<HTMLFormElement>) {
    await save(
      event,
      () =>
        apiRequest("/api/grade-scale", {
          method: "PUT",
          body: jsonBody({ bands: data.gradeBands }),
        }),
      "Grade scale saved.",
      false,
      "scale",
      "Saving grade scale...",
    );
  }

  function updateBand(index: number, patch: Partial<GradeBand>) {
    setData((current) => ({
      ...current,
      gradeBands: current.gradeBands.map((band, bandIndex) =>
        bandIndex === index ? { ...band, ...patch } : band,
      ),
    }));
  }

  async function review(
    correctionId: number,
    decision: "approve" | "reject",
  ) {
    const note = (reviewNotes[correctionId] ?? "").trim();
    if (decision === "reject" && note.length < 8) {
      setError("Enter a rejection note of at least 8 characters.");
      return;
    }
    setError("");
    setMessage("");
    setReviewing(true);
    setBusyAction("Reviewing request...");
    try {
      await reviewGradeChange(correctionId, decision, note);
      setApprovalData(await loadApprovalData(data.sections));
      setReviewNotes((current) => ({ ...current, [correctionId]: "" }));
      setMessage(
        decision === "approve"
          ? "Grade change approved and applied."
          : "Grade change request rejected.",
      );
    } catch (reviewError) {
      setError(messageOf(reviewError));
    } finally {
      setReviewing(false);
      setBusyAction("");
    }
  }

  const sectionLabels = useMemo(
    () =>
      new Map(
        data.sections.map((section) => [
          section.id,
          `${section.course_code} · Section ${section.section_code}`,
        ]),
      ),
    [data.sections],
  );
  const visibleSections = useMemo(
    () => (showAllSections ? data.sections : data.sections.slice(0, 6)),
    [data.sections, showAllSections],
  );
  const sortedGradeBands = useMemo(
    () =>
      [...data.gradeBands].sort(
        (left, right) => left.minimum_percentage - right.minimum_percentage,
      ),
    [data.gradeBands],
  );
  const gradeScaleIssues = useMemo(() => {
    const issues: string[] = [];
    const codes = data.gradeBands
      .map((band) => band.code.trim().toUpperCase())
      .filter(Boolean);
    if (data.gradeBands.length < 2) issues.push("Keep at least two grade bands.");
    if (!data.gradeBands.some((band) => band.minimum_percentage === 0)) {
      issues.push("Include one band starting at 0%.");
    }
    if (new Set(codes).size !== codes.length) {
      issues.push("Grade codes must be unique.");
    }
    if (
      data.gradeBands.some(
        (band) => band.minimum_percentage < 0 || band.minimum_percentage > 100,
      )
    ) {
      issues.push("Minimums must be between 0% and 100%.");
    }
    return issues;
  }, [data.gradeBands]);
  const filteredRequests = useMemo(
    () =>
      approvalData.requests.filter(
        (request) =>
          (!approvalSection || String(request.section_id) === approvalSection) &&
          (!approvalReason || request.reason_code === approvalReason),
      ),
    [approvalData.requests, approvalSection, approvalReason],
  );
  const filteredAuditTrail = useMemo(
    () =>
      approvalData.auditTrail.filter(
        (event) => !auditEvent || event.event === auditEvent,
      ),
    [approvalData.auditTrail, auditEvent],
  );
  const students = useMemo(
    () => data.users.filter((user) => user.role === "student"),
    [data.users],
  );
  const instructors = useMemo(
    () => data.users.filter((user) => user.role === "instructor"),
    [data.users],
  );
  const admins = useMemo(
    () => data.users.filter((user) => user.role === "admin"),
    [data.users],
  );
  const filteredUsers = useMemo(() => {
    const query = userQuery.trim().toLowerCase();
    if (!query) return data.users;
    return data.users.filter((user) =>
      [user.full_name, user.email, user.role].some((value) =>
        value.toLowerCase().includes(query),
      ),
    );
  }, [data.users, userQuery]);
  const yearById = useMemo(
    () => new Map(data.years.map((year) => [year.id, year.name])),
    [data.years],
  );
  const stats = useMemo(
    () => [
      { label: "academic years", value: data.years.length, hint: "Calendar records", target: "admin-years", tone: "cyan" as TileTone },
      { label: "terms", value: data.terms.length, hint: "Across all years", target: "admin-terms", tone: "cobalt" as TileTone },
      { label: "courses", value: data.courses.length, hint: "Catalog entries", target: "admin-courses", tone: "lime" as TileTone },
      { label: "sections", value: data.sections.length, hint: "Scheduled classes", target: "admin-courses", tone: "amber" as TileTone },
      { label: "students", value: students.length, hint: "Active accounts", target: "admin-accounts", tone: "magenta" as TileTone },
      { label: "instructors", value: instructors.length, hint: "Teaching staff", target: "admin-accounts", tone: "cyan" as TileTone },
      { label: "administrators", value: admins.length, hint: "Setup access", target: "admin-accounts", tone: "cobalt" as TileTone },
      {
        label: "pending reviews",
        value: approvalData.requests.length,
        hint: "Grade corrections",
        target: "admin-approvals",
        tone: approvalData.requests.length > 0 ? ("magenta" as TileTone) : ("lime" as TileTone),
      },
    ],
    [
      data.years,
      data.terms,
      data.courses,
      data.sections,
      students.length,
      instructors.length,
      admins.length,
      approvalData.requests.length,
    ],
  );
  const setupChecks = useMemo(
    () => [
      { label: "Academic year", done: data.years.length > 0 },
      { label: "Term", done: data.terms.length > 0 },
      { label: "Course", done: data.courses.length > 0 },
      { label: "Instructor", done: instructors.length > 0 },
      { label: "Section", done: data.sections.length > 0 },
      { label: "Student", done: students.length > 0 },
    ],
    [data.years.length, data.terms.length, data.courses.length, data.sections.length, instructors.length, students.length],
  );
  const stations = useMemo<WorkflowStation[]>(() => {
    const done = setupChecks.filter((check) => check.done).length;
    const setupState = done === setupChecks.length ? "done" : done > 0 ? "active" : "pending";
    return [
      { id: "admin-years", label: "calendar", state: data.years.length > 0 && data.terms.length > 0 ? "done" : "attention" },
      { id: "admin-accounts", label: "accounts", state: instructors.length > 0 && students.length > 0 ? "done" : setupState },
      { id: "admin-courses", label: "catalog", state: data.courses.length > 0 && data.sections.length > 0 ? "done" : "active" },
      { id: "admin-scale", label: "grade scale", state: data.gradeBands.length > 0 ? "done" : "attention" },
      {
        id: "admin-approvals",
        label: "approvals",
        state: approvalData.requests.length > 0 ? "attention" : "done",
      },
    ];
  }, [setupChecks, data.years.length, data.terms.length, data.courses.length, data.sections.length, data.gradeBands.length, instructors.length, students.length, approvalData.requests.length]);

  return (
    <section
      ref={revealRef}
      className="dashboard-layout"
      aria-labelledby="admin-title"
      aria-busy={loading || working || reviewing}
    >
      <div className="dashboard-heading" data-reveal>
        <div>
          <h1 id="admin-title">Academic setup</h1>
          <p className="welcome-copy">
            Manage the calendar, accounts, course sections, enrollment, and grade scale.
          </p>
        </div>
        <div className="heading-actions">
          <span className="term-pill">
            {loading ? "Loading setup..." : `${data.sections.length} sections`}
          </span>
          <button
            className="secondary-button secondary-button--compact"
            type="button"
            onClick={refreshAll}
            disabled={loading}
          >
            Refresh
          </button>
          <span className="updated-at" aria-live="polite">
            {lastUpdated
              ? `Updated ${lastUpdated.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
              : "Not updated yet"}
          </span>
        </div>
      </div>

      <WorkflowLine stations={stations} onSelect={jumpToSection} />

      <nav className="admin-quick-nav" aria-label="Admin setup sections" data-reveal>
        <a href="#admin-years">Years</a>
        <a href="#admin-terms">Terms</a>
        <a href="#admin-accounts">Accounts</a>
        <a href="#admin-courses">Courses</a>
        <a href="#admin-enrollment">Enrollment</a>
        <a href="#admin-scale">Grade scale</a>
        <a href="#admin-approvals">Approvals</a>
        <a href="#admin-audit">Audit trail</a>
      </nav>

      {error && <p className="form-error dashboard-message" role="alert">{error}</p>}
      {message && <p className="success-message dashboard-message" role="status">{message}</p>}

      {!loading && !loadError && (
        <>
          <section className="panel setup-panel" aria-labelledby="setup-progress-title" data-reveal>
            <div className="panel-title-row">
              <div>
                <h2 id="setup-progress-title">Getting started</h2>
              </div>
              <span className="term-pill">
                {setupChecks.filter((check) => check.done).length}/{setupChecks.length} complete
              </span>
            </div>
            <div
              className="setup-progress-track"
              role="progressbar"
              aria-label="Academic setup progress"
              aria-valuemin={0}
              aria-valuemax={setupChecks.length}
              aria-valuenow={setupChecks.filter((check) => check.done).length}
            >
              <span
                style={{
                  width: `${(setupChecks.filter((check) => check.done).length / setupChecks.length) * 100}%`,
                }}
              />
            </div>
            <ul className="setup-checks">
              {setupChecks.map((check) => (
                <li key={check.label} className={check.done ? "is-done" : ""}>
                  <span className="setup-check-marker" aria-hidden="true" />
                  {check.label}
                </li>
              ))}
            </ul>
          </section>

          <div className="tile-band" aria-label="Setup figures">
            {stats.map((stat, index) => (
              <LiveTile
                key={stat.label}
                index={index}
                tone={stat.tone}
                label={stat.label}
                value={stat.value}
                caption={stat.hint}
                detail={`${stat.hint}. Activate to open that section.`}
                onActivate={() => jumpToSection(stat.target)}
              />
            ))}
          </div>
        </>
      )}

      {loading ? (
        <>
          <div className="tile-band" aria-hidden="true">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((index) => (
              <span className="skeleton skeleton-stat" key={index} />
            ))}
          </div>
          <div className="dashboard-grid" aria-hidden="true">
            {[0, 1, 2, 3].map((index) => (
              <span className="skeleton skeleton-panel" key={index} />
            ))}
          </div>
          <p className="visually-hidden" role="status" aria-live="polite">
            Loading academic setup...
          </p>
        </>
      ) : loadError ? (
        <div className="panel">
          <p className="form-error" role="alert">{loadError}</p>
          <button
            className="secondary-button"
            type="button"
            onClick={refreshAll}
          >
            Retry loading setup
          </button>
        </div>
      ) : (
        <div className="dashboard-grid">
        <article className="panel" data-reveal id="admin-years">
          <h2>Academic years</h2>
          <form className="form-grid" onSubmit={createYear}>
            <label>
              Name
              <input name="name" placeholder="2026–2027" required maxLength={80} />
            </label>
            <label>
              Starts
              <input name="start_date" type="date" required />
            </label>
            <label>
              Ends
              <input name="end_date" type="date" required />
            </label>
            <button className="primary-button" disabled={working}>
              {working ? busyAction : "Add academic year"}
            </button>
          </form>
          <ul className="record-list">
            {data.years.map((year) => (
              <li key={year.id}>
                <strong>{year.name}</strong>
                <span>{year.start_date} – {year.end_date}</span>
              </li>
            ))}
            {data.years.length === 0 && <li className="empty-state">No academic years yet.</li>}
          </ul>
        </article>

        <article className="panel" data-reveal id="admin-terms">
          <h2>Academic terms</h2>
          <form className="form-grid" onSubmit={createTerm}>
            <label>
              Academic year
              <select name="academic_year_id" required disabled={data.years.length === 0}>
                <option value="">Select a year</option>
                {data.years.map((year) => (
                  <option key={year.id} value={year.id}>{year.name}</option>
                ))}
              </select>
            </label>
            <label>
              Term name
              <input name="name" placeholder="Fall" required maxLength={80} />
            </label>
            <label>
              Starts
              <input name="start_date" type="date" required />
            </label>
            <label>
              Ends
              <input name="end_date" type="date" required />
            </label>
            <button className="primary-button" disabled={working || data.years.length === 0}>
              {working ? busyAction : "Add term"}
            </button>
          </form>
          <ul className="record-list">
            {data.terms.map((term) => (
              <li key={term.id}>
                <strong>{term.name} · {yearById.get(term.academic_year_id)}</strong>
                <span>{term.start_date} – {term.end_date}</span>
              </li>
            ))}
            {data.terms.length === 0 && <li className="empty-state">No terms yet.</li>}
          </ul>
        </article>

        <article className="panel" data-reveal id="admin-accounts">
          <h2>Accounts</h2>
          <form className="form-grid" onSubmit={createUser}>
            <label>
              Full name
              <input name="full_name" required maxLength={160} />
            </label>
            <label>
              College email
              <input name="email" type="email" required />
            </label>
            <label>
              Temporary password
              <input name="password" type="password" required minLength={12} maxLength={128} />
            </label>
            <label>
              Role
              <select name="role" defaultValue="student">
                <option value="student">Student</option>
                <option value="instructor">Instructor</option>
                <option value="admin">Academic administrator</option>
              </select>
            </label>
            <button className="primary-button" disabled={working}>
              {working ? busyAction : "Create account"}
            </button>
          </form>
          <p className="panel-note">
            Accounts are not self-registered. Deliver account credentials to each user securely.
          </p>
          <div className="account-search-row">
            <label>
              Find an account
              <input
                type="search"
                value={userQuery}
                placeholder="Name, email, or role"
                onChange={(event) => setUserQuery(event.target.value)}
              />
            </label>
            <span className="term-pill">{filteredUsers.length} shown</span>
          </div>
          <ul className="record-list">
            {filteredUsers.slice(0, 8).map((user) => (
              <li key={user.id}>
                <strong>{user.full_name}</strong>
                <span>
                  <span className={`role-badge role-badge--${user.role}`}>{user.role}</span>{" "}
                  {user.email}
                </span>
              </li>
            ))}
            {filteredUsers.length === 0 && (
              <li className="empty-state">
                {data.users.length === 0
                  ? "No accounts yet."
                  : "No accounts match that search."}
              </li>
            )}
          </ul>
        </article>

        <article className="panel" data-reveal id="admin-courses">
          <div className="panel-title-row">
            <h2>Courses and sections</h2>
            <span className="term-pill">{data.sections.length} sections</span>
          </div>
          <form className="form-grid" onSubmit={createCourse}>
            <label>
              Course code
              <input name="code" required maxLength={24} placeholder="CS101" />
            </label>
            <label>
              Course title
              <input name="title" required maxLength={160} />
            </label>
            <label className="full-width">
              Description
              <textarea name="description" rows={2} maxLength={2000} />
            </label>
            <button className="primary-button" disabled={working}>
              {working ? busyAction : "Add course"}
            </button>
          </form>
          <form className="form-grid nested-form" onSubmit={createSection}>
            <label>
              Course
              <select name="course_id" required disabled={data.courses.length === 0}>
                <option value="">Select a course</option>
                {data.courses.map((course) => (
                  <option key={course.id} value={course.id}>{course.code} · {course.title}</option>
                ))}
              </select>
            </label>
            <label>
              Term
              <select name="term_id" required disabled={data.terms.length === 0}>
                <option value="">Select a term</option>
                {data.terms.map((term) => (
                  <option key={term.id} value={term.id}>
                    {yearById.get(term.academic_year_id)} · {term.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Instructor
              <select name="instructor_id" required disabled={instructors.length === 0}>
                <option value="">Assign instructor</option>
                {instructors.map((instructor) => (
                  <option key={instructor.id} value={instructor.id}>{instructor.full_name}</option>
                ))}
              </select>
            </label>
            <label>
              Section code
              <input name="section_code" required maxLength={32} placeholder="A" />
            </label>
            <button
              className="primary-button"
              disabled={working || data.courses.length === 0 || data.terms.length === 0 || instructors.length === 0}
            >
              {working ? busyAction : "Add section"}
            </button>
          </form>
          <ul className="record-list">
            {visibleSections.map((section) => (
              <li key={section.id}>
                <strong>{section.course_code} · Section {section.section_code}</strong>
                <span>{section.academic_year_name} · {section.term_name} · {section.instructor_name}</span>
              </li>
            ))}
            {data.sections.length === 0 && <li className="empty-state">No sections yet.</li>}
          </ul>
          {data.sections.length > 6 && (
            <div className="button-row list-toggle-row">
              <button
                className="text-button"
                type="button"
                onClick={() => setShowAllSections((current) => !current)}
              >
                {showAllSections
                  ? "Show fewer sections"
                  : `Show all ${data.sections.length} sections`}
              </button>
            </div>
          )}
        </article>

        <article className="panel" data-reveal id="admin-enrollment">
          <h2>Student enrollment</h2>
          <form className="form-grid" onSubmit={enrollStudent}>
            <label>
              Section
              <select name="section_id" required disabled={data.sections.length === 0}>
                <option value="">Select a section</option>
                {data.sections.map((section) => (
                  <option key={section.id} value={section.id}>
                    {section.course_code} · {section.section_code} · {section.academic_year_name} · {section.term_name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Student
              <select name="student_id" required disabled={students.length === 0}>
                <option value="">Select a student</option>
                {students.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.full_name} · {student.email}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="primary-button"
              disabled={working || data.sections.length === 0 || students.length === 0}
            >
              {working ? busyAction : "Enroll student"}
            </button>
          </form>
        </article>

        <article className="panel" data-reveal id="admin-scale">
          <h2>Letter-grade scale</h2>
          <p className="panel-note">
            Set each grade minimum. Keep at least two bands, including one starting at 0%.
          </p>
          <div className="grade-scale-preview" role="img" aria-label="Grade scale preview">
            {sortedGradeBands.map((band, index) => {
              const upper = sortedGradeBands[index + 1]?.minimum_percentage ?? 100;
              const width = Math.max(0, upper - band.minimum_percentage);
              return (
                <div className="grade-scale-segment" key={`${band.code}-${index}`} style={{ width: `${width}%` }}>
                  <strong>{band.code || "?"}</strong>
                  <small>{band.minimum_percentage}%</small>
                </div>
              );
            })}
          </div>
          {gradeScaleIssues.length > 0 ? (
            <ul className="scale-issues" role="status">
              {gradeScaleIssues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          ) : (
            <p className="scale-ok" role="status">Scale rules look good.</p>
          )}
          <form className="form-grid" onSubmit={saveGradeScale}>
            <div className="grade-band-editor">
              {data.gradeBands.map((band, index) => (
                <div className="grade-band-row" key={index}>
                  <label>
                    Grade
                    <input
                      value={band.code}
                      maxLength={8}
                      onChange={(event) => updateBand(index, { code: event.target.value })}
                      required
                    />
                  </label>
                  <label>
                    Minimum %
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.1"
                      value={band.minimum_percentage}
                      onChange={(event) =>
                        updateBand(index, { minimum_percentage: Number(event.target.value) })
                      }
                      required
                    />
                  </label>
                  <button
                    className="text-button text-button--danger"
                    type="button"
                    disabled={working || data.gradeBands.length <= 2}
                    onClick={() => {
                      if (window.confirm(`Remove grade band ${band.code}?`)) {
                        setData((current) => ({
                          ...current,
                          gradeBands: current.gradeBands.filter(
                            (_, bandIndex) => bandIndex !== index,
                          ),
                        }));
                      }
                    }}
                    aria-label={`Remove grade band ${band.code}`}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
            <div className="button-row">
              <button
                className="secondary-button"
                type="button"
                onClick={() =>
                  setData((current) => ({
                    ...current,
                    gradeBands: [...current.gradeBands, { code: "", minimum_percentage: 0 }],
                  }))
                }
              >
                Add grade band
              </button>
              <button className="primary-button" disabled={working}>
                {working ? busyAction : "Save grade scale"}
              </button>
            </div>
          </form>
        </article>

        <article className="panel" data-reveal id="admin-approvals">
          <div className="panel-title-row">
            <div>
              <h2>Grade change requests</h2>
            </div>
            <span className="term-pill">{approvalData.requests.length} pending</span>
          </div>
          <p className="panel-note">
            Instructor corrections stay pending until an academic administrator approves them.
          </p>
          {approvalData.requests.length > 0 && (
            <div className="approval-filters">
              <label>
                Section
                <select
                  value={approvalSection}
                  onChange={(event) => setApprovalSection(event.target.value)}
                >
                  <option value="">All sections</option>
                  {data.sections.map((section) => (
                    <option key={section.id} value={section.id}>
                      {sectionLabels.get(section.id)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Reason
                <select
                  value={approvalReason}
                  onChange={(event) =>
                    setApprovalReason(event.target.value as CorrectionReasonCode | "")
                  }
                >
                  <option value="">All reasons</option>
                  {Object.entries(reasonCodeLabels).map(([code, label]) => (
                    <option key={code} value={code}>{label}</option>
                  ))}
                </select>
              </label>
              <span className="filter-count">{filteredRequests.length} shown</span>
            </div>
          )}
          {approvalError && <p className="form-error" role="alert">{approvalError}</p>}
          {approvalLoading ? (
            <p className="panel-note" role="status" aria-live="polite">
              Loading grade change requests...
            </p>
          ) : approvalData.requests.length === 0 ? (
            <p className="empty-state">No grade changes are waiting for review.</p>
          ) : filteredRequests.length === 0 ? (
            <p className="empty-state">No requests match these filters.</p>
          ) : (
            <ul className="review-list">
              {filteredRequests.map((request) => {
                const percentageDelta =
                  request.new_percentage - request.previous_percentage;
                const pointDelta = request.new_points - request.previous_points;
                const detailsOpen = Boolean(expandedRequests[request.id]);
                return (
                  <li key={request.id}>
                    <div className="review-request-heading">
                      <strong>{request.student_name}</strong>
                      <span>{sectionLabels.get(request.section_id) ?? `Section ${request.section_id}`}</span>
                      <span
                        className={`change-badge change-badge--${percentageDelta >= 0 ? "up" : "down"}`}
                      >
                        {percentageDelta >= 0 ? "+" : ""}
                        {percentageDelta.toFixed(1)} pts
                      </span>
                    </div>
                    <p>
                      {request.assessment_title}:{" "}
                      <strong>
                        {request.previous_points} → {request.new_points}
                      </strong>{" "}
                      points ({pointDelta >= 0 ? "+" : ""}
                      {pointDelta} raw)
                    </p>
                    <p className="review-reason">
                      {reasonCodeLabels[request.reason_code as CorrectionReasonCode]} ·{" "}
                      {request.reason}
                    </p>
                    <button
                      className="text-button details-toggle"
                      type="button"
                      aria-expanded={detailsOpen}
                      aria-controls={`request-details-${request.id}`}
                      onClick={() =>
                        setExpandedRequests((current) => ({
                          ...current,
                          [request.id]: !current[request.id],
                        }))
                      }
                    >
                      {detailsOpen ? "Hide details" : "Show details"}
                    </button>
                    <div
                      className="review-details"
                      id={`request-details-${request.id}`}
                      hidden={!detailsOpen}
                    >
                      <p>
                        {request.previous_percentage}% {request.previous_letter_grade} →{" "}
                        {request.new_percentage}% {request.new_letter_grade}
                      </p>
                      <p className="panel-note">
                        Requested by {request.requested_by_name} on{" "}
                        {new Date(request.changed_at).toLocaleString()}
                      </p>
                    </div>
                    <label>
                      Review note
                      <textarea
                        rows={2}
                        maxLength={1000}
                        value={reviewNotes[request.id] ?? ""}
                        placeholder="Explain an approval or rejection"
                        onChange={(event) =>
                          setReviewNotes((current) => ({
                            ...current,
                            [request.id]: event.target.value,
                          }))
                        }
                      />
                    </label>
                    <div className="button-row">
                      <button
                        className="primary-button"
                        type="button"
                        disabled={reviewing}
                        onClick={() => {
                          if (
                            window.confirm(
                              `Approve and apply the grade change for ${request.student_name}?`,
                            )
                          ) {
                            void review(request.id, "approve");
                          }
                        }}
                      >
                        {reviewing ? busyAction : "Approve and apply"}
                      </button>
                      <button
                        className="secondary-button"
                        type="button"
                        disabled={reviewing}
                        onClick={() => {
                          if (
                            window.confirm(
                              `Reject the grade change request for ${request.student_name}?`,
                            )
                          ) {
                            void review(request.id, "reject");
                          }
                        }}
                      >
                        {reviewing ? busyAction : "Reject request"}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </article>

        <article className="panel" data-reveal id="admin-audit">
          <div className="panel-title-row">
            <div>
              <h2>Grade change audit trail</h2>
            </div>
            <span className="term-pill">{approvalData.auditTrail.length} events</span>
          </div>
          {approvalData.auditTrail.length > 0 && (
            <div className="approval-filters audit-filters">
              <label>
                Event type
                <select
                  value={auditEvent}
                  onChange={(event) => {
                    setAuditEvent(event.target.value);
                    setAuditLimit(8);
                  }}
                >
                  <option value="">All events</option>
                  <option value="requested">Requested</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </select>
              </label>
              <span className="filter-count">{filteredAuditTrail.length} shown</span>
            </div>
          )}
          {approvalData.auditTrail.length === 0 ? (
            <p className="empty-state">No grade change events have been recorded yet.</p>
          ) : filteredAuditTrail.length === 0 ? (
            <p className="empty-state">No events match this filter.</p>
          ) : (
            <>
              <ol className="audit-list">
                {filteredAuditTrail.slice(0, auditLimit).map((event) => (
                  <li key={event.id}>
                    <span className={`review-badge review-badge--${event.event}`}>
                      {event.event}
                    </span>
                    <div>
                      <strong>{event.actor_name}</strong> ·{" "}
                      {new Date(event.occurred_at).toLocaleString()}
                      <p>{event.note || "No note recorded."}</p>
                    </div>
                  </li>
                ))}
              </ol>
              {filteredAuditTrail.length > auditLimit && (
                <div className="button-row list-toggle-row">
                  <button
                    className="text-button"
                    type="button"
                    onClick={() => setAuditLimit((current) => current + 8)}
                  >
                    Show more events
                  </button>
                </div>
              )}
            </>
          )}
        </article>
        </div>
      )}
    </section>
  );
}
