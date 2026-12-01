import {
    vi,
    describe,
    beforeEach,
    afterEach,
    it,
    expect,
} from 'vitest';

import { ConnectivityEventType } from '../../src/background/connectivity/connectivityService';
import { RateModal, RateModalStatus } from '../../src/background/rateModal/RateModal';
import { ConnectivityStateType } from '../../src/common/connectivityState';

const STORAGE_KEY = 'open.rate.modal.state';
const CONNECTIVITY_EVENT = 'event.connectivity.state.changed';
const SHOW_EVENT = 'event.show.rate.modal';

/**
 * Connectivity state changes of a successful connection made by pressing the
 * connect button.
 */
const CONNECTING_BY_BUTTON_PRESS = {
    value: ConnectivityStateType.ConnectingIdle,
    event: ConnectivityEventType.ConnectBtnPressed,
};

const CONNECTED = {
    value: ConnectivityStateType.Connected,
    event: ConnectivityEventType.ConnectionSuccess,
};

type StateChange = { value: string, event: string };

const mockStorage = {
    get: vi.fn().mockResolvedValue({
        connections: 0,
        status: RateModalStatus.Initial,
    }),
    set: vi.fn(),
};

const mockSettings = {
    getSetting: vi.fn().mockReturnValue(true),
};

const mockNotifier = {
    addSpecifiedListener: vi.fn().mockReturnValue('some-random-id'),
    removeListener: vi.fn(),
    notifyListeners: vi.fn(),
    types: {
        CONNECTIVITY_STATE_CHANGED: CONNECTIVITY_EVENT,
        SHOW_RATE_MODAL: SHOW_EVENT,
    },
};

