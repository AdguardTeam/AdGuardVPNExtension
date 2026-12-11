import { logger } from '../utils/logger';

/**
 * A cleanup step that runs after the test body.
 */
export type CleanupStep = () => Promise<void>;

/**
 * Converts a caught value to an Error.
 *
 * @param error Caught value.
 *
 * @returns The same error or a new one built from the value.
 */
const toError = (error: unknown): Error => {
    return error instanceof Error ? error : new Error(String(error));
};

/**
 * Runs a test body and then every cleanup step, in order, whatever the body did.
 *
 * The tests of a run share one browser, so state a test leaves behind breaks
 * the next one. A failed body keeps its own error and a failed cleanup step is
 * only logged; a passed body fails with the first cleanup error, so leftover
 * state never hides behind a green test.
 *
 * @param body Test body.
 * @param cleanupSteps Cleanup steps; each runs even when an earlier one fails.
 *
 * @throws The body error when the body failed, otherwise the first cleanup
 * error.
 */
export const runWithCleanup = async (body: CleanupStep, ...cleanupSteps: CleanupStep[]): Promise<void> => {
    let bodyError: Error | null = null;

    try {
        await body();
    } catch (error: unknown) {
        bodyError = toError(error);
    }

    let cleanupError: Error | null = null;

    // eslint-disable-next-line no-restricted-syntax
    for (const step of cleanupSteps) {
        try {
            // eslint-disable-next-line no-await-in-loop
            await step();
        } catch (error: unknown) {
            const stepError = toError(error);
            logger.warn(`[vpn.run-with-cleanup]: Cleanup failed: ${stepError.message}`);
            cleanupError = cleanupError ?? stepError;
        }
    }

    if (bodyError) {
        throw bodyError;
    }

    if (cleanupError) {
        throw cleanupError;
    }
};
