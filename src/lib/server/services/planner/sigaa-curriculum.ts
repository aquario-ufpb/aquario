import "server-only";
import { unstable_cache } from "next/cache";
import {
  normalizeCurriculumCode,
  isPublicCurriculumCode,
} from "@/lib/shared/sigaa/curriculum-code";
import { publicCourseIdSchema, type PublicCourse } from "@/lib/shared/planner/types";
import { publicCourseCandidates } from "@/lib/shared/planner/course-match";
import type { GradeCurricularResponse, PublicCurriculum } from "@/lib/shared/types/curriculo.types";
import { getPublicSigaaCourses } from "./sigaa-offerings";
import { createSingleflight, readPublicSigaaHtml } from "./public-sigaa-read";
import { parsePublicCurricula, parsePublicCurriculum } from "./sigaa-curriculum-parser";

type CurriculumIndex = { course: PublicCourse; curricula: PublicCurriculum[] };
const shareIndexLoad = createSingleflight<PublicCurriculum[]>();
const shareIndexRead = createSingleflight<CurriculumIndex | null>();
const shareReportLoad = createSingleflight<GradeCurricularResponse>();
const shareGradeRead = createSingleflight<GradeCurricularResponse | null>();

// Cache callbacks perform only their own transport/parser work. Next bypasses nested unstable_cache.
const cachedIndex = unstable_cache(
  (courseId: string) =>
    shareIndexLoad(courseId, async () => {
      const html = await readPublicSigaaHtml(
        `/sigaa/public/curso/curriculo.jsf?id=${courseId}&lc=pt_BR`
      );
      return parsePublicCurricula(html);
    }),
  ["public-curriculum-index-v2"],
  { revalidate: 86400 }
);
export function getPublicSigaaCurricula(courseId: string) {
  publicCourseIdSchema.parse(courseId);
  return shareIndexRead(courseId, async () => {
    const course = (await getPublicSigaaCourses()).find(item => item.id === courseId);
    if (!course) {
      return null;
    }
    return { course, curricula: await cachedIndex(courseId) };
  });
}
const cachedReport = unstable_cache(
  (course: PublicCourse, code: string, reportId: string) =>
    shareReportLoad(`${course.id}:${code}:${reportId}`, async () => {
      const html = await readPublicSigaaHtml(`/sigaa/link/public/curso/curriculo/${reportId}`);
      return parsePublicCurriculum(html, course, code, reportId);
    }),
  ["planner-public-curriculum-report-v1"],
  { revalidate: 86400 }
);
async function gradeFromIndex(index: CurriculumIndex | null, code: string) {
  const matches = index?.curricula.filter(item => item.code === code) ?? [];
  if (matches.length > 1) {
    throw new Error("SIGAA_CURRICULUM_AMBIGUOUS");
  }
  if (!index || !matches.length) {
    return null;
  }
  return await cachedReport(index.course, code, matches[0].id);
}
/** Public data only; both cache access and actual cold/stale loaders share concurrent work. */
export function getPublicSigaaCurriculum(courseId: string, curriculumCode: string) {
  publicCourseIdSchema.parse(courseId);
  const code = normalizeCurriculumCode(curriculumCode);
  if (!isPublicCurriculumCode(code)) {
    throw new Error("SIGAA_CURRICULUM_CODE_INVALID");
  }
  return shareGradeRead(`${courseId}:${code}`, async () =>
    gradeFromIndex(await getPublicSigaaCurricula(courseId), code)
  );
}

/** A code identifies a campus only when exactly one matching course publishes it. */
export async function resolvePublicSigaaCurriculum(code: string, courseName: string) {
  const candidates = publicCourseCandidates(await getPublicSigaaCourses(), courseName);
  if (!candidates.length || candidates.length > 4) {
    return null;
  }
  // async: a synchronous failure must not leave the earlier lookups without a handler.
  const indexes = await Promise.all(
    candidates.map(async course => await getPublicSigaaCurricula(course.id))
  );
  const matches = indexes.filter(index =>
    index?.curricula.some(item => item.code === normalizeCurriculumCode(code))
  );
  if (matches.length !== 1 || !matches[0]) {
    return null;
  }
  return gradeFromIndex(matches[0], normalizeCurriculumCode(code));
}
