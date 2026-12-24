import "server-only";

/** Waits for `work`, but not longer than `milliseconds`: then it rejects with `timeoutError()`. The work itself may go on. */
export const withTimeLimit = async <T>(
  work: Promise<T>,
  milliseconds: number,
  timeoutError: () => Error,
): Promise<T> => {
  const timer: { id?: NodeJS.Timeout } = {};
  const limit = new Promise<never>((_resolve, reject) => {
    timer.id = setTimeout(() => reject(timeoutError()), milliseconds);
  });
  try {
    return await Promise.race([work, limit]);
  } finally {
    clearTimeout(timer.id);
  }
};
