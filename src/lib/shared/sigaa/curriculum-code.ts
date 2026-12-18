/** SIGAA may append the curriculum's effective semester to its registry code. */
export function normalizeCurriculumCode(value: string): string {
  const normalized = value.normalize("NFKC").trim().toUpperCase();
  const label =
    normalized.match(/^(\d{1,12})\s*[-–—]\s*20\d{2}\.[1-4]$/) ??
    normalized.match(/^([A-Z0-9][A-Z0-9._/-]{0,63})\s+[-–—]\s*20\d{2}\.[1-4]$/);
  return label?.[1] ?? normalized;
}

/** Public codes include punctuation, e.g. Direito's 49/012008. They are never URL paths. */
export function isPublicCurriculumCode(value: string): boolean {
  return /^[A-Z0-9][A-Z0-9._/-]{0,63}$/.test(normalizeCurriculumCode(value));
}
