/**
 * Wraps a promise with a timeout and always clears the timer when settled.
 */
export const DEFAULT_FIRESTORE_TIMEOUT_MS = 15000;

export function withTimeout<R>(
  promise: Promise<R>,
  ms: number = DEFAULT_FIRESTORE_TIMEOUT_MS,
  timeoutMessage: string = "getDocs timeout"
): Promise<R> {
  let timerId: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<R>((_, reject) => {
    timerId = setTimeout(() => {
      reject(new Error(timeoutMessage));
    }, ms);
  });

  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
  });
}
