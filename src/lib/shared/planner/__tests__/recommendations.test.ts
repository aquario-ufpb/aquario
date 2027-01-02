import { rankProgressRecommendations } from "../recommendations";
import { parseRequirement } from "../requirements";
import type { PlannerGoal } from "../types";
const goal = (
  code: string,
  rule: string | null = null,
  extra: Partial<PlannerGoal> = {}
): PlannerGoal => ({
  code,
  name: code,
  prerequisite: parseRequirement(rule),
  corequisite: null,
  completed: false,
  requirementsKnown: true,
  priority: "optional",
  curricularRequired: true,
  equivalents: [],
  workload: 60,
  unlocks: 0,
  ...extra,
});
it("prefers the longer Sinais tree over more direct Eletronica 2 edges", () => {
  const goals = [
    goal("E2", null, { unlocks: 3 }),
    goal("S1", null, { unlocks: 1 }),
    ...["E3", "E4", "E5"].map(code => goal(code, "E2")),
    goal("S2", "S1"),
    goal("S3", "S2"),
    goal("S4", "S3"),
    goal("S5", "S4"),
  ];
  const ranked = rankProgressRecommendations(goals, [], ["E2", "S1"]);
  expect(ranked.map(item => [item.goal.code, item.total, item.immediate])).toEqual([
    ["S1", 4, 1],
    ["E2", 3, 3],
  ]);
});
it("counts shared descendants once and separates AND dependencies from immediate release", () => {
  const ranked = rankProgressRecommendations(
    [
      goal("A1"),
      goal("B1", "A1"),
      goal("C1", "A1"),
      goal("D1", "B1 E C1"),
      goal("X1"),
      goal("Y1", "A1 E X1"),
    ],
    [],
    ["A1"]
  );
  expect(ranked[0]).toMatchObject({ total: 4, immediate: 2 });
});
it("does not count paths through an already satisfied OR branch", () => {
  const ranked = rankProgressRecommendations(
    [goal("A1"), goal("B1"), goal("C1", "A1 OU B1"), goal("D1", "C1")],
    ["B1"],
    ["A1"]
  );
  expect(ranked).toEqual([]);
});
it("excludes completed, cyclic and unknown branches from the recommendation", () => {
  const goals = [
    goal("A1"),
    goal("B1", "A1", { completed: true }),
    goal("C1", "A1 E D1"),
    goal("D1", "C1"),
    goal("U1", "A1", { requirementsKnown: false }),
    goal("E1", "A1"),
  ];
  expect(rankProgressRecommendations(goals, [], ["A1"])[0]).toMatchObject({
    total: 1,
    immediate: 1,
  });
});
it("prioritizes required progress over a large optional-only tree and respects exclusions", () => {
  const goals = [
    goal("A1"),
    goal("B1"),
    goal("C1", "A1"),
    ...["O1", "O2", "O3"].map(code => goal(code, "B1", { curricularRequired: false })),
  ];
  expect(rankProgressRecommendations(goals, [], ["A1", "B1"])[0].goal.code).toBe("A1");
  expect(
    rankProgressRecommendations(
      goals.map(g => (g.code === "A1" ? { ...g, priority: "exclude" } : g)),
      [],
      ["A1", "B1"]
    )[0].goal.code
  ).toBe("B1");
});
it("keeps descendants of a root with no registered prerequisite", () => {
  const goals = [goal("A1", null, { requirementsKnown: false }), goal("B1", "A1")];
  expect(rankProgressRecommendations(goals, [], ["A1"])[0]).toMatchObject({ total: 1 });
});
it("follows paths through uncounted optionals without counting them", () => {
  const goals = [goal("A1"), goal("X1", "A1", { curricularRequired: false }), goal("B1", "X1")];
  expect(rankProgressRecommendations(goals, [], ["A1"], ["A1", "B1"])[0]).toMatchObject({
    total: 1,
    required: 1,
  });
});
