import {
    vi,
    describe,
    it,
    expect,
    beforeEach,
    afterEach,
} from 'vitest';

import { actionPopup } from '../../src/common/actionPopup';
import { log } from '../../src/common/logger';

const { openPopupMock, actionMock } = vi.hoisted(() => ({
    openPopupMock: vi.fn(),
    actionMock: {} as { openPopup?: () => Promise<void> },
}));

vi.mock('webextension-polyfill', () => ({
    default: {
        action: actionMock,
    },
}));

vi.mock('../../src/common/logger', () => ({
    log: {
        debug: vi.fn(),
        error: vi.fn(),
    },
}));

describe('ActionPopup', () => {
    beforeEach(() => {
        actionMock.openPopup = openPopupMock;
    });

    afterEach(() => {
        vi.clearAllMocks();
        delete actionMock.openPopup;
    });

    it('should open the popup without arguments', async () => {
        await actionPopup.open();

        // No arguments: the popup can only be shown in the focused window
        expect(openPopupMock).toHaveBeenCalledTimes(1);
        expect(openPopupMock).toHaveBeenCalledWith();
    });

    it('should swallow an open failure', async () => {
        // The browser rejects when the window is not focused or the popup is already open
        openPopupMock.mockRejectedValueOnce(new Error('Could not find an active browser window.'));

        await expect(actionPopup.open()).resolves.toBeUndefined();
    });

    it('should do nothing when the API is not available', async () => {
        // Only a browser without the method at all: Chromium before 118. Elsewhere the method
        // exists and the refusal goes to the catch above.
        delete actionMock.openPopup;

        await expect(actionPopup.open()).resolves.toBeUndefined();

        expect(openPopupMock).toHaveBeenCalledTimes(0);
        // A missing capability is reported as unavailable, not as a failed call
        expect(log.debug).toHaveBeenCalledWith('[vpn.ActionPopup.open]: browser.action.openPopup is not available');
    });
});
