import {
    observable,
    action,
    runInAction,
    computed,
} from 'mobx';

import { messenger } from '../../common/messenger';
import { FLAGS_FIELDS } from '../../common/constants';
import { type AuthCacheData, AuthCacheKey } from '../../background/authentication/authCacheTypes';
import { isWebAuthState, WebAuthAction, WebAuthState } from '../../background/auth/webAuthEnums';

import { RequestStatus } from './constants';
import type { RootStore } from './RootStore';

export class AuthStore {
    @observable public authenticated = false;

    @observable public authenticatedStatusRetrieved = false;

    @observable public policyAgreement = false;

    @observable public helpUsImprove = false;

    @observable private marketingConsent = false;

    @observable public requestProcessState = RequestStatus.Done;

    @observable private isNewUser: boolean;

    @observable private isFirstRun: boolean;

    @observable private showNewsletter: boolean;

    @observable private showOnboarding: boolean;

    @observable private showUpgradeScreen: boolean;

    @observable private forceShowUpgradeScreen: boolean = false;

    @observable public showRateModal = false;

    @observable public showConfirmRateModal = false;

    @observable public rating = 0;

    @observable public showHintPopup = false;

    @observable public username: string | null = null;

    /**
     * Current state of web authentication flow.
     */
    @observable public webAuthFlowState = WebAuthState.Idle;

    private rootStore: RootStore;

    constructor(rootStore: RootStore) {
        this.rootStore = rootStore;
    }

    @action public getAuthCacheFromBackground = async (): Promise<void> => {
        const consentData = await messenger.getConsentData();
        this.applyAuthCache(consentData);
    };

    /**
     * Applies auth cache data to the store.
     *
     * @param data Auth cache data to apply.
     */
    @action public applyAuthCache = (data: AuthCacheData): void => {
        this.policyAgreement = data.policyAgreement;
        this.helpUsImprove = data.helpUsImprove;
        this.webAuthFlowState = data.webAuthFlowState;
    };

    @action public setFlagsStorageData = (flagsStorageData: { [key: string]: boolean }): void => {
        this.isNewUser = flagsStorageData[FLAGS_FIELDS.IS_NEW_USER];
        this.showNewsletter = flagsStorageData[FLAGS_FIELDS.SHOW_NEWSLETTER];
        this.showOnboarding = flagsStorageData[FLAGS_FIELDS.SHOW_ONBOARDING];
        this.showUpgradeScreen = flagsStorageData[FLAGS_FIELDS.SHOW_UPGRADE_SCREEN];
        this.showRateModal = flagsStorageData[FLAGS_FIELDS.SHOULD_SHOW_RATE_MODAL];
    };

    /**
     * Sets user decision on marketing consent on store only.
     *
     * @param value Value indicating whether the user consents to marketing.
     */
    @action public setMarketingConsent = async (value: boolean): Promise<void> => {
        this.marketingConsent = value;
    };

    /**
     * Updates user decision on marketing consent both locally and on background.
     *
     * @param value Value indicating whether the user consents to marketing.
     */
    @action public updateMarketingConsent = async (value: boolean): Promise<void> => {
        // Note: no matter what decision choose user, we should close newsletter
        await Promise.all([
            messenger.updateMarketingConsent(value),
            messenger.setFlag(FLAGS_FIELDS.SHOW_NEWSLETTER, false),
        ]);
        runInAction(() => {
            this.marketingConsent = value;
            this.showNewsletter = false;
        });
    };

    @action public setShowOnboarding = async (value: boolean): Promise<void> => {
        await messenger.setFlag(FLAGS_FIELDS.SHOW_ONBOARDING, value);
        runInAction(() => {
            this.showOnboarding = value;
        });
    };

    @action public setShowUpgradeScreen = async (value: boolean): Promise<void> => {
        if (!value) {
            this.forceShowUpgradeScreen = false;
        }

        await messenger.setFlag(FLAGS_FIELDS.SHOW_UPGRADE_SCREEN, value);
        runInAction(() => {
            this.showUpgradeScreen = value;
        });
    };

    @action public setForceShowUpgradeScreen = (value: boolean): void => {
        this.forceShowUpgradeScreen = value;
    };

    @action public setIsFirstRun = (value: boolean): void => {
        this.isFirstRun = value;
    };

    /**
     * AG-10009 Promo screens should be shown only on first run or for new users authenticated.
     * Promo screens:
     * - Newsletter Screen
     * - Onboarding Screen
     * - Upgrade Screen
     */
    @computed
    private get shouldRenderPromo(): boolean {
        return this.isFirstRun || this.isNewUser;
    }

    @computed
    public get renderNewsletter(): boolean {
        return this.shouldRenderPromo && this.showNewsletter && !this.marketingConsent;
    }

    @computed
    public get renderOnboarding(): boolean {
        return this.showOnboarding && this.shouldRenderPromo;
    }

    @computed
    public get renderUpgradeScreen(): boolean {
        return this.forceShowUpgradeScreen || (this.showUpgradeScreen && this.shouldRenderPromo);
    }

    @action public setIsAuthenticated = (value: boolean): void => {
        this.authenticated = value;
    };

    @action public setAuthenticatedStatusRetrieved = (value: boolean): void => {
        this.authenticatedStatusRetrieved = value;
    };

    @action public deauthenticate = async (): Promise<void> => {
        this.authenticated = false;
        await messenger.deauthenticateUser();
    };

    @action public setPolicyAgreement = async (value: boolean): Promise<void> => {
        await messenger.updateAuthCache(AuthCacheKey.PolicyAgreement, value);
        runInAction(() => {
            this.policyAgreement = value;
        });
    };

