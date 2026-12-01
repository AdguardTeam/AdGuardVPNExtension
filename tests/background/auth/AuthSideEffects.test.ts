import {
    vi,
    describe,
    it,
    expect,
    beforeEach,
    afterEach,
} from 'vitest';

import { AuthSideEffects } from '../../../src/background/authSideEffects/AuthSideEffects';
import { NotificationType } from '../../../src/background/notifications';
import { translator } from '../../../src/common/translator';

vi.mock('../../../src/common/translator', () => ({
    translator: {
        getMessage: vi.fn(),
    },
}));

vi.mock('../../../src/background/browserApi/runtime', () => ({
    getUrl: vi.fn().mockImplementation((path: string) => `chrome-extension://test${path}`),
}));

const MOCK_FORWARDER_DOMAIN = 'forwarder.adguard.com';
const MOCK_TRANSLATION_STRING = 'test-translation-string';

const notifierMock = {
    addSpecifiedListener: vi.fn(),
    types: {
        WEB_AUTH_FLOW_AUTHENTICATED: 'event.web.auth.flow.authenticated',
    },
};

const notificationsMock = {
    create: vi.fn(),
};

const updateServiceMock = {
    isFirstRun: true,
};

const forwarderMock = {
    updateAndGetDomain: vi.fn().mockResolvedValue(MOCK_FORWARDER_DOMAIN),
};

const tabsMock = {
    openTab: vi.fn(),
};

const endpointsServiceMock = {
    getLocationsFromServer: vi.fn(),
};

const actionPopupMock = {
    open: vi.fn(),
};

const translatorGetMessageSpy = vi.spyOn(translator, 'getMessage').mockReturnValue(MOCK_TRANSLATION_STRING);

