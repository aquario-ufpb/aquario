import { load } from "cheerio";
import { normalizeCurriculumCode } from "@/lib/shared/sigaa/curriculum-code";
import type {
  GradeCurricularResponse,
  GradeDisciplinaNode,
  PublicCurriculum,
} from "@/lib/shared/types/curriculo.types";
import type { PublicCourse } from "@/lib/shared/planner/types";

const clean = (value: string) => value.replace(/\s+/g, " ").trim();
const normalize = (value: string) =>
  clean(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();

/** Discover the public report id without evaluating SIGAA's inline JavaScript. */
export function findPublicCurriculumId(html: string, code: string): string | null {
  const matches = parsePublicCurricula(html).filter(item => item.code === code);
  if (matches.length > 1) {
    throw new Error("SIGAA_CURRICULUM_AMBIGUOUS");
  }
  return matches[0]?.id ?? null;
}

export function parsePublicCurricula(html: string): PublicCurriculum[] {
  const $ = load(html);
  $("script, style").remove();
  if (!$("table.listagem").length) {
    throw new Error("SIGAA_CURRICULA_LAYOUT_CHANGED");
  }
  const curricula = new Map<string, PublicCurriculum>();
  $("tr").each((_index, row) => {
    const label = clean($(row).children("td").first().text());
    const match = label.match(/^Detalhes da Estrutura Curricular\s+([^,]+),/);
    if (!match) {
      return;
    }
    const action = $(row).find('a[title="Relatório da Estrutura Curricular"]').attr("onclick");
    const id = action?.match(/'id'\s*:\s*'(\d+)'/)?.[1];
    if (!id) {
      throw new Error("SIGAA_CURRICULUM_LINK_CHANGED");
    }
    const year = label.match(/Criado em\s+(\d{4})/i)?.[1];
    curricula.set(id, {
      id,
      code: normalizeCurriculumCode(match[1]),
      year: year ? Number(year) : null,
      label,
    });
  });
  return [...curricula.values()].sort(
    (a, b) => (b.year ?? 0) - (a.year ?? 0) || a.code.localeCompare(b.code)
  );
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
      requisitosConhecidos: false,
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
    publicCourseId: course.id,
    sourceUrl: `https://sigaa.ufpb.br/sigaa/link/public/curso/curriculo/${reportId}`,
  };
}
