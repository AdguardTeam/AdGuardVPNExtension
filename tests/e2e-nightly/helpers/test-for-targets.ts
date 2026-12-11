import { test } from 'vitest';

import { type E2ENightlyTargetId, getSelectedTarget } from '../targets';
import { logger } from '../utils/logger';

/**
 * Checks whether a test is skipped on the selected target.
 *
 * @param targetIds Targets the test runs on.
 * @param selectedTargetId Target selected for the current run.
 *
 * @returns True when the selected target is not in the list.
 */
export const isSkippedOnTarget = (
    targetIds: E2ENightlyTargetId[],
    selectedTargetId: E2ENightlyTargetId,
): boolean => {
    return !targetIds.includes(selectedTargetId);
};

/**
 * Returns a test function that runs only on the listed targets.
 *
 * @param targetIds Targets the test runs on.
 * @param reason Reason the test is skipped on the other targets.
 *
 * @returns Test function with the skip condition applied.
 */
export const testForTargets = (
    targetIds: E2ENightlyTargetId[],
    reason: string,
): ReturnType<typeof test.skipIf> => {
    const selectedTargetId = getSelectedTarget().id;
    const isSkipped = isSkippedOnTarget(targetIds, selectedTargetId);

    if (isSkipped) {
        logger.info(`[vpn.test-for-targets]: Skipped on ${selectedTargetId}: ${reason}`);
    }

    return test.skipIf(isSkipped);
};
