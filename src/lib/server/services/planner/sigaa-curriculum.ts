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
import { parsePublicCurricula, parsePublicCurriculum } from "./sigaa-curriculum-parser";

const ORIGIN = "https://sigaa.ufpb.br";
type CurriculumIndex = { course: PublicCourse; curricula: PublicCurriculum[] };
const pending = new Map<string, Promise<GradeCurricularResponse | null>>();
const pendingIndexes = new Map<string, Promise<CurriculumIndex | null>>();

let activePublicReads = 0;

async function readPublicPage(path: string) {
  if (activePublicReads >= 4) {
    throw new Error("SIGAA_CURRICULUM_BUSY");
  }
  activePublicReads++;
  try {
    const response = await fetch(`${ORIGIN}${path}`, {
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
    if (!response.ok || Number(response.headers.get("content-length")) > 5000000) {
      throw new Error("SIGAA_CURRICULUM_UNAVAILABLE");
    }
    const html = await response.text();
    if (html.length > 5000000) {
      throw new Error("SIGAA_CURRICULUM_TOO_LARGE");
    }
    return html;
  } finally {
    activePublicReads--;
  }
}
const cachedIndex = unstable_cache(
  async (courseId: string): Promise<CurriculumIndex | null> => {
    const course = (await getPublicSigaaCourses()).find(item => item.id === courseId);
    if (!course) {
      return null;
    }
    const html = await readPublicPage(`/sigaa/public/curso/curriculo.jsf?id=${courseId}&lc=pt_BR`);
    return { course, curricula: parsePublicCurricula(html) };
  },
  ["public-curriculum-index-v1"],
  { revalidate: 86400 }
);

export function getPublicSigaaCurricula(courseId: string) {
  publicCourseIdSchema.parse(courseId);
  const existing = pendingIndexes.get(courseId);
  if (existing) {
    return existing;
  }
  if (pendingIndexes.size >= 4) {
    throw new Error("SIGAA_CURRICULUM_BUSY");
  }
  const request = cachedIndex(courseId).finally(() => pendingIndexes.delete(courseId));
  pendingIndexes.set(courseId, request);
  return request;
}
const cachedCurriculum = unstable_cache(
  async (courseId: string, code: string) => {
    const index = await getPublicSigaaCurricula(courseId);
    const matches = index?.curricula.filter(item => item.code === code) ?? [];
    if (matches.length > 1) {
      throw new Error("SIGAA_CURRICULUM_AMBIGUOUS");
    }
    if (!index || !matches.length) {
      return null;
    }
    const html = await readPublicPage(`/sigaa/link/public/curso/curriculo/${matches[0].id}`);
    return parsePublicCurriculum(html, index.course, code, matches[0].id);
  },
  ["planner-public-curriculum-v3"],
  { revalidate: 86400 }
);

/** Shared public data: no student credentials or academic statuses enter this cache. */
export function getPublicSigaaCurriculum(courseId: string, curriculumCode: string) {
  publicCourseIdSchema.parse(courseId);
  const code = normalizeCurriculumCode(curriculumCode);
  if (!isPublicCurriculumCode(code)) {
    throw new Error("SIGAA_CURRICULUM_CODE_INVALID");
  }
  const key = `${courseId}:${code}`;
  const running = pending.get(key);
  if (running) {
    return running;
  }
  if (pending.size >= 4) {
    throw new Error("SIGAA_CURRICULUM_BUSY");
  }
  const request = cachedCurriculum(courseId, code).finally(() => pending.delete(key));
  pending.set(key, request);
  return request;
}

/** A code identifies a campus only when exactly one matching course publishes it. */
export async function resolvePublicSigaaCurriculum(code: string, courseName: string) {
  const candidates = publicCourseCandidates(await getPublicSigaaCourses(), courseName);
  if (!candidates.length || candidates.length > 4) {
    return null;
  }
  const indexes = await Promise.all(candidates.map(course => getPublicSigaaCurricula(course.id)));
  const matches = indexes.filter(index =>
    index?.curricula.some(item => item.code === normalizeCurriculumCode(code))
  );
  if (matches.length !== 1 || !matches[0]) {
    return null;
  }
  return getPublicSigaaCurriculum(matches[0].course.id, code);
}
