import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
} from 'vitest';

const setOnboardingGoal = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
const markRegionNoticeAsShown = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock('../../../src/common/messenger', () => ({
    messenger: { setOnboardingGoal, markRegionNoticeAsShown },
}));

// eslint-disable-next-line import/first
import { UiStore } from '../../../src/popup/stores/UiStore';
// eslint-disable-next-line import/first
import { RootStore } from '../../../src/popup/stores/RootStore';
// eslint-disable-next-line import/first
import { FLAGS_FIELDS } from '../../../src/common/constants';
// eslint-disable-next-line import/first
import {
    AG55378_ONBOARDING_SLOT,
    AG55378_ONBOARDING_B_VERSION_NAME,
} from '../../../src/background/abTestManager/constants';

const makeStore = (): UiStore => {
    // rootStore is only stored, not used by the fields under test
    return new UiStore({} as never);
};

describe('UiStore personalized onboarding', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('isPersonalizedOnboardingVariant is false by default (non-personalized is default)', () => {
        const store = makeStore();
        expect(store.isPersonalizedOnboardingVariant).toBe(false);
    });

    it('isPersonalizedOnboardingVariant stays false when no variant is assigned', () => {
        const store = makeStore();
        store.setExperimentVariants({});
        expect(store.isPersonalizedOnboardingVariant).toBe(false);
    });

    it('isPersonalizedOnboardingVariant is true only when the b version is assigned', () => {
        const store = makeStore();
        store.setExperimentVariants({ [AG55378_ONBOARDING_SLOT]: AG55378_ONBOARDING_B_VERSION_NAME });
        expect(store.isPersonalizedOnboardingVariant).toBe(true);
    });

    it('onboardingGoal defaults to null and can be set', async () => {
        const store = makeStore();
        expect(store.onboardingGoal).toBeNull();
        await store.setOnboardingGoal('privacy');
        expect(store.onboardingGoal).toBe('privacy');
        await store.setOnboardingGoal(null);
        expect(store.onboardingGoal).toBeNull();
    });

    it('setOnboardingGoal persists the selected goal atomically', async () => {
        const store = makeStore();
        await store.setOnboardingGoal('streaming');

        expect(setOnboardingGoal).toHaveBeenCalledTimes(1);
        expect(setOnboardingGoal).toHaveBeenCalledWith('streaming');
    });

    it('setOnboardingGoalFromFlags restores the goal from flags storage', () => {
        const store = makeStore();
        store.setOnboardingGoalFromFlags({
            [FLAGS_FIELDS.ONBOARDING_GOAL_PRIVACY]: false,
            [FLAGS_FIELDS.ONBOARDING_GOAL_STREAMING]: true,
            [FLAGS_FIELDS.ONBOARDING_GOAL_BYPASS]: false,
        });
        expect(store.onboardingGoal).toBe('streaming');
    });

    it('setOnboardingGoalFromFlags restores null when no goal flag is set', () => {
        const store = makeStore();
        store.setOnboardingGoalFromFlags({
            [FLAGS_FIELDS.ONBOARDING_GOAL_PRIVACY]: false,
            [FLAGS_FIELDS.ONBOARDING_GOAL_STREAMING]: false,
            [FLAGS_FIELDS.ONBOARDING_GOAL_BYPASS]: false,
        });
        expect(store.onboardingGoal).toBeNull();
    });
});

describe('UiStore isAnyModalOpen', () => {
    interface OtherStoresModals {
        settings?: boolean;
        auth?: boolean;
        vpn?: boolean;
    }

    /**
     * Creates the store with a root store stub whose child stores expose their
     * own `isModalOpen` getters.
     *
     * @param modals Which child stores report an open dialog.
     */
    const makeStoreWithOtherStores = (modals: OtherStoresModals = {}): UiStore => {
        const rootStore = {
            settingsStore: { isModalOpen: modals.settings ?? false },
            authStore: { isModalOpen: modals.auth ?? false },
            vpnStore: { isModalOpen: modals.vpn ?? false },
        };

        return new UiStore(rootStore as never);
    };

    it('is false when no store has an open dialog', () => {
        const store = makeStoreWithOtherStores();

        expect(store.isAnyModalOpen).toBe(false);
    });

    it('reports a dialog opened from another store', () => {
        expect(makeStoreWithOtherStores({ settings: true }).isAnyModalOpen).toBe(true);
        expect(makeStoreWithOtherStores({ auth: true }).isAnyModalOpen).toBe(true);
        expect(makeStoreWithOtherStores({ vpn: true }).isAnyModalOpen).toBe(true);
    });

    it('reports a dialog owned by the UI store itself', () => {
        const store = makeStoreWithOtherStores();
        store.openMobileEdgePromoModal();

        expect(store.isAnyModalOpen).toBe(true);
    });

    it('covers every dialog flag owned by the UI store', () => {
        const store = makeStoreWithOtherStores();

        store.openOptionsModal();
        expect(store.isAnyModalOpen).toBe(true);
        store.closeOptionsModal();
        expect(store.isAnyModalOpen).toBe(false);

        store.openLimitedOfferDetails();
        expect(store.isAnyModalOpen).toBe(true);
        store.closeLimitedOfferDetails();
        expect(store.isAnyModalOpen).toBe(false);

        store.openMobileEdgePromoModal();
        expect(store.isAnyModalOpen).toBe(true);
        store.closeMobileEdgePromoModal();
        expect(store.isAnyModalOpen).toBe(false);

        store.openStreamingModal(['netflix']);
        expect(store.isAnyModalOpen).toBe(true);
        store.closeStreamingModal();
        expect(store.isAnyModalOpen).toBe(false);

        store.isShownVpnBlockedErrorDetails = true;
        expect(store.isAnyModalOpen).toBe(true);
    });
});

