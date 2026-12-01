import React from 'react';

import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
    afterEach,
} from 'vitest';
import { render, cleanup } from '@testing-library/react';

const handleAnimationEnd = vi.hoisted(() => vi.fn());

const settingsStoreBox = vi.hoisted(() => ({
    value: {
        appearanceTheme: 'Light',
        systemTheme: 'Light',
        animationState: 'vpnConnecting',
        setAnimationState: vi.fn(),
        handleAnimationEnd,
    },
}));

vi.mock('../../../../../src/popup/stores', () => ({
    rootStore: React.createContext({
        get settingsStore() {
            return settingsStoreBox.value;
        },
    }),
}));

// eslint-disable-next-line import/first
import {
    BackgroundAnimationCommon,
} from '../../../../../src/popup/components/Settings/BackgroundAnimation/BackgroundAnimationCommon';

describe('BackgroundAnimationCommon', () => {
    beforeEach(() => {
        // jsdom has no canvas implementation; the component skips the video then.
        vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    });

    afterEach(() => {
        cleanup();
        handleAnimationEnd.mockClear();
        vi.restoreAllMocks();
    });

    it('should finish a transition when the screen is unmounted', () => {
        // The video is gone with the screen, so its end event never comes.
        const { unmount } = render(<BackgroundAnimationCommon />);

        unmount();

        expect(handleAnimationEnd).toHaveBeenCalledTimes(1);
    });
});
