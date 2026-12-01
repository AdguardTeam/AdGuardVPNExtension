import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
    afterEach,
} from 'vitest';

import { DesktopAppPromoService } from '../../src/background/desktopAppPromo/desktopAppPromoService';
import { Prefs } from '../../src/common/prefs';
import { ConnectivityStateType } from '../../src/common/connectivityState';
import { ConnectivityEventType } from '../../src/background/connectivity/connectivityService';
import { type ConnectivityStateChangeEvent } from '../../src/background/connectivity';
import {
    DEFAULT_DESKTOP_APP_PROMO_STATE,
    DESKTOP_APP_PROMO_DIALOG_CONNECTIONS,
    DESKTOP_APP_PROMO_INDICATOR_CONNECTIONS,
    DownloadAppDialogAction,
    isDesktopAppPromoIndicatorActive,
} from '../../src/common/desktopAppPromo';

const STATE_KEY = 'desktop.app.promo.state';

/**
 * Creates a storage mock that remembers what was written.
 *
 * @returns Storage mock.
 */
const createStorageMock = () => {
    const data = new Map<string, unknown>();

    return {
        data,
        get: vi.fn(async (key: string) => data.get(key) ?? null),
        set: vi.fn(async (key: string, value: unknown) => {
            data.set(key, value);
        }),
    };
};

const CONNECTIVITY_EVENT = 'event.connectivity.state.changed';

/**
 * Creates a notifier mock that exposes the registered connectivity listener.
 *
 * @returns Notifier mock and helpers to emit connectivity state changes.
 */
const createNotifierMock = () => {
    let listener: ((state: ConnectivityStateChangeEvent) => Promise<void>) | null = null;

    const notifier = {
        addSpecifiedListener: vi.fn((_type: string, handler: () => Promise<void>) => {
            // @ts-ignore - the handler signature is narrowed by the event type
            listener = handler;
            return 'listener-id';
        }),
        removeListener: vi.fn((id: string) => {
            if (id === 'listener-id') {
                listener = null;
            }
        }),
        notifyListeners: vi.fn(),
        types: {
            CONNECTIVITY_STATE_CHANGED: CONNECTIVITY_EVENT,
            SHOW_DOWNLOAD_APP_MODAL: 'event.show.download.app.modal',
            DESKTOP_APP_PROMO_STATUS_UPDATED: 'event.desktop.app.promo.status.updated',
        },
    };

    return {
        notifier,
        emit: async (state: ConnectivityStateChangeEvent): Promise<void> => {
            await listener?.(state);
        },

        /**
         * Emits the state changes of a connection initiated by the user.
         */
        emitConnection: async (): Promise<void> => {
            await listener?.({
                value: ConnectivityStateType.ConnectingIdle,
                event: ConnectivityEventType.ConnectBtnPressed,
            });
            await listener?.({
                value: ConnectivityStateType.Connected,
                event: ConnectivityEventType.ConnectionSuccess,
            });
        },
        hasListener: (): boolean => listener !== null,
        getListener: () => listener,
    };
};

/**
 * Stubs the operating system detection.
 *
 * @param hasDesktopApp Whether the OS has a desktop app.
 */
const mockPlatform = (hasDesktopApp: boolean): void => {
    vi.spyOn(Prefs, 'hasDesktopAppForOs').mockResolvedValue(hasDesktopApp);
};

/**
 * Creates the service over fresh mocks.
 *
 * @param storage Storage mock.
 * @param notifierMock Notifier mock.
 * @param isPremium Whether the user is premium.
 *
 * @returns Service and its dependencies.
 */
const createService = (
    storage: ReturnType<typeof createStorageMock>,
    notifierMock: ReturnType<typeof createNotifierMock>,
    isPremium = false,
): DesktopAppPromoService => {
    return new DesktopAppPromoService({
        // @ts-ignore - partially mocked
        storage,
        // @ts-ignore - partially mocked
        notifier: notifierMock.notifier,
        // @ts-ignore - partially mocked
        credentials: { isPremiumToken: vi.fn(async () => isPremium) },
    });
};

