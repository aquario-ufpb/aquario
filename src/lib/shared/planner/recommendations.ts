import { asKnownRoot } from "./blocking-analysis";
import { buildRequirementGraph } from "./requirement-graph";
import { checkRequirement, normalizeCode, remainingRequirement } from "./requirements";
import type { PlannerGoal } from "./types";

/** Rank available steps by distinct pending descendants, rather than raw direct edge counts. */
export function rankProgressRecommendations(
  goals: PlannerGoal[],
  completedCodes: string[],
  candidateCodes: string[],
  /** Descendants to count; the others (hidden optionals) still carry the paths to them. */
  countedCodes?: string[]
) {
  const done = new Set([
    ...completedCodes.map(normalizeCode),
    ...goals.filter(goal => goal.completed).map(goal => normalizeCode(goal.code)),
  ]);
  const normalized = goals.map(goal => ({ ...goal, code: normalizeCode(goal.code) }));
  // An OR already satisfied must not create a false path through that prerequisite.
  const graph = buildRequirementGraph(
    normalized.map(goal => ({
      ...asKnownRoot(goal),
      prerequisite: remainingRequirement(goal.prerequisite, done),
    }))
  );
  const pending = normalized.filter(goal => !done.has(goal.code) && goal.priority !== "exclude");
  const counted = countedCodes && new Set(countedCodes.map(normalizeCode));
  const reliable = pending.filter(
    goal =>
      (!counted || counted.has(goal.code)) && !graph.missing(asKnownRoot(goal), done).uncertain
  );
  const candidates = new Set(candidateCodes.map(normalizeCode));
  return pending
    .filter(
      goal => candidates.has(goal.code) && checkRequirement(goal.prerequisite, done) === "met"
    )
    .map(goal => {
      const reach = graph.reachable(goal.code, done);
      const downstream = reliable.filter(
        other => other.code !== goal.code && reach.has(other.code)
      );
      const after = new Set([...done, goal.code]);
      const immediate = downstream.filter(
        other =>
          checkRequirement(other.prerequisite, done) === "unmet" &&
          checkRequirement(other.prerequisite, after) === "met"
      );
      return {
        goal,
        total: downstream.length,
        required: downstream.filter(item => item.curricularRequired !== false).length,
        immediate: immediate.length,
      };
    })
    .filter(item => item.total > 0)
    .sort(
      (a, b) =>
        b.required - a.required ||
        b.total - a.total ||
        b.immediate - a.immediate ||
        a.goal.code.localeCompare(b.goal.code)
    );
}
