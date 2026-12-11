import { afterEach } from 'vitest';

import { session } from './suite-session';
import { logger } from './utils/logger';
import { captureAllPages } from './utils/test-utils';

afterEach(async (testContext) => {
    if (testContext.task.result?.state !== 'fail' || !session.isBrowserAlive) {
        return;
    }

    try {
        await captureAllPages(session.context, testContext.task.name, 'error');
    } catch (error) {
        logger.error(
            '[vpn.setup]: Failed to capture the failure screenshots: '
            + `${error instanceof Error ? error.message : String(error)}`,
        );
    }
});
