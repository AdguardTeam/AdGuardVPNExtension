import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';

import { E2EEnvKey } from '../env';
import { E2E_NIGHTLY_TARGET_KEY } from '../targets';

import { buildBugReportLabel, buildBugReportMessage } from './bug-report';

const RUN_ID = 'run-42';

const BUG_REPORT_TEXT = 'bug report text';

beforeEach(() => {
    vi.stubEnv(E2E_NIGHTLY_TARGET_KEY, 'chrome');
    vi.stubEnv(E2EEnvKey.RunId, RUN_ID);
    vi.stubEnv(E2EEnvKey.BugReportText, BUG_REPORT_TEXT);
});

afterEach(() => {
    vi.unstubAllEnvs();
});

describe('buildBugReportLabel', () => {
    it('builds the label from the run id, the target and the test id', () => {
        expect(buildBugReportLabel('4687')).toBe(`e2e-${RUN_ID}-chrome-4687`);
    });
});

describe('buildBugReportMessage', () => {
    it('appends the label to the bug report text', () => {
        expect(buildBugReportMessage('4685')).toBe(`${BUG_REPORT_TEXT} e2e-${RUN_ID}-chrome-4685`);
    });
});