    @action public setHelpUsImprove = async (value: boolean): Promise<void> => {
        await messenger.updateAuthCache(AuthCacheKey.HelpUsImprove, value);
        runInAction(() => {
            this.helpUsImprove = value;
        });
    };

    @action public onPolicyAgreementReceived = async (): Promise<void> => {
        await messenger.setConsentData(this.policyAgreement, this.helpUsImprove);
    };

    /**
     * Handles updates to the authentication cache.
     *
     * @param field The field to update.
     * @param value The new value for the field.
     */
    @action public handleAuthCacheUpdate = <T extends AuthCacheKey>(field: T, value: AuthCacheData[T]): void => {
        switch (field) {
            case AuthCacheKey.PolicyAgreement:
                if (typeof value === 'boolean') {
                    this.policyAgreement = value;
                }
                break;
            case AuthCacheKey.HelpUsImprove:
                if (typeof value === 'boolean') {
                    this.helpUsImprove = value;
                }
                break;
            case AuthCacheKey.WebAuthFlowState:
                if (isWebAuthState(value)) {
                    this.webAuthFlowState = value;
                }
                break;
            default:
                break;
        }
    };

    /**
     * Starts the web authentication flow.
     *
     * The state comes from the response, because the notifier message can arrive after it and a
     * failure before the login page opens is visible only in the popup.
     *
     * @returns State the flow ended up in: `Loading` when the login page is opened, `Failed` or
     * `FailedByUser` when the start failed, `Idle` when the user cancelled while it was starting.
     */
    @action public startWebAuthFlow = async (): Promise<WebAuthState> => {
        this.requestProcessState = RequestStatus.Pending;

        const webAuthState = await messenger.sendWebAuthAction(WebAuthAction.Start);
        this.applyWebAuthFlowState(webAuthState);

        return webAuthState;
    };

    /**
     * Reopens the web authentication flow.
     *
     * While the flow is `Loading` — the login tab is open — this only focuses that tab, otherwise
     * it starts a new login page, which can fail like the first start.
     *
     * @returns State the flow ended up in after the action was applied.
     */
    @action public reopenWebAuthFlow = async (): Promise<WebAuthState> => {
        const webAuthState = await messenger.sendWebAuthAction(WebAuthAction.Reopen);
        this.applyWebAuthFlowState(webAuthState);

        return webAuthState;
    };

    /**
     * Applies the state reported by the background for the last flow action.
     *
     * @param webAuthState State the flow ended up in.
     */
    @action private applyWebAuthFlowState = (webAuthState: WebAuthState): void => {
        this.webAuthFlowState = webAuthState;
    };

    /**
     * Cancels the web authentication flow.
     */
    @action public cancelWebAuthFlow = async (): Promise<void> => {
        await messenger.sendWebAuthAction(WebAuthAction.Cancel);
        runInAction(() => {
            this.requestProcessState = RequestStatus.Done;
        });
    };

    /**
     * Closes "Failed to login" modal in auth screen.
     */
    @action public closeFailedToLoginModal = async (): Promise<void> => {
        await messenger.sendWebAuthAction(WebAuthAction.DismissFailure);
    };

    @action public setRating = (value: number): void => {
        this.rating = value;
    };

    /**
     * Closes rate modal without rating.
     */
    @action public closeRateModal = async (): Promise<void> => {
        await messenger.hideRateModalAfterCancel();
        runInAction(() => {
            this.showRateModal = false;
        });
    };

    /**
     * Closes rate modal and opens confirm rate modal.
     */
    @action public openConfirmRateModal = (): void => {
        this.showRateModal = false;
        this.showConfirmRateModal = true;
    };

    /**
     * Closes confirm rate modal after rating.
     */
    @action public closeConfirmRateModalAfterRate = async (): Promise<void> => {
        await messenger.hideRateModalAfterRate();
        runInAction(() => {
            this.showConfirmRateModal = false;
        });
    };

    /**
     * Closes confirm rate modal without rating.
     */
    @action public closeConfirmRateModalAfterCancel = async (): Promise<void> => {
        await messenger.hideRateModalAfterCancel();
        runInAction(() => {
            this.showConfirmRateModal = false;
        });
    };

    /**
     * Sets new value for {@link showRateModal}.
     *
     * @param value Value to set.
     */
    @action public setShouldShowRateModal = (value: boolean): void => {
        this.showRateModal = value;
    };

    @computed
    public get shouldShowHintPopup(): boolean {
        // Here we exclude the possibility of a modal window overlapping the hint.
        // TODO: It should be done with correct z-index (AG-24339)
        return this.showHintPopup
            && !this.showRateModal
            && !this.showConfirmRateModal
            && !this.rootStore.settingsStore.showServerErrorPopup
            && !this.rootStore.settingsStore.isVpnBlocked
            // host permissions should be granted to show the hint popup;
            // no `!` is used because of its semantics
            && this.rootStore.settingsStore.isHostPermissionsGranted
            && !this.rootStore.settingsStore.isLimitedOfferActive
            && !this.rootStore.settingsStore.showNotificationModal
            && !this.rootStore.uiStore.shouldShowDownloadAppDialog
            && !this.rootStore.vpnStore.tooManyDevicesConnected;
    }

    /**
     * Whether a dialog owned by this store is open.
     *
     * Popup dialogs are not centralised, so every store that owns dialogs lists
     * them here; the popup UI store aggregates these getters.
     */
    @computed
    public get isModalOpen(): boolean {
        return this.showRateModal || this.showConfirmRateModal;
    }

    @action public setShowHintPopup = (value: boolean): void => {
        this.showHintPopup = value;
    };

    @action public closeHintPopup = async (): Promise<void> => {
        await messenger.setHintPopupViewed();
        runInAction(() => {
            this.showHintPopup = false;
        });
    };

    @action public setUsername = (username: string | null): void => {
        this.username = username;
    };
}
