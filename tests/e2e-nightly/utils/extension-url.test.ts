import {
    afterEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';

import { E2E_NIGHTLY_TARGET_KEY, E2ENightlyTargetId } from '../targets';

import { buildExtensionUrl } from './extension-url';

afterEach(() => {
    vi.unstubAllEnvs();
});

describe('buildExtensionUrl', () => {
    it('builds a chrome-extension URL for the chrome target', () => {
        vi.stubEnv(E2E_NIGHTLY_TARGET_KEY, E2ENightlyTargetId.Chrome);

        expect(buildExtensionUrl('abcdefghijklmnopabcdefghijklmnop', 'popup.html'))
            .toBe('chrome-extension://abcdefghijklmnopabcdefghijklmnop/popup.html');
    });

    it('builds a moz-extension URL for the firefox target', () => {
        vi.stubEnv(E2E_NIGHTLY_TARGET_KEY, E2ENightlyTargetId.Firefox);

        expect(buildExtensionUrl('01234567-89ab-cdef-0123-456789abcdef', 'popup.html'))
            .toBe('moz-extension://01234567-89ab-cdef-0123-456789abcdef/popup.html');
    });
});
