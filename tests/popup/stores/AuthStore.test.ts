import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
} from 'vitest';

const { setFlag, sendWebAuthAction } = vi.hoisted(() => ({
    setFlag: vi.fn().mockResolvedValue(undefined),
    sendWebAuthAction: vi.fn(),
}));
vi.mock('../../../src/common/messenger', () => ({
    messenger: {
        setFlag,
        sendWebAuthAction,
    },
}));

// eslint-disable-next-line import/first
import { AuthStore } from '../../../src/popup/stores/AuthStore';
// eslint-disable-next-line import/first
import { FLAGS_FIELDS } from '../../../src/common/constants';
// eslint-disable-next-line import/first
import { WebAuthAction, WebAuthState } from '../../../src/background/auth/webAuthEnums';
// eslint-disable-next-line import/first
import { type RootStore } from '../../../src/popup/stores/RootStore';

const makeStore = (): AuthStore => new AuthStore({} as unknown as RootStore);

/**
 * Seeds auth flags so the show-upgrade-screen observable is initialized.
 *
 * @param store Auth store to initialize.
 * @param overrides Flag values that override the defaults.
 */
const seedFlags = (store: AuthStore, overrides: Record<string, boolean> = {}): void => {
    store.setFlagsStorageData({
        [FLAGS_FIELDS.IS_NEW_USER]: true,
        [FLAGS_FIELDS.SHOW_NEWSLETTER]: false,
        [FLAGS_FIELDS.SHOW_ONBOARDING]: false,
        [FLAGS_FIELDS.SHOW_UPGRADE_SCREEN]: true,
        [FLAGS_FIELDS.SHOULD_SHOW_RATE_MODAL]: false,
        ...overrides,
    });
};

describe('AuthStore.setShowUpgradeScreen', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('hiding the upgrade screen persists the hidden state', async () => {
        const store = makeStore();
        await store.setShowUpgradeScreen(false);

        expect(setFlag).toHaveBeenCalledWith(FLAGS_FIELDS.SHOW_UPGRADE_SCREEN, false);
    });

    it('shows the upgrade screen when enabled', async () => {
        const store = makeStore();
        await store.setShowUpgradeScreen(true);

        expect(setFlag).toHaveBeenCalledWith(FLAGS_FIELDS.SHOW_UPGRADE_SCREEN, true);
    });

    it('persists when the flag is already enabled', async () => {
        const store = makeStore();
        seedFlags(store);

        await store.setShowUpgradeScreen(true);

        expect(setFlag).toHaveBeenCalledWith(FLAGS_FIELDS.SHOW_UPGRADE_SCREEN, true);
    });

    it('persists when the flag is already hidden', async () => {
        const store = makeStore();
        seedFlags(store, { [FLAGS_FIELDS.SHOW_UPGRADE_SCREEN]: false });

        await store.setShowUpgradeScreen(false);

        expect(setFlag).toHaveBeenCalledWith(FLAGS_FIELDS.SHOW_UPGRADE_SCREEN, false);
    });

    it('resets forced rendering before propagating a storage error and keeps the local flag stale', async () => {
        let rejectStorageWrite: (reason: Error) => void = () => {};
        setFlag.mockImplementationOnce(() => new Promise<void>((_, reject) => {
            rejectStorageWrite = reject;
        }));

        const store = makeStore();
        seedFlags(store);
        store.setForceShowUpgradeScreen(true);

        const pending = store.setShowUpgradeScreen(false);

        // The in-memory upgrade flag remains true until the storage write succeeds.
        expect(store.renderUpgradeScreen).toBe(true);

        rejectStorageWrite(new Error('storage unavailable'));
        await expect(pending).rejects.toThrow('storage unavailable');

        // Turning off the force flag leaves the stale in-memory upgrade flag visible.
        store.setForceShowUpgradeScreen(false);
        expect(store.renderUpgradeScreen).toBe(true);
    });

    it('clears the forced upgrade screen when hiding it', async () => {
        const store = makeStore();
        seedFlags(store);
        store.setForceShowUpgradeScreen(true);
        expect(store.renderUpgradeScreen).toBe(true);

        await store.setShowUpgradeScreen(false);

        expect(store.renderUpgradeScreen).toBe(false);
    });
});

