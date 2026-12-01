import { describe, expect, it } from "vitest";
import { SimulationAssessment, SimulationCategory } from "./api";
import { recommendByEffort } from "./gradeSimulator";

const categories: SimulationCategory[] = [
  { id: 1, name: "Exams", weight: 60 },
  { id: 2, name: "Project", weight: 40 },
];

const assessments: SimulationAssessment[] = [
  { id: 10, category_id: 1, title: "Midterm", max_points: 50, due_date: null, effort_hours: 2, points: 40 },
  { id: 11, category_id: 1, title: "Final", max_points: 50, due_date: null, effort_hours: 3, points: null },
  { id: 12, category_id: 2, title: "Project", max_points: 100, due_date: null, effort_hours: 10, points: null },
];

describe("recommendByEffort", () => {
  it("ranks assessments by grade gain per hour of effort", () => {
    const recommendations = recommendByEffort(categories, assessments);

    expect(recommendations.map((item) => item.assessment_id)).toEqual([10, 12, 11]);
    expect(recommendations[0]).toMatchObject({
      title: "Midterm",
      status: "low",
      current_points: 40,
      potential_gain: 12,
      effort_hours: 2,
      impact_per_hour: 6,
    });
    expect(recommendations[1]).toMatchObject({
      title: "Project",
      status: "missing",
      potential_gain: 40,
      effort_hours: 10,
      impact_per_hour: 4,
    });
  });

  it("marks assessments without a recorded or hypothetical score as missing", () => {
    const recommendations = recommendByEffort(categories, assessments, { 10: null });

    expect(recommendations.find((item) => item.assessment_id === 10)?.status).toBe(
      "missing",
    );
  });

  it("ignores assessments that already have full marks", () => {
    const recommendations = recommendByEffort(categories, assessments, {
      10: 50,
      11: 50,
      12: 100,
    });

    expect(recommendations).toEqual([]);
  });

  it("falls back to one hour when an assessment has no effort estimate", () => {
    const withoutEffort = assessments.map((assessment) => ({
      ...assessment,
      effort_hours: 0,
    }));

    const recommendations = recommendByEffort(categories, withoutEffort);

    expect(recommendations.every((item) => item.effort_hours === 1)).toBe(true);
    expect(recommendations[0]).toMatchObject({ title: "Project", impact_per_hour: 40 });
  });
});
