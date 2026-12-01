import {
    vi,
    describe,
    beforeEach,
    it,
    expect,
} from 'vitest';

const {
    isFirefoxMock,
    getRegisteredContentScriptsMock,
    registerContentScriptsMock,
    updateContentScriptsMock,
    unregisterContentScriptsMock,
    onPermissionsAddedAddListenerMock,
    onPermissionsRemovedAddListenerMock,
    hasScriptingPermissionMock,
    includesScriptingPermissionMock,
    getActiveProfileSettingsMock,
    logErrorMock,
} = vi.hoisted(() => ({
    isFirefoxMock: vi.fn(),
    getRegisteredContentScriptsMock: vi.fn(),
    registerContentScriptsMock: vi.fn(),
    updateContentScriptsMock: vi.fn(),
    unregisterContentScriptsMock: vi.fn(),
    onPermissionsAddedAddListenerMock: vi.fn(),
    onPermissionsRemovedAddListenerMock: vi.fn(),
    hasScriptingPermissionMock: vi.fn(),
    includesScriptingPermissionMock: vi.fn(),
    getActiveProfileSettingsMock: vi.fn(),
    logErrorMock: vi.fn(),
}));

vi.mock('webextension-polyfill', () => ({
    default: {
        scripting: {
            getRegisteredContentScripts: getRegisteredContentScriptsMock,
            registerContentScripts: registerContentScriptsMock,
            updateContentScripts: updateContentScriptsMock,
            unregisterContentScripts: unregisterContentScriptsMock,
        },
        permissions: {
            onAdded: {
                addListener: onPermissionsAddedAddListenerMock,
            },
            onRemoved: {
                addListener: onPermissionsRemovedAddListenerMock,
            },
        },
    },
}));

vi.mock('../../../src/common/permissions', () => ({
    Permissions: {
        hasScriptingPermission: hasScriptingPermissionMock,
        includesScriptingPermission: includesScriptingPermissionMock,
        isScriptingPermissionOptional: () => !isFirefoxMock(),
        isScriptingAvailable: async () => isFirefoxMock() || hasScriptingPermissionMock(),
    },
}));

vi.mock('../../../src/background/profiles', () => ({
    profilesService: {
        getActiveProfileSettings: getActiveProfileSettingsMock,
    },
}));

// eslint-disable-next-line import/first
import {
    type geoSpoofingContentScriptRegistrar as geoSpoofingContentScriptRegistrarType,
} from '../../../src/background/geoSpoofing/contentScriptRegistrar';

vi.mock('../../../src/background/geoSpoofing/dependenciesReady', () => ({
    geoSpoofingDependenciesReady: Promise.resolve(),
}));

vi.mock('../../../src/common/prefs', () => ({
    Prefs: {
        isFirefox: isFirefoxMock,
    },
}));

vi.mock('../../../src/common/logger', () => ({
    log: {
        error: logErrorMock,
        info: vi.fn(),
        debug: vi.fn(),
    },
}));

type Registrar = typeof geoSpoofingContentScriptRegistrarType;

/**
 * Loads a fresh registrar module, because it remembers whether the browser
 * rejected `matchOriginAsFallback`.
 *
 * @returns Registrar.
 */
const loadRegistrar = async (): Promise<Registrar> => {
    vi.resetModules();
    const module = await vi.importActual<{ geoSpoofingContentScriptRegistrar: Registrar }>(
        '../../../src/background/geoSpoofing/contentScriptRegistrar',
    );
    return module.geoSpoofingContentScriptRegistrar;
};

/**
 * Flushes pending promise callbacks.
 *
 * @returns Promise resolved after queued microtasks run.
 */
const flushPromises = (): Promise<void> => new Promise((resolve) => {
    setTimeout(resolve, 0);
});

const MAIN_REGISTRATION = {
    id: 'geo-spoofing-main',
    js: ['geo-spoofing-main.js'],
    matches: ['http://*/*', 'https://*/*'],
    allFrames: true,
    runAt: 'document_start',
    world: 'MAIN',
    persistAcrossSessions: true,
    matchOriginAsFallback: true,
};

const BRIDGE_REGISTRATION = {
    id: 'geo-spoofing-bridge',
    js: ['geo-spoofing-bridge.js'],
    matches: ['http://*/*', 'https://*/*'],
    allFrames: true,
    runAt: 'document_start',
    persistAcrossSessions: true,
    matchOriginAsFallback: true,
};

