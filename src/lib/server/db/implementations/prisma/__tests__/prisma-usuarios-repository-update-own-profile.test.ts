import { prisma } from "@/lib/server/db/prisma";
import { PrismaUsuariosRepository } from "../prisma-usuarios-repository";

const tx = {
  $queryRaw: jest.fn(),
  usuario: { update: jest.fn() },
  curso: { findUnique: jest.fn() },
  sigaaConnection: { findUnique: jest.fn() },
};
jest.mock("@/lib/server/db/prisma", () => ({
  prisma: { $transaction: jest.fn() },
}));

const repository = new PrismaUsuariosRepository();

beforeEach(() => {
  jest.resetAllMocks();
  jest
    .mocked(prisma.$transaction)
    .mockImplementation(((fn: (client: typeof tx) => unknown) => fn(tx)) as never);
  tx.$queryRaw.mockResolvedValue([{ cursoId: "antigo" }]);
  tx.curso.findUnique.mockResolvedValue({ id: "novo", centroId: "centro-novo" });
  tx.sigaaConnection.findUnique.mockResolvedValue(null);
});

describe("updateOwnProfile", () => {
  it("troca o curso e leva o centro junto", async () => {
    await expect(repository.updateOwnProfile("u1", { cursoId: "novo" })).resolves.toEqual({
      cursoAnteriorId: "antigo",
    });

    expect(tx.usuario.update).toHaveBeenCalledWith({
      where: { id: "u1" },
      data: { cursoId: "novo", centroId: "centro-novo" },
    });
  });

  it("recusa a troca com o SIGAA conectado, sem alterar nada", async () => {
    tx.sigaaConnection.findUnique.mockResolvedValue({ status: "CONNECTED" });

    await expect(repository.updateOwnProfile("u1", { nome: "Ana", cursoId: "novo" })).resolves.toBe(
      "sigaa_connected"
    );
    expect(tx.usuario.update).not.toHaveBeenCalled();
  });

  it("com o SIGAA conectado, ainda corrige o nome se o curso é o mesmo", async () => {
    tx.sigaaConnection.findUnique.mockResolvedValue({ status: "CONNECTED" });

    await expect(
      repository.updateOwnProfile("u1", { nome: "Ana", cursoId: "antigo" })
    ).resolves.toEqual({ cursoAnteriorId: null });
    expect(tx.usuario.update).toHaveBeenCalledWith({ where: { id: "u1" }, data: { nome: "Ana" } });
  });

  it("permite a troca depois de desconectar o SIGAA", async () => {
    tx.sigaaConnection.findUnique.mockResolvedValue({ status: "DISCONNECTED" });

    await expect(repository.updateOwnProfile("u1", { cursoId: "novo" })).resolves.toEqual({
      cursoAnteriorId: "antigo",
    });
  });

  it("não altera nada se o curso ou a conta não existem", async () => {
    tx.curso.findUnique.mockResolvedValue(null);
    await expect(repository.updateOwnProfile("u1", { cursoId: "novo" })).resolves.toBe(
      "curso_not_found"
    );
    tx.$queryRaw.mockResolvedValue([]);
    await expect(repository.updateOwnProfile("u1", { nome: "Ana" })).resolves.toBe(
      "user_not_found"
    );
    expect(tx.usuario.update).not.toHaveBeenCalled();
  });
});
