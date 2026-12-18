import { normalizeCurriculumCode } from "@/lib/shared/sigaa/curriculum-code";
import { NextResponse } from "next/server";
import { getContainer } from "@/lib/server/container";
import { ApiError } from "@/lib/server/errors";
import { getPublicSigaaCurriculum } from "@/lib/server/services/planner/sigaa-curriculum";
import { publicCourseIdSchema } from "@/lib/shared/planner/types";
import { offeringRequestPolicy } from "@/lib/server/services/planner/offering-request-policy";

export const maxDuration = 60;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const cursoId = searchParams.get("cursoId");
  const codigo = searchParams.get("codigo");
  const sigaaCourseId = searchParams.get("sigaaCourseId");

  if (!cursoId) {
    return ApiError.badRequest("cursoId é obrigatório");
  }

  const { curriculosRepository } = getContainer();
  if (codigo && codigo.length > 64) {
    return ApiError.badRequest("Código de currículo inválido");
  }
  if (
    sigaaCourseId &&
    (!publicCourseIdSchema.safeParse(sigaaCourseId).success ||
      !codigo ||
      !/^[A-Z0-9.-]{1,64}$/.test(normalizeCurriculumCode(codigo)))
  ) {
    return ApiError.badRequest("Curso SIGAA ou código de currículo inválido");
  }
  const grade = codigo
    ? await curriculosRepository.findActiveGradeByCursoId(cursoId, normalizeCurriculumCode(codigo))
    : await curriculosRepository.findActiveGradeByCursoId(cursoId);

  if (!grade) {
    if (sigaaCourseId && codigo) {
      const policy = await offeringRequestPolicy(request);
      if (policy.response) {
        return policy.response;
      }
      try {
        const imported = await getPublicSigaaCurriculum(sigaaCourseId, codigo);
        if (imported) {
          return NextResponse.json({ ...imported, cursoId });
        }
      } catch {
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
