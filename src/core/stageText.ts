/** One report stage as plain text, for "Copy this report" (goal G-13.1). Pure code. */
export function stageText(fields: { label: string; value: string; needsInput: boolean }[]): string {
  return fields.map((f) => `${f.label}:\n${f.needsInput ? '[fill in]' : f.value}`).join('\n\n');
}
