/** Tiny typed observable store: shallow-compare patches, notify with changed keys. */
export type Listener<T> = (state: Readonly<T>, changed: ReadonlySet<keyof T>) => void;

export class Store<T extends object> {
  private s: T;
  private readonly subs = new Set<Listener<T>>();

  constructor(initial: T) {
    this.s = { ...initial };
  }

  get state(): Readonly<T> {
    return this.s;
  }

  /** Apply a patch. Only keys whose value actually changed (===) trigger listeners. */
  set(patch: Partial<T>): void {
    const changed = new Set<keyof T>();
    const next = { ...this.s };
    for (const k of Object.keys(patch) as (keyof T)[]) {
      const v = patch[k] as T[keyof T];
      if (next[k] !== v) {
        next[k] = v;
        changed.add(k);
      }
    }
    if (changed.size === 0) return;
    this.s = next;
    for (const fn of [...this.subs]) fn(this.s, changed);
  }

  on(fn: Listener<T>): () => void {
    this.subs.add(fn);
    return () => this.subs.delete(fn);
  }

  /** Subscribe to specific keys only. */
  onKeys(keys: readonly (keyof T)[], fn: Listener<T>): () => void {
    return this.on((s, changed) => {
      for (const k of keys) {
        if (changed.has(k)) {
          fn(s, changed);
          return;
        }
      }
    });
  }
}
