/** @jest-environment node */
import { findPublicCurriculumId, parsePublicCurriculum } from "../sigaa-curriculum-parser";
import { buildAcademicContext } from "@/lib/shared/planner/academic-context";

const course = {
  id: "1626786",
  name: "CIÊNCIA DA COMPUTAÇÃO",
  campus: "Rio Tinto",
  modality: "Presencial",
};
const listing = `<table class="listagem"><tr><td>Detalhes da Estrutura Curricular 692006, Criado em 2012</td><td><a title="Relatório da Estrutura Curricular" onclick="jsfcljs(f,{'id':'2537201'},'')">Relatório</a></td></tr><tr><td>Detalhes da Estrutura Curricular 0692006, Criado em 2006</td><td><a title="Relatório da Estrutura Curricular" onclick="jsfcljs(f,{'id':'945'},'')">Relatório</a></td></tr></table>`;
const report = `<table><tr><th>Código:</th><td>692006</td></tr><tr><th>Matriz Curricular:</th><td>CIÊNCIA DA COMPUTAÇÃO - Rio Tinto - Presencial - MT - LICENCIATURA</td></tr></table><table><tr class="tituloRelatorio"><td>0º Período</td></tr><tr class="componentes"><td>8103229 - ESTRUTURA DE DADOS II - 60CH</td><td>Optativa</td></tr><tr class="tituloRelatorio"><td>1º Período</td></tr><tr class="componentes"><td>DCET00233 - MATEMÁTICA DISCRETA - 60CH</td><td>Obrigatória</td></tr><tr class="tituloRelatorio"><td>5º Período</td></tr><tr class="componentes"><td>8103170 - TOPICOS ESPECIAIS EM COMPUTACAO I - 30CH</td><td>Complementar Flexiva</td></tr></table>`;

it("finds the exact curriculum without conflating leading zeroes", () => {
  expect(findPublicCurriculumId(listing, "692006")).toBe("2537201");
  expect(findPublicCurriculumId(listing, "0692006")).toBe("945");
  expect(findPublicCurriculumId(listing, "999999")).toBeNull();
});
it("rejects login/layout pages and ambiguous curriculum ids", () => {
  expect(() => findPublicCurriculumId("<h1>Login</h1>", "692006")).toThrow();
  expect(() =>
    findPublicCurriculumId(listing + listing.replace("2537201", "123"), "692006")
  ).toThrow();
});
it("loads all periods including level zero electives without inventing prerequisites", () => {
  const grade = parsePublicCurriculum(report, course, "692006", "2537201");
  expect(grade.disciplinas).toHaveLength(3);
  expect(grade.disciplinas[0]).toMatchObject({
    codigo: "8103229",
    nome: "ESTRUTURA DE DADOS II",
    periodo: 0,
    natureza: "OPTATIVA",
    cargaHorariaTotal: 60,
    preRequisitos: [],
    equivalencias: [],
  });
  expect(grade.disciplinas[2].natureza).toBe("COMPLEMENTAR_FLEXIVA");
  expect(grade.source).toBe("SIGAA");
  expect(buildAcademicContext(grade, null, []).goals.every(goal => !goal.requirementsKnown)).toBe(
    true
  );
});
it.each([
  report.replace("692006", "0692006"),
  report.replace("Rio Tinto", "João Pessoa"),
  report.replace("CIÊNCIA DA COMPUTAÇÃO", "SISTEMAS DE INFORMAÇÃO"),
  report.replace("Optativa", "Natureza desconhecida"),
  report.replace("0º Período", "Outro título"),
  "<h1>Login</h1>",
])("rejects mismatched identities and malformed reports", html => {
  expect(() => parsePublicCurriculum(html, course, "692006", "2537201")).toThrow();
});
