import type { GradeCurricularResponse, GradeDisciplinaNode } from "../types/curriculo.types";
import type { SigaaAcademicSnapshotPayload } from "../types/sigaa-academic";
import { normalizeCurriculumCode } from "./curriculum-code";
import { normalizeCode, parseRequirement } from "../planner/requirements";
import type { Requirement } from "../planner/types";

function codes(requirement: Requirement | null): string[] {
  if (!requirement || requirement.kind === "unknown") {
    return [];
  }
  if (requirement.kind === "code") {
    return [requirement.code];
  }
  return [...new Set(requirement.items.flatMap(codes))];
}
export function disciplineRequirement(discipline: GradeDisciplinaNode): Requirement | null {
  if (discipline.preRequisitoExpressao?.trim()) {
    return parseRequirement(discipline.preRequisitoExpressao);
  }
  if (discipline.requisitosConhecidos === false) {
    return { kind: "unknown", raw: "Requisitos não informados" };
  }
  return discipline.preRequisitos.length
    ? {
        kind: "all",
        items: discipline.preRequisitos.map(code => ({ kind: "code", code: normalizeCode(code) })),
      }
    : null;
}

/** Private imported expressions decorate the view; they never enter the public catalog cache. */
export function applyAcademicCurriculum(
  grade: GradeCurricularResponse | undefined,
  snapshot: SigaaAcademicSnapshotPayload | null | undefined
) {
  if (
    !grade ||
    !snapshot ||
    normalizeCurriculumCode(grade.curriculoCodigo) !==
      normalizeCurriculumCode(snapshot.curriculum.code)
  ) {
    return grade;
  }
  const components = new Map(
    snapshot.curriculum.components.map(component => [normalizeCode(component.code), component])
  );
  return {
    ...grade,
    disciplinas: grade.disciplinas.map(discipline => {
      const component = components.get(normalizeCode(discipline.codigo));
      if (!component) {
        return discipline;
      }
      if (!component.prerequisite?.trim()) {
        return { ...discipline, coRequisitoExpressao: component.corequisite };
      }
      const expression = parseRequirement(component.prerequisite);
      return {
        ...discipline,
        preRequisitos: codes(expression),
        preRequisitoExpressao: component.prerequisite,
        coRequisitoExpressao: component.corequisite,
        requisitosConhecidos: expression?.kind !== "unknown",
      };
    }),
  };
}
