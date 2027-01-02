/** @jest-environment node */
import { GET } from "../route";
import { getPublicSigaaCurricula } from "@/lib/server/services/planner/sigaa-curriculum";
import { offeringRequestPolicy } from "@/lib/server/services/planner/offering-request-policy";
import { NextResponse } from "next/server";
jest.mock("@/lib/server/services/planner/sigaa-curriculum", () => ({
  getPublicSigaaCurricula: jest.fn(),
}));
jest.mock("@/lib/server/services/planner/offering-request-policy", () => ({
  offeringRequestPolicy: jest.fn(),
}));
const request = (id = "1626786") =>
  new Request(`http://localhost/api/curriculos/publicos?curso=${id}`);
beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(offeringRequestPolicy).mockResolvedValue({ response: null, refresh: false });
});
it("lists every published curriculum without importing a local course", async () => {
  const data = {
    course: { id: "1626786", name: "CC", campus: "Rio Tinto", modality: "Presencial" },
    curricula: [
      { id: "2537201", code: "692006", year: 2012, label: "692006" },
      { id: "945", code: "0692006", year: 2006, label: "0692006" },
    ],
  };
  jest.mocked(getPublicSigaaCurricula).mockResolvedValue(data);
  expect(await (await GET(request())).json()).toEqual(data);
});
it("validates identifiers before querying SIGAA", async () => {
  expect((await GET(request("../etc"))).status).toBe(400);
  expect(getPublicSigaaCurricula).not.toHaveBeenCalled();
});
it("distinguishes unavailable courses from unavailable upstream", async () => {
  jest.mocked(getPublicSigaaCurricula).mockResolvedValueOnce(null);
  expect((await GET(request())).status).toBe(404);
  jest.mocked(getPublicSigaaCurricula).mockRejectedValueOnce(new Error("offline"));
  expect((await GET(request())).status).toBe(502);
});
it("honors the public request budget", async () => {
  const response = NextResponse.json({ message: "limit" }, { status: 429 });
  jest.mocked(offeringRequestPolicy).mockResolvedValue({ response, refresh: false });
  expect(await GET(request())).toBe(response);
  expect(getPublicSigaaCurricula).not.toHaveBeenCalled();
});
