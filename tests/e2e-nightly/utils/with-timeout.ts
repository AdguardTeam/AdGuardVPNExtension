/**
 * Rejects a promise if it does not settle before the timeout.
 *
 * Used by the E2E harness for commands that can hang without their own timeout
 * (geckodriver calls, Playwright `evaluate` probes), so a stalled page cannot
 * block a test until the Vitest timeout.
 *
 * @param promise Promise to guard.
 * @param timeoutMs Timeout in milliseconds.
 * @param message Timeout error message.
 *
 * @returns Original promise result.
 *
 * @throws Error with the given message when the promise does not settle in time.
 */
export const withTimeout = async <T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> => {
    let timeoutId!: ReturnType<typeof setTimeout>;

    const timeoutPromise = new Promise<never>((resolve, reject): void => {
        timeoutId = setTimeout((): void => {
            reject(new Error(message));
        }, timeoutMs);
    });

    try {
        return await Promise.race([promise, timeoutPromise]);
    } finally {
        clearTimeout(timeoutId);
    }
};
