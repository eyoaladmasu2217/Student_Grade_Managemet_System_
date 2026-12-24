import { FormEvent, memo, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { apiRequest, Assessment, Category, CorrectionReasonCode, Section, SectionFeedback } from "./api";
import { reasonCodeLabels } from "./approvalData";
import { loadSectionFeedback, saveStudentFeedback } from "./feedbackData";
import {
  createInstructorGradebookWorkflow,
} from "./instructorGradebookWorkflow";
import { getGradeReleaseReadiness } from "./gradebookReadiness";
import { gradeTone } from "./gradeDisplay";
import LiveTile from "./LiveTile";
import { useScrollReveal } from "./scrollReveal";
import { jumpToSection, TileTone, WorkflowStation } from "./tileData";
import WorkflowLine from "./WorkflowLine";

interface ScoreCellProps {
  assessment: Assessment;
  studentId: number;
  score: number | undefined;
  released: boolean;
  disabled: boolean;
  error: string;
  onSave: (
    assessmentId: number,
    studentId: number,
    points: number,
    reasonCode: CorrectionReasonCode,
    reason: string,
  ) => Promise<boolean>;
}

interface WeightEditorProps {
  category: Category;
  disabled: boolean;
  error: string;
  onSave: (categoryId: number, weight: number) => Promise<boolean>;
}

const WeightEditor = memo(function WeightEditor({ category, disabled, error, onSave }: WeightEditorProps) {
  const [weight, setWeight] = useState(String(category.weight));

  useEffect(() => {
    setWeight(String(category.weight));
  }, [category.weight]);

  async function saveWeight(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await onSave(category.id, Number(weight));
  }

  return (
    <form className="weight-editor" onSubmit={saveWeight}>
      <label className="visually-hidden" htmlFor={`weight-${category.id}`}>
        {category.name} category weight
      </label>
      <input
        id={`weight-${category.id}`}
        type="number"
        min="0.1"
        max="100"
        step="0.1"
        value={weight}
        disabled={disabled}
        onChange={(event) => setWeight(event.target.value)}
        required
      />
      <button className="text-button" type="submit" disabled={disabled}>
        Save weight
      </button>
      {error && <span className="cell-error" role="alert">{error}</span>}
    </form>
  );
});

const ScoreCell = memo(function ScoreCell({
  assessment,
  studentId,
  score,
  released,
  disabled,
  error,
  onSave,
}: ScoreCellProps) {
  const [points, setPoints] = useState(score === undefined ? "" : String(score));
  const [reasonCode, setReasonCode] = useState<CorrectionReasonCode>("grading_error");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setPoints(score === undefined ? "" : String(score));
  }, [score]);

  async function saveScore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      const saved = await onSave(
        assessment.id,
        studentId,
        Number(points),
        reasonCode,
        reason,
      );
      if (saved) setReason("");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="score-cell" onSubmit={saveScore}>
      <label className="visually-hidden" htmlFor={`score-${assessment.id}-${studentId}`}>
        {assessment.title} score for student {studentId}
      </label>
      <input
        id={`score-${assessment.id}-${studentId}`}
        type="number"
        min="0"
        max={assessment.max_points}
        step="0.01"
        value={points}
        disabled={disabled}
        onChange={(event) => setPoints(event.target.value)}
        required
      />
      {released && (
        <>
          <label
            className="visually-hidden"
            htmlFor={`reason-code-${assessment.id}-${studentId}`}
          >
            Correction reason code for {assessment.title} and student {studentId}
          </label>
          <select
            id={`reason-code-${assessment.id}-${studentId}`}
            aria-label="Correction reason code"
            value={reasonCode}
            disabled={disabled}
            onChange={(event) =>
              setReasonCode(event.target.value as CorrectionReasonCode)
            }
          >
            {Object.entries(reasonCodeLabels).map(([code, label]) => (
              <option key={code} value={code}>{label}</option>
            ))}
          </select>
          <input
            aria-label="Correction reason"
            placeholder="Reason for correction"
            value={reason}
            disabled={disabled}
            onChange={(event) => setReason(event.target.value)}
            minLength={8}
            required
          />
        </>
      )}
      <button className="text-button" type="submit" disabled={saving || disabled}>
        {saving ? "Saving..." : released ? "Correct" : "Save"}
      </button>
      {error && <span className="cell-error" role="alert">{error}</span>}
    </form>
  );
});

