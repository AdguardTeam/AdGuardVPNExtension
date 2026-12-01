import { type Notifier } from '../../common/notifier';
import {
    DEFAULT_DESKTOP_APP_PROMO_STATE,
    DESKTOP_APP_PROMO_INDICATOR_MENU_OPENS,
    DESKTOP_APP_PROMO_DIALOG_CONNECTIONS,
    type DesktopAppPromoState,
    type DesktopAppPromoStatus,
    DownloadAppDialogAction,
    isDesktopAppPromoIndicatorActive,
} from '../../common/desktopAppPromo';
import { Prefs } from '../../common/prefs';
import { log } from '../../common/logger';
import { PromiseQueue } from '../../common/promiseQueue';
import { type StorageInterface } from '../browserApi/storage';
import { ConnectionsCounter } from '../connectionsCounter/connectionsCounter';
import { type CredentialsInterface } from '../credentials/Credentials';

const { decorator: serialized } = new PromiseQueue();

/**
 * Constructor parameters for {@link DesktopAppPromoService}.
 */
export interface DesktopAppPromoServiceParameters {
    /**
     * Browser local storage.
     */
    storage: StorageInterface;

    /**
     * Notifier service.
     */
    notifier: Notifier;

    /**
     * Credentials service, used to check whether the user is a free user.
     */
    credentials: CredentialsInterface;
}

/**
 * Promotes the desktop app to free users on Windows and macOS: shows the Download
 * app dialog after the second successful connection and the indicator in the popup menu
 * after the fifth one.
 *
 * One service owns both because their behaviour is linked: a user who pressed
 * Download in the dialog does not need the indicator, and both promos are gated by the
 * same counter. The counting rules are shared with the other features through
 * {@link ConnectionsCounter}, the number of connections is stored here.
 *
 * The state is stored in the browser local storage, so it survives closing the
 * popup and restarting the browser.
 *
 * Flow of state:
 * 1) After installation: no state, both promotions are inactive. The counter is the
 *    promotion's own, so connections made before the promotion existed are not counted.
 * 2) After each counted successful connection the eligibility is re-checked.
 * 3) Dialog: shown from the 2nd connection to free users on Windows/macOS, until
 *    the user acts on it. Any action dismisses it for good; the Download action
 *    additionally suppresses the menu indicator.
 * 4) Indicator: shown from the 5th connection, hidden by a click on the menu item or by
 *    the fifth menu opening without a click, whichever comes first.
 * 5) The promotion stops listening to the connectivity events once both parts are over.
 */
export class DesktopAppPromoService extends ConnectionsCounter {
    /**
     * Key for the promo state in the browser local storage.
     */
    private static readonly STATE_KEY = 'desktop.app.promo.state';

    /**
     * Browser local storage.
     */
    private storage: StorageInterface;

    /**
     * Credentials service.
     */
    private credentials: CredentialsInterface;

    /**
     * Current promo state.
     */
    private state: DesktopAppPromoState = { ...DEFAULT_DESKTOP_APP_PROMO_STATE };

    /**
     * Whether the stored state was read successfully.
     *
     * Until then {@link state} is the default one, and writing it would overwrite a
     * real record: a dismissed dialog or a hidden indicator would come back. This
     * can happen when an earlier init step throws — {@link markDependenciesReady}
     * still opens the gate, and a message that arrives later must not persist.
     */
    private isStateLoaded = false;

    /**
     * Resolves once the stored state has been read.
     *
     * On a cold service worker the message handlers and the popup data request are
     * handled before {@link initState} finishes; without this gate they would read
     * the default state and write it over the stored one.
     */
    private ready: Promise<void>;

    /**
     * Marks {@link ready} as resolved.
     */
    private resolveReady: () => void = () => {};

    /**
     * Constructor.
     *
     * @param params Constructor parameters.
     */
    constructor({ storage, notifier, credentials }: DesktopAppPromoServiceParameters) {
        super({ notifier });

        this.storage = storage;
        this.credentials = credentials;

        this.ready = new Promise<void>((resolve) => {
            this.resolveReady = resolve;
        });
    }

    /**
     * Reads the state from storage and starts counting connections.
     */
    public initState = async (): Promise<void> => {
        try {
            let stored: DesktopAppPromoState | null = null;
            let isReadFailed = false;

            try {
                stored = await this.storage.get<DesktopAppPromoState>(
                    DesktopAppPromoService.STATE_KEY,
                ) ?? null;
                this.isStateLoaded = true;
            } catch (e) {
                isReadFailed = true;
                log.error('[vpn.DesktopAppPromoService]: Unable to read the promo state:', e?.message);
            }

            this.state = stored ?? { ...DEFAULT_DESKTOP_APP_PROMO_STATE };

            // A failed read must not overwrite the stored record with the defaults:
            // that would bring back a dismissed dialog and a hidden indicator.
            if (!stored && !isReadFailed) {
                await this.persist();
            }

            // Without the stored counters this session cannot count either — the first
            // connection would persist the in-memory state over the record.
            if (!isReadFailed && this.isCountingEnabled()) {
                this.startCounting();
            }
        } finally {
            this.resolveReady();
        }
    };

    /**
     * Lets the popup data request through even if {@link initState} never ran.
     *
     * If an earlier module of the asynchronous init chain throws, `main.ts` catches
     * the error and never calls `initState()`, so the gate would not settle and the
     * popup would wait for the promo status forever. `main.ts` calls this from the
     * `finally` of the chain, the same way as `authSideEffects.markDependenciesReady()`.
     */
    public markDependenciesReady = (): void => {
        this.resolveReady();
    };

    /**
     * Returns the indicator verdict for the popup.
     *
     * @returns Promise that resolves with the indicator verdict.
     */
    public getStatus = async (): Promise<DesktopAppPromoStatus> => {
        await this.ready;

        return this.buildStatus();
    };

