import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
} from 'vitest';

import { ConnectionsCounter } from '../../src/background/connectionsCounter/connectionsCounter';
import { ConnectivityStateType } from '../../src/common/connectivityState';
import { ConnectivityEventType } from '../../src/background/connectivity/connectivityService';
import { type ConnectivityStateChangeEvent } from '../../src/background/connectivity';

const CONNECTIVITY_EVENT = 'event.connectivity.state.changed';

/**
 * Minimal feature built on top of the shared counter: it keeps the counted
 * connections in memory, so the counting rules can be tested without a storage.
 */
class TestCounter extends ConnectionsCounter {
    public savedConnections: number[] = [];

    public countedTimes = 0;

    public countingEnabled = true;

    private currentConnections = 0;

    protected get connections(): number {
        return this.currentConnections;
    }

    protected async saveConnections(connections: number): Promise<void> {
        this.currentConnections = connections;
        this.savedConnections.push(connections);
    }

    protected async handleCountedConnection(): Promise<void> {
        this.countedTimes += 1;
    }

    protected isCountingEnabled(): boolean {
        return this.countingEnabled;
    }

    public start(): void {
        this.startCounting();
    }

    public stop(): void {
        this.stopCounting();
    }
}

const makeNotifier = () => ({
    addSpecifiedListener: vi.fn().mockReturnValue('listener-id'),
    removeListener: vi.fn(),
    types: {
        CONNECTIVITY_STATE_CHANGED: CONNECTIVITY_EVENT,
    },
});

interface CounterDeps {
    counter: TestCounter;
    notifier: ReturnType<typeof makeNotifier>;
    listener: (state: ConnectivityStateChangeEvent) => Promise<void>;
}

/**
 * Creates the counter with a mocked notifier and captures the connectivity listener.
 */
const setupCounter = (): CounterDeps => {
    const notifier = makeNotifier();

    const counter = new TestCounter({
        // @ts-ignore - partially mocked
        notifier,
    });
    counter.start();

    const registeredListener = notifier.addSpecifiedListener.mock.calls[0]?.[1] as
        ((state: ConnectivityStateChangeEvent) => Promise<void>) | undefined;

    return {
        counter,
        notifier,
        listener: registeredListener ?? ((): Promise<void> => Promise.resolve()),
    };
};

/**
 * Emits the state changes of a connection initiated by the user.
 *
 * @param listener Captured connectivity listener.
 */
const connectByButtonPress = async (
    listener: (state: ConnectivityStateChangeEvent) => Promise<void>,
): Promise<void> => {
    await listener({
        value: ConnectivityStateType.ConnectingIdle,
        event: ConnectivityEventType.ConnectBtnPressed,
    });
    await listener({
        value: ConnectivityStateType.Connected,
        event: ConnectivityEventType.ConnectionSuccess,
    });
};

describe('ConnectionsCounter.startCounting', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('listens to the connectivity state changes', () => {
        const { notifier } = setupCounter();

        expect(notifier.addSpecifiedListener).toHaveBeenCalledTimes(1);
        expect(notifier.addSpecifiedListener).toHaveBeenCalledWith(
            CONNECTIVITY_EVENT,
            expect.any(Function),
        );
    });

    it('does not attach the listener twice', () => {
        const { counter, notifier } = setupCounter();

        counter.start();

        expect(notifier.addSpecifiedListener).toHaveBeenCalledTimes(1);
    });

    it('stops listening to the connectivity state changes', () => {
        const { counter, notifier } = setupCounter();

        counter.stop();

        expect(notifier.removeListener).toHaveBeenCalledWith('listener-id');
    });
});

describe('ConnectionsCounter connectivity handling', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('counts a connection which reached the connected state after the connect button press', async () => {
        const { listener, counter } = setupCounter();

        await connectByButtonPress(listener);

        expect(counter.savedConnections).toEqual([1]);
        expect(counter.countedTimes).toBe(1);
    });

    it('counts a connection restored by a retry after the connect button press', async () => {
        const { listener, counter } = setupCounter();

        // The service was retrying on its own, the user pressed connect again.
        await listener({
            value: ConnectivityStateType.ConnectingRetrying,
            event: ConnectivityEventType.ConnectBtnPressed,
        });
        await listener({
            value: ConnectivityStateType.Connected,
            event: ConnectivityEventType.ConnectionSuccess,
        });

        expect(counter.countedTimes).toBe(1);
    });

    it('counts a connection which succeeded after an automatic retry of the attempt', async () => {
        const { listener, counter } = setupCounter();

        await listener({
            value: ConnectivityStateType.ConnectingIdle,
            event: ConnectivityEventType.ConnectBtnPressed,
        });
        await listener({
            value: ConnectivityStateType.DisconnectedRetrying,
            event: ConnectivityEventType.ConnectionFail,
        });
        await listener({
            value: ConnectivityStateType.ConnectingRetrying,
            event: ConnectivityEventType.NetworkOnline,
        });
        await listener({
            value: ConnectivityStateType.Connected,
            event: ConnectivityEventType.ConnectionSuccess,
        });

        expect(counter.countedTimes).toBe(1);
    });

    it('does not count a connection which was not initiated by the user', async () => {
        const { listener, counter } = setupCounter();

        await listener({
            value: ConnectivityStateType.ConnectingIdle,
            event: ConnectivityEventType.ExtensionLaunched,
        });
        await listener({
            value: ConnectivityStateType.Connected,
            event: ConnectivityEventType.ConnectionSuccess,
        });

        expect(counter.countedTimes).toBe(0);
        expect(counter.savedConnections).toEqual([]);
    });

    it('does not count an automatic reconnection after a counted connection', async () => {
        const { listener, counter } = setupCounter();

        await connectByButtonPress(listener);

        // The tunnel dropped and was restored by the service on its own.
        await listener({
            value: ConnectivityStateType.DisconnectedRetrying,
            event: ConnectivityEventType.WsClose,
        });
        await listener({
            value: ConnectivityStateType.ConnectingRetrying,
            event: ConnectivityEventType.NetworkOnline,
        });
        await listener({
            value: ConnectivityStateType.Connected,
            event: ConnectivityEventType.ConnectionSuccess,
        });

        expect(counter.countedTimes).toBe(1);
    });

    it('does not count the connection of the attempt the user cancelled', async () => {
        const { listener, counter } = setupCounter();

        await listener({
            value: ConnectivityStateType.ConnectingIdle,
            event: ConnectivityEventType.ConnectBtnPressed,
        });
        await listener({
            value: ConnectivityStateType.DisconnectedIdle,
            event: ConnectivityEventType.DisconnectBtnPressed,
        });
        await listener({
            value: ConnectivityStateType.Connected,
            event: ConnectivityEventType.ConnectionSuccess,
        });

        expect(counter.countedTimes).toBe(0);
    });

    it('counts a reconnection which was initiated by the user after the previous one', async () => {
        const { listener, counter } = setupCounter();

        await connectByButtonPress(listener);
        await listener({
            value: ConnectivityStateType.DisconnectedIdle,
            event: ConnectivityEventType.DisconnectBtnPressed,
        });
        await connectByButtonPress(listener);

        expect(counter.savedConnections).toEqual([1, 2]);
    });

    it('does not count and stops listening when the counting is not enabled anymore', async () => {
        const { listener, counter, notifier } = setupCounter();

        counter.countingEnabled = false;

        await connectByButtonPress(listener);

        expect(counter.countedTimes).toBe(0);
        expect(notifier.removeListener).toHaveBeenCalledWith('listener-id');
    });
});
