export type UserRole = "admin" | "instructor" | "student";

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: UserRole;
}

export interface AcademicYear {
  id: number;
  name: string;
  start_date: string;
  end_date: string;
}

export interface Term {
  id: number;
  academic_year_id: number;
  name: string;
  start_date: string;
  end_date: string;
}

export interface Course {
  id: number;
  code: string;
  title: string;
  description: string;
}

export interface Section {
  id: number;
  course_id: number;
  course_code: string;
  course_title: string;
  term_id: number;
  term_name: string;
  academic_year_name: string;
  academic_year_id: number;
  instructor_id: number;
  instructor_name: string;
  section_code: string;
}

export interface GradeBand {
  code: string;
  minimum_percentage: number;
}

export interface Enrollment {
  id: number;
  section_id: number;
  student_id: number;
  student_name: string;
  student_email: string;
  status: "active" | "withdrawn";
}

export interface Category {
  id: number;
  section_id: number;
  name: string;
  weight: number;
}

export interface Assessment {
  id: number;
  category_id: number;
  category_name: string;
  category_weight: number;
  title: string;
  max_points: number;
  due_date: string | null;
  effort_hours: number;
}

export interface GradebookStudent {
  student_id: number;
  student_name: string;
  student_email: string;
  scores: Record<string, number>;
  weighted_points: number;
  graded_weight: number;
  current_percentage: number | null;
  final_percentage: number | null;
  letter_grade: string | null;
  is_complete: boolean;
}

export interface Gradebook {
  section_id: number;
  grades_released: boolean;
  released_at: string | null;
  assessments: Assessment[];
  students: GradebookStudent[];
}

export interface ReleasedGrade {
  section_id: number;
  term_id: number;
  course_code: string;
  course_title: string;
  section_code: string;
  term_name: string;
  percentage: number | null;
  letter_grade: string | null;
  released_at: string;
  feedback_text?: string | null;
  feedback_by_name?: string | null;
  feedback_updated_at?: string | null;
  acknowledgement_required?: boolean;
  acknowledged?: boolean;
  acknowledged_at?: string | null;
  reflection?: string | null;
}

export interface SectionFeedback {
  section_id: number;
  student_id: number;
  student_name: string;
  student_email: string;
  feedback_text: string | null;
  updated_at: string | null;
  created_by_name: string | null;
  acknowledgement_required: boolean;
  acknowledged: boolean;
  acknowledged_at: string | null;
  reflection: string | null;
}

export interface SimulationCategory {
  id: number;
  name: string;
  weight: number;
}

export interface SimulationAssessment {
  id: number;
  category_id: number;
  title: string;
  max_points: number;
  due_date: string | null;
  effort_hours: number;
  points: number | null;
}

export interface WhatIfSimulation {
  section_id: number;
  course_code: string;
  course_title: string;
  section_code: string;
  term_name: string;
  grades_released: boolean;
  categories: SimulationCategory[];
  assessments: SimulationAssessment[];
  grade_bands: GradeBand[];
}

export type CorrectionReasonCode =
  | "grading_error"
  | "misgraded_work"
  | "data_entry"
  | "retake"
  | "other";

export type GradeChangeStatus = "pending" | "approved" | "rejected";

export interface GradeCorrection {
  id: number;
  section_id: number;
  student_id: number;
  student_name: string;
  assessment_id: number;
  assessment_title: string;
  previous_points: number;
  new_points: number;
  previous_percentage: number;
  new_percentage: number;
  previous_letter_grade: string;
  new_letter_grade: string;
  changed_by: number;
  changed_by_name: string;
  reason: string;
  reason_code: CorrectionReasonCode;
  status: GradeChangeStatus;
  requested_by: number;
  requested_by_name: string;
  reviewed_by: number | null;
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  changed_at: string;
}

export interface GradeChangeEvent {
  id: number;
  correction_id: number;
  event: "requested" | "approved" | "rejected";
  actor_id: number;
  actor_name: string;
  note: string;
  occurred_at: string;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function messageFromPayload(payload: unknown): string {
  if (typeof payload !== "object" || payload === null || !("detail" in payload)) {
    return "The request could not be completed.";
  }

  const detail = payload.detail;
  if (typeof detail === "string") {
    return detail;
  }
  if (
    typeof detail === "object" &&
    detail !== null &&
    "message" in detail &&
    typeof detail.message === "string"
  ) {
    return detail.message;
  }
  if (Array.isArray(detail)) {
    const messages = detail.flatMap((issue) => {
      if (typeof issue !== "object" || issue === null || !("msg" in issue)) {
        return [];
      }

      const location =
        "loc" in issue && Array.isArray(issue.loc)
          ? issue.loc.filter(
              (part: unknown): part is string | number =>
                typeof part === "string" || typeof part === "number",
            )
          : [];
      const path = ["body", "query", "path"].includes(String(location[0]))
        ? location.slice(1).join(".")
        : location.join(".");
      return [
        path && typeof issue.msg === "string"
          ? `${path}: ${issue.msg}`
          : issue.msg,
      ];
    });
    if (messages.length > 0) {
      return messages.join("; ");
    }
  }
  return "The request could not be completed. Check the submitted information.";
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  const method = (init.method ?? "GET").toUpperCase();
  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    headers.set("X-Requested-With", "XMLHttpRequest");
  }
  if (init.body != null && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(path, {
    ...init,
    credentials: "include",
    headers,
  });

  if (!response.ok) {
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    throw new ApiError(messageFromPayload(payload), response.status);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export function jsonBody(value: unknown): string {
  return JSON.stringify(value);
}