const FIREFOX_REGISTRATION = {
    id: 'geo-spoofing-firefox',
    js: ['geo-spoofing-firefox.js'],
    matches: ['http://*/*', 'https://*/*'],
    allFrames: true,
    runAt: 'document_start',
    persistAcrossSessions: true,
    matchOriginAsFallback: true,
};

describe('geoSpoofingContentScriptRegistrar', () => {
    let registrar: Registrar;

    beforeEach(async () => {
        vi.clearAllMocks();
        isFirefoxMock.mockReturnValue(false);
        hasScriptingPermissionMock.mockResolvedValue(true);
        includesScriptingPermissionMock.mockImplementation(
            (permissions: { permissions?: string[] }) => !!permissions.permissions?.includes('scripting'),
        );
        getActiveProfileSettingsMock.mockReturnValue({ geoSpoofingEnabled: true });
        unregisterContentScriptsMock.mockResolvedValue(undefined);
        getRegisteredContentScriptsMock.mockResolvedValue([]);
        registerContentScriptsMock.mockResolvedValue(undefined);
        updateContentScriptsMock.mockResolvedValue(undefined);
        registrar = await loadRegistrar();
    });

    describe('sync', () => {
        it('registers the MAIN-world script and the bridge while the setting is on', async () => {
            await registrar.sync();

            expect(updateContentScriptsMock).not.toHaveBeenCalled();
            expect(registerContentScriptsMock).toHaveBeenCalledWith([MAIN_REGISTRATION, BRIDGE_REGISTRATION]);
        });

        it('registers only the Firefox script on Firefox, without the permission check', async () => {
            isFirefoxMock.mockReturnValue(true);
            hasScriptingPermissionMock.mockResolvedValue(false);

            await registrar.sync();

            expect(registerContentScriptsMock).toHaveBeenCalledWith([FIREFOX_REGISTRATION]);
            expect(hasScriptingPermissionMock).not.toHaveBeenCalled();
        });

        it('updates registered scripts and registers the missing ones', async () => {
            getRegisteredContentScriptsMock.mockResolvedValue([{ id: 'geo-spoofing-main' }]);

            await registrar.sync();

            expect(updateContentScriptsMock).toHaveBeenCalledWith([MAIN_REGISTRATION]);
            expect(registerContentScriptsMock).toHaveBeenCalledWith([BRIDGE_REGISTRATION]);
        });

        it('does not rewrite registrations that are already up to date', async () => {
            getRegisteredContentScriptsMock.mockResolvedValue([MAIN_REGISTRATION, BRIDGE_REGISTRATION]);

            await registrar.sync();

            expect(updateContentScriptsMock).not.toHaveBeenCalled();
            expect(registerContentScriptsMock).not.toHaveBeenCalled();
        });

        it('updates a registration that differs from the desired one', async () => {
            getRegisteredContentScriptsMock.mockResolvedValue([
                { ...MAIN_REGISTRATION, matches: ['<all_urls>'] },
                BRIDGE_REGISTRATION,
            ]);

            await registrar.sync();

            expect(updateContentScriptsMock).toHaveBeenCalledWith([MAIN_REGISTRATION]);
        });

        it('unregisters the scripts while the setting is off', async () => {
            getActiveProfileSettingsMock.mockReturnValue({ geoSpoofingEnabled: false });
            getRegisteredContentScriptsMock.mockResolvedValue([
                { id: 'geo-spoofing-main' },
                { id: 'geo-spoofing-bridge' },
            ]);

            await registrar.sync();

            expect(registerContentScriptsMock).not.toHaveBeenCalled();
            expect(unregisterContentScriptsMock).toHaveBeenCalledWith({
                ids: ['geo-spoofing-main', 'geo-spoofing-bridge'],
            });
        });

        it('does nothing when the setting is off and nothing is registered', async () => {
            getActiveProfileSettingsMock.mockReturnValue({ geoSpoofingEnabled: false });

            await registrar.sync();

            expect(unregisterContentScriptsMock).not.toHaveBeenCalled();
            expect(registerContentScriptsMock).not.toHaveBeenCalled();
        });

        it('unregisters the scripts when the scripting permission is missing', async () => {
            hasScriptingPermissionMock.mockResolvedValue(false);
            getRegisteredContentScriptsMock.mockResolvedValue([{ id: 'geo-spoofing-main' }]);

            await registrar.sync();

            expect(registerContentScriptsMock).not.toHaveBeenCalled();
            expect(unregisterContentScriptsMock).toHaveBeenCalledWith({ ids: ['geo-spoofing-main'] });
        });

        it('retries without matchOriginAsFallback when the browser rejects it', async () => {
            registerContentScriptsMock.mockRejectedValueOnce(new Error('Unexpected property matchOriginAsFallback'));

            await registrar.sync();

            expect(registerContentScriptsMock).toHaveBeenCalledTimes(2);
            const [[fallbackRegistrations]] = registerContentScriptsMock.mock.calls.slice(1);
            fallbackRegistrations.forEach((registration: object) => {
                expect(registration).not.toHaveProperty('matchOriginAsFallback');
            });

            // The rejection is remembered: later syncs skip the failing attempt.
            registerContentScriptsMock.mockClear();
            await registrar.sync();
            expect(registerContentScriptsMock).toHaveBeenCalledTimes(1);
            expect(registerContentScriptsMock.mock.calls[0][0][0]).not.toHaveProperty('matchOriginAsFallback');
        });

        it('keeps matchOriginAsFallback after an unrelated failure', async () => {
            registerContentScriptsMock.mockRejectedValueOnce(new Error('Quota exceeded'));

            await registrar.sync();
            expect(registerContentScriptsMock).toHaveBeenCalledTimes(1);

            registerContentScriptsMock.mockClear();
            await registrar.sync();
            expect(registerContentScriptsMock.mock.calls[0][0][0]).toHaveProperty('matchOriginAsFallback', true);
        });

        it('logs and swallows errors', async () => {
            const error = new Error('boom');
            registerContentScriptsMock.mockRejectedValue(error);

            await expect(registrar.sync()).resolves.toBeUndefined();

            expect(logErrorMock).toHaveBeenCalledWith(
                '[vpn.contentScriptRegistrar]: Failed to sync content scripts',
                error,
            );
        });

        it('runs concurrent syncs one after another', async () => {
            const order: string[] = [];
            getRegisteredContentScriptsMock.mockImplementation(async () => {
                order.push('read');
                await flushPromises();
                order.push('read-done');
                return [];
            });

            await Promise.all([registrar.sync(), registrar.sync()]);

            expect(order).toEqual(['read', 'read-done', 'read', 'read-done']);
        });
    });

    describe('init', () => {
        it('does nothing on Firefox', () => {
            isFirefoxMock.mockReturnValue(true);

            registrar.init();

            expect(onPermissionsAddedAddListenerMock).not.toHaveBeenCalled();
        });

        it('registers the event listeners synchronously without registering scripts', () => {
            registrar.init();

            expect(onPermissionsAddedAddListenerMock).toHaveBeenCalledTimes(1);
            expect(onPermissionsRemovedAddListenerMock).toHaveBeenCalledTimes(1);
            expect(registerContentScriptsMock).not.toHaveBeenCalled();
        });

        it('syncs once scripting is granted', async () => {
            registrar.init();
            const [[listener]] = onPermissionsAddedAddListenerMock.mock.calls;

            listener({ permissions: ['tabs'] });
            await flushPromises();
            expect(registerContentScriptsMock).not.toHaveBeenCalled();

            listener({ permissions: ['scripting'] });
            await flushPromises();
            expect(registerContentScriptsMock).toHaveBeenCalledTimes(1);
        });

        it('syncs once scripting is revoked', async () => {
            hasScriptingPermissionMock.mockResolvedValue(false);
            getRegisteredContentScriptsMock.mockResolvedValue([{ id: 'geo-spoofing-main' }]);
            registrar.init();
            const [[listener]] = onPermissionsRemovedAddListenerMock.mock.calls;

            listener({ origins: ['<all_urls>'] });
            await flushPromises();
            expect(unregisterContentScriptsMock).not.toHaveBeenCalled();

            listener({ permissions: ['scripting'] });
            await flushPromises();
            expect(unregisterContentScriptsMock).toHaveBeenCalledWith({ ids: ['geo-spoofing-main'] });
        });
    });
});
