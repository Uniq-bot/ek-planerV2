type ModelState<T> =
  | { kind: "pending"; ready: Promise<void> }
  | { kind: "settled"; model: T | null };

/** Let the 3D scene's Suspense boundary wait for the actual models rather than placeholders. */
export function createModelReader<T>(
  load: (path: string) => Promise<T>,
  onError: (path: string, error: unknown) => void,
) {
  const states = new Map<string, ModelState<T>>();

  return function readModels(paths: Iterable<string>): ReadonlyMap<string, T | null> {
    const models = new Map<string, T | null>();
    let pending: Promise<void> | undefined;
    for (const path of paths) {
      let state = states.get(path);
      if (!state) {
        const ready = Promise.resolve().then(() => load(path)).then(
          (model) => { states.set(path, { kind: "settled", model }); },
          (error: unknown) => {
            states.set(path, { kind: "settled", model: null });
            onError(path, error);
          },
        );
        state = { kind: "pending", ready };
        states.set(path, state);
      }
      if (state.kind === "pending") pending ??= state.ready;
      else models.set(path, state.model);
    }
    // Only suspend after starting all the visible downloads, not one at a time.
    if (pending) throw pending;
    return models;
  };
}
