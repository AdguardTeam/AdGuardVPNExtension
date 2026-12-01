import {
    vi,
    describe,
    beforeEach,
    it,
    expect,
} from 'vitest';

type MessageListener = (message: unknown, sender: unknown) => unknown;

const {
    messageListeners,
    sendMessageMock,
    registerMenuOpenedMock,
    hideIndicatorMock,
    markDialogDismissedMock,
} = vi.hoisted(() => {
    const listeners: MessageListener[] = [];

    return {
        messageListeners: listeners,
        sendMessageMock: vi.fn(async (message: unknown) => {
            const responses = await Promise.all(
                listeners.map((listener) => listener(message, {})),
            );
            return responses[responses.length - 1];
        }),
        registerMenuOpenedMock: vi.fn().mockResolvedValue(undefined),
        hideIndicatorMock: vi.fn().mockResolvedValue(undefined),
        markDialogDismissedMock: vi.fn().mockResolvedValue(undefined),
    };
});

vi.mock('webextension-polyfill', () => ({
    default: {
        runtime: {
            sendMessage: sendMessageMock,
            onMessage: {
                addListener: vi.fn((listener: MessageListener) => {
                    messageListeners.push(listener);
                }),
            },
            onConnect: {
                addListener: vi.fn(),
            },
        },
    },
}));

vi.mock('../../../src/background/desktopAppPromo', () => ({
    desktopAppPromoService: {
        registerMenuOpened: registerMenuOpenedMock,
        hideIndicator: hideIndicatorMock,
        markDialogDismissed: markDialogDismissedMock,
    },
}));

vi.mock('../../../src/background/geoSpoofing/GeoSpoofingService', () => ({
    geoSpoofingService: {},
}));

// The messaging module imports most of the background; stub them so that the
// test only exercises the message dispatch and stays free of their side effects.
vi.mock('../../../src/common/log-storage', () => ({ logStorage: {} }));
vi.mock('../../../src/common/notifier', () => ({
    notifier: {
        addSpecifiedListener: vi.fn(),
        removeListener: vi.fn(),
        notifyListeners: vi.fn(),
        types: {},
    },
}));
vi.mock('../../../src/background/auth', () => ({ auth: {}, webAuth: {} }));
vi.mock('../../../src/background/popupData', () => ({ popupData: {} }));
vi.mock('../../../src/background/endpoints', () => ({ endpoints: {} }));
vi.mock('../../../src/background/endpoints/locationsService', () => ({
    locationsService: {},
}));
vi.mock('../../../src/background/actions', () => ({ actions: {} }));
vi.mock('../../../src/background/credentials', () => ({ credentials: {} }));
vi.mock('../../../src/background/authentication', () => ({ authCache: {} }));
vi.mock('../../../src/background/appStatus', () => ({ appStatus: {} }));
vi.mock('../../../src/background/forwarder', () => ({ forwarder: {} }));
vi.mock('../../../src/background/settings', () => ({ settings: {} }));
vi.mock('../../../src/background/exclusions', () => ({ exclusions: {} }));
vi.mock('../../../src/background/management', () => ({ management: {} }));
vi.mock('../../../src/background/permissionsChecker/permissionsError', () => ({ permissionsError: {} }));
vi.mock('../../../src/background/permissionsChecker', () => ({ permissionsChecker: {} }));
vi.mock('../../../src/background/promoNotifications', () => ({ promoNotifications: {} }));
vi.mock('../../../src/common/tabs', () => ({ tabs: {} }));
vi.mock('../../../src/background/providers/vpnProvider', () => ({ vpnProvider: {} }));
vi.mock('../../../src/background/providers/accountProvider', () => ({ accountProvider: {} }));
vi.mock('../../../src/background/flagsStorage', () => ({ flagsStorage: {} }));
vi.mock('../../../src/background/abTestManager', () => ({ abTestManager: {} }));
vi.mock('../../../src/background/rateModal', () => ({ rateModal: {} }));
vi.mock('../../../src/background/dns', () => ({ dns: {} }));
vi.mock('../../../src/background/hintPopup', () => ({ hintPopup: {} }));
vi.mock('../../../src/background/vpnBlockedNotice', () => ({ vpnBlockedNotice: {} }));
vi.mock('../../../src/background/limitedOfferService', () => ({ limitedOfferService: {} }));
vi.mock('../../../src/background/telemetry', () => ({ telemetry: {} }));
vi.mock('../../../src/background/mobileEdgePromoService', () => ({ mobileEdgePromoService: {} }));
vi.mock('../../../src/background/savedLocations', () => ({ savedLocations: {} }));
vi.mock('../../../src/background/consent', () => ({
    getConsentData: vi.fn(),
    setConsentData: vi.fn(),
}));
vi.mock('../../../src/background/statistics', () => ({ statisticsService: {} }));
vi.mock('../../../src/background/profiles', () => ({ profilesService: {} }));
vi.mock('../../../src/background/profiles/profileManager', () => ({
    ProfileManager: vi.fn(),
}));
vi.mock('../../../src/background/profiles/CancelledError', () => ({
    CancelledError: vi.fn(),
}));
vi.mock('../../../src/background/WebRtcService', () => ({ profileWebRtcService: {} }));
vi.mock('../../../src/background/updateService', () => ({ updateService: {} }));
vi.mock('../../../src/common/i18n', () => ({ i18n: {} }));
vi.mock('../../../src/common/locale', () => ({ LANGUAGE_AUTO: 'auto' }));