describe('UiStore download app dialog visibility', () => {
    interface DialogFlags {
        isOpenOptionsModal?: boolean;
        isShownVpnBlockedErrorDetails?: boolean;
        shouldShowLimitedOfferDetails?: boolean;
        shouldShowMobileEdgePromoModal?: boolean;
        isSettingsModalOpen?: boolean;
        isAuthModalOpen?: boolean;
        isVpnModalOpen?: boolean;
    }

    /**
     * Creates the store with a root store stub whose child stores expose the
     * dialog state read by the visibility computed.
     *
     * @param flags Dialog flags which are open.
     */
    const makeStoreWithDialogs = (flags: DialogFlags = {}): UiStore => {
        const rootStore = {
            settingsStore: { isModalOpen: flags.isSettingsModalOpen ?? false },
            authStore: { isModalOpen: flags.isAuthModalOpen ?? false },
            vpnStore: { isModalOpen: flags.isVpnModalOpen ?? false },
        };

        const store = new UiStore(rootStore as never);

        store.isOpenOptionsModal = flags.isOpenOptionsModal ?? false;
        store.isShownVpnBlockedErrorDetails = flags.isShownVpnBlockedErrorDetails ?? false;
        store.shouldShowLimitedOfferDetails = flags.shouldShowLimitedOfferDetails ?? false;
        store.shouldShowMobileEdgePromoModal = flags.shouldShowMobileEdgePromoModal ?? false;

        return store;
    };

    it('is not visible until the dialog is opened', () => {
        const store = makeStoreWithDialogs();

        expect(store.isDownloadAppDialogVisible).toBe(false);
    });

    it('is visible when the dialog is opened and no other dialog is open', () => {
        const store = makeStoreWithDialogs();
        store.openDownloadAppDialog();

        expect(store.isDownloadAppDialogVisible).toBe(true);
    });

    it('is hidden when a dialog of another store is open', () => {
        const store = makeStoreWithDialogs({ isAuthModalOpen: true });
        store.openDownloadAppDialog();

        expect(store.isDownloadAppDialogVisible).toBe(false);
    });

    it('becomes visible after the other dialog is closed', () => {
        const store = makeStoreWithDialogs({ shouldShowMobileEdgePromoModal: true });
        store.openDownloadAppDialog();

        expect(store.isDownloadAppDialogVisible).toBe(false);

        store.closeMobileEdgePromoModal();

        expect(store.isDownloadAppDialogVisible).toBe(true);
    });

    it('is hidden after closing the dialog', () => {
        const store = makeStoreWithDialogs();
        store.openDownloadAppDialog();
        store.closeDownloadAppDialog();

        expect(store.isDownloadAppDialogVisible).toBe(false);
    });
});

describe('UiStore isHomeScreenCovered', () => {
    let rootStore: RootStore;

    beforeEach(() => {
        rootStore = new RootStore();
    });

    it('is false when nothing covers the home screen', () => {
        expect(rootStore.uiStore.isHomeScreenCovered).toBe(false);
    });

    it('is true when the menu covers the home screen', () => {
        rootStore.uiStore.openOptionsModal();

        expect(rootStore.uiStore.isHomeScreenCovered).toBe(true);
    });

    it('is true when the promo offer dialog covers the home screen', () => {
        rootStore.uiStore.openLimitedOfferDetails();

        expect(rootStore.uiStore.isHomeScreenCovered).toBe(true);
    });

    it('is true when the device limit screen covers the home screen', () => {
        rootStore.vpnStore.setTooManyDevicesConnected(true);
        rootStore.vpnStore.setMaxDevicesAllowed(3);

        expect(rootStore.uiStore.isHomeScreenCovered).toBe(true);
    });

    it('is false when too many devices are connected but the limit is unknown', () => {
        rootStore.vpnStore.setTooManyDevicesConnected(true);

        expect(rootStore.uiStore.isHomeScreenCovered).toBe(false);
    });

    it('is true when the switch-to-desktop dialog covers the home screen', () => {
        rootStore.uiStore.openVpnBlockedErrorDetails();

        expect(rootStore.uiStore.isHomeScreenCovered).toBe(true);
    });

    it('is true when the connection error dialog covers the home screen', () => {
        rootStore.settingsStore.openServerErrorPopup();

        expect(rootStore.uiStore.isHomeScreenCovered).toBe(true);
    });

    it('is true when the rate dialog covers the home screen', () => {
        rootStore.authStore.setShouldShowRateModal(true);

        expect(rootStore.uiStore.isHomeScreenCovered).toBe(true);
    });

    it('is true when the confirm rate dialog covers the home screen', () => {
        rootStore.authStore.openConfirmRateModal();

        expect(rootStore.uiStore.isHomeScreenCovered).toBe(true);
    });

    it('is false when the covering dialog closes', async () => {
        rootStore.uiStore.openVpnBlockedErrorDetails();

        expect(rootStore.uiStore.isHomeScreenCovered).toBe(true);

        await rootStore.uiStore.closeVpnBlockedErrorDetails();

        expect(rootStore.uiStore.isHomeScreenCovered).toBe(false);
    });
});
