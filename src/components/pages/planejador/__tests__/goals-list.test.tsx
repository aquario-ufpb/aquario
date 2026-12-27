import { fireEvent, render, screen } from "@testing-library/react";
import { GoalsList } from "../goals-list";
import type { PlannerGoal } from "@/lib/shared/planner/types";

const goal = (code: string, period: number | null): PlannerGoal => ({
  code,
  name: `Disciplina ${code}`,
  period,
  priority: "optional",
  equivalents: [],
  workload: 60,
  prerequisite: null,
  corequisite: null,
  requirementsKnown: true,
  completed: false,
  unlocks: 0,
});
const props = {
  goals: [goal("ZERO", 0), goal("ONE", 1), goal("UNKNOWN", null)],
  completedCodes: [],
  onPriority: jest.fn(),
  onOrder: jest.fn(),
};
it("hides level zero by default, including searches, and offers an explicit filter", () => {
  render(<GoalsList {...props} order={[]} />);
  expect(screen.queryByText("Disciplina ZERO")).not.toBeInTheDocument();
  expect(screen.getByText("Disciplina ONE")).toBeInTheDocument();
  expect(screen.getByText("Disciplina UNKNOWN")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Buscar disciplinas pendentes"), {
    target: { value: "ZERO" },
  });
  expect(screen.queryByText("Disciplina ZERO")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("checkbox", { name: "Mostrar nível 0 (1)" }));
  expect(screen.getByText("Disciplina ZERO")).toBeInTheDocument();
});
it("keeps explicitly selected level zero priorities visible", () => {
  render(<GoalsList {...props} order={["ZERO"]} />);
  expect(
    screen.getByRole("list", { name: "Disciplinas em ordem de prioridade" })
  ).toHaveTextContent("Disciplina ZERO");
});

it("expands and collapses candidates without removing selected priorities", () => {
  const goals = Array.from({ length: 18 }, (_, i) => goal(`COURSE${i + 1}`, 1));
  render(<GoalsList {...props} goals={goals} order={["COURSE1"]} />);
  expect(screen.queryByText("Disciplina COURSE7")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Mostrar mais" }));
  expect(screen.getByText("Disciplina COURSE7")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Mostrar menos" }));
  expect(screen.queryByText("Disciplina COURSE7")).not.toBeInTheDocument();
  expect(
    screen.getByRole("list", { name: "Disciplinas em ordem de prioridade" })
  ).toHaveTextContent("Disciplina COURSE1");
  expect(screen.getByLabelText("Buscar disciplinas pendentes")).toHaveFocus();
});

it("recommends indirect progress without reordering manual priorities", () => {
  const make = (code: string, prerequisite: string | null = null) => ({
    ...goal(code, 1),
    prerequisite: prerequisite ? { kind: "code" as const, code: prerequisite } : null,
  });
  const goals = [
    { ...make("E2"), unlocks: 2 },
    make("S1"),
    make("E3", "E2"),
    make("E4", "E2"),
    make("S2", "S1"),
    make("S3", "S2"),
    make("S4", "S3"),
  ];
  render(<GoalsList {...props} goals={goals} order={[]} />);
  expect(screen.getByText(/Para avançar no curso:/)).toHaveTextContent("Disciplina S1");
  expect(screen.getByText(/Abre caminho para/)).toHaveTextContent("3 disciplinas pendentes");
});

it("recommends a path that crosses an optional hidden from the list", () => {
  const make = (code: string, prerequisite: string | null) => ({
    ...goal(code, 1),
    prerequisite: prerequisite ? { kind: "code" as const, code: prerequisite } : null,
  });
  const goals = [make("A1", null), make("B1", "X1")];
  render(
    <GoalsList {...props} goals={goals} graphGoals={[...goals, make("X1", "A1")]} order={[]} />
  );
  expect(screen.getByText(/Para avançar no curso:/)).toHaveTextContent("Disciplina A1");
  expect(screen.getByText(/Abre caminho para/)).toHaveTextContent("1 disciplina");
});
