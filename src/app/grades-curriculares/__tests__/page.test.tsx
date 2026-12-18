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
} from "@/lib/client/hooks/use-public-curricula";
import { useGradeCurricular } from "@/lib/client/hooks/use-grade-curricular";

jest.mock("@/lib/client/hooks/use-public-curricula", () => ({
  usePublicCourses: jest.fn(() => ({})),
  usePublicCurricula: jest.fn(() => ({})),
  usePublicGrade: jest.fn(() => ({})),
}));
jest.mock("@/lib/client/hooks/use-sigaa", () => ({ useOwnSigaaAcademicState: jest.fn() }));
jest.mock("@/contexts/auth-context", () => ({ useAuth: jest.fn() }));
jest.mock("@/lib/client/hooks/use-usuarios", () => ({ useCurrentUser: jest.fn() }));
jest.mock("@/lib/client/hooks/use-grade-curricular", () => ({ useGradeCurricular: jest.fn() }));
jest.mock("@/lib/client/hooks/use-admin-cursos", () => ({
  useAllCursos: () => ({
    data: [
      { id: "cc", nome: "Ciência da Computação" },
      { id: "ec", nome: "Engenharia da Computação" },
    ],
  }),
}));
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
    </>
  ),
}));

const publicCoursesMock = jest.mocked(usePublicCourses);
const publicCurriculaMock = jest.mocked(usePublicCurricula);
const publicGradeMock = jest.mocked(usePublicGrade);
beforeEach(() => {
  jest.clearAllMocks();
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
  expect(useGradeCurricular).toHaveBeenLastCalledWith(null, undefined);
  (useAuth as jest.Mock).mockReturnValue({ isLoading: false, token: "session" });
  rerender(<GradesCurricularesPage />);
  expect(useGradeCurricular).toHaveBeenLastCalledWith(null, undefined);
  // Restoring a token briefly precedes the authenticated user becoming available.
  (useAuth as jest.Mock).mockReturnValue({
    isLoading: false,
    isAuthenticated: false,
    token: "session",
  });
  rerender(<GradesCurricularesPage />);
  expect(useGradeCurricular).toHaveBeenLastCalledWith(null, undefined);
  (useAuth as jest.Mock).mockReturnValue({
    isLoading: false,
    isAuthenticated: true,
    token: "session",
  });
  rerender(<GradesCurricularesPage />);
  expect(useGradeCurricular).toHaveBeenLastCalledWith(null, undefined);
  (useCurrentUser as jest.Mock).mockReturnValue({
    isPending: false,
    data: { curso: { id: "ec" } },
  });
  rerender(<GradesCurricularesPage />);
  expect(useGradeCurricular).toHaveBeenLastCalledWith("ec", undefined);
});

it("escolhe o primeiro curso para visitante sem aguardar a consulta desativada de perfil", () => {
  (useAuth as jest.Mock).mockReturnValue({ isLoading: false, isAuthenticated: false });
  (useCurrentUser as jest.Mock).mockReturnValue({ isPending: true });
  render(<GradesCurricularesPage />);
  expect(useGradeCurricular).toHaveBeenLastCalledWith("cc", undefined);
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
  expect(useGradeCurricular).toHaveBeenLastCalledWith("cc", undefined);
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
