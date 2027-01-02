import { fireEvent, render, screen } from "@testing-library/react";
import { useOwnSigaaAcademicState } from "@/lib/client/hooks/use-sigaa";
import { CurriculumGraph } from "@/components/pages/grades-curriculares/curriculum-graph";
import GradesCurricularesPage from "../page";
import { useAuth } from "@/contexts/auth-context";
import { useCurrentUser } from "@/lib/client/hooks/use-usuarios";
import {
  usePublicCourses,
  usePublicCurricula,
  usePublicGrade,
  usePublicCurriculumIdentity,
} from "@/lib/client/hooks/use-public-curricula";
import { useAllCursos } from "@/lib/client/hooks/use-admin-cursos";
import { useGradeCurricular } from "@/lib/client/hooks/use-grade-curricular";

jest.mock("@/lib/client/hooks/use-public-curricula", () => ({
  usePublicCourses: jest.fn(() => ({})),
  usePublicCurricula: jest.fn(() => ({})),
  usePublicGrade: jest.fn(() => ({})),
  usePublicCurriculumIdentity: jest.fn(() => ({ course: null, isPending: false, isError: false })),
}));
jest.mock("@/lib/client/hooks/use-sigaa", () => ({ useOwnSigaaAcademicState: jest.fn() }));
jest.mock("@/contexts/auth-context", () => ({ useAuth: jest.fn() }));
jest.mock("@/lib/client/hooks/use-usuarios", () => ({ useCurrentUser: jest.fn() }));
jest.mock("@/lib/client/hooks/use-grade-curricular", () => ({ useGradeCurricular: jest.fn() }));
jest.mock("@/lib/client/hooks/use-admin-cursos", () => ({ useAllCursos: jest.fn() }));
jest.mock("@/lib/client/hooks/use-calendario-academico", () => ({ useSemestreAtivo: () => ({}) }));
jest.mock("@/lib/client/hooks/use-disciplinas-concluidas", () => ({
  useDisciplinasConcluidas: () => ({}),
}));
jest.mock("@/lib/client/hooks/use-disciplinas-semestre", () => ({
  useDisciplinasSemestreAtivo: () => ({}),
  useMarcarDisciplinas: () => ({ mutateAsync: jest.fn() }),
}));
jest.mock("@/analytics/posthog-client", () => ({ trackEvent: jest.fn() }));
jest.mock("@/components/pages/grades-curriculares/curriculum-graph", () => ({
  CurriculumGraph: jest.fn(() => null),
}));
jest.mock("@/components/pages/grades-curriculares/curso-selector", () => ({
  CursoSelector: ({ onSelect }: { onSelect: (id: string) => void }) => (
    <>
      <button onClick={() => onSelect("cc")}>Escolher CC</button>
      <button onClick={() => onSelect("sigaa:1626786")}>Escolher Rio Tinto</button>
      <button onClick={() => onSelect("sigaa:1626669")}>Escolher João Pessoa</button>
    </>
  ),
}));

const publicCoursesMock = jest.mocked(usePublicCourses);
const publicCurriculaMock = jest.mocked(usePublicCurricula);
const publicGradeMock = jest.mocked(usePublicGrade);
beforeEach(() => {
  jest.clearAllMocks();
  (useAllCursos as jest.Mock).mockReturnValue({
    data: [
      { id: "cc", nome: "Ciência da Computação" },
      { id: "ec", nome: "Engenharia da Computação" },
    ],
  });
  jest
    .mocked(usePublicCurriculumIdentity)
    .mockReturnValue({ course: null, isPending: false, isError: false, refetch: jest.fn() });
  publicCoursesMock.mockReturnValue({} as ReturnType<typeof usePublicCourses>);
  publicCurriculaMock.mockReturnValue({} as ReturnType<typeof usePublicCurricula>);
  publicGradeMock.mockReturnValue({} as ReturnType<typeof usePublicGrade>);
  (useOwnSigaaAcademicState as jest.Mock).mockReturnValue({});
  (useGradeCurricular as jest.Mock).mockReturnValue({});
});

