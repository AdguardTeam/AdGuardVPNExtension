import path from 'node:path';

import {
    afterEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';

import { E2E_NIGHTLY_TARGET_KEY, E2ENightlyTargetId } from '../targets';

import { getAttachmentPath, getDownloadDir, getScreenshotsDir } from './test-utils';

describe('getScreenshotsDir', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('places failure screenshots under the report directory of the selected target', () => {
        vi.stubEnv(E2E_NIGHTLY_TARGET_KEY, E2ENightlyTargetId.Chrome);

        expect(getScreenshotsDir())
            .toBe(path.join('tests-reports', 'e2e-nightly', 'chrome', 'screenshots'));
    });
});

describe('getAttachmentPath', () => {
    it('resolves an attachment inside tests/e2e-nightly/attachments', () => {
        expect(getAttachmentPath('example.txt'))
            .toBe(path.resolve('tests/e2e-nightly/attachments', 'example.txt'));
    });
});

describe('getDownloadDir', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('places downloads under the report directory of the target', () => {
        vi.stubEnv(E2E_NIGHTLY_TARGET_KEY, E2ENightlyTargetId.Chrome);

        expect(getDownloadDir('exclusions'))
            .toBe(path.resolve('tests-reports', 'e2e-nightly', 'chrome', 'downloads', 'exclusions'));
    });
});
