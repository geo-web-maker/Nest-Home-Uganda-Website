/* GENERATED from shared/guide. Edit there, then run: node scripts/sync-guide.mjs */
/** How far through a set of sections someone is. Sections they cannot run are not counted. */
export function guideProgress(keys: readonly string[], done: readonly string[], blocked: readonly string[] = []) {
  const open = keys.filter((key) => !blocked.includes(key));
  const finished = open.filter((key) => done.includes(key)).length;
  return {
    finished,
    total: open.length,
    next: open.find((key) => !done.includes(key)) ?? null,
    complete: open.length > 0 && finished === open.length,
  };
}
