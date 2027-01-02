import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { curriculosService, type CurriculumLookup } from "@/lib/client/api/curriculos";
import { normalizeCurriculumCode } from "@/lib/shared/sigaa/curriculum-code";

const THIRTY_MINUTES = 30 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;
export const publicGradeKey = (courseId: string, code: string) =>
  ["curriculos", "public-grade", courseId, normalizeCurriculumCode(code)] as const;

export function publicCurriculaOptions(courseId: string | null) {
  return queryOptions({
    queryKey: ["curriculos", "publicos", courseId],
    queryFn: ({ signal }) => curriculosService.getPublicCurricula(courseId ?? "", signal),
    enabled: !!courseId,
    staleTime: DAY,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

export function publicGradeOptions(courseId: string | null, code: string | null) {
  return queryOptions({
    queryKey: publicGradeKey(courseId ?? "", code ?? ""),
    queryFn: ({ signal }) => curriculosService.getPublicGrade(courseId ?? "", code ?? "", signal),
    enabled: !!courseId && !!code,
    staleTime: DAY,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

export function gradeOptions(
  courseId: string | null,
  lookup: CurriculumLookup | undefined,
  client: QueryClient
) {
  const code = lookup?.codigo ? normalizeCurriculumCode(lookup.codigo) : null;
  const hint =
    lookup?.sigaaCourseId ??
    lookup?.sigaaCourseName
      ?.normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .toUpperCase() ??
    null;
  return queryOptions({
    queryKey: ["curriculos", "grade", courseId ?? "", code, hint],
    queryFn: async ({ signal }) => {
      const data = await curriculosService.getGradeByCurso(courseId ?? "", lookup, signal);
      if (data?.source === "SIGAA" && data.publicCourseId) {
        client.setQueryData(publicGradeKey(data.publicCourseId, data.curriculoCodigo), {
          ...data,
          cursoId: data.publicCourseId,
        });
      }
      return data;
    },
    enabled: !!courseId,
    staleTime: THIRTY_MINUTES,
    retry: false,
    refetchOnWindowFocus: false,
  });
}