describe('RateModal', () => {
    let rateModal: RateModal;
    let listener: (state: StateChange) => Promise<void> = (): Promise<void> => Promise.resolve();

    beforeEach(() => {
        mockNotifier.addSpecifiedListener.mockImplementation((_, savedListener) => {
            listener = savedListener as (state: StateChange) => Promise<void>;
            return 'some-random-id';
        });

        rateModal = new RateModal({
            // @ts-ignore - partially mocked
            storage: mockStorage,
            // @ts-ignore - partially mocked
            settings: mockSettings,
            // @ts-ignore - partially mocked
            notifier: mockNotifier,
        });
    });

    afterEach(() => {
        vi.clearAllMocks();
        mockSettings.getSetting.mockReturnValue(true);
    });

    describe('RateModal.initState', () => {
        it('should read state from local storage and attach listener', async () => {
            await rateModal.initState();

            expect(mockStorage.get).toHaveBeenCalledWith(STORAGE_KEY);
            expect(mockStorage.set).toHaveBeenCalledTimes(0);
            expect(mockNotifier.addSpecifiedListener).toHaveBeenCalledTimes(1);
            expect(mockNotifier.addSpecifiedListener).toHaveBeenCalledWith(
                CONNECTIVITY_EVENT,
                expect.any(Function),
            );
        });

        it('should save state if not found in local storage', async () => {
            mockStorage.get.mockResolvedValueOnce(undefined);

            await rateModal.initState();

            expect(mockStorage.set).toHaveBeenCalledTimes(1);
            expect(mockStorage.set).toHaveBeenCalledWith(STORAGE_KEY, {
                connections: 0,
                status: RateModalStatus.Initial,
            });
        });

        it('should not attach listener if flow is finished', async () => {
            mockStorage.get.mockResolvedValueOnce({
                connections: 0,
                status: RateModalStatus.Finished,
            });

            await rateModal.initState();

            expect(mockNotifier.addSpecifiedListener).not.toHaveBeenCalled();
        });

        it('should not attach listener if show rate setting is disabled', async () => {
            mockSettings.getSetting.mockReturnValueOnce(false);

            await rateModal.initState();

            expect(mockNotifier.addSpecifiedListener).not.toHaveBeenCalled();
        });
    });

    describe('RateModal connectivity handling', () => {
        it('should not count a connection which is not caused by pressing the button', async () => {
            await rateModal.initState();

            await listener({
                value: ConnectivityStateType.ConnectingIdle,
                event: ConnectivityEventType.ExtensionLaunched,
            });
            await listener(CONNECTED);

            expect(mockStorage.set).not.toHaveBeenCalled();
            expect(mockNotifier.notifyListeners).not.toHaveBeenCalled();
        });

        it('should count the connection caused by pressing the button', async () => {
            await rateModal.initState();

            await listener(CONNECTING_BY_BUTTON_PRESS);
            await listener(CONNECTED);

            expect(mockStorage.set).toHaveBeenCalledTimes(1);
            expect(mockStorage.set).toHaveBeenCalledWith(STORAGE_KEY, {
                connections: 1,
                status: RateModalStatus.Initial,
            });
        });

        it('should emit event to open the modal after the third connection', async () => {
            mockStorage.get.mockResolvedValueOnce({
                connections: 2,
                status: RateModalStatus.Initial,
            });
            await rateModal.initState();

            await listener(CONNECTING_BY_BUTTON_PRESS);
            await listener(CONNECTED);

            expect(mockStorage.set).toHaveBeenCalledWith(STORAGE_KEY, {
                connections: 3,
                status: RateModalStatus.Initial,
            });
            expect(mockNotifier.notifyListeners).toHaveBeenCalledWith(SHOW_EVENT);
        });

        it('should not emit event before the third connection', async () => {
            mockStorage.get.mockResolvedValueOnce({
                connections: 1,
                status: RateModalStatus.Initial,
            });
            await rateModal.initState();

            await listener(CONNECTING_BY_BUTTON_PRESS);
            await listener(CONNECTED);

            expect(mockNotifier.notifyListeners).not.toHaveBeenCalled();
        });

        it('should not count and should remove listener if setting is disabled', async () => {
            await rateModal.initState();

            mockSettings.getSetting.mockReturnValue(false);

            await listener(CONNECTING_BY_BUTTON_PRESS);
            await listener(CONNECTED);

            expect(mockStorage.set).not.toHaveBeenCalled();
            expect(mockNotifier.notifyListeners).not.toHaveBeenCalled();
            expect(mockNotifier.removeListener).toHaveBeenCalledWith('some-random-id');
        });
    });

    describe('RateModal.shouldShowRateModal', () => {
        it('should return "false" if setting is disabled', async () => {
            mockSettings.getSetting.mockReturnValue(false);
            mockStorage.get.mockResolvedValueOnce({
                connections: 3,
                status: RateModalStatus.Initial,
            });
            await rateModal.initState();

            expect(rateModal.shouldShowRateModal()).toBe(false);
        });

        it('should return "false" if flow is finished', async () => {
            mockStorage.get.mockResolvedValueOnce({
                connections: 30,
                status: RateModalStatus.Finished,
            });
            await rateModal.initState();

            expect(rateModal.shouldShowRateModal()).toBe(false);
        });

        it('should return "false" if initial and less than 3 connections', async () => {
            mockStorage.get.mockResolvedValueOnce({
                connections: 2,
                status: RateModalStatus.Initial,
            });
            await rateModal.initState();

            expect(rateModal.shouldShowRateModal()).toBe(false);
        });

        it('should return "true" if initial and equal or more than 3 connections', async () => {
            mockStorage.get.mockResolvedValueOnce({
                connections: 3,
                status: RateModalStatus.Initial,
            });
            await rateModal.initState();

            expect(rateModal.shouldShowRateModal()).toBe(true);
        });

        it('should return "false" if hidden and less than 30 connections', async () => {
            mockStorage.get.mockResolvedValueOnce({
                connections: 29,
                status: RateModalStatus.Hidden,
            });
            await rateModal.initState();

            expect(rateModal.shouldShowRateModal()).toBe(false);
        });

        it('should return "true" if hidden and equal or more than 30 connections', async () => {
            mockStorage.get.mockResolvedValueOnce({
                connections: 30,
                status: RateModalStatus.Hidden,
            });
            await rateModal.initState();

            expect(rateModal.shouldShowRateModal()).toBe(true);
        });
    });

    describe('RateModal.hideAfterRate', () => {
        it('should not update state if flow is finished', async () => {
            mockStorage.get.mockResolvedValueOnce({
                connections: 0,
                status: RateModalStatus.Finished,
            });
            await rateModal.initState();

            await rateModal.hideAfterRate();

            expect(mockStorage.set).not.toHaveBeenCalled();
        });

        it('should update state to "finished" and remove listener', async () => {
            await rateModal.initState();

            await rateModal.hideAfterRate();

            expect(mockStorage.set).toHaveBeenCalledTimes(1);
            expect(mockStorage.set).toHaveBeenCalledWith(STORAGE_KEY, {
                connections: 0,
                status: RateModalStatus.Finished,
            });
            expect(mockNotifier.removeListener).toHaveBeenCalledWith('some-random-id');
        });
    });

    describe('RateModal.hideAfterCancel', () => {
        it('should not update state if flow is finished', async () => {
            mockStorage.get.mockResolvedValueOnce({
                connections: 0,
                status: RateModalStatus.Finished,
            });
            await rateModal.initState();

            await rateModal.hideAfterCancel();

            expect(mockStorage.set).not.toHaveBeenCalled();
        });

        it('should update state to "hidden" if it was "initial"', async () => {
            await rateModal.initState();

            await rateModal.hideAfterCancel();

            expect(mockStorage.set).toHaveBeenCalledWith(STORAGE_KEY, {
                connections: 0,
                status: RateModalStatus.Hidden,
            });
            expect(mockNotifier.removeListener).not.toHaveBeenCalled();
        });

        it('should update state to "finished" if it was "hidden"', async () => {
            mockStorage.get.mockResolvedValueOnce({
                connections: 0,
                status: RateModalStatus.Hidden,
            });
            await rateModal.initState();

            await rateModal.hideAfterCancel();

            expect(mockStorage.set).toHaveBeenCalledWith(STORAGE_KEY, {
                connections: 0,
                status: RateModalStatus.Finished,
            });
            expect(mockNotifier.removeListener).toHaveBeenCalledWith('some-random-id');
        });
    });
});
