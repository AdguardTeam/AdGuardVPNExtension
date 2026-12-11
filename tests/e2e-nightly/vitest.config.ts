import path from 'node:path';

import { defineConfig } from 'vitest/config';

import { getReportDir, getSelectedTarget } from './targets';
import { SESSION_READY_TIMEOUT_MS, TEST_TIMEOUT_MS } from './utils/time-utils';

/**
 * How many times a failed test runs again. The tests open live websites and
 * drive a real browser, so a single failure is more often a stall of the
 * environment than a regression. A test that passes on the retry does not fail
 * the run.
 */
const FAILED_TEST_RETRIES = 1;

const reportDir = getReportDir(getSelectedTarget().id);

export default defineConfig({
    test: {
        environment: 'node',
        include: ['tests/e2e-nightly/**/*.vitest.ts'],
        fileParallelism: false,
        retry: FAILED_TEST_RETRIES,
        testTimeout: TEST_TIMEOUT_MS,
        hookTimeout: SESSION_READY_TIMEOUT_MS,
        setupFiles: ['allure-vitest/setup', './tests/e2e-nightly/setup.ts'],
        globalSetup: './tests/e2e-nightly/global-setup.ts',
        reporters: [
            'verbose',
            ['allure-vitest/reporter', { resultsDir: path.join(reportDir, 'allure-results') }],
            ['junit', { outputFile: path.join(reportDir, 'junit.xml') }],
        ],
    },
});
