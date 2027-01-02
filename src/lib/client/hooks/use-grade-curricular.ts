import { useQuery, useQueryClient } from "@tanstack/react-query";
import { gradeOptions } from "@/lib/client/grades-curriculares/queries";
import type { CurriculumLookup } from "@/lib/client/api/curriculos";

export const useGradeCurricular = (
  cursoId: string | null,
  lookup?: CurriculumLookup,
  config?: { enabled?: boolean }
) => {
  const client = useQueryClient();
  const options = gradeOptions(cursoId, lookup, client);
  return useQuery({ ...options, enabled: options.enabled && config?.enabled !== false });
};
