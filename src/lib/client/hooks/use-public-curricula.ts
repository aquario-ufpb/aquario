import { useQuery, useQueries } from "@tanstack/react-query";
import { plannerApi } from "@/lib/client/planner/api";
import type { PublicCourse } from "@/lib/shared/planner/types";
import {
  publicGradeOptions,
  publicCurriculaOptions,
} from "@/lib/client/grades-curriculares/queries";

export const usePublicCourses = () =>
  useQuery({
    queryKey: ["planner", "sigaa-courses"],
    queryFn: plannerApi.courses,
    staleTime: 86400000,
    retry: false,
  });
export const usePublicCurricula = (courseId: string | null) =>
  useQuery(publicCurriculaOptions(courseId));
export const usePublicGrade = (courseId: string | null, code: string | null) =>
  useQuery(publicGradeOptions(courseId, code));

/** Only published indices participate in identity proof; cache absence is never evidence of another campus. */
export function usePublicCurriculumIdentity(candidates: PublicCourse[], code: string | null) {
  const indexes = useQueries({
    queries: candidates.map(course => publicCurriculaOptions(course.id)),
  });
  const unresolved = indexes.filter(index => !index.data);
  const isPending = unresolved.some(index => index.isPending);
  const isError = unresolved.some(index => index.isError);
  const matches =
    !isPending && !isError
      ? indexes.filter(index => index.data?.curricula.some(curriculum => curriculum.code === code))
      : [];
  return {
    course: matches.length === 1 ? (matches[0].data?.course ?? null) : null,
    isPending,
    isError,
    refetch: () =>
      Promise.all(indexes.filter(index => index.isError).map(index => index.refetch())),
  };
}
