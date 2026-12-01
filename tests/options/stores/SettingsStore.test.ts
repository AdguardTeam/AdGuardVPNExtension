import {
    vi,
    describe,
    beforeEach,
    it,
    expect,
} from 'vitest';

import { messenger } from '../../../src/common/messenger';
import {
    AppearanceTheme,
    QuickConnectSetting,
    SETTINGS_IDS,
    SubscriptionType,
} from '../../../src/common/constants';
import { DEFAULT_PROFILE_ID } from '../../../src/common/profiles';
import { SettingsStore, type OptionsData } from '../../../src/options/stores/SettingsStore';
import { type RootStore } from '../../../src/options/stores/RootStore';

vi.mock('../../../src/common/messenger', () => ({
    messenger: {
        openPremiumPromoPage: vi.fn(),
        openPremiumPromoPageFromSettings: vi.fn(),
        setSetting: vi.fn(),
    },
}));

/**
 * Root store stub: the tested methods do not use it.
 */
const rootStoreStub = {} as RootStore;

let settingsStore: SettingsStore;

beforeEach(() => {
    vi.clearAllMocks();
    settingsStore = new SettingsStore(rootStoreStub);
});

describe('SettingsStore purchase links', () => {
    it('should open the popup purchase link for the popup promo', async () => {
        await settingsStore.openPremiumPromoPage();

        expect(messenger.openPremiumPromoPage).toHaveBeenCalledTimes(1);
        expect(messenger.openPremiumPromoPageFromSettings).not.toHaveBeenCalled();
    });

    it('should open the settings purchase link for the settings promo', async () => {
        await settingsStore.openPremiumPromoPageFromSettings();

        expect(messenger.openPremiumPromoPageFromSettings).toHaveBeenCalledTimes(1);
        expect(messenger.openPremiumPromoPage).not.toHaveBeenCalled();
    });
});

describe('SettingsStore locations', () => {
    it('should replace the locations list with the refreshed data', () => {
        const locations = [{
            id: 'location-1',
            countryName: 'Germany',
            cityName: 'Berlin',
            countryCode: 'DE',
            pingBonus: 0,
            premiumOnly: false,
            virtual: false,
        }];

        settingsStore.setLocations(locations);

        expect(settingsStore.locations).toEqual(locations);
    });
});

describe('SettingsStore premium promo visibility', () => {
    it('should hide the premium promo and persist the setting', async () => {
        await settingsStore.hidePremiumFeatures();

        expect(messenger.setSetting).toHaveBeenCalledWith(SETTINGS_IDS.PREMIUM_FEATURES_SHOW, false);
        expect(settingsStore.premiumFeatures).toBe(false);
    });

    it('should apply the visibility received from another options tab without persisting it again', () => {
        settingsStore.setPremiumFeatures(false);

        expect(settingsStore.premiumFeatures).toBe(false);
        expect(messenger.setSetting).not.toHaveBeenCalled();
    });
});

describe('SettingsStore options data', () => {
    it('should apply the options data fields owned by the store', () => {
        const locations = [{
            id: 'location-1',
            countryName: 'Germany',
            cityName: 'Berlin',
            countryCode: 'DE',
            pingBonus: 0,
            premiumOnly: false,
            virtual: false,
        }];

        const optionsData: OptionsData = {
            appVersion: '9.9.9',
            username: 'user',
            forwarderDomain: 'forwarder.example',
            isPremiumFeaturesShow: false,
            contextMenusEnabled: true,
            helpUsImprove: true,
            appearanceTheme: AppearanceTheme.Dark,
            isPremiumToken: true,
            isAuthenticated: true,
            pageId: 'page-id',
            subscriptionType: SubscriptionType.Yearly,
            subscriptionTimeExpiresIso: '2027-01-01T00:00:00.000Z',
            selectedLanguage: 'de',
            locations,
            profilesData: {
                profilesState: {
                    activeProfileId: DEFAULT_PROFILE_ID,
                    profiles: [{
                        id: DEFAULT_PROFILE_ID,
                        name: '',
                        settings: {
                            selectedLocation: null,
                            quickConnect: QuickConnectSetting.LastUsedLocation,
                            handleWebRtcEnabled: false,
                            selectedDnsServer: 'default',
                            customDnsServers: [],
                            geoSpoofingEnabled: false,
                        },
                    }],
                },
                profileExclusionsData: {},
                switchingProfileId: null,
            },
        };

        settingsStore.setOptionsData(optionsData);

        expect(settingsStore.appVersion).toBe('9.9.9');
        expect(settingsStore.currentUsername).toBe('user');
        expect(settingsStore.forwarderDomain).toBe('forwarder.example');
        expect(settingsStore.premiumFeatures).toBe(false);
        expect(settingsStore.contextMenusEnabled).toBe(true);
        expect(settingsStore.helpUsImprove).toBe(true);
        expect(settingsStore.appearanceTheme).toBe(AppearanceTheme.Dark);
        expect(settingsStore.subscriptionType).toBe(SubscriptionType.Yearly);
        expect(settingsStore.subscriptionTimeExpiresIso).toBe('2027-01-01T00:00:00.000Z');
        expect(settingsStore.selectedLanguage).toBe('de');
        expect(settingsStore.locations).toEqual(locations);
    });
});
