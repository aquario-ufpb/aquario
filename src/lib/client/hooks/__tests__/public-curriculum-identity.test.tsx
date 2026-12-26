import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { usePublicCurricula, usePublicCurriculumIdentity } from "../use-public-curricula";
import { publicCurriculaOptions } from "@/lib/client/grades-curriculares/queries";
import { apiClient } from "@/lib/client/api/api-client";
import type { PublicCourse } from "@/lib/shared/planner/types";
import type { ReactNode } from "react";
jest.mock("@/lib/client/api/api-client", () => ({ apiClient: jest.fn() }));
const candidates: PublicCourse[] = [
  { id: "1626669", name: "CIÊNCIA DA COMPUTAÇÃO", campus: "João Pessoa", modality: "Presencial" },
  { id: "1626786", name: "CIÊNCIA DA COMPUTAÇÃO", campus: "Rio Tinto", modality: "Presencial" },
];
let client: QueryClient;
function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
beforeEach(() => {
  jest.clearAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(() => {
  client.clear();
});
function respond(sharedCode = false) {
  jest.mocked(apiClient).mockImplementation(path => {
    const course = path.includes("1626669") ? candidates[0] : candidates[1];
    return Promise.resolve({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          course,
          curricula: [
            {
              id: course.id,
              code: sharedCode || course.id === "1626669" ? "001.112023" : "692006",
              year: 2023,
              label: "Currículo",
            },
          ],
        }),
    } as Response);
  });
}
it("coalesces the selected course's index with the campus identity check and reuses both on return", async () => {
  respond();
  const { result, rerender } = renderHook(
    ({ selected }) => ({
      index: usePublicCurricula(selected),
      identity: usePublicCurriculumIdentity(candidates, "001.112023"),
    }),
    { initialProps: { selected: "1626669" }, wrapper }
  );
  await waitFor(() => expect(result.current.identity.course?.id).toBe("1626669"));
  expect(apiClient).toHaveBeenCalledTimes(2);
  rerender({ selected: "1626786" });
  await waitFor(() => expect(result.current.index.data?.course.id).toBe("1626786"));
  expect(apiClient).toHaveBeenCalledTimes(2);
});
it("never chooses a campus if both publish the same code", async () => {
  respond(true);
  const { result } = renderHook(() => usePublicCurriculumIdentity(candidates, "001.112023"), {
    wrapper,
  });
  await waitFor(() => expect(result.current.isPending).toBe(false));
  expect(result.current.course).toBeNull();
});
it("keeps a proven identity when a background refresh fails with usable index data", async () => {
  respond();
  const { result } = renderHook(() => usePublicCurriculumIdentity(candidates, "001.112023"), {
    wrapper,
  });
  await waitFor(() => expect(result.current.course?.id).toBe("1626669"));
  jest.mocked(apiClient).mockRejectedValue(new Error("offline"));
  await act(async () => {
    await client.refetchQueries({ queryKey: publicCurriculaOptions("1626669").queryKey });
  });
  expect(result.current.course?.id).toBe("1626669");
  expect(result.current.isError).toBe(false);
});
