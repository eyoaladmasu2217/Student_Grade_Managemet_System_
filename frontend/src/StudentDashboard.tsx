import { useEffect, useMemo, useState } from "react";
import {
  apiRequest,
  ReleasedGrade,
  Section,
  WhatIfSimulation,
} from "./api";
import { clampPercentage, gradeTone } from "./gradeDisplay";
import { acknowledgeSectionFeedback } from "./feedbackData";
import {
  EffortRecommendation,
  letterForPercentage,
  projectGrade,
  recommendByEffort,
  scoreNeededForTarget,
  SimulationScenario,
} from "./gradeSimulator";
import { loadSimulationSections, loadWhatIfSimulation } from "./whatIfData";
import { filterReleasedGrades } from "./studentGradeFilters";
import LiveTile from "./LiveTile";
import { useScrollReveal } from "./scrollReveal";
import { jumpToSection, TileTone, WorkflowStation } from "./tileData";
import WorkflowLine from "./WorkflowLine";

export default function StudentDashboard() {
  const [grades, setGrades] = useState<ReleasedGrade[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState("");
  const [selectedTerm, setSelectedTerm] = useState("all");
  const [sections, setSections] = useState<Section[]>([]);
  const [simulationSectionId, setSimulationSectionId] = useState("");
  const [simulation, setSimulation] = useState<WhatIfSimulation | null>(null);
  const [scenario, setScenario] = useState<Record<number, string>>({});
  const [targetLetter, setTargetLetter] = useState("");
  const [solveAssessmentId, setSolveAssessmentId] = useState("");
  const [simulationLoading, setSimulationLoading] = useState(false);
  const [simulationError, setSimulationError] = useState("");
  const [reflections, setReflections] = useState<Record<number, string>>({});
  const [acknowledgingId, setAcknowledgingId] = useState<number | null>(null);
  const [ackErrors, setAckErrors] = useState<Record<number, string>>({});
  const revealRef = useScrollReveal<HTMLElement>({}, loading ? "loading" : `ready-${grades.length}-${simulationSectionId}`);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    apiRequest<ReleasedGrade[]>("/api/enrollments/mine/grades")
      .then((result) => {
        if (active) setGrades(result);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load released grades.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  useEffect(() => {
    let active = true;
    loadSimulationSections()
      .then((result) => {
        if (active) setSections(result);
      })
      .catch(() => {
        if (active) setSimulationError("Unable to load your enrolled sections.");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!simulationSectionId) {
      setSimulation(null);
      return;
    }
    let active = true;
    setSimulationLoading(true);
    setSimulationError("");
    loadWhatIfSimulation(Number(simulationSectionId))
      .then((result) => {
        if (!active) return;
        setSimulation(result);
        const initial: Record<number, string> = {};
        for (const assessment of result.assessments) {
          initial[assessment.id] =
            assessment.points === null ? "" : String(assessment.points);
        }
        setScenario(initial);
        setTargetLetter(result.grade_bands[0]?.code ?? "");
        const last = result.assessments[result.assessments.length - 1];
        setSolveAssessmentId(last ? String(last.id) : "");
      })
      .catch((loadError: unknown) => {
        if (active) {
          setSimulation(null);
          setSimulationError(
            loadError instanceof Error ? loadError.message : "Unable to load the simulator.",
          );
        }
      })
      .finally(() => {
        if (active) setSimulationLoading(false);
      });
    return () => {
      active = false;
    };
  }, [simulationSectionId]);

  async function acknowledge(grade: ReleasedGrade) {
    const reflection = (reflections[grade.section_id] ?? "").trim();
    if (!reflection) {
      setAckErrors((current) => ({
        ...current,
        [grade.section_id]: "Add a one-sentence reflection before acknowledging feedback.",
      }));
      return;
    }
    setAcknowledgingId(grade.section_id);
    setAckErrors((current) => ({ ...current, [grade.section_id]: "" }));
    try {
      await acknowledgeSectionFeedback(grade.section_id, reflection);
      setReflections((current) => ({ ...current, [grade.section_id]: "" }));
      setReloadKey((key) => key + 1);
    } catch (ackError: unknown) {
      setAckErrors((current) => ({
        ...current,
        [grade.section_id]:
          ackError instanceof Error
            ? ackError.message
            : "Unable to acknowledge feedback.",
      }));
    } finally {
      setAcknowledgingId(null);
    }
  }

  const sortedGrades = useMemo(
    () =>
      [...grades].sort(
        (a, b) => Date.parse(b.released_at) - Date.parse(a.released_at),
      ),
    [grades],
  );
  const stats = useMemo(() => {
    const releasedScores = grades.filter(
      (grade): grade is ReleasedGrade & { percentage: number } =>
        grade.percentage !== null,
    );
    const average =
      releasedScores.length > 0
        ? releasedScores.reduce((sum, grade) => sum + grade.percentage, 0) /
          releasedScores.length
        : 0;
    const best = releasedScores.reduce<(ReleasedGrade & { percentage: number }) | null>(
      (top, grade) => (!top || grade.percentage > top.percentage ? grade : top),
      null,
    );
    const termCount = new Set(grades.map((grade) => grade.term_id)).size;
    const lockedCount = grades.filter((grade) => grade.acknowledgement_required).length;
    return [
      { label: "released grades", value: grades.length, hint: "Published results", target: "student-grades", tone: "cyan" as TileTone },
      { label: "average", value: `${average.toFixed(1)}%`, hint: "Across unlocked courses", target: "student-grades", tone: "cobalt" as TileTone },
      {
        label: "strongest result",
        value: best ? `${best.percentage}%` : "—",
        hint: best ? `${best.course_code} · ${best.letter_grade}` : "No results yet",
        target: "student-grades",
        tone: "lime" as TileTone,
      },
      {
        label: lockedCount > 0 ? "awaiting acknowledgement" : "terms",
        value: lockedCount > 0 ? lockedCount : termCount,
        hint: lockedCount > 0 ? "Feedback to read" : "With released grades",
        target: lockedCount > 0 ? "student-grades" : "what-if-title",
        tone: (lockedCount > 0 ? "magenta" : "amber") as TileTone,
      },
    ];
  }, [grades]);
  const terms = useMemo(
    () => Array.from(new Map(grades.map((grade) => [grade.term_id, grade.term_name])).entries()),
    [grades],
  );
  const visibleGrades = useMemo(
    () =>
      filterReleasedGrades(
        sortedGrades,
        search,
        selectedTerm === "all" ? null : Number(selectedTerm),
      ),
    [sortedGrades, search, selectedTerm],
  );
  const simulationScenario = useMemo<SimulationScenario>(() => {
    const values: SimulationScenario = {};
    for (const assessment of simulation?.assessments ?? []) {
      const value = scenario[assessment.id];
      values[assessment.id] = value === undefined || value.trim() === "" ? null : Number(value);
    }
    return values;
  }, [simulation, scenario]);
  const projection = useMemo(
    () =>
      simulation
        ? projectGrade(simulation.categories, simulation.assessments, simulationScenario)
        : null,
    [simulation, simulationScenario],
  );
  const targetBand = simulation?.grade_bands.find((band) => band.code === targetLetter);
  const solvedAssessment = simulation?.assessments.find(
    (assessment) => String(assessment.id) === solveAssessmentId,
  );
  const targetScore = useMemo(
    () =>
      simulation && targetBand && solvedAssessment
        ? scoreNeededForTarget(
            simulation.categories,
            simulation.assessments,
            solvedAssessment.id,
            targetBand.minimum_percentage,
            simulationScenario,
          )
        : null,
    [simulation, targetBand, solvedAssessment, simulationScenario],
  );
  const recommendations = useMemo<EffortRecommendation[]>(
    () =>
      simulation
        ? recommendByEffort(
            simulation.categories,
            simulation.assessments,
            simulationScenario,
          )
        : [],
    [simulation, simulationScenario],
  );

  const stations = useMemo<WorkflowStation[]>(() => {
    const locked = grades.filter((grade) => grade.acknowledgement_required).length;
    return [
      { id: "student-grades", label: "released results", state: grades.length === 0 ? "pending" : locked > 0 ? "attention" : "done" },
      { id: "student-feedback", label: "feedback", state: locked > 0 ? "attention" : grades.some((grade) => grade.feedback_text) ? "done" : "pending" },
      { id: "what-if-title", label: "what-if", state: simulation ? "active" : "pending" },
      { id: "effort-title", label: "effort plan", state: recommendations.length > 0 ? "active" : "pending" },
    ];
  }, [grades, simulation, recommendations.length]);

  return (
    <section
      ref={revealRef}
      className="dashboard-layout"
      aria-labelledby="student-title"
      aria-busy={loading}
    >
      <div className="dashboard-heading" data-reveal>
        <div>
          <h1 id="student-title">My course grades</h1>
          <p className="welcome-copy">
            Only grades released by your instructors appear here.
          </p>
        </div>
        <span className="term-pill">
          {grades.length} released {grades.length === 1 ? "grade" : "grades"}
        </span>
      </div>

      {!loading && !error && (
        <WorkflowLine
          stations={stations}
          onSelect={(stationId) =>
            jumpToSection(stationId === "student-feedback" ? "student-grades" : stationId)
          }
        />
      )}

      {!loading && !error && grades.length > 0 && (
        <div className="tile-band" aria-label="Grade figures">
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
      )}

      {!loading && !error && grades.length > 0 && (
        <div className="student-grade-filters" id="student-grades" data-reveal>
          <label>
            Search grades
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Course, section, or term"
            />
          </label>
          <label>
            Filter by term
            <select
              value={selectedTerm}
              onChange={(event) => setSelectedTerm(event.target.value)}
            >
              <option value="all">All terms</option>
              {terms.map(([termId, termName]) => (
                <option key={termId} value={termId}>
                  {termName}
                </option>
              ))}
            </select>
          </label>
          <p className="panel-note filter-status" role="status" aria-live="polite">
            Showing {visibleGrades.length} of {grades.length} released{" "}
            {grades.length === 1 ? "grade" : "grades"}
          </p>
        </div>
      )}

      {error ? (
        <div className="dashboard-message">
          <p className="form-error" role="alert">{error}</p>
          <button
            className="secondary-button"
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
          >
            Try again
          </button>
        </div>
      ) : loading ? (
        <>
          <div className="student-grade-grid" aria-hidden="true">
            <span className="skeleton skeleton-grade-card" />
            <span className="skeleton skeleton-grade-card" />
            <span className="skeleton skeleton-grade-card" />
          </div>
          <p className="visually-hidden" role="status" aria-live="polite">
            Loading your grades...
          </p>
        </>
      ) : grades.length === 0 ? (
        <section className="panel empty-panel">
          <h2>No released grades yet</h2>
          <p>
            When an instructor releases a course grade, it will appear here with
            its breakdown and any feedback.
          </p>
        </section>
      ) : visibleGrades.length === 0 ? (
        <section className="panel empty-panel">
          <h2>No matching grades</h2>
          <p>Try a different search or term filter.</p>
          <button
            className="secondary-button"
            type="button"
            onClick={() => {
              setSearch("");
              setSelectedTerm("all");
            }}
          >
            Clear filters
          </button>
        </section>
      ) : (
        <div className="student-grade-grid">
          {visibleGrades.map((grade) => {
            const tone = gradeTone(grade.letter_grade);
            const locked = Boolean(grade.acknowledgement_required);
            return (
              <article className="student-grade-card" key={grade.section_id} data-reveal>
                <div>
                  <h2>{grade.course_code}</h2>
                  <p className="student-course-title">{grade.course_title}</p>
                  <span className="section-caption">
                    Section {grade.section_code} · {grade.term_name}
                  </span>
                </div>
                {locked ? (
                  <div
                    className="grade-result grade-result--locked"
                    role="group"
                    aria-label="Grade locked until instructor feedback is acknowledged"
                  >
                    <strong>Locked</strong>
                    <span>Read feedback to unlock</span>
                  </div>
                ) : grade.percentage !== null && grade.letter_grade !== null ? (
                  <div
                    className={`grade-result grade-result--${tone}`}
                    role="group"
                    aria-label={`Final grade ${grade.letter_grade}, ${grade.percentage} percent`}
                  >
                    <strong>{grade.letter_grade}</strong>
                    <span>{grade.percentage}%</span>
                  </div>
                ) : (
                  <div className="grade-result grade-result--locked" role="group">
                    <strong>Pending</strong>
                    <span>Not yet released</span>
                  </div>
                )}
                {!locked && grade.percentage !== null && (
                  <div
                    className={`grade-meter grade-meter--${tone}`}
                    aria-hidden="true"
                  >
                    <span style={{ width: `${clampPercentage(grade.percentage)}%` }} />
                  </div>
                )}
                <p className="released-caption">
                  Released {new Date(grade.released_at).toLocaleDateString()}
                </p>
                {grade.feedback_text && (
                  <details
                    className="feedback-block"
                    open={locked}
                  >
                    <summary>
                      Instructor feedback
                      {grade.feedback_by_name ? ` from ${grade.feedback_by_name}` : ""}
                    </summary>
                    <blockquote>{grade.feedback_text}</blockquote>
                    {locked ? (
                      <div className="feedback-ack">
                        <label htmlFor={`reflection-${grade.section_id}`}>
                          Your reflection (required to unlock this grade)
                        </label>
                        <textarea
                          id={`reflection-${grade.section_id}`}
                          rows={2}
                          maxLength={1000}
                          placeholder="In one sentence, what will you do with this feedback?"
                          value={reflections[grade.section_id] ?? ""}
                          onChange={(event) =>
                            setReflections((current) => ({
                              ...current,
                              [grade.section_id]: event.target.value,
                            }))
                          }
                        />
                        {ackErrors[grade.section_id] && (
                          <p className="form-error" role="alert">
                            {ackErrors[grade.section_id]}
                          </p>
                        )}
                        <button
                          className="primary-button"
                          type="button"
                          disabled={acknowledgingId === grade.section_id}
                          onClick={() => void acknowledge(grade)}
                        >
                          {acknowledgingId === grade.section_id
                            ? "Saving..."
                            : "Acknowledge feedback"}
                        </button>
                      </div>
                    ) : grade.acknowledged ? (
                      <p className="acknowledged-note">
                        Acknowledged
                        {grade.acknowledged_at
                          ? ` ${new Date(grade.acknowledged_at).toLocaleDateString()}`
                          : ""}
                        {grade.reflection ? (
                          <small>“{grade.reflection}”</small>
                        ) : null}
                      </p>
                    ) : null}
                  </details>
                )}
              </article>
            );
          })}
        </div>
      )}

      <section className="panel what-if-panel" aria-labelledby="what-if-title" data-reveal>
        <div className="panel-heading-row">
          <div>
            <h2 id="what-if-title">What-if grade simulator</h2>
            <p className="panel-note">
              Try hypothetical scores and see what you need on one assessment to reach a
              target grade. Nothing you enter here changes a recorded score.
            </p>
          </div>
        </div>
        <div className="form-grid">
          <label>
            Enrolled section
            <select
              value={simulationSectionId}
              onChange={(event) => setSimulationSectionId(event.target.value)}
            >
              <option value="">Choose a section</option>
              {sections.map((section) => (
                <option key={section.id} value={section.id}>
                  {section.course_code} · {section.section_code} · {section.term_name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Target grade
            <select
              value={targetLetter}
              disabled={!simulation}
              onChange={(event) => setTargetLetter(event.target.value)}
            >
              {simulation?.grade_bands.map((band) => (
                <option key={band.code} value={band.code}>
                  {band.code} ({band.minimum_percentage}%)
                </option>
              ))}
            </select>
          </label>
        </div>
        {simulationError && (
          <p className="form-error" role="alert">{simulationError}</p>
        )}
        {simulationLoading && (
          <p className="panel-note" role="status" aria-live="polite">
            Loading simulator data...
          </p>
        )}
        {simulation && projection && (
          <>
            <div className="simulator-summary">
              <article>
                <span className="stat-label">Hypothetical course grade</span>
                <strong>{letterForPercentage(simulation.grade_bands, projection.projected_percentage)}</strong>
                <span className="stat-hint">
                  {projection.projected_percentage === null
                    ? "Add a score for every assessment to project a final grade"
                    : `${projection.projected_percentage}% projected`}
                </span>
              </article>
              <article>
                <span className="stat-label">Average over graded categories</span>
                <strong>
                  {projection.current_percentage === null
                    ? "—"
                    : `${projection.current_percentage}%`}
                </strong>
                <span className="stat-hint">
                  {projection.graded_weight}% of category weights have scores
                </span>
              </article>
            </div>
            <div className="table-scroll">
              <table className="data-table">
                <caption>Assessment scores and hypothetical values</caption>
                <thead>
                  <tr>
                    <th scope="col">Assessment</th>
                    <th scope="col">Category</th>
                    <th scope="col">Maximum</th>
                    <th scope="col">Recorded</th>
                    <th scope="col">Hypothetical score</th>
                    <th scope="col">Solve for</th>
                  </tr>
                </thead>
                <tbody>
                  {simulation.assessments.map((assessment) => {
                    const category = simulation.categories.find(
                      (item) => item.id === assessment.category_id,
                    );
                    return (
                      <tr key={assessment.id}>
                        <th scope="row">
                          {assessment.title}
                          {assessment.due_date && (
                            <small>Due {new Date(assessment.due_date).toLocaleDateString()}</small>
                          )}
                        </th>
                        <td>
                          {category?.name ?? "—"}
                          {category && <small>{category.weight}% of grade</small>}
                        </td>
                        <td>{assessment.max_points}</td>
                        <td>
                          {simulation.grades_released && assessment.points !== null
                            ? `${assessment.points} pts`
                            : "Not visible"}
                        </td>
                        <td>
                          <label className="visually-hidden" htmlFor={`what-if-${assessment.id}`}>
                            Hypothetical score for {assessment.title}
                          </label>
                          <input
                            id={`what-if-${assessment.id}`}
                            type="number"
                            min="0"
                            max={assessment.max_points}
                            step="0.01"
                            placeholder="—"
                            value={scenario[assessment.id] ?? ""}
                            onChange={(event) =>
                              setScenario((current) => ({
                                ...current,
                                [assessment.id]: event.target.value,
                              }))
                            }
                          />
                        </td>
                        <td>
                          <input
                            type="radio"
                            name="solve-assessment"
                            value={assessment.id}
                            checked={String(assessment.id) === solveAssessmentId}
                            onChange={() => setSolveAssessmentId(String(assessment.id))}
                            aria-label={`Solve target grade using ${assessment.title}`}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {targetScore && solvedAssessment && (
              <div
                className={`simulator-target ${targetScore.attainable ? "" : "simulator-target--warning"}`}
                role="status"
                aria-live="polite"
              >
                {targetScore.reason === "ok" ? (
                  <p>
                    To reach <strong>{targetLetter}</strong>, score at least{" "}
                    <strong>{targetScore.required_points} points</strong> (
                    {targetScore.required_percentage}%) on {solvedAssessment.title}.
                  </p>
                ) : targetScore.reason === "unreachable" ? (
                  <p>
                    {targetLetter} is not reachable through {solvedAssessment.title} alone.
                    The highest attainable course grade with this scenario is{" "}
                    <strong>{targetScore.maximum_percentage}%</strong>.
                  </p>
                ) : (
                  <p>
                    Category weights in this section do not total 100%, so a final grade
                    target cannot be calculated.
                  </p>
                )}
              </div>
            )}
            <div className="effort-panel" aria-labelledby="effort-title" data-reveal>
              <div className="panel-title-row">
                <div>
                  <h3 id="effort-title" className="subheading">
                    Where effort pays off most
                  </h3>
                  <p className="panel-note">
                    Ranked by the grade points each assessment adds per estimated hour of
                    effort. Uses your recorded or hypothetical scores above.
                  </p>
                </div>
              </div>
              {recommendations.length === 0 ? (
                <p className="empty-state">
                  Every assessment is already at full marks in this scenario.
                </p>
              ) : (
                <ol className="effort-list">
                  {recommendations.slice(0, 5).map((item) => {
                    const width = Math.min(
                      100,
                      Math.max(
                        4,
                        (item.impact_per_hour /
                          (recommendations[0].impact_per_hour || 1)) *
                          100,
                      ),
                    );
                    return (
                      <li className="effort-item" key={item.assessment_id}>
                        <div className="effort-item__heading">
                          <strong>{item.title}</strong>
                          <span className={`effort-badge effort-badge--${item.status}`}>
                            {item.status === "missing" ? "Missing" : "Low score"}
                          </span>
                        </div>
                        <div className="effort-bar" aria-hidden="true">
                          <span style={{ width: `${width}%` }} />
                        </div>
                        <p className="effort-item__metrics">
                          <span>+{item.potential_gain} pts possible</span>
                          <span>{item.effort_hours}h effort</span>
                          <strong>{item.impact_per_hour} pts/hour</strong>
                        </p>
                        <small>
                          {item.category_name} · {item.category_weight}% of grade
                        </small>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </>
        )}
        {!simulation && !simulationLoading && !simulationError && (
          <p className="empty-state">
            Choose an enrolled section to explore your assessment scores and targets.
          </p>
        )}
      </section>
    </section>
  );
}
