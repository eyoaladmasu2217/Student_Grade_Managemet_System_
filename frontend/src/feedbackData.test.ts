import { describe, expect, it, vi } from "vitest";
import { apiRequest } from "./api";
import {
  acknowledgeSectionFeedback,
  loadSectionFeedback,
  saveStudentFeedback,
} from "./feedbackData";

describe("feedback data helpers", () => {
  it("loads the section feedback roster", async () => {
    const paths: string[] = [];
    const request = vi.fn(async (path: string) => {
      paths.push(path);
      return [];
    }) as unknown as typeof apiRequest;

    await loadSectionFeedback(7, request);

    expect(paths).toEqual(["/api/sections/7/feedback"]);
  });

  it("saves feedback for one student with a PUT body", async () => {
    const calls: Array<{ path: string; init?: RequestInit }> = [];
    const request = vi.fn(async (path: string, init?: RequestInit) => {
      calls.push({ path, init });
      return { section_id: 7, student_id: 3 } as never;
    }) as unknown as typeof apiRequest;

    await saveStudentFeedback(7, 3, "Revise the thesis statement.", request);

    expect(calls).toHaveLength(1);
    expect(calls[0].path).toBe("/api/sections/7/students/3/feedback");
    expect(calls[0].init?.method).toBe("PUT");
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({
      feedback_text: "Revise the thesis statement.",
    });
  });

  it("posts a reflection to acknowledge feedback", async () => {
    const calls: Array<{ path: string; init?: RequestInit }> = [];
    const request = vi.fn(async (path: string, init?: RequestInit) => {
      calls.push({ path, init });
      return { acknowledged: true } as never;
    }) as unknown as typeof apiRequest;

    await acknowledgeSectionFeedback(7, "I will rewrite the conclusion.", request);

    expect(calls[0].path).toBe("/api/sections/7/feedback/acknowledge");
    expect(calls[0].init?.method).toBe("POST");
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({
      reflection: "I will rewrite the conclusion.",
    });
  });
});
