import { NextResponse } from "next/server";
import { publicCourseIdSchema } from "@/lib/shared/planner/types";
import { getPublicSigaaCurricula } from "@/lib/server/services/planner/sigaa-curriculum";
import { offeringRequestPolicy } from "@/lib/server/services/planner/offering-request-policy";

export const maxDuration = 30;
export async function GET(request: Request) {
  const course = publicCourseIdSchema.safeParse(new URL(request.url).searchParams.get("curso"));
  if (!course.success) {
    return NextResponse.json({ message: "Curso SIGAA inválido." }, { status: 400 });
  }
  const policy = await offeringRequestPolicy(request);
  if (policy.response) {
    return policy.response;
  }
  try {
    const data = await getPublicSigaaCurricula(course.data);
    if (!data) {
      return NextResponse.json({ message: "Curso não encontrado no SIGAA." }, { status: 404 });
    }
    return NextResponse.json(data);
  } catch (error) {
    if (error instanceof Error && error.message === "SIGAA_CURRICULUM_BUSY") {
      return NextResponse.json(
        { message: "A consulta de currículos está ocupada. Tente novamente em instantes." },
        { status: 429, headers: { "Retry-After": "15" } }
      );
    }
    return NextResponse.json(
      { message: "Não foi possível consultar os currículos no SIGAA. Tente novamente." },
      { status: 502 }
    );
  }
}
