import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';

import { E2E_NIGHTLY_TARGET_KEY, E2ENightlyTargetId } from '../targets';

import { isSkippedOnTarget, testForTargets } from './test-for-targets';

const mocks = vi.hoisted(() => ({
    loggerInfo: vi.fn(),
}));

vi.mock('../utils/logger', () => ({
    logger: {
        info: mocks.loggerInfo,
    },
}));

beforeEach(() => {
    mocks.loggerInfo.mockReset();
});

afterEach(() => {
    vi.unstubAllEnvs();
});

describe('isSkippedOnTarget', () => {
    it('runs the test on a listed target', () => {
        expect(isSkippedOnTarget(
            [E2ENightlyTargetId.Chrome, E2ENightlyTargetId.Firefox],
            E2ENightlyTargetId.Firefox,
        )).toBe(false);
    });

    it('skips the test on a target that is not listed', () => {
        expect(isSkippedOnTarget(
            [E2ENightlyTargetId.Chrome],
            E2ENightlyTargetId.Firefox,
        )).toBe(true);
    });
});

describe('testForTargets', () => {
    it('logs the reason when the selected target is not listed', () => {
        vi.stubEnv(E2E_NIGHTLY_TARGET_KEY, E2ENightlyTargetId.Firefox);

        testForTargets([E2ENightlyTargetId.Chrome], 'reason text');

        expect(mocks.loggerInfo).toHaveBeenCalledTimes(1);
        expect(mocks.loggerInfo).toHaveBeenCalledWith('[vpn.test-for-targets]: Skipped on firefox: reason text');
    });

    it('logs nothing when the selected target is listed', () => {
        vi.stubEnv(E2E_NIGHTLY_TARGET_KEY, E2ENightlyTargetId.Chrome);

        testForTargets([E2ENightlyTargetId.Chrome, E2ENightlyTargetId.Firefox], 'reason text');

        expect(mocks.loggerInfo).not.toHaveBeenCalled();
    });
});
