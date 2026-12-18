import type { GradeCurricularResponse } from "@/lib/shared/types";
import { ENDPOINTS } from "@/lib/shared/config/constants";
import { throwApiError } from "@/lib/client/errors";
import { apiClient } from "./api-client";

export const curriculosService = {
  getGradeByCurso: async (
    cursoId: string,
    options?: { codigo?: string; sigaaCourseId?: string; sigaaCourseName?: string }
  ): Promise<GradeCurricularResponse> => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(options ?? {})) {
      if (value) {
        params.set(key, value);
      }
    }
    const suffix = params.size ? `&${params}` : "";
    const response = await apiClient(`${ENDPOINTS.GRADE_CURRICULAR(cursoId)}${suffix}`, {
      method: "GET",
    });
    if (!response.ok) {
      await throwApiError(response);
    }
    return response.json();
  },
};
