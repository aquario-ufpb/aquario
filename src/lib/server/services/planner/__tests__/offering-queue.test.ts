/** @jest-environment node */
jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("../sigaa-offerings", () => ({
  getPublicSigaaOfferings: jest.fn(),
  getCachedPublicSigaaOfferings: jest.fn(() => Promise.resolve([])),
}));
import { getCachedPublicSigaaOfferings, getPublicSigaaOfferings } from "../sigaa-offerings";
import {
  getLimitedPublicSigaaOfferings,
  getOfferingBatch,
  MAX_OFFERING_QUEUE,
  OfferingQueueFullError,
} from "../offerings-batch";
import type { OfferingResponse } from "@/lib/shared/planner/types";

it("bounds queued work, shares queued requests, and recovers after overload without extra upstream calls", async () => {
  let release!: () => void;
  let active = 0;
  let maximum = 0;
  const gate = new Promise<void>(resolve => {
    release = resolve;
  });
  const mock = jest.mocked(getPublicSigaaOfferings).mockImplementation(async id => {
    active++;
    maximum = Math.max(maximum, active);
    await gate;
    active--;
    return {
      course: { id, name: id, campus: "Campus", modality: "Presencial" },
      observedAt: "2026-10-15T00:00:00Z",
      offers: [],
      warnings: [],
    } satisfies OfferingResponse;
  });
  const requests = Array.from({ length: MAX_OFFERING_QUEUE + 2 }, (_, i) =>
    getLimitedPublicSigaaOfferings(String(i + 1), "2026.2")
  );
  const shared = getLimitedPublicSigaaOfferings("3", "2026.2");
  try {
    expect(shared).toBe(requests[2]);
    await new Promise(resolve => setImmediate(resolve));
    expect(mock).toHaveBeenCalledTimes(2);
    await expect(getLimitedPublicSigaaOfferings("999", "2026.2")).rejects.toBeInstanceOf(
      OfferingQueueFullError
    );
    const batch = await getOfferingBatch({ semester: "2026.2", courseIds: ["998"], codes: ["A1"] });
    expect(batch).toEqual({ results: [], failedCourseIds: ["998"] });
    expect(mock).toHaveBeenCalledTimes(2);
  } finally {
    release();
    await Promise.all(requests);
  }
  expect(maximum).toBe(2);
  expect(mock).toHaveBeenCalledTimes(MAX_OFFERING_QUEUE + 2);
  await expect(getLimitedPublicSigaaOfferings("999", "2026.2")).resolves.toMatchObject({
    course: { id: "999" },
  });
  expect(mock).toHaveBeenCalledTimes(MAX_OFFERING_QUEUE + 3);
});

it("serves warm courses during portal saturation and shares a thousand simultaneous readers", async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => {
    release = resolve;
  });
  const response = (id: string): OfferingResponse => ({
    course: { id, name: id, campus: "Campus", modality: "Presencial" },
    observedAt: "2026-12-17T10:00:00Z",
    offers: [],
    warnings: [],
  });
  const load = jest.mocked(getPublicSigaaOfferings).mockImplementation(async id => {
    await gate;
    return response(id);
  });
  load.mockClear();
  const snapshot = jest
    .mocked(getCachedPublicSigaaOfferings)
    .mockImplementation((_semester, ids) =>
      Promise.resolve(ids[0].startsWith("9") ? [response(ids[0])] : [])
    );
  snapshot.mockClear();
  const cold = Array.from({ length: MAX_OFFERING_QUEUE + 2 }, (_, i) =>
    getLimitedPublicSigaaOfferings(String(i + 1), "2026.2")
  );
  try {
    await new Promise(resolve => setImmediate(resolve));
    expect(load).toHaveBeenCalledTimes(2);
    const shared = Array.from({ length: 1000 }, () =>
      getLimitedPublicSigaaOfferings("9000", "2026.2")
    );
    expect(shared.every(request => request === shared[0])).toBe(true);
    const warm = Array.from({ length: 100 }, (_, i) =>
      getLimitedPublicSigaaOfferings(String(9100 + i), "2026.2")
    );
    expect(await Promise.all(shared)).toHaveLength(1000);
    expect(await Promise.all(warm)).toHaveLength(100);
    expect(snapshot.mock.calls.filter(([, ids]) => ids[0] === "9000")).toHaveLength(1);
    expect(load).toHaveBeenCalledTimes(2);
  } finally {
    release();
    await Promise.all(cold);
    snapshot.mockImplementation(() => Promise.resolve([]));
  }
});
