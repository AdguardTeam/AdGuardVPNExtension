import {
    describe,
    expect,
    it,
    vi,
} from 'vitest';

import { replaceExactlyOnce } from './firefox-patch';

vi.mock('playwright', () => ({
    firefox: {
        executablePath: (): string => '',
    },
}));

describe('replaceExactlyOnce', () => {
    it('replaces the single occurrence of the needle', () => {
        expect(replaceExactlyOnce('lock marionette', 'marionette', 'juggler', 'playwright.cfg'))
            .toBe('lock juggler');
    });

    it('throws an incompatible-build error when the needle is missing', () => {
        const fileLabel = 'omni.ja:modules/addons/AddonSettings.sys.mjs';

        expect(() => replaceExactlyOnce('nothing to patch', 'needle', 'replacement', fileLabel))
            .toThrow(`${fileLabel}`);
        expect(() => replaceExactlyOnce('nothing to patch', 'needle', 'replacement', fileLabel))
            .toThrow('incompatible with this Playwright Firefox build');
    });

    it('throws an incompatible-build error when the needle occurs more than once', () => {
        expect(() => replaceExactlyOnce('needle and needle', 'needle', 'replacement', 'playwright.cfg'))
            .toThrow('incompatible with this Playwright Firefox build');
    });
});
