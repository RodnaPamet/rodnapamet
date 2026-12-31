const load = () => import('./read-date.ts');

let reader: ReturnType<typeof load> | undefined;

/** Understands dates in words. It comes when somebody is asked for one, and then it stays. */
export function dateReader(): ReturnType<typeof load> {
  reader = reader ?? load();
  return reader;
}