export default function InstructorDashboard() {
  const [workflow] = useState(() => createInstructorGradebookWorkflow());
  const workflowState = useSyncExternalStore(
    workflow.subscribe,
    workflow.getSnapshot,
    workflow.getSnapshot,
  );
  const [sections, setSections] = useState<Section[]>([]);
  const [sectionsLoading, setSectionsLoading] = useState(true);
  const [sectionsLoadKey, setSectionsLoadKey] = useState(0);
  const [sectionId, setSectionId] = useState("");
  const [sectionError, setSectionError] = useState("");
  const [feedback, setFeedback] = useState<SectionFeedback[]>([]);
  const [feedbackLoadKey, setFeedbackLoadKey] = useState(0);
  const [feedbackError, setFeedbackError] = useState("");
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<number, string>>({});
  const [savingFeedbackId, setSavingFeedbackId] = useState<number | null>(null);
  const {
    gradebook,
    categories,
    roster,
    corrections,
    error,
    message,
    loading,
    working,
    fieldErrors,
  } = workflowState;
  const revealRef = useScrollReveal<HTMLElement>(
    {},
    sectionsLoading || workflowState.loading ? "loading" : `ready-${sectionId}-${categories.length}-${feedback.length}-${corrections.length}`,
  );

  useEffect(() => {
    let active = true;
    setSectionsLoading(true);
    setSectionError("");
    apiRequest<Section[]>("/api/sections")
      .then((result) => {
        if (active) {
          setSections(result);
          setSectionId((current) => current || String(result[0]?.id ?? ""));
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setSectionError(
            loadError instanceof Error
              ? loadError.message
              : "The request could not be completed.",
          );
        }
      })
      .finally(() => {
        if (active) {
          setSectionsLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [sectionsLoadKey]);

  useEffect(() => {
    void workflow.selectSection(sectionId);
  }, [sectionId, workflow]);

  useEffect(() => {
    if (!sectionId) {
      setFeedback([]);
      return;
    }
    let active = true;
    setFeedbackError("");
    loadSectionFeedback(Number(sectionId))
      .then((rows) => {
        if (!active) return;
        setFeedback(rows);
        setFeedbackDrafts((current) => {
          const next = { ...current };
          rows.forEach((row) => {
            next[row.student_id] = row.feedback_text ?? "";
          });
          return next;
        });
      })
      .catch((loadError: unknown) => {
        if (active) {
          setFeedbackError(
            loadError instanceof Error
              ? loadError.message
              : "Feedback could not be loaded.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [sectionId, feedbackLoadKey]);

  async function createCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sectionId) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const saved = await workflow.createCategory(
      String(form.get("name") ?? ""),
      Number(form.get("weight")),
    );
    if (saved) formElement.reset();
  }

  async function createAssessment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const categoryId = Number(form.get("category_id"));
    const dueDate = String(form.get("due_date") ?? "");
    const effortHours = Number(form.get("effort_hours") || 1);
    const saved = await workflow.createAssessment(
      categoryId,
      String(form.get("title") ?? ""),
      Number(form.get("max_points")),
      dueDate || null,
      effortHours,
    );
    if (saved) formElement.reset();
  }

  async function saveFeedback(studentId: number) {
    if (!sectionId) return;
    const feedbackText = (feedbackDrafts[studentId] ?? "").trim();
    if (!feedbackText) {
      setFeedbackError("Write a short piece of feedback before saving.");
      return;
    }
    setSavingFeedbackId(studentId);
    setFeedbackError("");
    try {
      await saveStudentFeedback(Number(sectionId), studentId, feedbackText);
      setFeedbackLoadKey((key) => key + 1);
    } catch (saveError: unknown) {
      setFeedbackError(
        saveError instanceof Error ? saveError.message : "Feedback could not be saved.",
      );
    } finally {
      setSavingFeedbackId(null);
    }
  }

  const section = sections.find((item) => String(item.id) === sectionId);
  const releaseReadiness = useMemo(
    () => getGradeReleaseReadiness(gradebook),
    [gradebook],
  );
  const totalWeight = useMemo(
    () => categories.reduce((sum, category) => sum + category.weight, 0),
    [categories],
  );
  const correctionTimes = useMemo(
    () => new Map(corrections.map((entry) => [entry.id, new Date(entry.changed_at).toLocaleString()])),
    [corrections],
  );
  const feedbackByStudent = useMemo(
    () => new Map(feedback.map((entry) => [entry.student_id, entry])),
    [feedback],
  );
  const metrics = useMemo(
    () => [
      { label: "enrolled students", value: roster.length, hint: "Active roster", target: "instructor-feedback", tone: "cyan" as TileTone },
      {
        label: "categories",
        value: categories.length,
        hint: `${totalWeight.toFixed(1)}% weighted`,
        target: "instructor-categories",
        tone: "cobalt" as TileTone,
      },
      {
        label: "assessments",
        value: gradebook?.assessments.length ?? 0,
        hint: "Graded items",
        target: "instructor-scores",
        tone: "lime" as TileTone,
      },
      {
        label: "release status",
        value: releaseReadiness.canRelease ? "ready" : "draft",
        hint: releaseReadiness.canRelease ? "All checks passed" : "Needs attention",
        target: "instructor-scores",
        tone: (releaseReadiness.canRelease ? "lime" : "amber") as TileTone,
      },
    ],
    [roster.length, categories.length, totalWeight, gradebook, releaseReadiness],
  );
  const stationTargets: Record<string, string> = {
    "scores-entry": "instructor-scores",
    "release-gate": "instructor-scores",
  };
  const stations = useMemo<WorkflowStation[]>(() => {
    const released = Boolean(gradebook?.grades_released);
    const weightsReady = categories.length > 0 && Math.abs(totalWeight - 100) < 0.01;
    return [
      { id: "instructor-categories", label: "categories", state: weightsReady ? "done" : "attention" },
      { id: "scores-entry", label: "scores", state: (gradebook?.assessments.length ?? 0) > 0 ? "done" : "active" },
      { id: "release-gate", label: "release", state: released ? "done" : releaseReadiness.canRelease ? "attention" : "pending" },
      {
        id: "instructor-feedback",
        label: "feedback",
        state: released && feedback.some((entry) => entry.acknowledgement_required) ? "attention" : released ? "done" : "pending",
      },
      { id: "instructor-changes", label: "corrections", state: corrections.length > 0 ? "active" : "done" },
    ];
  }, [gradebook, categories.length, totalWeight, releaseReadiness, feedback, corrections.length]);

  return (
    <section
      ref={revealRef}
      className="dashboard-layout"
      aria-labelledby="instructor-title"
      aria-busy={sectionsLoading || workflowState.loading}
    >
      <div className="dashboard-heading" data-reveal>
        <div>
          <h1 id="instructor-title">Course gradebooks</h1>
          <p className="welcome-copy">
            Set assessments, enter scores, and release completed course grades.
          </p>
        </div>
        {sections.length > 0 && (
          <label className="section-picker">
            Active section
            <select value={sectionId} onChange={(event) => setSectionId(event.target.value)}>
              {sections.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.course_code} · {item.section_code} · {item.academic_year_name} · {item.term_name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {error && <p className="form-error dashboard-message" role="alert">{error}</p>}
      {sectionError && (
        <div className="dashboard-message">
          <p className="form-error" role="alert">{sectionError}</p>
          <button
            className="secondary-button"
            type="button"
            onClick={() => setSectionsLoadKey((key) => key + 1)}
          >
            Retry section list
          </button>
        </div>
      )}
      {message && <p className="success-message dashboard-message" role="status">{message}</p>}

      {!sectionsLoading && !sectionError && sectionId && (
        <WorkflowLine
          stations={stations}
          onSelect={(stationId) => jumpToSection(stationTargets[stationId] ?? stationId)}
        />
      )}

      {sectionsLoading ? (
        <>
          <span className="skeleton skeleton-section" aria-hidden="true" />
          <div className="tile-band" aria-hidden="true">
            {[0, 1, 2, 3].map((index) => (
              <span className="skeleton skeleton-stat" key={index} />
            ))}
          </div>
          <p className="visually-hidden" role="status" aria-live="polite">
            Loading assigned sections...
          </p>
        </>
      ) : sectionError ? null : !sectionId ? (
        <section className="panel empty-panel">
          <h2>No assigned sections</h2>
          <p>Your sections will appear here after an academic administrator assigns them.</p>
        </section>
      ) : (
        <>
          <section className="section-summary" data-reveal>
            <div>
              <h2>{section?.course_code} · {section?.course_title}</h2>
              <p className="panel-note">
                Section {section?.section_code}
                {section && ` · ${section.academic_year_name} · ${section.term_name}`}
              </p>
            </div>
            <div className={`release-badge ${gradebook?.grades_released ? "release-badge--released" : ""}`}>
              {loading
                ? "Loading gradebook..."
                : gradebook?.grades_released
                  ? "Grades released"
                  : "Draft gradebook"}
            </div>
          </section>

          {!loading && (
            <div className="tile-band" aria-label="Gradebook figures">
              {metrics.map((metric, index) => (
                <LiveTile
                  key={metric.label}
                  index={index}
                  tone={metric.tone}
                  label={metric.label}
                  value={metric.value}
                  caption={metric.hint}
                  detail={`${metric.hint}. Activate to open that section.`}
                  onActivate={() => jumpToSection(metric.target)}
                />
              ))}
            </div>
          )}

          {loading ? (
            <>
              <div className="dashboard-grid" aria-hidden="true">
                <span className="skeleton skeleton-panel" />
                <span className="skeleton skeleton-panel" />
              </div>
              <span className="skeleton skeleton-section" aria-hidden="true" />
              <p className="visually-hidden" role="status" aria-live="polite">
                Loading gradebook, roster, and correction history...
              </p>
            </>
          ) : (
          <>
          <div className="dashboard-grid">
            <article className="panel" id="instructor-categories" data-reveal>
              <h2>Assessment categories</h2>
              {!gradebook?.grades_released && (
                <form className="inline-form" onSubmit={createCategory}>
                  <label>
                    Category
                    <input name="name" placeholder="Exams" required maxLength={80} />
                  </label>
                  <label>
                    Weight %
                    <input name="weight" type="number" min="0.1" max="100" step="0.1" required />
                  </label>
                  <button className="primary-button" disabled={working}>Add category</button>
                </form>
              )}
              <ul className="record-list">
                {categories.map((category) => (
                  <li key={category.id}>
                    <div className="category-info">
                      <strong>{category.name}</strong>
                      <span>{category.weight}% of final grade</span>
                    </div>
                    {!gradebook?.grades_released && (
                      <WeightEditor
                        category={category}
                        disabled={working}
                        error={fieldErrors[`weight:${category.id}`] ?? ""}
                        onSave={workflow.saveCategoryWeight}
                      />
                    )}
                  </li>
                ))}
                {categories.length === 0 && (
                  <li className="empty-state">Add categories whose weights total 100%.</li>
                )}
              </ul>

              <h3 className="subheading">Assessment item</h3>
              {!gradebook?.grades_released && (
                categories.length > 0 ? (
                  <form className="form-grid" onSubmit={createAssessment}>
                    <label>
                      Category
                      <select name="category_id" required>
                        {categories.map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.name} · {category.weight}%
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Title
                      <input name="title" required maxLength={160} placeholder="Midterm" />
                    </label>
                    <label>
                      Maximum points
                      <input name="max_points" type="number" min="0.01" max="100000" step="0.01" required />
                    </label>
                    <label>
                      Due date
                      <input name="due_date" type="date" />
                    </label>
                    <label>
                      Effort (hours)
                      <input
                        name="effort_hours"
                        type="number"
                        min="0.1"
                        max="100"
                        step="0.5"
                        defaultValue="1"
                        title="Estimated student effort in hours, used for recommendations"
                      />
                    </label>
                    <button className="primary-button" disabled={working}>Add assessment</button>
                  </form>
                ) : (
                  <p className="panel-note">Create a category before adding assessment items.</p>
                )
              )}
            </article>

            <article className="panel roster-panel" data-reveal>
              <div className="panel-title-row">
                <h2>Section roster</h2>
                <span className="term-pill">{roster.length} students</span>
              </div>
              <ul className="record-list">
                {roster.map((student) => (
                  <li key={student.student_id}>
                    <strong>{student.student_name}</strong>
                    <span>{student.student_email}</span>
                  </li>
                ))}
                {roster.length === 0 && <li className="empty-state">No students enrolled.</li>}
              </ul>
            </article>
          </div>

          <section className="panel gradebook-panel" id="instructor-scores" data-reveal>
            <div className="panel-title-row">
              <div>
                <h2>Assessment scores</h2>
              </div>
              {!gradebook?.grades_released ? (
                <button
                  className="primary-button"
                  onClick={() => {
                    if (
                      window.confirm(
                        "Release final grades for this section? Students will be able to view them immediately.",
                      )
                    ) {
                      void workflow.releaseGrades();
                    }
                  }}
                  disabled={!releaseReadiness.canRelease || working}
                >
                  {working ? "Working..." : "Release final grades"}
                </button>
              ) : (
                <span className="release-badge release-badge--released">
                  Released {gradebook.released_at ? new Date(gradebook.released_at).toLocaleDateString() : ""}
                </span>
              )}
            </div>
            {!gradebook?.grades_released && (
              <p className="panel-note" role="status" aria-live="polite">
                {releaseReadiness.message}
              </p>
            )}
            {!gradebook?.grades_released && releaseReadiness.totalStudents > 0 && (
              <div className="readiness">
                <div className="readiness-track" aria-hidden="true">
                  <span
                    className="readiness-fill"
                    style={{
                      width: `${
                        (releaseReadiness.completeStudents /
                          releaseReadiness.totalStudents) *
                        100
                      }%`,
                    }}
                  />
                </div>
                <span className="readiness-label">
                  {releaseReadiness.completeStudents} of{" "}
                  {releaseReadiness.totalStudents} complete
                </span>
              </div>
            )}
            <div
              className="table-scroll"
              role="region"
              aria-label="Assessment scores table"
              tabIndex={0}
            >
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Student</th>
                    {gradebook?.assessments.map((assessment) => (
                      <th scope="col" key={assessment.id}>
                        {assessment.title}
                        <small>{assessment.category_name} · /{assessment.max_points}</small>
                      </th>
                    ))}
                    <th scope="col">Current %</th>
                    <th scope="col">Final</th>
                  </tr>
                </thead>
                <tbody>
                  {gradebook?.students.map((student) => (
                    <tr key={student.student_id}>
                      <th scope="row">
                        {student.student_name}
                        <small>{student.student_email}</small>
                      </th>
                      {gradebook.assessments.map((assessment) => (
                        <td key={assessment.id}>
                          <ScoreCell
                            assessment={assessment}
                            studentId={student.student_id}
                            score={student.scores[String(assessment.id)]}
                            released={gradebook.grades_released}
                            disabled={working}
                            error={fieldErrors[`score:${assessment.id}:${student.student_id}`] ?? ""}
                            onSave={workflow.saveScore}
                          />
                        </td>
                      ))}
                      <td>{student.current_percentage === null ? "—" : `${student.current_percentage}%`}</td>
                      <td>
                        {student.final_percentage === null ? (
                          <span className="grade-badge grade-badge--neutral">Incomplete</span>
                        ) : (
                          <span className={`grade-badge grade-badge--${gradeTone(student.letter_grade)}`}>
                            {student.final_percentage}% · {student.letter_grade}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {gradebook?.students.length === 0 && (
                    <tr><td className="empty-cell" colSpan={(gradebook?.assessments.length ?? 0) + 4}>No enrolled students.</td></tr>
                  )}
                  {gradebook?.assessments.length === 0 && gradebook.students.length > 0 && (
                    <tr><td className="empty-cell" colSpan={4}>Add assessment items to start entering scores.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel feedback-panel" id="instructor-feedback" data-reveal>
            <div className="panel-title-row">
              <div>
                <h2>Feedback & read-receipts</h2>
              </div>
              <button
                className="secondary-button"
                type="button"
                onClick={() => setFeedbackLoadKey((key) => key + 1)}
              >
                Refresh acknowledgements
              </button>
            </div>
            <p className="panel-note">
              Released grades stay locked for each student until they acknowledge
              the feedback with a short reflection. Updating feedback locks the
              grade again.
            </p>
            {feedbackError && (
              <p className="form-error" role="alert">
                {feedbackError}
              </p>
            )}
            {roster.length === 0 ? (
              <p className="empty-state">No students enrolled.</p>
            ) : (
              <ul className="feedback-list">
                {roster.map((student) => {
                  const entry = feedbackByStudent.get(student.student_id);
                  const saving = savingFeedbackId === student.student_id;
                  return (
                    <li key={student.student_id}>
                      <div className="feedback-student">
                        <strong>{student.student_name}</strong>
                        <span>{student.student_email}</span>
                      </div>
                      <textarea
                        rows={2}
                        maxLength={2000}
                        aria-label={`Feedback for ${student.student_name}`}
                        placeholder="Specific, actionable feedback tied to the grade."
                        value={feedbackDrafts[student.student_id] ?? ""}
                        onChange={(event) =>
                          setFeedbackDrafts((current) => ({
                            ...current,
                            [student.student_id]: event.target.value,
                          }))
                        }
                      />
                      <div className="feedback-row-actions">
                        <button
                          className="primary-button"
                          type="button"
                          disabled={saving}
                          onClick={() => void saveFeedback(student.student_id)}
                        >
                          {saving
                            ? "Saving..."
                            : entry?.feedback_text
                              ? "Update feedback"
                              : "Save feedback"}
                        </button>
                        {entry?.acknowledgement_required ? (
                          <span className="feedback-status feedback-status--pending">
                            Awaiting acknowledgement
                          </span>
                        ) : entry?.acknowledged ? (
                          <span className="feedback-status feedback-status--done">
                            Acknowledged
                            {entry.acknowledged_at
                              ? ` ${new Date(entry.acknowledged_at).toLocaleDateString()}`
                              : ""}
                            {entry.reflection ? <small>“{entry.reflection}”</small> : null}
                          </span>
                        ) : entry?.feedback_text ? (
                          <span className="feedback-status">Not yet released</span>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="panel" id="instructor-changes" data-reveal>
            <div className="panel-title-row">
              <div>
                <h2>Grade changes</h2>
              </div>
              <span className="term-pill">{corrections.length} requests and corrections</span>
            </div>
            {corrections.length > 0 ? (
              <div
                className="table-scroll"
                role="region"
                aria-label="Grade corrections history table"
                tabIndex={0}
              >
                <table className="data-table compact-table">
                  <thead>
                    <tr>
                      <th scope="col">Student</th>
                      <th scope="col">Assessment</th>
                      <th scope="col">Points</th>
                      <th scope="col">Course grade</th>
                      <th scope="col">Changed by</th>
                      <th scope="col">Status</th>
                      <th scope="col">Reason</th>
                      <th scope="col">When</th>
                    </tr>
                  </thead>
                  <tbody>
                    {corrections.map((correction) => (
                      <tr key={correction.id}>
                        <td>{correction.student_name}</td>
                        <td>{correction.assessment_title}</td>
                        <td>{correction.previous_points} → {correction.new_points}</td>
                        <td>
                          {correction.previous_percentage}% {correction.previous_letter_grade}
                          {" → "}
                          {correction.new_percentage}% {correction.new_letter_grade}
                        </td>
                        <td>{correction.changed_by_name}</td>
                        <td>
                          <span className={`review-badge review-badge--${correction.status}`}>
                            {correction.status === "pending"
                              ? "Awaiting approval"
                              : correction.status}
                          </span>
                          <small>{reasonCodeLabels[correction.reason_code]}</small>
                        </td>
                        <td>{correction.reason}</td>
                        <td>{correctionTimes.get(correction.id) ?? ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="empty-state">No released-grade corrections recorded for this section.</p>
            )}
          </section>
          </>
          )}
        </>
      )}
    </section>
  );
}
