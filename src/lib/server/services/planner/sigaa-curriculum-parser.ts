import { load } from "cheerio";
import { normalizeCurriculumCode } from "@/lib/shared/sigaa/curriculum-code";
import type { GradeCurricularResponse, GradeDisciplinaNode } from "@/lib/shared/types";
import type { PublicCourse } from "@/lib/shared/planner/types";

const clean = (value: string) => value.replace(/\s+/g, " ").trim();
const normalize = (value: string) =>
  clean(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();

/** Discover the public report id without evaluating SIGAA's inline JavaScript. */
export function findPublicCurriculumId(html: string, code: string): string | null {
  const $ = load(html);
  $("script, style").remove();
  if (!$("table.listagem").length) {
    throw new Error("SIGAA_CURRICULA_LAYOUT_CHANGED");
  }
  const ids = new Set<string>();
  $("tr").each((_index, row) => {
    const label = clean($(row).children("td").first().text());
    const match = label.match(/^Detalhes da Estrutura Curricular\s+([^,]+),/);
    if (!match || normalizeCurriculumCode(match[1]) !== code) {
      return;
    }
    const action = $(row).find('a[title="Relatório da Estrutura Curricular"]').attr("onclick");
    const id = action?.match(/'id'\s*:\s*'(\d+)'/)?.[1];
    if (!id) {
      throw new Error("SIGAA_CURRICULUM_LINK_CHANGED");
    }
    ids.add(id);
  });
  if (ids.size > 1) {
    throw new Error("SIGAA_CURRICULUM_AMBIGUOUS");
  }
  return [...ids][0] ?? null;
}

export function parsePublicCurriculum(
  html: string,
  course: PublicCourse,
  code: string,
  reportId: string
): GradeCurricularResponse {
  const $ = load(html);
  $("script, style").remove();
  const value = (label: string) =>
    clean(
      $("th")
        .filter((_i, th) => normalize($(th).text()) === label)
        .first()
        .next("td")
        .text()
    );
  const matrix = value("MATRIZ CURRICULAR:");
  if (
    normalizeCurriculumCode(value("CODIGO:")) !== code ||
    !normalize(matrix).includes(normalize(course.name)) ||
    !normalize(matrix).includes(normalize(course.campus))
  ) {
    throw new Error("SIGAA_CURRICULUM_IDENTITY_MISMATCH");
  }
  let period: number | null = null;
  const disciplines = new Map<string, GradeDisciplinaNode>();
  $("tr.tituloRelatorio, tr.componentes").each((_index, row) => {
    if ($(row).hasClass("tituloRelatorio")) {
      const match = clean($(row).text()).match(/^(\d+)[º°ª]?\s*Período/i);
      period = match ? Number(match[1]) : null;
      return;
    }
    const cells = $(row).children("td");
    const component = clean(cells.eq(0).text()).match(/^([A-Z\d]+)\s+-\s+(.+)\s+-\s+(\d+)\s*CH$/i);
    const nature = normalize(cells.eq(1).text());
    const natureza =
      nature === "OBRIGATORIA"
        ? "OBRIGATORIA"
        : nature === "OPTATIVA"
          ? "OPTATIVA"
          : nature === "COMPLEMENTAR FLEXIVA"
            ? "COMPLEMENTAR_FLEXIVA"
            : null;
    if (!component || period === null || !natureza || disciplines.has(component[1])) {
      throw new Error("SIGAA_CURRICULUM_COMPONENT_LAYOUT_CHANGED");
    }
    const codigo = component[1].toUpperCase();
    disciplines.set(codigo, {
      id: `sigaa:${reportId}:${codigo}`,
      disciplinaId: `sigaa:${codigo}`,
      codigo,
      nome: component[2],
      periodo: period,
      natureza,
      cargaHorariaTotal: Number(component[3]),
      cargaHorariaTeoria: null,
      cargaHorariaPratica: null,
      departamento: null,
      modalidade: course.modality,
      ementa: null,
      preRequisitos: [],
      equivalencias: [],
    });
  });
  if (!disciplines.size || disciplines.size > 2048) {
    throw new Error("SIGAA_CURRICULUM_EMPTY_OR_TOO_LARGE");
  }
  return {
    curriculoId: `sigaa:${reportId}`,
    curriculoCodigo: code,
    cursoId: course.id,
    cursoNome: `${course.name} · ${course.campus}`,
    disciplinas: [...disciplines.values()],
    source: "SIGAA",
    sourceUrl: `https://sigaa.ufpb.br/sigaa/link/public/curso/curriculo/${reportId}`,
  };
}
