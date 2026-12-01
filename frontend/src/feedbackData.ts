import { apiRequest, jsonBody, SectionFeedback } from "./api";

type Request = typeof apiRequest;

export async function loadSectionFeedback(
  sectionId: number,
  request: Request = apiRequest,
): Promise<SectionFeedback[]> {
  return request<SectionFeedback[]>(`/api/sections/${sectionId}/feedback`);
}

export async function saveStudentFeedback(
  sectionId: number,
  studentId: number,
  feedbackText: string,
  request: Request = apiRequest,
): Promise<SectionFeedback> {
  return request<SectionFeedback>(
    `/api/sections/${sectionId}/students/${studentId}/feedback`,
    {
      method: "PUT",
      body: jsonBody({ feedback_text: feedbackText }),
    },
  );
}

export async function acknowledgeSectionFeedback(
  sectionId: number,
  reflection: string,
  request: Request = apiRequest,
): Promise<SectionFeedback> {
  return request<SectionFeedback>(`/api/sections/${sectionId}/feedback/acknowledge`, {
    method: "POST",
    body: jsonBody({ reflection }),
  });
}
