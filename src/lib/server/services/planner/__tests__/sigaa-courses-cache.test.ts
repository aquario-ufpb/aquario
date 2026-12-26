/** @jest-environment node */
import { getPublicSigaaCourses } from "../sigaa-offerings";
import { parsePublicCourses } from "../sigaa-offerings-parser";
jest.mock("next/cache", () =>
  jest.requireActual("./utils/public-cache").createPublicCacheHarness()
);
jest.mock("@/lib/server/container", () => ({ getContainer: jest.fn() }));
jest.mock("../sigaa-offerings-parser", () => ({ parsePublicCourses: jest.fn() }));
const cache = jest.requireMock("next/cache").__testCache as {
  clear: () => void;
  expire: () => void;
  flush: () => Promise<unknown>;
};
const courses = [{ id: "1", name: "Course", campus: "Campus", modality: "Presencial" }];
const fetchPage = jest.fn();
const originalFetch = global.fetch;
beforeEach(() => {
  jest.clearAllMocks();
  cache.clear();
  global.fetch = fetchPage;
  fetchPage.mockImplementation(() => Promise.resolve(new Response("courses")));
  jest.mocked(parsePublicCourses).mockReturnValue(courses);
});
afterAll(() => {
  global.fetch = originalFetch;
});
it("shares 200 cold readers and reuses fresh course catalog reads", async () => {
  await Promise.all(Array.from({ length: 200 }, () => getPublicSigaaCourses()));
  expect(fetchPage).toHaveBeenCalledTimes(1);
  for (let i = 0; i < 10; i++) {
    expect(await getPublicSigaaCourses()).toEqual(courses);
  }
  expect(fetchPage).toHaveBeenCalledTimes(1);
});
it("shares background refresh across distinct stale requests", async () => {
  await getPublicSigaaCourses();
  cache.expire();
  fetchPage.mockClear();
  let release: () => void = () => {
    throw Error("missing refresh");
  };
  fetchPage.mockImplementation(
    () =>
      new Promise<Response>(resolve => {
        release = () => resolve(new Response("updated courses"));
      })
  );
  for (let i = 0; i < 100; i++) {
    expect(await getPublicSigaaCourses()).toEqual(courses);
  }
  expect(fetchPage).toHaveBeenCalledTimes(1);
  release();
  await cache.flush();
});

it("retains stale catalog data after a refresh timeout and retries successfully later", async () => {
  await getPublicSigaaCourses();
  cache.expire();
  let rejectRefresh: (error: Error) => void = () => {
    throw new Error("missing refresh");
  };
  fetchPage.mockImplementationOnce(
    () =>
      new Promise<Response>((_resolve, reject) => {
        rejectRefresh = reject;
      })
  );
  expect(await getPublicSigaaCourses()).toEqual(courses);
  rejectRefresh(new Error("upstream timeout"));
  await cache.flush();

  let finishRetry: () => void = () => {
    throw new Error("missing retry");
  };
  const updated = [{ ...courses[0], name: "Updated course" }];
  jest.mocked(parsePublicCourses).mockReturnValue(updated);
  fetchPage.mockImplementationOnce(
    () =>
      new Promise<Response>(resolve => {
        finishRetry = () => resolve(new Response("updated courses"));
      })
  );
  // A failed background refresh neither removes stale data nor keeps a rejected singleflight.
  expect(await getPublicSigaaCourses()).toEqual(courses);
  expect(fetchPage).toHaveBeenCalledTimes(3);
  finishRetry();
  await cache.flush();
  expect(await getPublicSigaaCourses()).toEqual(updated);
  expect(fetchPage).toHaveBeenCalledTimes(3);
});
