/** @jest-environment node */
import { GET } from "../route";
import { getContainer } from "@/lib/server/container";
import { getPublicSigaaCurriculum } from "@/lib/server/services/planner/sigaa-curriculum";
import { offeringRequestPolicy } from "@/lib/server/services/planner/offering-request-policy";
import { NextResponse } from "next/server";

jest.mock("@/lib/server/container", () => ({ getContainer: jest.fn() }));
jest.mock("@/lib/server/services/planner/sigaa-curriculum", () => ({
  getPublicSigaaCurriculum: jest.fn(),
}));
jest.mock("@/lib/server/services/planner/offering-request-policy", () => ({
  offeringRequestPolicy: jest.fn(),
}));
const local = jest.fn();
const request = (query = "cursoId=local&codigo=692006&sigaaCourseId=1626786") =>
  new Request(`http://localhost/api/curriculos/grade?${query}`);
const grade = {
  curriculoId: "sigaa:2537201",
  curriculoCodigo: "692006",
  cursoId: "1626786",
  cursoNome: "Ciência da Computação · Rio Tinto",
  disciplinas: [],
  source: "SIGAA" as const,
};
beforeEach(() => {
  jest.resetAllMocks();
  const container = {
    curriculosRepository: { findActiveGradeByCursoId: local },
  } as unknown as ReturnType<typeof getContainer>;
  jest.mocked(getContainer).mockReturnValue(container);
  local.mockResolvedValue(null);
  jest.mocked(offeringRequestPolicy).mockResolvedValue({ response: null, refresh: false });
  jest.mocked(getPublicSigaaCurriculum).mockResolvedValue(grade);
});
it("keeps the local catalog without upstream work when the exact curriculum exists", async () => {
  local.mockResolvedValue(grade);
  expect((await GET(request())).status).toBe(200);
  expect(getPublicSigaaCurriculum).not.toHaveBeenCalled();
  expect(offeringRequestPolicy).not.toHaveBeenCalled();
});
it("automatically fetches a missing exact curriculum and preserves the local profile id", async () => {
  const response = await GET(request());
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ ...grade, cursoId: "local" });
  expect(getPublicSigaaCurriculum).toHaveBeenCalledWith("1626786", "692006");
});
it("does not guess another curriculum without a public course and exact code", async () => {
  expect((await GET(request("cursoId=local&codigo=692006"))).status).toBe(404);
  expect((await GET(request("cursoId=local&sigaaCourseId=1626786"))).status).toBe(400);
  expect(getPublicSigaaCurriculum).not.toHaveBeenCalled();
});
it.each([
  "cursoId=local&codigo=692006&sigaaCourseId=https://example.com",
  "cursoId=local&codigo=../secret&sigaaCourseId=1626786",
])("rejects invalid public identifiers", async query => {
  expect((await GET(request(query))).status).toBe(400);
  expect(getPublicSigaaCurriculum).not.toHaveBeenCalled();
});
it("distinguishes upstream failure from a confirmed missing curriculum", async () => {
  jest.mocked(getPublicSigaaCurriculum).mockResolvedValueOnce(null);
  expect((await GET(request())).status).toBe(404);
  jest.mocked(getPublicSigaaCurriculum).mockRejectedValueOnce(new Error("timeout"));
  expect((await GET(request())).status).toBe(502);
});
it("enforces the public request budget before falling back to SIGAA", async () => {
  const response = NextResponse.json({ message: "limit" }, { status: 429 });
  jest.mocked(offeringRequestPolicy).mockResolvedValue({ response, refresh: false });
  expect(await GET(request())).toBe(response);
  expect(getPublicSigaaCurriculum).not.toHaveBeenCalled();
});