it("aguarda autenticação e perfil antes de escolher o curso do aluno", () => {
  (useAuth as jest.Mock).mockReturnValue({ isLoading: true, isAuthenticated: false });
  (useCurrentUser as jest.Mock).mockReturnValue({ isPending: true });
  const { rerender } = render(<GradesCurricularesPage />);
  expect(useGradeCurricular).toHaveBeenLastCalledWith(null, undefined, { enabled: true });
  (useAuth as jest.Mock).mockReturnValue({ isLoading: false, token: "session" });
  rerender(<GradesCurricularesPage />);
  expect(useGradeCurricular).toHaveBeenLastCalledWith(null, undefined, { enabled: true });
  // Restoring a token briefly precedes the authenticated user becoming available.
  (useAuth as jest.Mock).mockReturnValue({
    isLoading: false,
    isAuthenticated: false,
    token: "session",
  });
  rerender(<GradesCurricularesPage />);
  expect(useGradeCurricular).toHaveBeenLastCalledWith(null, undefined, { enabled: true });
  (useAuth as jest.Mock).mockReturnValue({
    isLoading: false,
    isAuthenticated: true,
    token: "session",
  });
  rerender(<GradesCurricularesPage />);
  expect(useGradeCurricular).toHaveBeenLastCalledWith(null, undefined, { enabled: true });
  (useCurrentUser as jest.Mock).mockReturnValue({
    isPending: false,
    data: { curso: { id: "ec" } },
  });
  rerender(<GradesCurricularesPage />);
  expect(useGradeCurricular).toHaveBeenLastCalledWith("ec", undefined, { enabled: true });
});

it("escolhe o primeiro curso para visitante sem aguardar a consulta desativada de perfil", () => {
  (useAuth as jest.Mock).mockReturnValue({ isLoading: false, isAuthenticated: false });
  (useCurrentUser as jest.Mock).mockReturnValue({ isPending: true });
  render(<GradesCurricularesPage />);
  expect(useGradeCurricular).toHaveBeenLastCalledWith("cc", undefined, { enabled: true });
});

it("preserva uma escolha manual enquanto o perfil está carregando", () => {
  (useAuth as jest.Mock).mockReturnValue({
    isLoading: false,
    isAuthenticated: true,
    token: "session",
  });
  (useCurrentUser as jest.Mock).mockReturnValue({ isPending: true });
  const { rerender } = render(<GradesCurricularesPage />);
  fireEvent.click(screen.getByRole("button", { name: "Escolher CC" }));
  (useCurrentUser as jest.Mock).mockReturnValue({
    isPending: false,
    data: { curso: { id: "ec" } },
  });
  rerender(<GradesCurricularesPage />);
  expect(useGradeCurricular).toHaveBeenLastCalledWith("cc", undefined, { enabled: true });
});

it("updates grade colors from an arriving SIGAA snapshot and never applies them to another course", () => {
  (useAuth as jest.Mock).mockReturnValue({ token: "session", isLoading: false });
  (useCurrentUser as jest.Mock).mockReturnValue({
    data: { curso: { id: "ec" } },
    isPending: false,
  });
  (useGradeCurricular as jest.Mock).mockReturnValue({
    data: {
      curriculoId: "grade",
      curriculoCodigo: "492016",
      cursoNome: "Engenharia da Computação",
      disciplinas: [
        {
          id: "node",
          disciplinaId: "local-A1",
          codigo: "A1",
          nome: "Cálculo",
          periodo: 1,
          natureza: "OBRIGATORIA",
          preRequisitos: [],
          equivalencias: [],
        },
      ],
    },
  });
  const { rerender } = render(<GradesCurricularesPage />);
  const graphProps = () => (CurriculumGraph as jest.Mock).mock.calls.at(-1)?.[0];
  expect(graphProps().completedDisciplinaIds.size).toBe(0);
  (useOwnSigaaAcademicState as jest.Mock).mockReturnValue({
    data: {
      snapshot: {
        payload: {
          curriculum: {
            code: "492016",
            components: [{ code: "A1", name: "Cálculo", status: "completed" }],
          },
        },
      },
    },
  });
  rerender(<GradesCurricularesPage />);
  expect(graphProps().completedDisciplinaIds.has("local-A1")).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Escolher CC" }));
  expect(graphProps().completedDisciplinaIds).toBeUndefined();
  expect(graphProps().cursandoDisciplinaIds).toBeUndefined();
});

it("browses public courses and historical curricula without exposing manual writes for external ids", () => {
  (useAuth as jest.Mock).mockReturnValue({ isLoading: false });
  (useCurrentUser as jest.Mock).mockReturnValue({ isPending: true });
  publicCoursesMock.mockReturnValue({
    data: {
      courses: [
        {
          id: "1626786",
          name: "CIÊNCIA DA COMPUTAÇÃO",
          campus: "Rio Tinto",
          modality: "Presencial",
        },
      ],
    },
  } as ReturnType<typeof usePublicCourses>);
  publicCurriculaMock.mockReturnValue({
    data: {
      curricula: [
        { id: "2537201", code: "692006", year: 2012 },
        { id: "945", code: "0692006", year: 2006 },
      ],
    },
  } as ReturnType<typeof usePublicCurricula>);
  publicGradeMock.mockImplementation((_id, code) => {
    const result: Partial<ReturnType<typeof usePublicGrade>> = {
      data: {
        curriculoId: "sigaa:2537201",
        curriculoCodigo: code ?? "",
        cursoId: "1626786",
        source: "SIGAA",
        cursoNome: "CC Rio Tinto",
        disciplinas: [],
      },
    };
    return result as ReturnType<typeof usePublicGrade>;
  });
  render(<GradesCurricularesPage />);
  fireEvent.click(screen.getByRole("button", { name: "Escolher Rio Tinto" }));
  expect(usePublicGrade).toHaveBeenLastCalledWith("1626786", "692006");
  fireEvent.change(screen.getByLabelText("Currículo do curso"), { target: { value: "0692006" } });
  expect(usePublicGrade).toHaveBeenLastCalledWith("1626786", "0692006");
  const graphProps = (CurriculumGraph as jest.Mock).mock.calls.at(-1)[0];
  expect(graphProps.curriculoCodigo).toBe("0692006");
  expect(graphProps.onMarcarDisciplina).toBeUndefined();
  expect(graphProps.onSaveWithStatus).toBeUndefined();
});

