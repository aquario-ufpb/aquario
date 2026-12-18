import { z } from "zod";
import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";

import type { CommonSchemas } from "../common-schemas";

/**
 * Disciplina dentro da grade curricular (campos de resumo).
 */
const gradeDisciplinaSchema = z
  .object({
    id: z.string(),
    disciplinaId: z.string(),
    codigo: z.string().openapi({ example: "DCE1001" }),
    nome: z.string().openapi({ example: "Introdução à Computação" }),
    periodo: z.number().int(),
    cargaHorariaTotal: z.number().int().nullable(),
    cargaHorariaTeoria: z.number().int().nullable(),
    cargaHorariaPratica: z.number().int().nullable(),
    departamento: z.string().nullable(),
    modalidade: z.string().nullable(),
    ementa: z.string().nullable(),
    preRequisitos: z.array(z.string()),
    equivalencias: z.array(z.string()),
    natureza: z.enum(["OBRIGATORIA", "OPTATIVA", "COMPLEMENTAR_FLEXIVA"]).openapi({
      description: "Natureza da disciplina no currículo (obrigatória, optativa, etc).",
      example: "OBRIGATORIA",
    }),
  })
  .openapi("GradeDisciplina");

/**
 * Resposta completa da grade curricular ativa de um curso.
 */
const curriculoGradeResponseSchema = z
  .object({
    curriculoId: z.string(),
    curriculoCodigo: z.string(),
    cursoId: z.string().uuid(),
    cursoNome: z.string(),
    disciplinas: z.array(gradeDisciplinaSchema),
    source: z.literal("SIGAA").optional(),
    sourceUrl: z.string().url().optional(),
  })
  .openapi("CurriculoGradeResponse");

/** Registra os paths de currículos no registry OpenAPI. */
export function registerCurriculosPaths(registry: OpenAPIRegistry, schemas: CommonSchemas): void {
  const { errorResponses } = schemas;
  const curriculumCode = z.string().max(64).optional();
  const publicCourseId = z.string().regex(/^\d+$/).optional();
  registry.registerPath({
    method: "get",
    path: "/curriculos/grade",
    tags: ["Currículos"],
    summary: "Obter a grade curricular ativa de um curso",
    description:
      "Retorna a grade ativa ou o código exato solicitado. Se o catálogo local não tiver esse código e sigaaCourseId for informado, busca automaticamente a estrutura pública no SIGAA, com cache de 24 horas. A estrutura pública inclui optativas, mas não informa requisitos/equivalências. IDs externos têm prefixo sigaa: e não correspondem a registros locais de disciplina.",
    request: {
      query: z.object({
        cursoId: z.string().min(1).openapi({
          description: "ID do curso.",
          example: "550e8400-e29b-41d4-a716-446655440000",
        }),
        codigo: curriculumCode.openapi({
          description: "Código exato do currículo importado do SIGAA.",
          example: "692006",
        }),
        sigaaCourseId: publicCourseId.openapi({
          description:
            "ID público do curso/campus para consultar currículos ausentes no catálogo local. Exige codigo.",
          example: "1626786",
        }),
      }),
    },
    responses: {
      200: {
        description: "Grade curricular ativa organizada por período.",
        content: { "application/json": { schema: curriculoGradeResponseSchema } },
      },
      ...errorResponses([400, 404, 429, 502], {
        404: { message: "Currículo ativo não encontrado", code: "NOT_FOUND" },
      }),
    },
  });
}