    /**
     * Checks whether the Download app dialog should be shown.
     *
     * The dialog is shown only to free users on Windows and macOS, and only until
     * the user acts on it.
     *
     * @param isPremiumToken Premium status if it is already known to the caller, so
     * the credentials are not queried one more time.
     *
     * @returns Promise that resolves with true if the dialog should be shown.
     */
    public shouldShowDialog = async (isPremiumToken?: boolean): Promise<boolean> => {
        await this.ready;

        if (this.state.isDialogDismissed) {
            return false;
        }

        if (this.state.connections < DESKTOP_APP_PROMO_DIALOG_CONNECTIONS) {
            return false;
        }

        const isPremiumUser = isPremiumToken ?? await this.credentials.isPremiumToken();
        if (isPremiumUser) {
            return false;
        }

        return Prefs.hasDesktopAppForOs();
    };

    /**
     * Marks the dialog as dismissed, so it is never shown again.
     *
     * The Download action additionally suppresses the menu indicator.
     *
     * @param action What the user did in the dialog.
     */
    public markDialogDismissed = async (action: DownloadAppDialogAction): Promise<void> => {
        await this.ready;

        if (this.state.isDialogDismissed) {
            return;
        }

        await this.updateState({
            isDialogDismissed: true,
            isDownloadClicked: this.state.isDownloadClicked
                || action === DownloadAppDialogAction.Download,
        });

        this.stopCountingIfFinished();
    };

    /**
     * Registers a menu opening while the indicator was visible.
     *
     * When the configured number of openings is reached, the indicator is hidden.
     */
    public registerMenuOpened = async (): Promise<void> => {
        await this.ready;

        if (!this.buildStatus().isIndicatorActive) {
            return;
        }

        const menuOpens = this.state.menuOpens + 1;

        await this.updateState({
            menuOpens,
            isIndicatorHidden: menuOpens >= DESKTOP_APP_PROMO_INDICATOR_MENU_OPENS,
        });

        this.stopCountingIfFinished();
    };

    /**
     * Hides the indicator for good — called when the user clicks the promo menu item.
     */
    public hideIndicator = async (): Promise<void> => {
        await this.ready;

        if (this.state.isIndicatorHidden) {
            return;
        }

        await this.updateState({ isIndicatorHidden: true });

        this.stopCountingIfFinished();
    };

    /**
     * Number of connections counted by the promotion.
     */
    protected override get connections(): number {
        return this.state.connections;
    }

    /**
     * Saves the number of connections counted by the promotion.
     *
     * The popup is not notified here: an open popup learns about the indicator from
     * {@link handleCountedConnection}, and only when it actually becomes due.
     *
     * @param connections New number of counted connections.
     */
    protected override async saveConnections(connections: number): Promise<void> {
        this.state = { ...this.state, connections };

        await this.persist();
    }

    /**
     * Handles the connection counted by the counter.
     *
     * The counter has already saved the new number, so the previous one is one less.
     */
    protected override async handleCountedConnection(): Promise<void> {
        if (await this.shouldShowDialog()) {
            this.notifier.notifyListeners(this.notifier.types.SHOW_DOWNLOAD_APP_MODAL);
        }

        const previousConnections = this.state.connections - 1;
        const wasIndicatorActive = isDesktopAppPromoIndicatorActive(this.state, previousConnections);

        if (!wasIndicatorActive && this.buildStatus().isIndicatorActive) {
            this.notifyStatusUpdated();
        }
    }

    /**
     * The promotion needs the connections until both of its parts are over: the
     * dialog is dismissed and the indicator is gone. Download in the dialog ends
     * the indicator part without setting `isIndicatorHidden`, so it must stop the
     * counting as well.
     */
    protected override isCountingEnabled(): boolean {
        return !(this.state.isDialogDismissed
            && (this.state.isIndicatorHidden || this.state.isDownloadClicked));
    }

    /**
     * Stops listening to the connectivity state changes once both promos are over,
     * so a user who is done with them does not keep the service worker busy.
     */
    private stopCountingIfFinished(): void {
        if (!this.isCountingEnabled()) {
            this.stopCounting();
        }
    }

    /**
     * Builds the status pushed to the popup.
     *
     * @returns The indicator verdict.
     */
    private buildStatus(): DesktopAppPromoStatus {
        return {
            isIndicatorActive: isDesktopAppPromoIndicatorActive(this.state, this.state.connections),
        };
    }

    /**
     * Applies a partial update, persists it and notifies the popup.
     *
     * @param partial Fields to change.
     */
    private async updateState(partial: Partial<DesktopAppPromoState>): Promise<void> {
        this.state = { ...this.state, ...partial };

        await this.persist();
        this.notifyStatusUpdated();
    }

    /**
     * Persists the current state, serialised with the other writes so an older
     * snapshot cannot land after a newer one.
     *
     * Nothing is written until the stored state has been read: the in-memory state
     * is the default one until then, and saving it would overwrite a real record.
     */
    @serialized
    private async persist(): Promise<void> {
        if (!this.isStateLoaded) {
            log.debug('[vpn.DesktopAppPromoService.persist]: The stored state is not read yet, skipping the write');

            return;
        }

        try {
            await this.storage.set(DesktopAppPromoService.STATE_KEY, this.state);
        } catch (e) {
            log.error('[vpn.DesktopAppPromoService.persist]: Unable to save the promo state:', e?.message);
        }
    }

    /**
     * Sends the current status to the popup.
     */
    private notifyStatusUpdated(): void {
        this.notifier.notifyListeners(
            this.notifier.types.DESKTOP_APP_PROMO_STATUS_UPDATED,
            this.buildStatus(),
        );
    }
}
