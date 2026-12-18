import "server-only";
import { unstable_cache } from "next/cache";
import { normalizeCurriculumCode } from "@/lib/shared/sigaa/curriculum-code";
import { publicCourseIdSchema } from "@/lib/shared/planner/types";
import type { GradeCurricularResponse } from "@/lib/shared/types";
import { getPublicSigaaCourses } from "./sigaa-offerings";
import { findPublicCurriculumId, parsePublicCurriculum } from "./sigaa-curriculum-parser";

const ORIGIN = "https://sigaa.ufpb.br";
const pending = new Map<string, Promise<GradeCurricularResponse | null>>();

async function readPublicPage(path: string) {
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
}

const cachedCurriculum = unstable_cache(
  async (courseId: string, code: string) => {
    const course = (await getPublicSigaaCourses()).find(item => item.id === courseId);
    if (!course) {
      return null;
    }
    const listing = await readPublicPage(
      `/sigaa/public/curso/curriculo.jsf?id=${courseId}&lc=pt_BR`
    );
    const id = findPublicCurriculumId(listing, code);
    if (!id) {
      return null;
    }
    const html = await readPublicPage(`/sigaa/link/public/curso/curriculo/${id}`);
    return parsePublicCurriculum(html, course, code, id);
  },
  ["planner-public-curriculum-v1"],
  { revalidate: 86400 }
);

/** Shared public data: no student credentials or academic statuses enter this cache. */
export function getPublicSigaaCurriculum(courseId: string, curriculumCode: string) {
  publicCourseIdSchema.parse(courseId);
  const code = normalizeCurriculumCode(curriculumCode);
  if (!/^[A-Z0-9.-]{1,64}$/.test(code)) {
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
