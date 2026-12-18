import type { PublicCourse } from "./types";
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
/** Public course ids differ from local profile ids. Ambiguities require confirmation. */
export function matchPublicCourse(
  courses: PublicCourse[],
  sourceCourse?: string | null,
  profileCourse?: string | null
): PublicCourse | null {
  const matches = publicCourseCandidates(courses, sourceCourse || profileCourse || "");
  return matches.length === 1 ? matches[0] : null;
}

/** Preserve candidates when course names are shared across campuses; curriculum codes can disambiguate. */
export function publicCourseCandidates(
  courses: PublicCourse[],
  sourceCourse: string
): PublicCourse[] {
  const source = normalize(sourceCourse);
  if (!source) {
    return [];
  }
  const matches = courses.filter(course => {
    const name = normalize(course.name);
    return source === name || source.startsWith(`${name} `);
  });
  if (matches.length === 1) {
    return matches;
  }
  const campusMatches = matches.filter(
    course => course.campus && source.includes(normalize(course.campus))
  );
  return campusMatches.length ? campusMatches : matches;
}
