/** @jest-environment node */
import { unstable_cache } from "next/cache";
import { getPublicSigaaCurriculum } from "../sigaa-curriculum";
import { getPublicSigaaCourses } from "../sigaa-offerings";
import { findPublicCurriculumId, parsePublicCurriculum } from "../sigaa-curriculum-parser";

jest.mock("next/cache", () => ({ unstable_cache: jest.fn(fn => fn) }));
jest.mock("../sigaa-offerings", () => ({ getPublicSigaaCourses: jest.fn() }));
jest.mock("../sigaa-curriculum-parser", () => ({
  findPublicCurriculumId: jest.fn(),
  parsePublicCurriculum: jest.fn(),
}));
const cacheConfiguration = jest.mocked(unstable_cache).mock.calls[0]?.[2];
const course = {
  id: "1626786",
  name: "CIÊNCIA DA COMPUTAÇÃO",
  campus: "Rio Tinto",
  modality: "Presencial",
};
const grade = {
  curriculoId: "sigaa:2537201",
  curriculoCodigo: "692006",
  cursoId: course.id,
  cursoNome: course.name,
  disciplinas: [],
};
const fetchPage = jest.fn();
const originalFetch = global.fetch;
beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = fetchPage;
  fetchPage.mockImplementation(() => Promise.resolve(new Response("public page", { status: 200 })));
  jest.mocked(getPublicSigaaCourses).mockResolvedValue([course]);
  jest.mocked(findPublicCurriculumId).mockReturnValue("2537201");
  jest.mocked(parsePublicCurriculum).mockReturnValue(grade);
});
afterAll(() => {
  global.fetch = originalFetch;
});
it("configures a shared 24-hour cache and loads the entire structure in two public requests", async () => {
  // The cache wrapper is replaced with identity here; Next owns persistence in the application.
  expect(cacheConfiguration).toEqual({ revalidate: 86400 });
  expect(await getPublicSigaaCurriculum(course.id, "692006 - 2012.1")).toBe(grade);
  expect(fetchPage).toHaveBeenCalledTimes(2);
  expect(fetchPage).toHaveBeenNthCalledWith(
    1,
    expect.stringContaining(`/curriculo.jsf?id=${course.id}`),
    expect.objectContaining({ redirect: "error", cache: "no-store" })
  );
  expect(fetchPage).toHaveBeenNthCalledWith(
    2,
    "https://sigaa.ufpb.br/sigaa/link/public/curso/curriculo/2537201",
    expect.anything()
  );
});
it("shares in-flight lookups instead of repeating requests per student", async () => {
  const requests = Array.from({ length: 20 }, () => getPublicSigaaCurriculum(course.id, "692006"));
  await expect(Promise.all(requests)).resolves.toHaveLength(20);
  expect(getPublicSigaaCourses).toHaveBeenCalledTimes(1);
  expect(fetchPage).toHaveBeenCalledTimes(2);
});
it("releases failed lookups so a subsequent request can retry", async () => {
  fetchPage.mockRejectedValueOnce(new Error("timeout"));
  await expect(getPublicSigaaCurriculum(course.id, "692006")).rejects.toThrow("timeout");
  await expect(getPublicSigaaCurriculum(course.id, "692006")).resolves.toBe(grade);
});
it("does not fetch another curriculum when the exact code is absent", async () => {
  jest.mocked(findPublicCurriculumId).mockReturnValue(null);
  await expect(getPublicSigaaCurriculum(course.id, "692006")).resolves.toBeNull();
  expect(fetchPage).toHaveBeenCalledTimes(1);
  expect(parsePublicCurriculum).not.toHaveBeenCalled();
});
it("bounds simultaneous distinct lookups and does not run a fifth query", async () => {
  // Resolve all shared course-list waiters together after testing the admission limit.
  const waiters: ((value: (typeof course)[]) => void)[] = [];
  jest.mocked(getPublicSigaaCourses).mockImplementation(
    () =>
      new Promise(resolve => {
        waiters.push(resolve);
      })
  );
  const requests = ["1", "2", "3", "4"].map(code => getPublicSigaaCurriculum(course.id, code));
  expect(() => getPublicSigaaCurriculum(course.id, "5")).toThrow("SIGAA_CURRICULUM_BUSY");
  waiters.forEach(resolve => resolve([]));
  await Promise.all(requests);
});