// eslint-disable-next-line import/first
import { messaging } from '../../../src/background/messaging/messaging';
// eslint-disable-next-line import/first
import { MessageType } from '../../../src/common/constants';
// eslint-disable-next-line import/first
import { messenger } from '../../../src/common/messenger';
// eslint-disable-next-line import/first
import { DownloadAppDialogAction } from '../../../src/common/desktopAppPromo';

describe('desktop app promo messaging hop', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        messageListeners.length = 0;
        messaging.init();
    });

    it('routes the menu opening to registerMenuOpened, not to the dismissal', async () => {
        await messenger.registerDesktopAppPromoMenuOpened();

        expect(sendMessageMock).toHaveBeenCalledWith({
            type: MessageType.DESKTOP_APP_PROMO_MENU_OPENED,
            data: undefined,
        });
        expect(registerMenuOpenedMock).toHaveBeenCalledTimes(1);
        expect(hideIndicatorMock).not.toHaveBeenCalled();
    });

    it('routes the indicator dismissal to hideIndicator, not to the menu counter', async () => {
        await messenger.hideDesktopAppPromoIndicator();

        expect(sendMessageMock).toHaveBeenCalledWith({
            type: MessageType.DESKTOP_APP_PROMO_INDICATOR_HIDE,
            data: undefined,
        });
        expect(hideIndicatorMock).toHaveBeenCalledTimes(1);
        expect(registerMenuOpenedMock).not.toHaveBeenCalled();
    });

    it('passes the Download action through to the service', async () => {
        await messenger.markDownloadAppDialogAsDismissed(DownloadAppDialogAction.Download);

        expect(sendMessageMock).toHaveBeenCalledWith({
            type: MessageType.MARK_DOWNLOAD_APP_DIALOG_AS_DISMISSED,
            data: { action: DownloadAppDialogAction.Download },
        });
        expect(markDialogDismissedMock).toHaveBeenCalledTimes(1);
        expect(markDialogDismissedMock).toHaveBeenCalledWith(DownloadAppDialogAction.Download);
    });

    it('passes the comparison-link action through to the service', async () => {
        await messenger.markDownloadAppDialogAsDismissed(DownloadAppDialogAction.Compare);

        expect(markDialogDismissedMock).toHaveBeenCalledTimes(1);
        expect(markDialogDismissedMock).toHaveBeenCalledWith(DownloadAppDialogAction.Compare);
    });

    it('passes the cross action through to the service', async () => {
        await messenger.markDownloadAppDialogAsDismissed(DownloadAppDialogAction.Close);

        expect(markDialogDismissedMock).toHaveBeenCalledTimes(1);
        expect(markDialogDismissedMock).toHaveBeenCalledWith(DownloadAppDialogAction.Close);
    });
});
