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
const snapshot = (code = "692006", prerequisite = "B2 OU C3"): SigaaAcademicSnapshotPayload => ({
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
        corequisite: "D4",
      },
    ],
  },
  grades: [],
  classes: [],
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
