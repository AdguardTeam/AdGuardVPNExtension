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
    updateProfileSettingsMock,
    syncMock,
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
        updateProfileSettingsMock: vi.fn().mockResolvedValue(undefined),
        syncMock: vi.fn().mockResolvedValue(undefined),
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

vi.mock('../../../src/background/endpoints/locationsService', () => ({
    locationsService: {},
}));

vi.mock('../../../src/background/profiles', () => ({
    profilesService: {
        updateProfileSettings: updateProfileSettingsMock,
        getActiveProfileId: vi.fn(() => 'p1'),
    },
}));

vi.mock('../../../src/background/desktopAppPromo', () => ({
    desktopAppPromoService: {},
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
vi.mock('../../../src/background/downloadAppDialogService', () => ({ downloadAppDialogService: {} }));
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
vi.mock('../../../src/background/profiles/profileManager', () => ({
    ProfileManager: vi.fn(),
}));
vi.mock('../../../src/background/profiles/CancelledError', () => ({
    CancelledError: vi.fn(),
}));
vi.mock('../../../src/background/WebRtcService', () => ({ profileWebRtcService: {} }));
vi.mock('../../../src/background/geoSpoofing/contentScriptRegistrar', () => ({
    geoSpoofingContentScriptRegistrar: { sync: syncMock },
}));
vi.mock('../../../src/background/geoSpoofing/GeoSpoofingService', () => ({ geoSpoofingService: {} }));
vi.mock('../../../src/background/updateService', () => ({ updateService: {} }));
vi.mock('../../../src/common/i18n', () => ({ i18n: {} }));
vi.mock('../../../src/common/locale', () => ({ LANGUAGE_AUTO: 'auto' }));

// eslint-disable-next-line import/first
import { messaging } from '../../../src/background/messaging/messaging';
// eslint-disable-next-line import/first
import { MessageType } from '../../../src/common/constants';
// eslint-disable-next-line import/first
import { messenger } from '../../../src/common/messenger';

describe('SET_PROFILE_GEO_SPOOFING message', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        messageListeners.length = 0;
        messaging.init();
    });

    it('persists geoSpoofingEnabled for the target profile', async () => {
        await messenger.setProfileGeoSpoofing('p2', true);

        expect(sendMessageMock).toHaveBeenCalledWith({
            type: MessageType.SET_PROFILE_GEO_SPOOFING,
            data: {
                profileId: 'p2',
                enabled: true,
            },
        });
        expect(updateProfileSettingsMock).toHaveBeenCalledTimes(1);
        expect(updateProfileSettingsMock).toHaveBeenCalledWith('p2', { geoSpoofingEnabled: true });
    });

    it('persists the disabled state', async () => {
        await messenger.setProfileGeoSpoofing('p1', false);

        expect(updateProfileSettingsMock).toHaveBeenCalledWith('p1', { geoSpoofingEnabled: false });
    });

    it('re-syncs the content scripts after changing the active profile', async () => {
        await messenger.setProfileGeoSpoofing('p1', true);

        expect(syncMock).toHaveBeenCalledTimes(1);
        expect(updateProfileSettingsMock.mock.invocationCallOrder[0])
            .toBeLessThan(syncMock.mock.invocationCallOrder[0]);
    });

    it('does not touch the content scripts when another profile changes', async () => {
        await messenger.setProfileGeoSpoofing('p2', true);

        expect(syncMock).not.toHaveBeenCalled();
    });
});
