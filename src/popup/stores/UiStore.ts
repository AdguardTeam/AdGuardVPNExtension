import { action, computed, observable } from 'mobx';
import isNil from 'lodash/isNil';

import { type ExperimentSlotValues } from '../../background/abTestManager/ABTestManager';
import { messenger } from '../../common/messenger';
import { ONBOARDING_GOALS, ONBOARDING_GOAL_FLAG, type OnboardingGoal } from '../../common/constants';
import { AG55378_ONBOARDING_B_VERSION_NAME, AG55378_ONBOARDING_SLOT } from '../../background/abTestManager/constants';

import type { RootStore } from './RootStore';

export type { OnboardingGoal } from '../../common/constants';
export { ONBOARDING_GOALS } from '../../common/constants';

export class UiStore {
    @observable public isOpenLocationsScreen: boolean = false;

    @observable public isOpenOptionsModal: boolean = false;

    @observable public isUsageDataModalOpen: boolean = false;

    @observable private isOpenRecovery: boolean = false;

    @observable private isConnecting: boolean = false;

    /**
     * Flag indicating if region notice should be shown.
     * Retrieved from backend.
     */
    @observable public shouldShowRegionNotice: boolean = false;

    /**
     * Flag for the notice if some locations are not available.
     *
     * Init value is `true`.
     */
    @observable public isShownVpnBlockedErrorNotice: boolean = true;

    /**
     * Flag for the details modal if some locations are not available.
     *
     * Init value is `false`.
     */
    @observable public isShownVpnBlockedErrorDetails: boolean = false;

    /**
     * Flag for the notice with timer for the limited offer for free accounts.
     *
     * Init value is `true`.
     */
    @observable public shouldShowLimitedOfferNotice: boolean = true;

    /**
     * Flag for the details modal for the limited offer.
     *
     * Init value is `false`.
     */
    @observable public shouldShowLimitedOfferDetails: boolean = false;

    /**
     * Flag for the mobile Edge promo modal display.
     *
     * Init value is `false`.
     */
    @observable public shouldShowMobileEdgePromoModal: boolean = false;

    /**
     * Flag for the streaming modal display.
     *
     * Init value is `false`.
     */
    @observable public isStreamingModalOpen: boolean = false;

    /**
     * Flag for the download app dialog display. AG-60996.
     *
     * Init value is `false`.
     */
    @observable public shouldShowDownloadAppDialog: boolean = false;

    /**
     * Cached A/B experiment variant assignments.
     */
    @observable private experimentVariants: ExperimentSlotValues = {};

    /**
     * Selected onboarding goal for the AG-55378 personalized onboarding.
     * `null` until a goal is chosen; stays `null` if the choice screen is closed.
     */
    @observable public onboardingGoal: OnboardingGoal | null = null;

    /**
     * Streaming platforms to display in the modal.
     */
    @observable public streamingPlatforms: string[] = [];

    private rootStore: RootStore;

    constructor(rootStore: RootStore) {
        this.rootStore = rootStore;
    }

    @action private enableConnecting = (): void => {
        this.isConnecting = true;
    };

    @action private disableConnecting = (): void => {
        this.isConnecting = false;
    };

    @action public openLocationsScreen = (): void => {
        this.isOpenLocationsScreen = true;
    };

    @action public closeLocationsScreen = (): void => {
        this.isOpenLocationsScreen = false;
    };

    @action public openOptionsModal = (): void => {
        this.isOpenOptionsModal = true;
    };

    @action public closeOptionsModal = (): void => {
        this.isOpenOptionsModal = false;
    };

    @action public openUsageDataModal = (): void => {
        this.isUsageDataModalOpen = true;
    };

    @action public closeUsageDataModal = (): void => {
        this.isUsageDataModalOpen = false;
    };

    @action public setShouldShowRegionNotice = (value: boolean): void => {
        this.shouldShowRegionNotice = value;
    };

    /**
     * Whether another screen or dialog is rendered on top of the home screen.
     *
     * Reads what the popup renders above it: the menu, the promo offer dialog,
     * the device limit screen, the switch-to-desktop dialog, the connection
     * error dialog, the rate dialogs and the download app dialog.
     */
    @computed public get isHomeScreenCovered(): boolean {
        const {
            settingsStore,
            vpnStore,
            authStore,
        } = this.rootStore;

        const isDeviceLimitScreenRendered = vpnStore.tooManyDevicesConnected
            && !isNil(vpnStore.maxDevicesAllowed);

        return this.isOpenOptionsModal
            || this.shouldShowLimitedOfferDetails
            || isDeviceLimitScreenRendered
            || this.isShownVpnBlockedErrorDetails
            || settingsStore.showServerErrorPopup
            || authStore.showRateModal
            || authStore.showConfirmRateModal
            || this.isDownloadAppDialogVisible;
    }

    @action public openVpnBlockedErrorNotice = (): void => {
        this.isShownVpnBlockedErrorNotice = true;
    };

    @action public closeVpnBlockedErrorNotice = async (): Promise<void> => {
        this.isShownVpnBlockedErrorNotice = false;
        this.shouldShowRegionNotice = false;
        await messenger.markRegionNoticeAsShown();
    };

