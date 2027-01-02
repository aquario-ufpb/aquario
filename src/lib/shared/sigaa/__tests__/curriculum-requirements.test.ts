import { applyAcademicCurriculum, disciplineRequirement } from "../curriculum-requirements";
import { checkRequirement } from "../../planner/requirements";
import type { GradeCurricularResponse } from "../../types/curriculo.types";
import type { SigaaAcademicSnapshotPayload } from "../../types/sigaa-academic";
const grade: GradeCurricularResponse = {
  curriculoId: "g",
  curriculoCodigo: "692006",
  cursoId: "c",
  cursoNome: "CC",
  source: "SIGAA",
  disciplinas: [
    {
      id: "d",
      disciplinaId: "d",
      codigo: "A1",
      nome: "A",
      periodo: 1,
      natureza: "OBRIGATORIA",
      cargaHorariaTotal: 60,
      cargaHorariaTeoria: null,
      cargaHorariaPratica: null,
      departamento: null,
      modalidade: null,
      ementa: null,
      preRequisitos: [],
      equivalencias: [],
      requisitosConhecidos: false,
    },
  ],
};
const snapshot = (
  code = "692006",
  prerequisite: string | null = "B2 OU C3",
  corequisite: string | null = "D4"
): SigaaAcademicSnapshotPayload => ({
  identity: {
    matricula: "20260000001",
    sourceCourse: "Ciência da Computação",
    sourceSemester: "2026.2",
  },
  curriculum: {
    code,
    maximumCompletionTerm: null,
    semesterWorkload: { minimum: null, maximum: null },
    cra: { value: null, source: "unavailable" },
    progress: [],
    components: [
      {
        code: "A1",
        name: "A",
        integrationType: "DISCIPLINA",
        period: 1,
        workloadHours: 60,
        required: true,
        status: "pending",
        prerequisite,
        corequisite,
      },
    ],
  },
  grades: [],
  classes: [],
});
it.each([null, "", "   "])(
  "preserves co-requisites with absent prerequisite %p without inferring eligibility",
  prerequisite => {
    const merged = applyAcademicCurriculum(grade, snapshot("692006", prerequisite)) ?? grade;
    expect(merged.disciplinas[0].coRequisitoExpressao).toBe("D4");
    expect(merged.disciplinas[0].requisitosConhecidos).toBe(false);
    expect(checkRequirement(disciplineRequirement(merged.disciplinas[0]), new Set())).toBe(
      "unknown"
    );
    expect(grade.disciplinas[0].coRequisitoExpressao).toBeUndefined();
    expect(grade.disciplinas[0].preRequisitos).toEqual([]);
  }
);
it("retains unreadable co-requisites for verification without applying another curriculum", () => {
  const imported = snapshot("692006", null, "Autorização da coordenação");
  const merged = applyAcademicCurriculum(grade, imported) ?? grade;
  expect(merged.disciplinas[0].coRequisitoExpressao).toBe("Autorização da coordenação");
  expect(merged.disciplinas[0].requisitosConhecidos).toBe(false);
  expect(applyAcademicCurriculum(grade, snapshot("0692006", null, "D4"))).toBe(grade);
});
it("keeps alternatives in imported dependency graphs without converting OR to AND", () => {
  const merged = applyAcademicCurriculum(grade, snapshot()) ?? grade;
  expect(merged.disciplinas[0].preRequisitos).toEqual(["B2", "C3"]);
  expect(merged.disciplinas[0].coRequisitoExpressao).toBe("D4");
  expect(checkRequirement(disciplineRequirement(merged.disciplinas[0]), new Set(["B2"]))).toBe(
    "met"
  );
  expect(checkRequirement(disciplineRequirement(merged.disciplinas[0]), new Set())).toBe("unmet");
  expect(grade.disciplinas[0].preRequisitos).toEqual([]);
});
it("preserves mixed AND/OR prerequisite expressions alongside co-requisites", () => {
  const merged =
    applyAcademicCurriculum(grade, snapshot("692006", "B2 E (C3 OU D4)", "E5")) ?? grade;
  const requirement = disciplineRequirement(merged.disciplinas[0]);
  expect(merged.disciplinas[0].preRequisitos).toEqual(["B2", "C3", "D4"]);
  expect(merged.disciplinas[0].coRequisitoExpressao).toBe("E5");
  expect(checkRequirement(requirement, new Set(["C3"]))).toBe("unmet");
  expect(checkRequirement(requirement, new Set(["B2"]))).toBe("unmet");
  expect(checkRequirement(requirement, new Set(["B2", "D4"]))).toBe("met");
});
it("never overlays another curriculum or invents absent prerequisites", () => {
  expect(applyAcademicCurriculum(grade, snapshot("0692006"))).toBe(grade);
  expect(checkRequirement(disciplineRequirement(grade.disciplinas[0]), new Set())).toBe("unknown");
});
it("keeps unreadable institutional requirements unknown", () => {
  const merged =
    applyAcademicCurriculum(grade, snapshot("692006", "Autorização da coordenação")) ?? grade;
  expect(merged.disciplinas[0].preRequisitos).toEqual([]);
  expect(checkRequirement(disciplineRequirement(merged.disciplinas[0]), new Set(["B2"]))).toBe(
    "unknown"
  );
});
it("keeps catalog prerequisites when only a co-requisite was imported", () => {
  const catalog = {
    ...grade,
    disciplinas: [{ ...grade.disciplinas[0], preRequisitos: ["B2"], requisitosConhecidos: true }],
  };
  const merged = applyAcademicCurriculum(catalog, snapshot("692006", null)) ?? catalog;
  expect(merged.disciplinas[0].preRequisitos).toEqual(["B2"]);
  expect(merged.disciplinas[0].coRequisitoExpressao).toBe("D4");
});
