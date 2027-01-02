/** @jest-environment node */
import { QueryClient } from "@tanstack/react-query";
import { gradeOptions, publicGradeOptions } from "../queries";
import { apiClient } from "@/lib/client/api/api-client";
import type { GradeCurricularResponse } from "@/lib/shared/types/curriculo.types";
jest.mock("@/lib/client/api/api-client", () => ({ apiClient: jest.fn() }));
const remote: GradeCurricularResponse = {
  curriculoId: "sigaa:2537201",
  curriculoCodigo: "692006",
  cursoId: "local",
  publicCourseId: "1626786",
  cursoNome: "CC Rio Tinto",
  source: "SIGAA",
  disciplinas: [],
};
const response = (data: GradeCurricularResponse) =>
  new Response(JSON.stringify(data), { status: 200 });
const lookup = { codigo: "692006", sigaaCourseId: "1626786" };
let client: QueryClient;
beforeEach(() => {
  jest.clearAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(() => {
  client.clear();
});
it("shares an exact curriculum between grades and planner and seeds the public view without another GET", async () => {
  jest.mocked(apiClient).mockImplementation(() => Promise.resolve(response(remote)));
  await client.fetchQuery(gradeOptions("local", lookup, client));
  await client.fetchQuery(gradeOptions("local", { ...lookup, codigo: "692006 - 2012.1" }, client));
  const publicGrade = await client.fetchQuery(publicGradeOptions("1626786", "692006"));
  expect(publicGrade).toMatchObject({ curriculoCodigo: "692006", cursoId: "1626786" });
  expect(apiClient).toHaveBeenCalledTimes(1);
});
it("does not replace the local catalog with a less complete public structure", async () => {
  client.setQueryData(publicGradeOptions("1626786", "692006").queryKey, {
    ...remote,
    cursoId: "1626786",
  });
  const local = {
    ...remote,
    source: undefined,
    publicCourseId: undefined,
    curriculoId: "local-curriculum",
    cursoNome: "Local with equivalences",
  };
  jest.mocked(apiClient).mockImplementation(() => Promise.resolve(response(local)));
  expect(await client.fetchQuery(gradeOptions("local", lookup, client))).toMatchObject({
    curriculoId: "local-curriculum",
  });
  expect(apiClient).toHaveBeenCalledTimes(1);
  expect(client.getQueryData(publicGradeOptions("1626786", "692006").queryKey)).toMatchObject({
    curriculoId: "sigaa:2537201",
  });
});
it("shares concurrent local curriculum requests", async () => {
  let finish!: (response: Response) => void;
  jest.mocked(apiClient).mockImplementation(
    () =>
      new Promise(resolve => {
        finish = resolve;
      })
  );
  const requests = Array.from({ length: 100 }, () =>
    client.fetchQuery(gradeOptions("local", lookup, client))
  );
  expect(apiClient).toHaveBeenCalledTimes(1);
  finish(response(remote));
  await expect(Promise.all(requests)).resolves.toHaveLength(100);
});
it("cancels the client request when the curriculum selection is abandoned", async () => {
  let observedSignal: AbortSignal | null | undefined;
  let started!: () => void;
  const began = new Promise<void>(resolve => {
    started = resolve;
  });
  jest.mocked(apiClient).mockImplementation(
    (_path, options) =>
      new Promise((_resolve, reject) => {
        observedSignal = options?.signal;
        observedSignal?.addEventListener(
          "abort",
          () => reject(new DOMException("Cancelled", "AbortError")),
          { once: true }
        );
        started();
      })
  );
  const options = publicGradeOptions("1626786", "692006");
  const result = client.fetchQuery(options).catch(error => error);
  await began;
  await client.cancelQueries({ queryKey: options.queryKey });
  await result;
  expect(observedSignal?.aborted).toBe(true);
});