describe('AuthStore.startWebAuthFlow', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('returns the loading state when the login page was opened', async () => {
        sendWebAuthAction.mockResolvedValue(WebAuthState.Loading);
        const store = makeStore();

        const state = await store.startWebAuthFlow();

        expect(sendWebAuthAction).toHaveBeenCalledWith(WebAuthAction.Start);
        expect(state).toBe(WebAuthState.Loading);
        expect(store.webAuthFlowState).toBe(WebAuthState.Loading);
    });

    it('returns the failure state when the start failed', async () => {
        // The background can fail the start before the login page opens
        sendWebAuthAction.mockResolvedValue(WebAuthState.Failed);
        const store = makeStore();

        const state = await store.startWebAuthFlow();

        expect(state).toBe(WebAuthState.Failed);
        expect(store.webAuthFlowState).toBe(WebAuthState.Failed);
    });

    it('returns the state after reopening as well', async () => {
        // Reopening starts a new login page and can fail the same way as the first start
        sendWebAuthAction.mockResolvedValue(WebAuthState.Failed);
        const store = makeStore();

        const state = await store.reopenWebAuthFlow();

        expect(sendWebAuthAction).toHaveBeenCalledWith(WebAuthAction.Reopen);
        expect(state).toBe(WebAuthState.Failed);
        expect(store.webAuthFlowState).toBe(WebAuthState.Failed);
    });

    it('takes the state from the action response, not from the notifier message', async () => {
        // The notifier message may arrive after the response, so the port value can be stale
        sendWebAuthAction.mockResolvedValue(WebAuthState.Loading);
        const store = makeStore();
        store.applyAuthCache({
            policyAgreement: true,
            helpUsImprove: false,
            webAuthFlowState: WebAuthState.Idle,
        });

        const state = await store.startWebAuthFlow();

        expect(state).toBe(WebAuthState.Loading);
        expect(store.webAuthFlowState).toBe(WebAuthState.Loading);
    });
});

describe('AuthStore isModalOpen', () => {
    it('is closed when no rating dialog is open', () => {
        const store = makeStore();

        expect(store.isModalOpen).toBe(false);
    });

    it('is open while the rate modal is shown', () => {
        const store = makeStore();

        store.setShouldShowRateModal(true);
        expect(store.isModalOpen).toBe(true);

        store.setShouldShowRateModal(false);
        expect(store.isModalOpen).toBe(false);
    });

    it('is open while the confirm rate modal is shown', () => {
        const store = makeStore();
        store.setShouldShowRateModal(true);

        store.openConfirmRateModal();
        expect(store.isModalOpen).toBe(true);
    });
});

describe('AuthStore shouldShowHintPopup', () => {
    /**
     * Creates a store whose root store reports no other open dialogs.
     *
     * @param shouldShowDownloadAppDialog Whether the download app dialog is pending.
     */
    const makeStoreWithRoot = (shouldShowDownloadAppDialog: boolean): AuthStore => {
        const rootStore = {
            settingsStore: {
                showServerErrorPopup: false,
                isVpnBlocked: false,
                isHostPermissionsGranted: true,
                isLimitedOfferActive: false,
                showNotificationModal: false,
            },
            uiStore: { shouldShowDownloadAppDialog },
            vpnStore: { tooManyDevicesConnected: false },
        };

        const store = new AuthStore(rootStore as unknown as RootStore);
        store.setShowHintPopup(true);
        store.setShouldShowRateModal(false);

        return store;
    };

    it('is shown when no other dialog is open', () => {
        expect(makeStoreWithRoot(false).shouldShowHintPopup).toBe(true);
    });

    it('is hidden while the download app dialog is pending', () => {
        expect(makeStoreWithRoot(true).shouldShowHintPopup).toBe(false);
    });
});
