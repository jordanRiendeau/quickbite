/**
 * Debounce utility for delaying function execution.
 * Used to batch rapid state changes before writing to AsyncStorage.
 */

export function createDebounce<Args extends unknown[]>(
  fn: (...args: Args) => Promise<void> | void,
  delayMs: number,
) {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  let pendingArgs: Args | null = null;

  function debounced(...args: Args) {
    pendingArgs = args;

    if (timeoutId) {
      clearTimeout(timeoutId);
    }

    timeoutId = setTimeout(() => {
      timeoutId = null;
      const toRun = pendingArgs;
      pendingArgs = null;
      if (toRun) {
        fn(...toRun);
      }
    }, delayMs);
  }

  /** Run any pending call right now (e.g. when the app is backgrounded or closed). */
  debounced.flush = () => {
    if (timeoutId) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
    const toRun = pendingArgs;
    pendingArgs = null;
    if (toRun) {
      return fn(...toRun);
    }
  };

  return debounced;
}

/**
 * Immediately execute any pending debounced call.
 * Useful for cleanup/unmount to ensure final state is saved.
 */
export function flushDebounce<Args extends unknown[]>(
  fn: (...args: Args) => Promise<void> | void,
  debounced: (...args: Args) => void,
  lastArgs: Args | null,
) {
  if (lastArgs) {
    fn(...lastArgs);
  }
}
