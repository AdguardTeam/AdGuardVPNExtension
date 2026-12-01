import { type Notifier } from '../../common/notifier';
import { SETTINGS_IDS } from '../../common/constants';
import { type SettingsInterface } from '../settings/settings';
import { type StorageInterface } from '../browserApi/storage';
import { ConnectionsCounter } from '../connectionsCounter/connectionsCounter';

/**
 * Status of rate modal.
 */
export enum RateModalStatus {
    /**
     * Rate modal has not been shown yet.
     * Modal should be shown after 3rd successful connection.
     */
    Initial = 'initial',

    /**
     * User has closed rate modal without rating or with bad rating after 3rd successful connection.
     * Modal should be shown after 30th successful connection.
     */
    Hidden = 'hidden',

    /**
     * Either:
     * - User has rated with good rating after 3rd / 30th successful connection.
     * - User has closed rate modal without rating or with bad rating after 30th successful connection.
     *
     * Modal should not be shown anymore.
     */
    Finished = 'finished',
}

/**
 * Rate modal state.
 */
interface RateModalState {
    /**
     * Number of successful connections made by the user.
     */
    connections: number;

    /**
     * Current status of rate modal.
     */
    status: RateModalStatus;
}

/**
 * Rate modal service interface.
 */
export interface RateModalInterface {
    /**
     * Initializes rate modal service.
     */
    initState(): Promise<void>;

    /**
     * Hides rate modal after user closes it without rating or with bad rating.
     * Updates rate modal status to hided / finished.
     */
    hideAfterCancel(): Promise<void>;

    /**
     * Hides rate modal after user rates.
     * Updates rate modal status to finished.
     */
    hideAfterRate(): Promise<void>;

    /**
     * Checks if rate modal should be shown.
     *
     * @returns True if rate modal should be shown, false otherwise.
     */
    shouldShowRateModal(): boolean;
}

/**
 * Constructor parameters for {@link RateModal}.
 */
export interface RateModalParameters {
    /**
     * Browser local storage.
     */
    storage: StorageInterface;

    /**
     * Settings service.
     */
    settings: SettingsInterface;

    /**
     * Notifier service.
     */
    notifier: Notifier;
}

/**
 * Rate modal service.
 * Handles rate modal display.
 *
 * The rate modal keeps its own number of successful connections in its own
 * storage record: the counting rules are shared, see {@link ConnectionsCounter}.
 *
 * Flow of state:
 * 1) After installation state: status = Initial
 * 2) After 3rd successful connection: status = Initial
 *    Notify listeners to show rate modal.
 * 3.1) If user closes rate modal without rating or rates with bad rating: status = Hidden
 *      Goes to step 4.
 * 3.2) If user rates with good rating: status = Finished
 *      After that, rate modal will not be shown anymore.
 * 4) After 30th successful connection: status = Hidden
 *    Notify listeners to show rate modal.
 * 5.1) If user closes rate modal without rating or rates with bad rating: status = Finished
 *      After that, rate modal will not be shown anymore.
 * 5.2) If user rates with good rating: status = Finished
 *      After that, rate modal will not be shown anymore.
 *
 * Bad rating: 1-3 stars
 * Good rating: 4-5 stars
 */
export class RateModal extends ConnectionsCounter implements RateModalInterface {
    /**
     * Number of connections to show rate modal after installation.
     */
    private static readonly CONNECTIONS_TO_SHOW_AFTER_INSTALL = 3;

    /**
     * Number of connections to show rate modal after closing without rating.
     */
    private static readonly CONNECTIONS_TO_SHOW_AFTER_HIDE = 30;

    /**
     * Key for the rate modal state in the browser local storage.
     */
    private static readonly OPEN_RATE_MODAL_STATE_KEY = 'open.rate.modal.state';

    /**
     * Default rate modal state.
     */
    private static readonly DEFAULT_STATE: RateModalState = {
        connections: 0,
        status: RateModalStatus.Initial,
    };

    /**
     * Browser local storage.
     */
    private storage: StorageInterface;

    /**
     * Settings service.
     */
    private settings: SettingsInterface;

    /**
     * Current rate modal state.
     *
     * Initialized in {@link init} method.
     */
    private state: RateModalState = RateModal.DEFAULT_STATE;

