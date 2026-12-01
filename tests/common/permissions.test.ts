import {
    vi,
    describe,
    beforeEach,
    it,
    expect,
} from 'vitest';

const { containsMock, requestMock } = vi.hoisted(() => ({
    containsMock: vi.fn(),
    requestMock: vi.fn(),
}));

vi.mock('webextension-polyfill', () => ({
    default: {
        permissions: {
            contains: containsMock,
            request: requestMock,
        },
    },
}));

const { isFirefoxMock } = vi.hoisted(() => ({ isFirefoxMock: vi.fn() }));

vi.mock('../../src/common/prefs', () => ({
    Prefs: { isFirefox: isFirefoxMock },
}));

vi.mock('../../src/common/logger', () => ({
    log: {
        error: vi.fn(),
        info: vi.fn(),
    },
}));

// eslint-disable-next-line import/first
import { Permissions } from '../../src/common/permissions';

describe('Permissions', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    describe('hasScriptingPermission', () => {
        it('checks the scripting permission', async () => {
            containsMock.mockResolvedValue(true);

            expect(await Permissions.hasScriptingPermission()).toBe(true);
            expect(containsMock).toHaveBeenCalledWith({ permissions: ['scripting'] });
        });

        it('returns false when the check fails', async () => {
            containsMock.mockRejectedValue(new Error('failed'));

            expect(await Permissions.hasScriptingPermission()).toBe(false);
        });
    });

    describe('isScriptingAvailable', () => {
        it('is always available on Firefox, where the permission is in the manifest', async () => {
            isFirefoxMock.mockReturnValue(true);
            containsMock.mockResolvedValue(false);

            expect(Permissions.isScriptingPermissionOptional()).toBe(false);
            expect(await Permissions.isScriptingAvailable()).toBe(true);
            expect(containsMock).not.toHaveBeenCalled();
        });

        it('depends on the granted optional permission on Chromium', async () => {
            isFirefoxMock.mockReturnValue(false);
            containsMock.mockResolvedValue(false);

            expect(Permissions.isScriptingPermissionOptional()).toBe(true);
            expect(await Permissions.isScriptingAvailable()).toBe(false);

            containsMock.mockResolvedValue(true);
            expect(await Permissions.isScriptingAvailable()).toBe(true);
        });
    });

    describe('requestScriptingPermission', () => {
        it('requests the scripting permission', async () => {
            requestMock.mockResolvedValue(true);

            expect(await Permissions.requestScriptingPermission()).toBe(true);
            expect(requestMock).toHaveBeenCalledWith({ permissions: ['scripting'] });
        });

        it('returns false when the user declines', async () => {
            requestMock.mockResolvedValue(false);

            expect(await Permissions.requestScriptingPermission()).toBe(false);
        });

        it('returns false when the request fails', async () => {
            requestMock.mockRejectedValue(new Error('Not a user gesture'));

            expect(await Permissions.requestScriptingPermission()).toBe(false);
        });
    });
});