it("preserves the student's imported progress when a curriculum code resolves an ambiguous public campus", () => {
  (useAuth as jest.Mock).mockReturnValue({ token: "session", isLoading: false });
  (useCurrentUser as jest.Mock).mockReturnValue({
    data: { curso: { id: "cc", nome: "Ciência da Computação" } },
    isPending: false,
  });
  publicCoursesMock.mockReturnValue({
    data: {
      courses: [
        {
          id: "1626669",
          name: "CIÊNCIA DA COMPUTAÇÃO",
          campus: "João Pessoa",
          modality: "Presencial",
        },
        {
          id: "1626786",
          name: "CIÊNCIA DA COMPUTAÇÃO",
          campus: "Rio Tinto",
          modality: "Presencial",
        },
      ],
    },
  } as ReturnType<typeof usePublicCourses>);
  const remote = {
    curriculoId: "sigaa:2537201",
    curriculoCodigo: "692006",
    cursoId: "cc",
    publicCourseId: "1626786",
    source: "SIGAA",
    cursoNome: "CC Rio Tinto",
    disciplinas: [
      {
        id: "node",
        disciplinaId: "sigaa:A1",
        codigo: "A1",
        nome: "A",
        periodo: 1,
        natureza: "OBRIGATORIA",
        preRequisitos: [],
        equivalencias: [],
      },
    ],
  };
  (useGradeCurricular as jest.Mock).mockReturnValue({ data: remote });
  (useOwnSigaaAcademicState as jest.Mock).mockReturnValue({
    data: {
      snapshot: {
        payload: {
          identity: { sourceCourse: "Ciência da Computação" },
          curriculum: {
            code: "692006",
            components: [
              { code: "A1", name: "A", status: "completed", prerequisite: "B2", corequisite: null },
            ],
          },
        },
      },
    },
  });
  publicGradeMock.mockReturnValue({ data: remote } as unknown as ReturnType<typeof usePublicGrade>);
  const { rerender } = render(<GradesCurricularesPage />);
  fireEvent.click(screen.getByRole("button", { name: "Escolher Rio Tinto" }));
  const graphProps = () => (CurriculumGraph as jest.Mock).mock.calls.at(-1)?.[0];
  expect(graphProps().completedDisciplinaIds.has("sigaa:A1")).toBe(true);
  expect(graphProps().disciplinas[0].preRequisitos).toEqual(["B2"]);
  expect(graphProps().onMarcarDisciplina).toBeUndefined();
  fireEvent.click(screen.getByRole("button", { name: "Escolher João Pessoa" }));
  expect(graphProps().completedDisciplinaIds).toBeUndefined();
  fireEvent.click(screen.getByRole("button", { name: "Escolher Rio Tinto" }));
  expect(graphProps().completedDisciplinaIds.has("sigaa:A1")).toBe(true);
  // A different academic identity must not inherit the previous student's ownership.
  (useCurrentUser as jest.Mock).mockReturnValue({
    data: { curso: { id: "ec", nome: "Engenharia da Computação" } },
    isPending: false,
  });
  (useOwnSigaaAcademicState as jest.Mock).mockReturnValue({
    data: {
      snapshot: {
        payload: {
          identity: { sourceCourse: "Engenharia da Computação" },
          curriculum: { code: "492016", components: [] },
        },
      },
    },
  });
  rerender(<GradesCurricularesPage />);
  expect(graphProps().completedDisciplinaIds).toBeUndefined();
});

