import { describe, expect, it } from "vitest";
import { titleForRole } from "./documentTitle";

describe("titleForRole", () => {
  it("uses a role-specific title when signed in", () => {
    expect(titleForRole("admin")).toBe("Academic administrator | BITS College Gradebook");
    expect(titleForRole("instructor")).toBe("Instructor | BITS College Gradebook");
    expect(titleForRole("student")).toBe("Student | BITS College Gradebook");
  });

  it("falls back to the sign-in title when signed out", () => {
    expect(titleForRole(null)).toBe("Sign in | BITS College Gradebook");
    expect(titleForRole(undefined)).toBe("Sign in | BITS College Gradebook");
  });
});