    @action public openVpnBlockedErrorDetails = (): void => {
        // hide the notice
        this.isShownVpnBlockedErrorNotice = false;
        // show the details
        this.isShownVpnBlockedErrorDetails = true;
    };

    @action public closeVpnBlockedErrorDetails = async (): Promise<void> => {
        this.isShownVpnBlockedErrorDetails = false;

        this.shouldShowRegionNotice = false;
        await messenger.markRegionNoticeAsShown();
    };

    /**
     * Opens the notice with timer for the limited offer.
     */
    @action public openLimitedOfferNotice = (): void => {
        this.shouldShowLimitedOfferNotice = true;
    };

    /**
     * Closes the notice with timer for the limited offer.
     */
    @action private closeLimitedOfferNotice = (): void => {
        this.shouldShowLimitedOfferNotice = false;
    };

    /**
     * Opens the details modal for the limited offer.
     */
    @action public openLimitedOfferDetails = (): void => {
        // hide the notice
        this.shouldShowLimitedOfferNotice = false;
        // show the details
        this.shouldShowLimitedOfferDetails = true;
    };

    /**
     * Closes the details modal for the limited offer.
     */
    @action public closeLimitedOfferDetails = (): void => {
        this.shouldShowLimitedOfferDetails = false;
    };

    /**
     * Opens the modal for the mobile edge extension promo.
     */
    @action public openMobileEdgePromoModal = (): void => {
        this.shouldShowMobileEdgePromoModal = true;
    };

    /**
     * Closes the modal for the mobile edge extension promo.
     */
    @action public closeMobileEdgePromoModal = (): void => {
        this.shouldShowMobileEdgePromoModal = false;
    };

    /**
     * Opens the download app dialog.
     */
    @action public openDownloadAppDialog = (): void => {
        this.shouldShowDownloadAppDialog = true;
    };

    /**
     * Closes the download app dialog.
     */
    @action public closeDownloadAppDialog = (): void => {
        this.shouldShowDownloadAppDialog = false;
    };

    /**
     * Opens the streaming modal with the given platforms.
     *
     * @param platforms Array of streaming platform names.
     */
    @action public openStreamingModal = (platforms: string[]): void => {
        this.streamingPlatforms = platforms;
        this.isStreamingModalOpen = true;
    };

    /**
     * Closes the streaming modal.
     */
    @action public closeStreamingModal = (): void => {
        this.isStreamingModalOpen = false;
        this.streamingPlatforms = [];
    };

    /**
     * Sets experiment variant assignments.
     *
     * @param variants Variant cache from the background.
     */
    @action public setExperimentVariants(variants: ExperimentSlotValues): void {
        this.experimentVariants = variants;
    }

    /**
     * Sets the selected onboarding goal for the personalized onboarding flow,
     * persisting it to flags storage so it survives a popup close/reopen.
     *
     * @param goal Selected goal, or `null` when the choice screen is closed.
     */
    @action public setOnboardingGoal(goal: OnboardingGoal | null): Promise<void> {
        this.onboardingGoal = goal;
        return messenger.setOnboardingGoal(goal);
    }

    /**
     * Restores the selected onboarding goal from persisted flags storage data
     * (e.g. after the popup is reopened).
     *
     * @param flagsStorageData Flags storage data from the background.
     */
    @action public setOnboardingGoalFromFlags(flagsStorageData: { [key: string]: boolean }): void {
        const matchedGoal = ONBOARDING_GOALS.find((goal) => flagsStorageData[ONBOARDING_GOAL_FLAG[goal]]);
        this.onboardingGoal = matchedGoal ?? null;
    }

    /**
     * Whether a dialog owned by this store is open.
     *
     * Popup dialogs are not centralised, so every store that owns dialogs lists
     * them here; {@link isAnyModalOpen} aggregates these getters.
     */
    @computed public get isModalOpen(): boolean {
        return this.isOpenOptionsModal
            || this.isShownVpnBlockedErrorDetails
            || this.shouldShowLimitedOfferDetails
            || this.shouldShowMobileEdgePromoModal
            || this.isStreamingModalOpen;
    }

    /**
     * Whether any popup dialog is open.
     *
     * Dialogs are owned by different stores, so each store exposes its own
     * `isModalOpen` getter and this one only aggregates them: a new dialog is
     * registered in the store that owns it, not here.
     */
    @computed public get isAnyModalOpen(): boolean {
        const { settingsStore, authStore, vpnStore } = this.rootStore;

        return this.isModalOpen
            || settingsStore.isModalOpen
            || authStore.isModalOpen
            || vpnStore.isModalOpen;
    }

    /**
     * Whether the download app dialog should be rendered right now.
     *
     * The dialog is never shown on top of another popup dialog: while any
     * other dialog is open, the download app dialog waits.
     */
    @computed public get isDownloadAppDialogVisible(): boolean {
        return this.shouldShowDownloadAppDialog && !this.isAnyModalOpen;
    }

    /**
     * Whether the AG-55378 personalized onboarding test variant should be shown.
     */
    @computed public get isPersonalizedOnboardingVariant(): boolean {
        return this.experimentVariants[AG55378_ONBOARDING_SLOT] === AG55378_ONBOARDING_B_VERSION_NAME;
    }
}
