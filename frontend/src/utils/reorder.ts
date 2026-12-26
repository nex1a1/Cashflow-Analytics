/**
 * Puts the rows named in `ids` into that order, using only the places those rows already hold in `rows`
 * (so re-ordering one group's categories leaves every other group's alone), then renumbers all rows 1..n.
 * null = nothing to do: same order, or an id that isn't in the list.
 */
export function reorderRows<T extends { id: string; order_index?: number | null }>(rows: T[], ids: string[]): T[] | null {
  const byId = new Map(rows.map(r => [r.id, r]));
  const moving = new Set(ids);
  if (moving.size !== ids.length || !ids.every(id => byId.has(id))) return null;
  let next = 0;
  const out = rows.map(r => (moving.has(r.id) ? byId.get(ids[next++])! : r));
  if (out.every((r, i) => r.id === rows[i].id)) return null;
  return out.map((r, i) => ({ ...r, order_index: i + 1 }));
}

/** Runs async jobs one after another: a second quick move must not have its rows saved in between those of the first. */
export function serialQueue() {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(job: () => Promise<T>): Promise<T> => {
    const run = tail.then(job, job);
    tail = run.catch(() => {});
    return run;
  };
}
