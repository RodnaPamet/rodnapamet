/** Waits before another try. Answers whether the browser knew that it had no connection. */
export type Rest = (milliseconds: number, signal: AbortSignal) => Promise<boolean>;

/** Some browsers say that there is no connection although there is one, so we try now and then. */
export const WITHOUT_CONNECTION = 60 * 1000;

/** Ends at once when the connection is back, or when nobody waits for the file any more. */
export const rest: Rest = (milliseconds, signal) =>
  new Promise((resolve) => {
    const isOffline = !navigator.onLine;
    const over = () => {
      clearTimeout(timer);
      window.removeEventListener('online', over);
      signal.removeEventListener('abort', over);
      resolve(isOffline);
    };
    const timer = setTimeout(over, isOffline ? WITHOUT_CONNECTION : milliseconds);
    window.addEventListener('online', over);
    signal.addEventListener('abort', over);
    if (signal.aborted) over();
  });