/**
 * Creates the service and makes the given number of connections by button presses.
 *
 * @param storage Storage mock.
 * @param notifierMock Notifier mock.
 * @param connections Number of connections to make.
 * @param isPremium Whether the user is premium.
 *
 * @returns The service.
 */
const createServiceWithConnections = async (
    storage: ReturnType<typeof createStorageMock>,
    notifierMock: ReturnType<typeof createNotifierMock>,
    connections: number,
    isPremium = false,
): Promise<DesktopAppPromoService> => {
    const service = createService(storage, notifierMock, isPremium);
    await service.initState();

    for (let i = 0; i < connections; i += 1) {
        // eslint-disable-next-line no-await-in-loop
        await notifierMock.emitConnection();
    }

    return service;
};

describe('desktop app promo service', () => {
    let storage: ReturnType<typeof createStorageMock>;
    let notifierMock: ReturnType<typeof createNotifierMock>;

    beforeEach(() => {
        storage = createStorageMock();
        notifierMock = createNotifierMock();
        mockPlatform(true);
    });

    afterEach(() => {
        vi.clearAllMocks();
        vi.restoreAllMocks();
    });

    describe('initState', () => {
        it('writes the default state on first init and starts counting connections', async () => {
            const service = createService(storage, notifierMock);

            await service.initState();

            expect(storage.data.get(STATE_KEY)).toEqual({
                connections: 0,
                isDialogDismissed: false,
                isDownloadClicked: false,
                menuOpens: 0,
                isIndicatorHidden: false,
            });
            expect(notifierMock.hasListener()).toBe(true);
        });

        it('does not overwrite the stored record when the storage read fails', async () => {
            const storedState = {
                connections: DESKTOP_APP_PROMO_DIALOG_CONNECTIONS,
                isDialogDismissed: true,
                isDownloadClicked: false,
                menuOpens: 0,
                isIndicatorHidden: true,
            };
            storage.data.set(STATE_KEY, storedState);
            storage.get.mockRejectedValueOnce(new Error('storage is unavailable'));
            const service = createService(storage, notifierMock);

            await service.initState();

            await expect(service.getStatus()).resolves.toEqual({ isIndicatorActive: false });
            expect(storage.data.get(STATE_KEY)).toEqual(storedState);
            expect(storage.set).not.toHaveBeenCalled();
            expect(notifierMock.hasListener()).toBe(false);
        });

        it('does not count connections after a failed read', async () => {
            const storedState = {
                connections: DESKTOP_APP_PROMO_DIALOG_CONNECTIONS,
                isDialogDismissed: false,
                isDownloadClicked: false,
                menuOpens: 0,
                isIndicatorHidden: false,
            };
            storage.data.set(STATE_KEY, storedState);
            storage.get.mockRejectedValueOnce(new Error('storage is unavailable'));
            const service = createService(storage, notifierMock);

            await service.initState();
            await notifierMock.emitConnection();

            expect(storage.set).not.toHaveBeenCalled();
            expect(storage.data.get(STATE_KEY)).toEqual(storedState);
        });

        it('does not block the popup when the init chain never reached it', async () => {
            const service = createService(storage, notifierMock);

            service.markDependenciesReady();

            await expect(service.getStatus()).resolves.toEqual({ isIndicatorActive: false });
        });

        it('does not persist a dismissal over the stored record after a failed read', async () => {
            const storedState = {
                connections: DESKTOP_APP_PROMO_DIALOG_CONNECTIONS,
                isDialogDismissed: false,
                isDownloadClicked: false,
                menuOpens: 0,
                isIndicatorHidden: false,
            };
            storage.data.set(STATE_KEY, storedState);
            storage.get.mockRejectedValueOnce(new Error('storage is unavailable'));
            const service = createService(storage, notifierMock);

            await service.initState();
            await service.markDialogDismissed(DownloadAppDialogAction.Close);
            await service.hideIndicator();

            expect(storage.set).not.toHaveBeenCalled();
            expect(storage.data.get(STATE_KEY)).toEqual(storedState);
        });
    });

    describe('dialog', () => {
        it('is not due before the second counted connection', async () => {
            const service = await createServiceWithConnections(
                storage,
                notifierMock,
                1,
            );

            await expect(service.shouldShowDialog()).resolves.toBe(false);
        });

        it('is due from the second counted connection for a free user on a desktop OS', async () => {
            const service = await createServiceWithConnections(
                storage,
                notifierMock,
                2,
            );

            await expect(service.shouldShowDialog()).resolves.toBe(true);
        });

        it('is not due for a premium user', async () => {
            const service = await createServiceWithConnections(
                storage,
                notifierMock,
                DESKTOP_APP_PROMO_DIALOG_CONNECTIONS,
                true,
            );

            await expect(service.shouldShowDialog()).resolves.toBe(false);
        });

        it('is not due without a desktop app for the OS', async () => {
            mockPlatform(false);
            const service = await createServiceWithConnections(
                storage,
                notifierMock,
                DESKTOP_APP_PROMO_DIALOG_CONNECTIONS,
            );

            await expect(service.shouldShowDialog()).resolves.toBe(false);
        });

        it('asks the popup to show the dialog on the connection that makes it due', async () => {
            await createServiceWithConnections(
                storage,
                notifierMock,
                DESKTOP_APP_PROMO_DIALOG_CONNECTIONS - 1,
            );

            await notifierMock.emitConnection();

            expect(notifierMock.notifier.notifyListeners).toHaveBeenCalledWith('event.show.download.app.modal');
        });

        it('does not ask the popup for a premium user', async () => {
            await createServiceWithConnections(
                storage,
                notifierMock,
                DESKTOP_APP_PROMO_DIALOG_CONNECTIONS - 1,
                true,
            );

            await notifierMock.emitConnection();

            expect(notifierMock.notifier.notifyListeners).not.toHaveBeenCalledWith(
                'event.show.download.app.modal',
            );
        });

        it('does not ask the popup without a desktop app for the OS', async () => {
            mockPlatform(false);
            await createServiceWithConnections(
                storage,
                notifierMock,
                DESKTOP_APP_PROMO_DIALOG_CONNECTIONS - 1,
            );

            await notifierMock.emitConnection();

            expect(notifierMock.notifier.notifyListeners).not.toHaveBeenCalledWith(
                'event.show.download.app.modal',
            );
        });

        it('does not ask the popup again on the connections after it is due', async () => {
            const service = await createServiceWithConnections(
                storage,
                notifierMock,
                DESKTOP_APP_PROMO_DIALOG_CONNECTIONS,
            );

            await service.markDialogDismissed(DownloadAppDialogAction.Close);
            notifierMock.notifier.notifyListeners.mockClear();

            await notifierMock.emitConnection();

            expect(notifierMock.notifier.notifyListeners).not.toHaveBeenCalledWith(
                'event.show.download.app.modal',
            );
        });

        it('is dismissed for good by any action', async () => {
            const service = await createServiceWithConnections(
                storage,
                notifierMock,
                DESKTOP_APP_PROMO_DIALOG_CONNECTIONS,
            );

            await service.markDialogDismissed(DownloadAppDialogAction.Close);

            await expect(service.shouldShowDialog()).resolves.toBe(false);

            const restarted = await createServiceWithConnections(storage, notifierMock, 0);
            await expect(restarted.shouldShowDialog()).resolves.toBe(false);
        });
    });

    describe('menu indicator', () => {
        it('activates exactly from the fifth counted connection', async () => {
            const before = await createServiceWithConnections(
                createStorageMock(),
                createNotifierMock(),
                4,
            );
            await expect(before.getStatus()).resolves.toEqual({ isIndicatorActive: false });

            const due = await createServiceWithConnections(
                createStorageMock(),
                createNotifierMock(),
                5,
            );
            await expect(due.getStatus()).resolves.toEqual({ isIndicatorActive: true });
        });

        it('tells the popup when the indicator becomes active', async () => {
            await createServiceWithConnections(
                storage,
                notifierMock,
                DESKTOP_APP_PROMO_INDICATOR_CONNECTIONS - 1,
            );

            notifierMock.notifier.notifyListeners.mockClear();
            await notifierMock.emitConnection();

            expect(notifierMock.notifier.notifyListeners).toHaveBeenCalledWith(
                'event.desktop.app.promo.status.updated',
                expect.objectContaining({ isIndicatorActive: true }),
            );
        });

        it('leaves a connection below the threshold without a status update', async () => {
            await createServiceWithConnections(
                storage,
                notifierMock,
                DESKTOP_APP_PROMO_INDICATOR_CONNECTIONS - 2,
            );

            notifierMock.notifier.notifyListeners.mockClear();
            await notifierMock.emitConnection();

            expect(notifierMock.notifier.notifyListeners).not.toHaveBeenCalledWith(
                'event.desktop.app.promo.status.updated',
                expect.anything(),
            );
        });

        it('hides on the fifth menu opening and never comes back', async () => {
            const service = await createServiceWithConnections(
                storage,
                notifierMock,
                DESKTOP_APP_PROMO_INDICATOR_CONNECTIONS,
            );

            for (let i = 0; i < 4; i += 1) {
                // eslint-disable-next-line no-await-in-loop
                await service.registerMenuOpened();
            }

            await expect(service.getStatus()).resolves.toEqual({ isIndicatorActive: true });
            expect(storage.data.get(STATE_KEY)).toEqual(expect.objectContaining({ menuOpens: 4 }));

            await service.registerMenuOpened();

            await expect(service.getStatus()).resolves.toEqual({ isIndicatorActive: false });
            expect(storage.data.get(STATE_KEY)).toEqual(expect.objectContaining({
                isIndicatorHidden: true,
                menuOpens: 5,
            }));
        });

        it('does not count menu openings before the indicator is due', async () => {
            const service = await createServiceWithConnections(
                storage,
                notifierMock,
                1,
            );

            await service.registerMenuOpened();

            expect(storage.data.get(STATE_KEY)).toEqual(expect.objectContaining({ menuOpens: 0 }));
        });

        it('hides on the item click and does not count openings afterwards', async () => {
            const service = await createServiceWithConnections(
                storage,
                notifierMock,
                DESKTOP_APP_PROMO_INDICATOR_CONNECTIONS,
            );

            await service.hideIndicator();
            await service.registerMenuOpened();

            await expect(service.getStatus()).resolves.toEqual({ isIndicatorActive: false });
            expect(storage.data.get(STATE_KEY)).toEqual(expect.objectContaining({
                isIndicatorHidden: true,
                menuOpens: 0,
            }));
        });

        it('is suppressed when Download was pressed in the dialog', async () => {
            const service = await createServiceWithConnections(
                storage,
                notifierMock,
                DESKTOP_APP_PROMO_INDICATOR_CONNECTIONS,
            );

            await service.markDialogDismissed(DownloadAppDialogAction.Download);

            await expect(service.getStatus()).resolves.toEqual({ isIndicatorActive: false });
            expect(storage.data.get(STATE_KEY)).toEqual(expect.objectContaining({ isDownloadClicked: true }));
        });

        it('stays active when the dialog was closed with the cross or the comparison link', async () => {
            const otherActions = [DownloadAppDialogAction.Close, DownloadAppDialogAction.Compare];
            // eslint-disable-next-line no-restricted-syntax
            for (const action of otherActions) {
                const freshStorage = createStorageMock();
                const freshNotifier = createNotifierMock();
                // eslint-disable-next-line no-await-in-loop
                const service = await createServiceWithConnections(
                    freshStorage,
                    freshNotifier,
                    DESKTOP_APP_PROMO_INDICATOR_CONNECTIONS,
                );

                // eslint-disable-next-line no-await-in-loop
                await service.markDialogDismissed(action);

                // eslint-disable-next-line no-await-in-loop
                await expect(service.getStatus()).resolves.toEqual({ isIndicatorActive: true });
                expect(freshStorage.data.get(STATE_KEY)).toEqual(expect.objectContaining({ isDownloadClicked: false }));
            }
        });
    });

    describe('counting', () => {
        it('counts one connection per button press', async () => {
            await createServiceWithConnections(storage, notifierMock, 2);

            expect(storage.data.get(STATE_KEY)).toEqual(expect.objectContaining({ connections: 2 }));
        });

        it('does not count a connection restored without a press', async () => {
            const service = createService(storage, notifierMock);
            await service.initState();

            await notifierMock.emit({
                value: ConnectivityStateType.Connected,
                event: ConnectivityEventType.ConnectionSuccess,
            });

            expect(storage.data.get(STATE_KEY)).toEqual(expect.objectContaining({ connections: 0 }));
        });

        it('does not count a pressed connection that ended without a connection', async () => {
            const service = createService(storage, notifierMock);
            await service.initState();

            await notifierMock.emit({
                value: ConnectivityStateType.ConnectingIdle,
                event: ConnectivityEventType.ConnectBtnPressed,
            });
            await notifierMock.emit({
                value: ConnectivityStateType.DisconnectedIdle,
                event: ConnectivityEventType.DisconnectBtnPressed,
            });
            await notifierMock.emit({
                value: ConnectivityStateType.Connected,
                event: ConnectivityEventType.ConnectionSuccess,
            });

            expect(storage.data.get(STATE_KEY)).toEqual(expect.objectContaining({ connections: 0 }));
        });

        it('starts from zero on a fresh install without counting the existing state', async () => {
            // The service must not inherit the connections made before it existed: a user
            // who already has a tunnel up gets the promo only after a new connection.
            const service = createService(storage, notifierMock);
            await service.initState();

            await notifierMock.emit({
                value: ConnectivityStateType.Connected,
                event: ConnectivityEventType.ConnectionSuccess,
            });

            expect(storage.data.get(STATE_KEY)).toEqual(expect.objectContaining({ connections: 0 }));
        });
    });

    describe('lifecycle', () => {
        it('starts counting when at least one promo is still ahead', async () => {
            storage.data.set(STATE_KEY, {
                connections: 1,
                isDialogDismissed: true,
                isDownloadClicked: false,
                menuOpens: 0,
                isIndicatorHidden: false,
            });
            const service = createService(storage, notifierMock);

            await service.initState();

            expect(notifierMock.hasListener()).toBe(true);
        });

        it('does not start counting when both promos are over', async () => {
            storage.data.set(STATE_KEY, {
                connections: DESKTOP_APP_PROMO_INDICATOR_CONNECTIONS,
                isDialogDismissed: true,
                isDownloadClicked: false,
                menuOpens: 0,
                isIndicatorHidden: true,
            });
            const service = createService(storage, notifierMock);

            await service.initState();

            expect(notifierMock.hasListener()).toBe(false);
        });

        it('does not start counting when Download ended the indicator part', async () => {
            storage.data.set(STATE_KEY, {
                connections: DESKTOP_APP_PROMO_INDICATOR_CONNECTIONS,
                isDialogDismissed: true,
                isDownloadClicked: true,
                menuOpens: 0,
                isIndicatorHidden: false,
            });
            const service = createService(storage, notifierMock);

            await service.initState();

            expect(notifierMock.hasListener()).toBe(false);
        });

        it('stops listening once the dialog is dismissed and the indicator is hidden', async () => {
            storage.data.set(STATE_KEY, {
                connections: DESKTOP_APP_PROMO_INDICATOR_CONNECTIONS,
                isDialogDismissed: false,
                isDownloadClicked: false,
                menuOpens: 0,
                isIndicatorHidden: true,
            });
            const service = createService(storage, notifierMock);
            await service.initState();

            expect(notifierMock.hasListener()).toBe(true);

            await service.markDialogDismissed(DownloadAppDialogAction.Close);

            expect(notifierMock.notifier.removeListener).toHaveBeenCalledWith('listener-id');
            expect(notifierMock.hasListener()).toBe(false);
        });

        it('stops listening once Download ended the indicator part', async () => {
            const service = await createServiceWithConnections(
                storage,
                notifierMock,
                DESKTOP_APP_PROMO_INDICATOR_CONNECTIONS,
            );

            await service.markDialogDismissed(DownloadAppDialogAction.Download);

            expect(notifierMock.notifier.removeListener).toHaveBeenCalledWith('listener-id');
            expect(notifierMock.hasListener()).toBe(false);
        });

        it('keeps listening while the indicator is still ahead', async () => {
            const service = await createServiceWithConnections(
                storage,
                notifierMock,
                DESKTOP_APP_PROMO_DIALOG_CONNECTIONS,
            );

            await service.markDialogDismissed(DownloadAppDialogAction.Close);

            expect(notifierMock.notifier.removeListener).not.toHaveBeenCalled();
            expect(notifierMock.hasListener()).toBe(true);
        });
    });

    describe('cold start', () => {
        it('waits for the stored state before applying a message that arrived earlier', async () => {
            const storedState = {
                connections: DESKTOP_APP_PROMO_INDICATOR_CONNECTIONS,
                isDialogDismissed: false,
                isDownloadClicked: false,
                menuOpens: 3,
                isIndicatorHidden: false,
            };
            storage.data.set(STATE_KEY, storedState);
            let finishRead: (() => void) | undefined;
            storage.get.mockImplementationOnce(() => new Promise((resolve) => {
                finishRead = (): void => resolve(storedState);
            }));
            const service = createService(storage, notifierMock);

            const init = service.initState();
            const dismissal = service.hideIndicator();

            finishRead?.();
            await init;
            await dismissal;

            await expect(service.getStatus()).resolves.toEqual({ isIndicatorActive: false });
            expect(storage.data.get(STATE_KEY)).toEqual(
                expect.objectContaining({ menuOpens: 3, isIndicatorHidden: true }),
            );
        });

        it('does not write a message over the record when the init chain never read it', async () => {
            const storedState = {
                connections: DESKTOP_APP_PROMO_INDICATOR_CONNECTIONS,
                isDialogDismissed: true,
                isDownloadClicked: false,
                menuOpens: 3,
                isIndicatorHidden: false,
            };
            storage.data.set(STATE_KEY, storedState);
            const service = createService(storage, notifierMock);

            service.markDependenciesReady();
            await service.hideIndicator();

            expect(storage.set).not.toHaveBeenCalled();
            expect(storage.data.get(STATE_KEY)).toEqual(storedState);
        });
    });
});

describe('desktop app promo rules', () => {
    it('keeps a dismissed indicator inactive whatever the connection count is', () => {
        const state = { ...DEFAULT_DESKTOP_APP_PROMO_STATE, isIndicatorHidden: true };

        expect(isDesktopAppPromoIndicatorActive(state, DESKTOP_APP_PROMO_INDICATOR_CONNECTIONS + 10)).toBe(false);
    });

    it('keeps the indicator inactive when Download was pressed', () => {
        const state = { ...DEFAULT_DESKTOP_APP_PROMO_STATE, isDownloadClicked: true };

        expect(isDesktopAppPromoIndicatorActive(state, DESKTOP_APP_PROMO_INDICATOR_CONNECTIONS)).toBe(false);
    });
});
