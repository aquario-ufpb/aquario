import type { PublicCourse } from "@/lib/shared/planner/types";
import type { PublicCurriculum } from "@/lib/shared/types/curriculo.types";
import type { GradeCurricularResponse } from "@/lib/shared/types";
import { ENDPOINTS } from "@/lib/shared/config/constants";
import { throwApiError } from "@/lib/client/errors";
import { apiClient } from "./api-client";

export type CurriculumLookup = {
  codigo?: string;
  sigaaCourseId?: string;
  sigaaCourseName?: string;
};

export type PublicCurriculumIndex = { course: PublicCourse; curricula: PublicCurriculum[] };

export const curriculosService = {
  getGradeByCurso: async (
    cursoId: string,
    options?: CurriculumLookup,
    signal?: AbortSignal
  ): Promise<GradeCurricularResponse | null> => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(options ?? {})) {
      if (value) {
        params.set(key, value);
      }
    }
    const suffix = params.size ? `&${params}` : "";
    const response = await apiClient(`${ENDPOINTS.GRADE_CURRICULAR(cursoId)}${suffix}`, {
      method: "GET",
      signal,
    });
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      await throwApiError(response);
    }
    return response.json();
  },
  getPublicCurricula: async (
    courseId: string,
    signal?: AbortSignal
  ): Promise<PublicCurriculumIndex> => {
    const response = await apiClient(
      `/curriculos/publicos?${new URLSearchParams({ curso: courseId })}`,
      { signal }
    );
    if (!response.ok) {
      await throwApiError(response);
    }
    return response.json();
  },
  getPublicGrade: async (
    courseId: string,
    code: string,
    signal?: AbortSignal
  ): Promise<GradeCurricularResponse | null> => {
    const params = new URLSearchParams({ sigaaCourseId: courseId, codigo: code });
    const response = await apiClient(`/curriculos/grade?${params}`, { method: "GET", signal });
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      await throwApiError(response);
    }
    return response.json();
  },
};