it("retains ownership and imported progress for a rich local curriculum whose campus requires index confirmation", () => {
  (useAuth as jest.Mock).mockReturnValue({ token: "session", isLoading: false });
  (useCurrentUser as jest.Mock).mockReturnValue({
    data: { curso: { id: "cc", nome: "Ciência da Computação" } },
  });
  const publicCourse = {
    id: "1626786",
    name: "CIÊNCIA DA COMPUTAÇÃO",
    campus: "Rio Tinto",
    modality: "Presencial",
  };
  publicCoursesMock.mockReturnValue({
    data: { courses: [{ ...publicCourse, id: "1626669", campus: "João Pessoa" }, publicCourse] },
  } as ReturnType<typeof usePublicCourses>);
  const grade = {
    curriculoId: "rich-local",
    curriculoCodigo: "692006",
    cursoId: "cc",
    cursoNome: "CC",
    disciplinas: [
      {
        id: "node",
        disciplinaId: "public:A1",
        codigo: "A1",
        nome: "A",
        periodo: 1,
        natureza: "OBRIGATORIA",
        preRequisitos: [],
        equivalencias: [],
      },
    ],
  };
  (useGradeCurricular as jest.Mock).mockReturnValue({ data: grade });
  (useOwnSigaaAcademicState as jest.Mock).mockReturnValue({
    data: {
      snapshot: {
        payload: {
          identity: { sourceCourse: "Ciência da Computação" },
          curriculum: {
            code: "692006",
            components: [
              { code: "A1", name: "A", status: "completed", prerequisite: null, corequisite: null },
            ],
          },
        },
      },
    },
  });
  publicGradeMock.mockReturnValue({ data: { ...grade, source: "SIGAA" } } as unknown as ReturnType<
    typeof usePublicGrade
  >);
  jest.mocked(usePublicCurriculumIdentity).mockReturnValue({
    course: publicCourse,
    isPending: false,
    isError: false,
    refetch: jest.fn(),
  });
  render(<GradesCurricularesPage />);
  fireEvent.click(screen.getByRole("button", { name: "Escolher Rio Tinto" }));
  const graph = (CurriculumGraph as jest.Mock).mock.calls.at(-1)[0];
  expect(graph.completedDisciplinaIds.has("public:A1")).toBe(true);
  expect(usePublicCurriculumIdentity).toHaveBeenLastCalledWith(
    expect.arrayContaining([
      expect.objectContaining({ id: "1626669" }),
      expect.objectContaining({ id: "1626786" }),
    ]),
    "692006"
  );
});

it("aguarda o catálogo local antes de escolher, mesmo com o catálogo público já carregado", () => {
  (useAuth as jest.Mock).mockReturnValue({ token: "session", isLoading: false });
  (useCurrentUser as jest.Mock).mockReturnValue({
    data: { curso: { id: "ec", nome: "Engenharia da Computação" } },
  });
  publicCoursesMock.mockReturnValue({
    data: {
      courses: [{ id: "1", name: "ADMINISTRAÇÃO", campus: "João Pessoa", modality: "Presencial" }],
    },
  } as ReturnType<typeof usePublicCourses>);
  (useAllCursos as jest.Mock).mockReturnValue({ data: undefined, isLoading: true });
  const { rerender } = render(<GradesCurricularesPage />);
  expect(useGradeCurricular).toHaveBeenLastCalledWith(null, undefined, { enabled: true });
  (useAllCursos as jest.Mock).mockReturnValue({
    data: [
      { id: "adm", nome: "Administração" },
      { id: "ec", nome: "Engenharia da Computação" },
    ],
    isLoading: false,
  });
  rerender(<GradesCurricularesPage />);
  expect(useGradeCurricular).toHaveBeenLastCalledWith("ec", undefined, { enabled: true });
});

it("oferece a grade local quando o currículo importado não é encontrado", () => {
  (useAuth as jest.Mock).mockReturnValue({ token: "session", isLoading: false });
  (useCurrentUser as jest.Mock).mockReturnValue({
    data: { curso: { id: "ec", nome: "Engenharia da Computação" } },
  });
  (useOwnSigaaAcademicState as jest.Mock).mockReturnValue({
    data: { snapshot: { payload: { curriculum: { code: "999999", components: [] } } } },
  });
  const local = {
    curriculoId: "local",
    curriculoCodigo: "492016",
    cursoId: "ec",
    cursoNome: "EC",
    disciplinas: [],
  };
  (useGradeCurricular as jest.Mock).mockImplementation((_id, lookup) => ({
    data: lookup ? null : local,
  }));
  render(<GradesCurricularesPage />);
  fireEvent.click(screen.getByRole("button", { name: "Ver grade local" }));
  expect(useGradeCurricular).toHaveBeenLastCalledWith("ec", undefined, { enabled: true });
  expect((CurriculumGraph as jest.Mock).mock.calls.at(-1)[0].curriculoCodigo).toBe("492016");
  expect(screen.getByText(/A importação usa o currículo 999999/)).toBeTruthy();
});
