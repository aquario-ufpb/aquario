import {
  normalizeCurriculumCode,
  isPublicCurriculumCode,
} from "@/lib/shared/sigaa/curriculum-code";
import { NextResponse } from "next/server";
import { getContainer } from "@/lib/server/container";
import { ApiError } from "@/lib/server/errors";
import {
  getPublicSigaaCurriculum,
  resolvePublicSigaaCurriculum,
} from "@/lib/server/services/planner/sigaa-curriculum";
import { publicCourseIdSchema } from "@/lib/shared/planner/types";
import { offeringRequestPolicy } from "@/lib/server/services/planner/offering-request-policy";

export const maxDuration = 60;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const cursoId = searchParams.get("cursoId");
  const codigo = searchParams.get("codigo");
  const sigaaCourseId = searchParams.get("sigaaCourseId");
  const sigaaCourseName = searchParams.get("sigaaCourseName");

  if (!cursoId && !sigaaCourseId) {
    return ApiError.badRequest("cursoId é obrigatório");
  }

  const { curriculosRepository } = getContainer();
  if ((codigo && codigo.length > 64) || (sigaaCourseName && sigaaCourseName.length > 256)) {
    return ApiError.badRequest("Código de currículo inválido");
  }
  if (
    (sigaaCourseId || sigaaCourseName) &&
    ((sigaaCourseId && !publicCourseIdSchema.safeParse(sigaaCourseId).success) ||
      !codigo ||
      !isPublicCurriculumCode(codigo))
  ) {
    return ApiError.badRequest("Curso SIGAA ou código de currículo inválido");
  }
  const grade = !cursoId
    ? null
    : codigo
      ? await curriculosRepository.findActiveGradeByCursoId(
          cursoId,
          normalizeCurriculumCode(codigo)
        )
      : await curriculosRepository.findActiveGradeByCursoId(cursoId);

  if (!grade) {
    if ((sigaaCourseId || sigaaCourseName) && codigo) {
      const policy = await offeringRequestPolicy(request);
      if (policy.response) {
        return policy.response;
      }
      try {
        const imported = sigaaCourseId
          ? await getPublicSigaaCurriculum(sigaaCourseId, codigo)
          : await resolvePublicSigaaCurriculum(codigo, sigaaCourseName ?? "");
        if (imported) {
          return NextResponse.json({ ...imported, cursoId: cursoId ?? imported.cursoId });
        }
      } catch (error) {
        if (error instanceof Error && error.message === "SIGAA_CURRICULUM_BUSY") {
          return NextResponse.json(
            { message: "A consulta de currículos está ocupada. Tente novamente em instantes." },
            { status: 429, headers: { "Retry-After": "15" } }
          );
        }
        return NextResponse.json(
          { message: "Não foi possível carregar o currículo público do SIGAA. Tente novamente." },
          { status: 502 }
        );
      }
    }
    return ApiError.notFound("Currículo ativo");
  }

  return NextResponse.json(grade);
}
