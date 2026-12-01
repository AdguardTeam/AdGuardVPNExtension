import { type Notifier } from '../../common/notifier';
import { ConnectivityStateType } from '../../common/connectivityState';
import { ConnectivityEventType } from '../connectivity/connectivityService';
import { type ConnectivityStateChangeEvent } from '../connectivity';

/**
 * Constructor parameters for {@link ConnectionsCounter}.
 */
export interface ConnectionsCounterParameters {
    /**
     * Notifier service.
     */
    notifier: Notifier;
}

/**
 * Counts successful connections initiated by the user.
 *
 * Every feature gated by the number of connections (rate modal, download app
 * dialog) keeps its own counter in its own storage record, so the thresholds
 * are independent; what is shared is the rules of counting, and they live here
 * instead of being copy-pasted into those features.
 *
 * One press of the connect button is one attempt. The attempt may pass through
 * automatic retries — a press made while the service is already retrying leads
 * to `ConnectingRetrying` instead of `ConnectingIdle` — but only its successful
 * end is counted, and only once. Connections restored without a press (the
 * extension is launched with an active tunnel, the service worker wakes up) are
 * not counted.
 *
 * The feature starts and stops counting itself, see {@link startCounting} and
 * {@link stopCounting}.
 */
export abstract class ConnectionsCounter {
    /**
     * Notifier service.
     */
    protected notifier: Notifier;

    /**
     * Listener ID for the connectivity state change event.
     */
    private listenerId: string | null = null;

    /**
     * Flag indicating whether the next "Connected" state change should be
     * counted. It is set when the user presses the connect button and cleared
     * when the attempt is over without a connection.
     */
    private shouldCountNextConnection = false;

    /**
     * Constructor.
     *
     * @param params Constructor parameters.
     */
    constructor({ notifier }: ConnectionsCounterParameters) {
        this.notifier = notifier;
    }

    /**
     * Number of connections counted by the feature.
     */
    protected abstract get connections(): number;

    /**
     * Saves the number of connections counted by the feature.
     *
     * @param connections New number of counted connections.
     */
    protected abstract saveConnections(connections: number): Promise<void>;

    /**
     * Handles the connection counted by the counter.
     */
    protected abstract handleCountedConnection(): Promise<void>;

    /**
     * Whether the feature still needs the connections to be counted.
     */
    protected isCountingEnabled(): boolean {
        return true;
    }

    /**
     * Starts listening to the connectivity state changes.
     */
    protected startCounting(): void {
        if (this.listenerId) {
            return;
        }

        this.listenerId = this.notifier.addSpecifiedListener(
            this.notifier.types.CONNECTIVITY_STATE_CHANGED,
            this.handleConnectivityStateChange.bind(this),
        );
    }

    /**
     * Stops listening to the connectivity state changes.
     */
    protected stopCounting(): void {
        this.shouldCountNextConnection = false;

        if (!this.listenerId) {
            return;
        }

        this.notifier.removeListener(this.listenerId);
        this.listenerId = null;
    }

    /**
     * Handles the connectivity state change.
     *
     * @param state New connectivity state.
     */
    private async handleConnectivityStateChange(state: ConnectivityStateChangeEvent): Promise<void> {
        if (!this.isCountingEnabled()) {
            this.stopCounting();
            return;
        }

        const { value, event } = state;

        // The flag is armed by the button press itself and not by the resulting
        // state: a press made while the service is retrying leads to
        // `ConnectingRetrying`, not to `ConnectingIdle`.
        if (event === ConnectivityEventType.ConnectBtnPressed) {
            this.shouldCountNextConnection = true;
            return;
        }

        if (!this.shouldCountNextConnection) {
            return;
        }

        // The attempt is over without a connection — a failure which is not
        // going to be retried, an explicit disconnect or the devices limit.
        if (value === ConnectivityStateType.DisconnectedIdle) {
            this.shouldCountNextConnection = false;
            return;
        }

        // Intermediate states of the attempt (connecting, retrying) keep the
        // flag armed, so a connection restored by an automatic retry still
        // counts.
        if (value !== ConnectivityStateType.Connected) {
            return;
        }

        this.shouldCountNextConnection = false;

        await this.saveConnections(this.connections + 1);

        await this.handleCountedConnection();
    }
}
