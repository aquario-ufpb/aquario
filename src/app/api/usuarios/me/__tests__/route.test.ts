/** @jest-environment node */
import { DELETE, PATCH } from "../route";
import { getContainer } from "@/lib/server/container";
import { recordAuditLog } from "@/lib/server/services/audit-log";

const afterCallbacks: (() => Promise<unknown>)[] = [];
jest.mock("next/server", () => ({
  ...jest.requireActual("next/server"),
  after: (callback: () => Promise<unknown>) => afterCallbacks.push(callback),
}));
let usuarioAtual: { id: string; papelPlataforma: string; curso?: { id: string } };
jest.mock("@/lib/server/services/auth/middleware", () => ({
  withAuth: (req: Request, handler: (req: Request, user: unknown) => Promise<Response>) =>
    handler(req, usuarioAtual),
}));
jest.mock("@/lib/server/container", () => ({ getContainer: jest.fn() }));
jest.mock("@/lib/server/services/audit-log", () => ({ recordAuditLog: jest.fn() }));

const usuariosRepository = {
  excluirConta: jest.fn(),
  updateOwnProfile: jest.fn(),
  findById: jest.fn(),
};
const blobStorage = { delete: jest.fn() };
const excluir = () => DELETE(new Request("http://localhost/api/usuarios/me", { method: "DELETE" }));

beforeEach(() => {
  jest.clearAllMocks();
  afterCallbacks.length = 0;
  usuarioAtual = { id: "u1", papelPlataforma: "USER" };
  (getContainer as jest.Mock).mockReturnValue({ usuariosRepository, blobStorage });
  usuariosRepository.excluirConta.mockResolvedValue({ imagensOrfas: [] });
  blobStorage.delete.mockResolvedValue(true);
});

describe("DELETE /api/usuarios/me", () => {
  it("exclui a própria conta, registra no audit log depois e responde sem cache", async () => {
    const response = await excluir();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ message: "Conta excluída com sucesso." });
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(usuariosRepository.excluirConta).toHaveBeenCalledWith("u1");
    expect(recordAuditLog).toHaveBeenCalledWith(expect.any(Request), null, {
      action: "usuario.self_deleted",
      resourceType: "usuario",
      resourceId: "u1",
    });
    const ordemLog = (recordAuditLog as jest.Mock).mock.invocationCallOrder[0] ?? 0;
    const ordemExclusao = usuariosRepository.excluirConta.mock.invocationCallOrder[0] ?? 0;
    expect(ordemExclusao).toBeLessThan(ordemLog);
    expect(afterCallbacks).toHaveLength(0);
  });

  it("apaga as imagens órfãs depois da resposta, sem falhar se uma der erro", async () => {
    usuariosRepository.excluirConta.mockResolvedValue({
      imagensOrfas: ["https://blob/foto.png", "https://blob/capa.png"],
    });
    blobStorage.delete.mockRejectedValueOnce(new Error("blob fora")).mockResolvedValueOnce(true);

    expect((await excluir()).status).toBe(200);
    expect(blobStorage.delete).not.toHaveBeenCalled();

    await Promise.all(afterCallbacks.map(callback => callback()));
    expect(blobStorage.delete).toHaveBeenCalledWith("https://blob/foto.png");
    expect(blobStorage.delete).toHaveBeenCalledWith("https://blob/capa.png");
  });

  it("administrador da plataforma não exclui a própria conta", async () => {
    usuarioAtual = { id: "admin", papelPlataforma: "MASTER_ADMIN" };

    expect((await excluir()).status).toBe(403);
    expect(usuariosRepository.excluirConta).not.toHaveBeenCalled();
    expect(recordAuditLog).not.toHaveBeenCalled();
  });

  it("falha do banco vira 500 sem vazar a mensagem nem registrar exclusão", async () => {
    usuariosRepository.excluirConta.mockRejectedValue(new Error("Invalid `prisma` invocation"));

    const response = await excluir();

    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toContain("prisma");
    expect(recordAuditLog).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/usuarios/me", () => {
  const CURSO_NOVO = "550e8400-e29b-41d4-a716-446655440000";
  const perfil = (cursoId: string) => ({
    id: "u1",
    nome: "Ana Souza",
    senhaHash: "segredo",
    curso: { id: cursoId, nome: "Engenharia de Computação" },
    centro: { id: "ci", nome: "Centro de Informática", sigla: "CI" },
  });
  const editar = (body: unknown) =>
    PATCH(
      new Request("http://localhost/api/usuarios/me", {
        method: "PATCH",
        body: typeof body === "string" ? body : JSON.stringify(body),
      })
    );

  beforeEach(() => {
    usuarioAtual = { id: "u1", papelPlataforma: "USER", curso: { id: "curso-antigo" } };
    usuariosRepository.updateOwnProfile.mockResolvedValue({ cursoAnteriorId: "curso-antigo" });
    usuariosRepository.findById.mockResolvedValue(perfil(CURSO_NOVO));
  });

  it("troca o curso, registra no audit log e não expõe a senha", async () => {
    const response = await editar({ nome: "  Ana Souza ", cursoId: CURSO_NOVO });

    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.curso.id).toBe(CURSO_NOVO);
    expect(JSON.stringify(json)).not.toContain("segredo");
    expect(usuariosRepository.updateOwnProfile).toHaveBeenCalledWith("u1", {
      nome: "Ana Souza",
      cursoId: CURSO_NOVO,
    });
    expect(recordAuditLog).toHaveBeenCalledWith(expect.any(Request), usuarioAtual, {
      action: "usuario.self_course_changed",
      resourceType: "usuario",
      resourceId: "u1",
      metadata: { previousCursoId: "curso-antigo", newCursoId: CURSO_NOVO },
    });
  });

  it("mudar só o nome não registra troca de curso", async () => {
    usuariosRepository.updateOwnProfile.mockResolvedValue({ cursoAnteriorId: null });

    expect((await editar({ nome: "Ana Souza" })).status).toBe(200);
    expect(recordAuditLog).not.toHaveBeenCalled();
  });

  it("registra a troca mesmo se reler o perfil falhar", async () => {
    usuariosRepository.findById.mockRejectedValue(new Error("fora"));

    expect((await editar({ cursoId: CURSO_NOVO })).status).toBe(500);
    expect(recordAuditLog).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["corpo vazio", {}],
    ["nome curto", { nome: " a " }],
    ["curso inválido", { cursoId: "x" }],
    ["campo não permitido", { nome: "Ana", papelPlataforma: "MASTER_ADMIN" }],
    ["JSON inválido", "{"],
  ])("recusa %s", async (_caso, body) => {
    expect((await editar(body)).status).toBe(400);
    expect(usuariosRepository.updateOwnProfile).not.toHaveBeenCalled();
  });

  it.each([
    ["user_not_found", 404],
    ["curso_not_found", 404],
    ["sigaa_connected", 409],
  ])("%s vira %i", async (resultado, status) => {
    usuariosRepository.updateOwnProfile.mockResolvedValue(resultado);

    expect((await editar({ cursoId: CURSO_NOVO })).status).toBe(status);
    expect(recordAuditLog).not.toHaveBeenCalled();
  });

  it("falha do banco vira 500 sem vazar a mensagem", async () => {
    usuariosRepository.updateOwnProfile.mockRejectedValue(new Error("Invalid `prisma` invocation"));

    const response = await editar({ nome: "Ana Souza" });

    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toContain("prisma");
  });
});
