/** @jest-environment node */
import {
  getPublicSigaaCurricula,
  getPublicSigaaCurriculum,
  resolvePublicSigaaCurriculum,
} from "../sigaa-curriculum";
import { getPublicSigaaCourses } from "../sigaa-offerings";
import { parsePublicCurricula, parsePublicCurriculum } from "../sigaa-curriculum-parser";

// Models Next's request-scoped SWR and nested-cache bypass, rather than replacing cache with identity.
jest.mock("next/cache", () =>
  jest.requireActual("./utils/public-cache").createPublicCacheHarness()
);
jest.mock("../sigaa-offerings", () => ({ getPublicSigaaCourses: jest.fn() }));
jest.mock("../sigaa-curriculum-parser", () => ({
  parsePublicCurricula: jest.fn(),
  parsePublicCurriculum: jest.fn(),
}));
const cache = jest.requireMock("next/cache").__testCache as {
  clear: () => void;
  expire: () => void;
  nested: () => number;
  flush: () => Promise<unknown>;
};
const course = {
  id: "1626786",
  name: "CIÊNCIA DA COMPUTAÇÃO",
  campus: "Rio Tinto",
  modality: "Presencial",
};
const curriculum = { id: "2537201", code: "692006", year: 2012, label: "692006" };
const grade = {
  curriculoId: "sigaa:2537201",
  curriculoCodigo: "692006",
  cursoId: course.id,
  cursoNome: course.name,
  disciplinas: [],
};
const fetchPage = jest.fn();
const originalFetch = global.fetch;
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
beforeEach(() => {
  jest.clearAllMocks();
  cache.clear();
  global.fetch = fetchPage;
  fetchPage.mockImplementation(() => Promise.resolve(new Response("public page")));
  jest.mocked(getPublicSigaaCourses).mockResolvedValue([course]);
  jest.mocked(parsePublicCurricula).mockReturnValue([curriculum]);
  jest.mocked(parsePublicCurriculum).mockReturnValue(grade);
});
afterAll(() => {
  global.fetch = originalFetch;
});
it("shares 200 cold lookups and does not nest cache functions", async () => {
  await Promise.all(
    Array.from({ length: 200 }, () => getPublicSigaaCurriculum(course.id, "692006"))
  );
  expect(fetchPage).toHaveBeenCalledTimes(2);
  expect(parsePublicCurricula).toHaveBeenCalledTimes(1);
  expect(parsePublicCurriculum).toHaveBeenCalledTimes(1);
  expect(cache.nested()).toBe(0);
});
it("reuses a fresh index when loading a different historical report", async () => {
  jest
    .mocked(parsePublicCurricula)
    .mockReturnValue([curriculum, { ...curriculum, id: "945", code: "0692006" }]);
  await getPublicSigaaCurriculum(course.id, "692006");
  await getPublicSigaaCurriculum(course.id, "0692006");
  expect(fetchPage).toHaveBeenCalledTimes(3);
  expect(parsePublicCurricula).toHaveBeenCalledTimes(1);
  expect(cache.nested()).toBe(0);
});
it("deduplicates stale revalidation across sequential independent requests", async () => {
  await getPublicSigaaCurriculum(course.id, "692006");
  cache.expire();
  fetchPage.mockClear();
  const releases: (() => void)[] = [];
  fetchPage.mockImplementation(
    () =>
      new Promise<Response>(resolve => {
        releases.push(() => resolve(new Response("updated")));
      })
  );
  for (let i = 0; i < 100; i++) {
    await getPublicSigaaCurriculum(course.id, "692006");
  }
  expect(fetchPage).toHaveBeenCalledTimes(2);
  releases.forEach(release => release());
  await cache.flush();
  expect(cache.nested()).toBe(0);
});
it("serves a hot course while four different network reads occupy capacity", async () => {
  const courses = Array.from({ length: 6 }, (_, i) => ({ ...course, id: String(i + 1) }));
  jest.mocked(getPublicSigaaCourses).mockResolvedValue(courses);
  await getPublicSigaaCurricula("5");
  fetchPage.mockClear();
  const releases: (() => void)[] = [];
  fetchPage.mockImplementation(
    () =>
      new Promise<Response>(resolve => {
        releases.push(() => resolve(new Response("index")));
      })
  );
  const cold = ["1", "2", "3", "4"].map(id => getPublicSigaaCurricula(id));
  await tick();
  expect(fetchPage).toHaveBeenCalledTimes(4);
  await expect(getPublicSigaaCurricula("6")).rejects.toThrow("SIGAA_CURRICULUM_BUSY");
  expect(await getPublicSigaaCurricula("5")).toMatchObject({ course: { id: "5" } });
  expect(fetchPage).toHaveBeenCalledTimes(4);
  releases.forEach(release => release());
  await Promise.all(cold);
});
it("releases failed work for retry", async () => {
  fetchPage.mockRejectedValueOnce(new Error("timeout"));
  await expect(getPublicSigaaCurriculum(course.id, "692006")).rejects.toThrow("timeout");
  await expect(getPublicSigaaCurriculum(course.id, "692006")).resolves.toEqual(grade);
});
it("does not replace missing or ambiguous curriculum codes", async () => {
  jest.mocked(parsePublicCurricula).mockReturnValue([]);
  expect(await getPublicSigaaCurriculum(course.id, "692006")).toBeNull();
  cache.clear();
  jest.mocked(parsePublicCurricula).mockReturnValue([curriculum, { ...curriculum, id: "945" }]);
  await expect(getPublicSigaaCurriculum(course.id, "692006")).rejects.toThrow(
    "SIGAA_CURRICULUM_AMBIGUOUS"
  );
});
it("resolves shared names by exact code without rereading the chosen index", async () => {
  jest
    .mocked(getPublicSigaaCourses)
    .mockResolvedValue([{ ...course, id: "1626669", campus: "João Pessoa" }, course]);
  jest
    .mocked(parsePublicCurricula)
    .mockReturnValueOnce([{ ...curriculum, id: "111", code: "001.112023" }])
    .mockReturnValue([curriculum]);
  expect(await resolvePublicSigaaCurriculum("692006", "Ciência da Computação")).toEqual(grade);
  expect(fetchPage).toHaveBeenCalledTimes(3);
  expect(cache.nested()).toBe(0);
});
it("handles every campus lookup when the second one finds the queue full", async () => {
  const courses = ["1", "2", "3"].map(id => ({ ...course, id, name: "OUTRO CURSO" }));
  const campuses = ["4", "5"].map(id => ({ ...course, id }));
  jest.mocked(getPublicSigaaCourses).mockResolvedValue([...courses, ...campuses]);
  const rejects: ((error: Error) => void)[] = [];
  fetchPage.mockImplementation(
    () => new Promise<Response>((_resolve, reject) => rejects.push(reject))
  );
  const unhandled = jest.fn();
  process.on("unhandledRejection", unhandled);
  const running = courses.map(item => getPublicSigaaCurricula(item.id).catch(() => null));
  await tick();
  await expect(resolvePublicSigaaCurriculum("692006", "Ciência da Computação")).rejects.toThrow(
    "SIGAA_CURRICULUM_BUSY"
  );
  rejects.forEach(reject => reject(new Error("timeout")));
  await Promise.all(running);
  await tick();
  process.off("unhandledRejection", unhandled);
  expect(unhandled).not.toHaveBeenCalled();
});
