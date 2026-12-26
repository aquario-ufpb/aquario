import { prisma } from "@/lib/server/db/prisma";
import { PrismaUsuariosRepository } from "../prisma-usuarios-repository";

const tx = {
  $queryRaw: jest.fn(),
  usuario: { update: jest.fn() },
  curso: { findUnique: jest.fn() },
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
});

describe("updateOwnProfile", () => {
  it("troca o curso e leva o centro junto", async () => {
    await expect(repository.updateOwnProfile("u1", { cursoId: "novo" })).resolves.toBe("updated");

    expect(tx.usuario.update).toHaveBeenCalledWith({
      where: { id: "u1" },
      data: { cursoId: "novo", centroId: "centro-novo" },
    });
  });

  it("com o mesmo curso, altera só o nome", async () => {
    await expect(
      repository.updateOwnProfile("u1", { nome: "Ana", cursoId: "antigo" })
    ).resolves.toBe("updated");
    expect(tx.usuario.update).toHaveBeenCalledWith({ where: { id: "u1" }, data: { nome: "Ana" } });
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
