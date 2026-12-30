export const CARRYOVER_NOTE_PREFIX = "__hearth_carryover__:";

export function isCarryover(note: string | null | undefined) {
  return Boolean(note?.startsWith(CARRYOVER_NOTE_PREFIX));
}