    /**
     * Constructor.
     *
     * @param params Constructor parameters.
     */
    constructor({
        storage,
        settings,
        notifier,
    }: RateModalParameters) {
        super({ notifier });

        this.storage = storage;
        this.settings = settings;
    }

    /**
     * Number of successful connections counted by the rate modal.
     */
    protected get connections(): number {
        return this.state.connections;
    }

    /**
     * Whether the connections should still be counted.
     *
     * The rate modal does not need them when the setting is disabled.
     */
    protected isCountingEnabled(): boolean {
        return this.isShowRateSettingEnabled();
    }

    /**
     * Saves the number of successful connections.
     *
     * @param connections Number of connections to save.
     */
    protected async saveConnections(connections: number): Promise<void> {
        await this.updateState({ connections });
    }

    /**
     * Handles the connection counted by the counter.
     */
    protected async handleCountedConnection(): Promise<void> {
        if (this.shouldShowRateModal()) {
            this.notifier.notifyListeners(this.notifier.types.SHOW_RATE_MODAL);
        }
    }

    /**
     * Is show rate setting enabled.
     *
     * @returns True if setting is enabled, false otherwise.
     */
    private isShowRateSettingEnabled(): boolean {
        return this.settings.getSetting(SETTINGS_IDS.RATE_SHOW);
    }

    /**
     * Initializes rate modal service.
     */
    public initState = async (): Promise<void> => {
        const state = await this.storage.get<RateModalState>(RateModal.OPEN_RATE_MODAL_STATE_KEY);

        if (state) {
            this.state = state;
        } else {
            // If state is not found in storage, save default state to storage
            await this.updateState(RateModal.DEFAULT_STATE);
        }

        // Start counting only if flow is not finished and setting enabled
        if (this.state.status !== RateModalStatus.Finished && this.isShowRateSettingEnabled()) {
            this.startCounting();
        }
    };

    /**
     * Updates rate modal state and saves it to browser storage.
     *
     * @param state Partial state to update.
     */
    private async updateState(state: Partial<RateModalState>): Promise<void> {
        this.state = { ...this.state, ...state };
        await this.storage.set(RateModal.OPEN_RATE_MODAL_STATE_KEY, this.state);
    }

    /**
     * Hides rate modal after user closes it without rating or with bad rating.
     * Updates rate modal status to hided / finished.
     */
    public hideAfterCancel = async (): Promise<void> => {
        // If flow is finished, do not update state
        if (this.state.status === RateModalStatus.Finished) {
            return;
        }

        if (this.state.status === RateModalStatus.Initial) {
            // Step 3.1. If user closes rate modal without rating or rates with bad rating
            this.updateState({ status: RateModalStatus.Hidden });
        } else {
            // Step 5.1. If user closes rate modal without rating or rates with bad rating
            this.updateState({ status: RateModalStatus.Finished });

            // Stop counting because rate modal will not be shown anymore
            this.stopCounting();
        }
    };

    /**
     * Hides rate modal after user rates.
     * Updates rate modal status to finished.
     */
    public hideAfterRate = async (): Promise<void> => {
        // If flow is finished, do not update state
        if (this.state.status === RateModalStatus.Finished) {
            return;
        }

        // Step 3.2 / 5.2. We need to update only status to Finished
        await this.updateState({ status: RateModalStatus.Finished });

        // Stop counting after rating
        this.stopCounting();
    };

    /**
     * Checks if rate modal should be shown.
     *
     * @returns True if rate modal should be shown, false otherwise.
     */
    public shouldShowRateModal = (): boolean => {
        // Check if rate show setting is enabled
        if (!this.isShowRateSettingEnabled()) {
            return false;
        }

        // If flow is finished, do not show rate modal
        if (this.state.status === RateModalStatus.Finished) {
            return false;
        }

        // Step 2. If rate modal has not been shown yet, show it after 3rd connection
        if (this.state.status === RateModalStatus.Initial) {
            return this.state.connections >= RateModal.CONNECTIONS_TO_SHOW_AFTER_INSTALL;
        }

        // Step 4. If user has closed rate modal without rating, show it after 30th connection
        if (this.state.status === RateModalStatus.Hidden) {
            return this.state.connections >= RateModal.CONNECTIONS_TO_SHOW_AFTER_HIDE;
        }

        return false;
    };
}