describe('AuthSideEffects', () => {
    let authSideEffects: AuthSideEffects;

    beforeEach(() => {
        authSideEffects = new AuthSideEffects({
            // @ts-expect-error - partially implemented
            notifier: notifierMock,
            notifications: notificationsMock,
            // @ts-expect-error - partially implemented
            updateService: updateServiceMock,
            // @ts-expect-error - partially implemented
            forwarder: forwarderMock,
            // @ts-expect-error - partially implemented
            tabs: tabsMock,
            // @ts-expect-error - partially implemented
            endpoints: endpointsServiceMock,
            actionPopup: actionPopupMock,
        });
    });

    afterEach(() => {
        vi.clearAllMocks();
        updateServiceMock.isFirstRun = true;
    });

    describe('Web auth flow authentication', () => {
        it('init - should properly attach listener', () => {
            // Init
            authSideEffects.init();

            // Should attach listener
            expect(notifierMock.addSpecifiedListener).toHaveBeenCalledTimes(1);
            expect(notifierMock.addSpecifiedListener).toHaveBeenCalledWith(
                notifierMock.types.WEB_AUTH_FLOW_AUTHENTICATED,
                expect.any(Function),
            );
        });

        it('should wait for the dependencies before handling the event', async () => {
            // Save provided callback
            let savedCallback: () => Promise<void>;
            notifierMock.addSpecifiedListener.mockImplementationOnce((_, callback) => {
                savedCallback = callback;
            });

            // Init
            authSideEffects.init();

            // The event arrives before the init chain has finished
            const handlingPromise = savedCallback!();

            // Let the handler run up to the dependency wait
            await new Promise((resolve) => { setTimeout(resolve, 0); });

            // Nothing should happen until the dependencies are ready
            expect(tabsMock.openTab).toHaveBeenCalledTimes(0);

            // The init chain finishes
            authSideEffects.markDependenciesReady();
            await handlingPromise;

            // Should handle the event once the dependencies are ready
            expect(tabsMock.openTab).toHaveBeenCalledTimes(1);
        });

        it('should properly notify and open compare page on first run', async () => {
            // Save provided callback
            let savedCallback: () => Promise<void>;
            notifierMock.addSpecifiedListener.mockImplementationOnce((_, callback) => {
                savedCallback = callback;
            });

            // Init
            authSideEffects.init();
            authSideEffects.markDependenciesReady();

            // Callback should be passed
            expect(savedCallback!).toBeDefined();

            // Simulate event firing
            await savedCallback!();

            // Should translate
            expect(translatorGetMessageSpy).toHaveBeenCalledTimes(1);
            expect(translatorGetMessageSpy).toHaveBeenCalledWith(expect.any(String));

            // Should notify user
            expect(notificationsMock.create).toHaveBeenCalledTimes(1);
            expect(notificationsMock.create).toHaveBeenCalledWith({
                message: MOCK_TRANSLATION_STRING,
                notificationType: NotificationType.FirstAuth,
            });

            // Should update and get forwarder domain
            expect(forwarderMock.updateAndGetDomain).toHaveBeenCalledTimes(1);

            // Should open compare page
            expect(tabsMock.openTab).toHaveBeenCalledTimes(1);
            expect(tabsMock.openTab).toHaveBeenCalledWith(expect.stringContaining(MOCK_FORWARDER_DOMAIN));

            expect(actionPopupMock.open).toHaveBeenCalledTimes(1);

            // The popup has to be opened after the tab: activating a tab closes an opened popup
            expect(actionPopupMock.open.mock.invocationCallOrder[0])
                .toBeGreaterThan(tabsMock.openTab.mock.invocationCallOrder[0]);
        });

        it('should open success auth page on subsequent runs', async () => {
            // Simulate subsequent run
            updateServiceMock.isFirstRun = false;

            // Save provided callback
            let savedCallback: () => Promise<void>;
            notifierMock.addSpecifiedListener.mockImplementationOnce((_, callback) => {
                savedCallback = callback;
            });

            // Init
            authSideEffects.init();
            authSideEffects.markDependenciesReady();

            // Callback should be passed
            expect(savedCallback!).toBeDefined();

            // Simulate event firing
            await savedCallback!();

            // Should not notify user
            expect(notificationsMock.create).toHaveBeenCalledTimes(0);

            // Should not open compare page
            expect(tabsMock.openTab).toHaveBeenCalledTimes(1);
            expect(tabsMock.openTab).toHaveBeenCalledWith('chrome-extension://test/success-auth.html');

            expect(actionPopupMock.open).toHaveBeenCalledTimes(1);

            // The popup has to be opened after the tab: activating a tab closes an opened popup
            expect(actionPopupMock.open.mock.invocationCallOrder[0])
                .toBeGreaterThan(tabsMock.openTab.mock.invocationCallOrder[0]);
        });

        it('should open the popup only after the compare page tab is opened', async () => {
            updateServiceMock.isFirstRun = true;

            let resolveOpenTab: () => void = () => {};
            tabsMock.openTab.mockImplementationOnce(() => new Promise<void>((resolve) => {
                resolveOpenTab = () => resolve();
            }));

            let savedCallback: () => Promise<void>;
            notifierMock.addSpecifiedListener.mockImplementationOnce((_, callback) => {
                savedCallback = callback;
            });

            authSideEffects.init();
            authSideEffects.markDependenciesReady();

            const handlingPromise = savedCallback!();

            // Let the handler reach the pending tab opening
            await new Promise((resolve) => { setTimeout(resolve, 0); });
            expect(tabsMock.openTab).toHaveBeenCalledTimes(1);
            // The pending tab has to be the compare page, otherwise this is the other branch
            expect(tabsMock.openTab).toHaveBeenCalledWith(expect.stringContaining(MOCK_FORWARDER_DOMAIN));

            // The popup must wait for the tab, otherwise activating the tab closes it again
            expect(actionPopupMock.open).toHaveBeenCalledTimes(0);

            resolveOpenTab();
            await handlingPromise;

            expect(actionPopupMock.open).toHaveBeenCalledTimes(1);
        });

        it('should open the popup only after the success page tab is opened', async () => {
            updateServiceMock.isFirstRun = false;

            // The tab is still being opened, so activation cannot have happened yet
            let resolveOpenTab: () => void = () => {};
            tabsMock.openTab.mockImplementationOnce(() => new Promise<void>((resolve) => {
                resolveOpenTab = () => resolve();
            }));

            let savedCallback: () => Promise<void>;
            notifierMock.addSpecifiedListener.mockImplementationOnce((_, callback) => {
                savedCallback = callback;
            });

            authSideEffects.init();
            authSideEffects.markDependenciesReady();

            const handlingPromise = savedCallback!();

            // Let the handler reach the pending tab opening
            await new Promise((resolve) => { setTimeout(resolve, 0); });
            expect(tabsMock.openTab).toHaveBeenCalledTimes(1);

            // The popup must wait for the tab, otherwise activating the tab closes it again
            expect(actionPopupMock.open).toHaveBeenCalledTimes(0);

            resolveOpenTab();
            await handlingPromise;

            expect(actionPopupMock.open).toHaveBeenCalledTimes(1);
        });

        it('should open the popup even when the success page cannot be opened', async () => {
            updateServiceMock.isFirstRun = false;
            tabsMock.openTab.mockRejectedValueOnce(new Error('Cannot open tab'));

            let savedCallback: () => Promise<void>;
            notifierMock.addSpecifiedListener.mockImplementationOnce((_, callback) => {
                savedCallback = callback;
            });

            authSideEffects.init();
            authSideEffects.markDependenciesReady();

            // The tab failure stays a failure, but it must not swallow the result surface
            await expect(savedCallback!()).rejects.toThrow('Cannot open tab');
            expect(actionPopupMock.open).toHaveBeenCalledTimes(1);
        });
    });
});
