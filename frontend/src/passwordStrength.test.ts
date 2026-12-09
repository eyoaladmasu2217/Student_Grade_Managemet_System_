import { describe, expect, it } from "vitest";
import { assessPassword } from "./passwordStrength";

function metChecks(password: string): string[] {
  return assessPassword(password)
    .checks.filter((check) => check.met)
    .map((check) => check.id);
}

describe("assessPassword", () => {
  it("treats an empty password as too short", () => {
    const assessment = assessPassword("");

    expect(assessment.score).toBe(0);
    expect(assessment.label).toBe("Too short");
    expect(assessment.tone).toBe("risk");
  });

  it("caps short passwords at weak even with varied characters", () => {
    const assessment = assessPassword("Ab3$x");

    expect(assessment.score).toBe(1);
    expect(assessment.label).toBe("Weak");
  });

  it("flags common passwords and simple sequences", () => {
    const met = metChecks("password123456");

    expect(met).not.toContain("common");
    expect(met).not.toContain("sequence");
  });

  it("rewards a long, varied password with a strong score", () => {
    const assessment = assessPassword("Forest-Lantern-42-River");

    expect(assessment.score).toBe(4);
    expect(assessment.label).toBe("Strong");
    expect(assessment.tone).toBe("excellent");
    expect(assessment.checks.every((check) => check.met)).toBe(true);
  });

  it("reports each policy check independently", () => {
    const checks = assessPassword("lowercaseonly").checks;
    const byId = Object.fromEntries(checks.map((check) => [check.id, check.met]));

    expect(byId.length).toBe(true);
    expect(byId.case).toBe(false);
    expect(byId.number).toBe(false);
    expect(byId.symbol).toBe(false);
  });
});
