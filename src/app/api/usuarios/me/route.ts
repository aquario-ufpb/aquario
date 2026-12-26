import { NextResponse, after } from "next/server";
import { getContainer } from "@/lib/server/container";
import { withAuth } from "@/lib/server/services/auth/middleware";
import { ApiError, fromZodError, handleError } from "@/lib/server/errors";
import { updateOwnProfileSchema } from "@/lib/server/api-schemas/usuarios";
import { recordAuditLog } from "@/lib/server/services/audit-log";
import { formatUserResponse } from "@/lib/server/utils/format-user-response";
import { createLogger } from "@/lib/server/utils/logger";

export const dynamic = "force-dynamic";

const log = createLogger("usuarios/me");

/**
 * PATCH /api/usuarios/me — o próprio usuário corrige o nome ou troca de curso (o centro vem do
 * curso). O slug não muda, para não quebrar links do perfil.
 */
export async function PATCH(request: Request) {
  try {
    return await withAuth(request, async (req, usuario) => {
      let body: unknown;
      try {
        body = await req.json();
      } catch {
        return ApiError.badRequest("Corpo da requisição inválido");
      }
      const parsed = updateOwnProfileSchema.safeParse(body);
      if (!parsed.success) {
        return fromZodError(parsed.error);
      }

      const { usuariosRepository } = getContainer();
      try {
        const resultado = await usuariosRepository.updateOwnProfile(usuario.id, parsed.data);
        if (resultado === "user_not_found") {
          return ApiError.userNotFound();
        }
        if (resultado === "curso_not_found") {
          return ApiError.notFound("Curso");
        }
        if (resultado === "sigaa_connected") {
          return ApiError.conflict(
            "Seu curso vem do SIGAA conectado. Para trocar, sincronize o SIGAA no site ou desconecte-o antes."
          );
        }

        // Antes de reler o perfil, com o curso lido na transação: não perde nem atribui errado a troca.
        if (resultado.cursoAnteriorId) {
          await recordAuditLog(req, usuario, {
            action: "usuario.self_course_changed",
            resourceType: "usuario",
            resourceId: usuario.id,
            metadata: {
              previousCursoId: resultado.cursoAnteriorId,
              newCursoId: parsed.data.cursoId,
            },
          });
        }

        const atualizado = await usuariosRepository.findById(usuario.id);
        if (!atualizado) {
          return ApiError.userNotFound();
        }
        return NextResponse.json(formatUserResponse(atualizado));
      } catch (error) {
        // Não repassa a mensagem do banco ao cliente.
        log.error("Falha ao atualizar perfil", { usuarioId: usuario.id, error: String(error) });
        return ApiError.internal("Não foi possível salvar o perfil. Tente novamente.");
      }
    });
  } catch (error) {
    return handleError(error, "Erro ao atualizar perfil");
  }
}

/**
 * DELETE /api/usuarios/me — o próprio usuário exclui a conta (LGPD e política de exclusão de
 * conta da Google Play). Irreversível; ver `excluirConta` no repositório para o que é apagado.
 */
export async function DELETE(request: Request) {
  try {
    return await withAuth(request, async (req, usuario) => {
      // Sem isso a plataforma pode ficar sem administrador; outro admin remove a conta.
      if (usuario.papelPlataforma === "MASTER_ADMIN") {
        return ApiError.forbidden(
          "Administradores da plataforma não podem excluir a própria conta. Peça a outro administrador."
        );
      }

      const { usuariosRepository, blobStorage } = getContainer();
      let imagensOrfas: string[];
      try {
        ({ imagensOrfas } = await usuariosRepository.excluirConta(usuario.id));
      } catch (error) {
        // Transação: nada foi apagado. Não repassa a mensagem do banco ao cliente.
        log.error("Falha ao excluir conta", { usuarioId: usuario.id, error: String(error) });
        return ApiError.internal("Não foi possível excluir a conta. Tente novamente.");
      }

      // Só depois de excluir: sem autor (a conta já não existe) e sem dados pessoais.
      await recordAuditLog(req, null, {
        action: "usuario.self_deleted",
        resourceType: "usuario",
        resourceId: usuario.id,
      });

      // Limpeza das imagens depois da resposta; falha só vaza um arquivo.
      if (imagensOrfas.length) {
        after(async () => {
          const resultados = await Promise.allSettled(
            imagensOrfas.map(url => blobStorage.delete(url))
          );
          const falhas = resultados.filter(
            r => r.status === "rejected" || r.value === false
          ).length;
          if (falhas) {
            log.error("Falha ao apagar imagens da conta excluída", { falhas });
          }
        });
      }

      return NextResponse.json(
        { message: "Conta excluída com sucesso." },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    });
  } catch (error) {
    return handleError(error, "Erro ao excluir conta");
  }
}
