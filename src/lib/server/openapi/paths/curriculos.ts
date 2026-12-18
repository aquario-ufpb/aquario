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
    preRequisitoExpressao: z.string().nullable().optional(),
    coRequisitoExpressao: z.string().nullable().optional(),
    requisitosConhecidos: z.boolean().optional(),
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
    cursoId: z.string(),
    publicCourseId: z.string().optional(),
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
  const publicCourseName = z.string().max(256).optional();
  const publicCourseId = z.string().regex(/^\d+$/).optional();
  registry.registerPath({
    method: "get",
    path: "/curriculos/grade",
    tags: ["Currículos"],
    summary: "Obter a grade curricular ativa de um curso",
    description:
      "Retorna a grade ativa local ou um currículo público exato. Se o catálogo local não tiver o código, sigaaCourseId identifica o curso público; alternativamente sigaaCourseName permite identificar curso/campus pelo código exato, sem escolher entre resultados ambíguos. Para consulta pública direta, informe sigaaCourseId e codigo sem cursoId. Cache de 24 horas; inclui optativas sem presumir requisitos/equivalências. IDs externos têm prefixo sigaa: e não correspondem a registros locais de disciplina.",
    request: {
      query: z.object({
        cursoId: z.string().min(1).optional().openapi({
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
        sigaaCourseName: publicCourseName.openapi({
          description:
            "Nome do curso importado; o currículo exato pode distinguir campi homônimos.",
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
  registry.registerPath({
    method: "get",
    path: "/curriculos/publicos",
    tags: ["Currículos"],
    summary: "Listar currículos públicos de um curso/campus SIGAA",
    description:
      "Consulta sob demanda, com cache de 24 horas. Retorna todas as estruturas publicadas, inclusive históricas, em ordem decrescente de criação. Não implica que a estrutura mais recente esteja ativa.",
    request: { query: z.object({ curso: z.string().regex(/^\d+$/) }) },
    responses: {
      200: {
        description: "Curso e estruturas publicadas.",
        content: {
          "application/json": {
            schema: z.object({
              course: z.object({
                id: z.string(),
                name: z.string(),
                campus: z.string(),
                modality: z.string(),
              }),
              curricula: z.array(
                z.object({
                  id: z.string(),
                  code: z.string(),
                  year: z.number().int().nullable(),
                  label: z.string(),
                })
              ),
            }),
          },
        },
      },
      ...errorResponses([400, 404, 429, 502]),
    },
  });
}
