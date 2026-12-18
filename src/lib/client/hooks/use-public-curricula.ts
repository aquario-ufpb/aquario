import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/client/api/api-client";
import { throwApiError } from "@/lib/client/errors";
import { plannerApi } from "@/lib/client/planner/api";
import type { PublicCourse } from "@/lib/shared/planner/types";
import type { PublicCurriculum, GradeCurricularResponse } from "@/lib/shared/types/curriculo.types";

export const usePublicCourses = () =>
  useQuery({
    queryKey: ["planner", "sigaa-courses"],
    queryFn: plannerApi.courses,
    staleTime: 86400000,
    retry: false,
  });
export const usePublicCurricula = (courseId: string | null) =>
  useQuery({
    queryKey: ["curriculos", "publicos", courseId],
    queryFn: async () => {
      const response = await apiClient(
        `/curriculos/publicos?${new URLSearchParams({ curso: courseId ?? "" })}`
      );
      if (!response.ok) {
        await throwApiError(response);
      }
      return response.json() as Promise<{ course: PublicCourse; curricula: PublicCurriculum[] }>;
    },
    enabled: !!courseId,
    staleTime: 86400000,
    retry: false,
  });
export const usePublicGrade = (courseId: string | null, code: string | null) =>
  useQuery({
    queryKey: ["curriculos", "public-grade", courseId, code],
    queryFn: async () => {
      const params = new URLSearchParams({ sigaaCourseId: courseId ?? "", codigo: code ?? "" });
      const response = await apiClient(`/curriculos/grade?${params}`);
      if (!response.ok) {
        await throwApiError(response);
      }
      return response.json() as Promise<GradeCurricularResponse>;
    },
    enabled: !!courseId && !!code,
    staleTime: 86400000,
    retry: false,
  });
