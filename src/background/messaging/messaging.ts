import browser, { type Runtime } from 'webextension-polyfill';

import {
    MessageType,
    SETTINGS_IDS,
    CUSTOM_DNS_ANCHOR_NAME,
    CUSTOM_DNS_ADDRESS_PARAMETER,
    CUSTOM_DNS_NAME_PARAMETER,
    CUSTOM_DNS_SOURCE_PARAMETER,
    QuickConnectSetting,
} from '../../common/constants';
import { logStorage } from '../../common/log-storage';
import { log } from '../../common/logger';
import { notifier } from '../../common/notifier';
import { auth, webAuth } from '../auth';
import { popupData } from '../popupData';
import { endpoints } from '../endpoints';
import { actions } from '../actions';
import { credentials } from '../credentials';
import { authCache } from '../authentication';
import { appStatus } from '../appStatus';
import { forwarder } from '../forwarder';
import { settings } from '../settings';
import { exclusions } from '../exclusions';
import { management } from '../management';
import { permissionsError } from '../permissionsChecker/permissionsError';
import { permissionsChecker } from '../permissionsChecker';
import { locationsService } from '../endpoints/locationsService';
import { TunnelAction } from '../endpoints/locationsEnums';
import { promoNotifications } from '../promoNotifications';
import { tabs } from '../../common/tabs';
import { type RequestSupportParameters, vpnProvider } from '../providers/vpnProvider';
import { accountProvider } from '../providers/accountProvider';
import { flagsStorage } from '../flagsStorage';
import { abTestManager } from '../abTestManager';
import { rateModal } from '../rateModal';
import { dns } from '../dns';
import { hintPopup } from '../hintPopup';
import { vpnBlockedNotice } from '../vpnBlockedNotice';
import { limitedOfferService } from '../limitedOfferService';
import { telemetry } from '../telemetry';
import { mobileEdgePromoService } from '../mobileEdgePromoService';
import { desktopAppPromoService } from '../desktopAppPromo';
import { savedLocations } from '../savedLocations';
import { getConsentData, setConsentData } from '../consent';
import { isMessage } from '../../common/messenger';
import { statisticsService } from '../statistics';
import { profilesService } from '../profiles';
import { ProfileManager } from '../profiles/profileManager';
import { CancelledError } from '../profiles/CancelledError';
import { profileWebRtcService } from '../WebRtcService';
import { geoSpoofingContentScriptRegistrar } from '../geoSpoofing/contentScriptRegistrar';
import { geoSpoofingService } from '../geoSpoofing/GeoSpoofingService';
import { type OptionsData } from '../../options/stores/SettingsStore';
import { type ProfilesOptionsData } from '../../common/profiles';
import { updateService } from '../updateService';
import { i18n } from '../../common/i18n';
import { LANGUAGE_AUTO } from '../../common/locale';

interface EventListeners {
    [index: string]: Runtime.MessageSender;
}

const eventListeners: EventListeners = {};

/**
 * This function is used to get options data for the options page.
 *
 * @param isDataRefresh If `true`, skips new `pageId` generation.
 * Use this when you want to refresh the data without needing to
 * generate a new `pageId`.
 *
 * @returns Options data.
 */
const getOptionsData = async (isDataRefresh: boolean): Promise<OptionsData> => {
    const appVersion = appStatus.version;
    const username = await credentials.getUsername();
    const isPremiumFeaturesShow = settings.getSetting(SETTINGS_IDS.PREMIUM_FEATURES_SHOW);
    const contextMenusEnabled = settings.getSetting(SETTINGS_IDS.CONTEXT_MENU_ENABLED);
    const helpUsImprove = settings.getSetting(SETTINGS_IDS.HELP_US_IMPROVE);
    const appearanceTheme = settings.getSetting(SETTINGS_IDS.APPEARANCE_THEME);
    const vpnInfo = await endpoints.getVpnInfo();
    const maxDevicesCount = vpnInfo?.maxDevicesCount;
    const selectedLanguage = settings.getSelectedLanguage();

    let pageId = null;
    if (!isDataRefresh) {
        pageId = telemetry.addOpenedPage();
    }

    // Services may not be up-to-date on very first option page opening in firefox
    // if their loading was blocked before due to default absence of host permissions (<all_urls>).
    // Ensure they are loaded before building per-profile exclusions data.
    const currentActiveProfileId = profilesService.getActiveProfileId();
    const services = await exclusions.getServices(currentActiveProfileId);
    if (services.length === 0) {
        await exclusions.forceUpdateServices();
    }

    const isAuthenticated = await auth.isAuthenticated();
    const isPremiumToken = await credentials.isPremiumToken();
    const subscriptionType = await credentials.getSubscriptionType();
    const subscriptionTimeExpiresIso = await credentials.getTimeExpiresIso();

    // AG-644 set current endpoint in order to avoid bug in permissions checker
    await endpoints.getSelectedLocation();

    const forwarderDomain = await forwarder.updateAndGetDomain();

    const profileExclusionsData = await exclusions.getProfileExclusionsDataMap();
    const profilesState = await profilesService.getProfilesDataStripped();
    const locations = await locationsService.getLocationsWithPing();
    const switchingProfileId = ProfileManager.getApplyingProfileId();

    const profilesData: ProfilesOptionsData = {
        profilesState,
        profileExclusionsData,
        switchingProfileId,
    };

    return {
        appVersion,
        username,
        forwarderDomain,
        isPremiumFeaturesShow,
        contextMenusEnabled,
        helpUsImprove,
        appearanceTheme,
        isAuthenticated,
        isPremiumToken,
        maxDevicesCount,
        subscriptionType,
        subscriptionTimeExpiresIso,
        selectedLanguage,
        pageId,
        profilesData,
        locations,
    };
};

/**
 * Dispatches a message to its handler.
 *
 * @param message Message from a sender.
 * @param sender Sender information.
 * @returns Handler result.
 */
const messagesHandler = async (message: unknown, sender: Runtime.MessageSender): Promise<unknown> => {
    if (!isMessage(message)) {
        log.error('[vpn.messaging]: Invalid message received:', message);
        return null;
    }

    const { type } = message;

    // Here we keep track of event listeners added through notifier
    switch (type) {
        case MessageType.ADD_EVENT_LISTENER: {
            const { events } = message.data;
            const listenerId = notifier.addSpecifiedListener(events, async (...data) => {
                const sender = eventListeners[listenerId];
                if (sender) {
                    const type = MessageType.NOTIFY_LISTENERS;
                    try {
                        if (sender.tab?.id) {
                            await browser.tabs.sendMessage(sender.tab.id, { type, data });
                        }
                    } catch (e) {
                        log.error('[vpn.messaging]: ', e.message);
                    }
                }
            });
            eventListeners[listenerId] = sender;
            return Promise.resolve(listenerId);
        }
        case MessageType.REMOVE_EVENT_LISTENER: {
            const { listenerId } = message.data;
            notifier.removeListener(listenerId);
            delete eventListeners[listenerId];
            break;
        }
        case MessageType.GET_POPUP_DATA: {
            const { url, numberOfTries } = message.data;
            return popupData.getPopupDataRetry(url, numberOfTries);
        }
        case MessageType.GET_STARTUP_DATA: {
            // Wait for any in-flight/needed session_start assignment so the
            // onboarding path receives a stable experiment snapshot.
            await telemetry.ensureExperimentAssignment();
            return {
                isFirstRun: updateService.isFirstRun,
                flagsStorageData: await flagsStorage.getFlagsStorageData(),
                marketingConsent: await credentials.getMarketingConsent(),
                isPremiumToken: await credentials.isPremiumToken(),
                // Fetched early to translate the popup skeleton screen
                selectedLanguage: settings.getSelectedLanguage(),
                experimentVariants: await abTestManager.getVariantsForProps(),
            };
        }
        case MessageType.GET_LIMITED_OFFER_DATA: {
            return limitedOfferService.getLimitedOfferData();
        }
        case MessageType.FORCE_UPDATE_LOCATIONS: {
            const locations = await endpoints.getLocationsFromServer();
            // set selected location after the locations are updated
            await endpoints.getSelectedLocation();
            return locations;
        }
        case MessageType.SAVED_LOCATIONS_SAVE_TAB: {
            const { locationsTab } = message.data;
            return locationsService.saveLocationsTab(locationsTab);
        }
        case MessageType.SAVED_LOCATIONS_ADD: {
            const { locationId } = message.data;
            return savedLocations.addSavedLocation(locationId);
        }
        case MessageType.SAVED_LOCATIONS_REMOVE: {
            const { locationId } = message.data;
            return savedLocations.removeSavedLocation(locationId);
        }
        case MessageType.GET_OPTIONS_DATA: {
            const { isRefresh } = message.data;
            return getOptionsData(isRefresh);
        }
        case MessageType.GET_CONSENT_DATA: {
            return getConsentData();
        }
        case MessageType.SET_CONSENT_DATA: {
            const { policyAgreement, helpUsImprove } = message.data;
            return setConsentData(policyAgreement, helpUsImprove);
        }
        case MessageType.GET_VPN_FAILURE_PAGE: {
            return endpoints.getVpnFailurePage();
        }
        case MessageType.OPEN_OPTIONS_PAGE: {
            return actions.openOptionsPage();
        }
        case MessageType.OPEN_PROFILES_PAGE: {
            return actions.openOptionsPage({ anchorName: 'profiles' });
        }
        case MessageType.OPEN_FREE_GBS_PAGE: {
            await actions.openFreeGbsPage();
            break;
        }
        case MessageType.GET_BONUSES_DATA: {
            const accessToken = await auth.getAccessToken();
            return accountProvider.getAvailableBonuses(accessToken);
        }
        case MessageType.SET_SELECTED_LOCATION: {
            const {
                profileId,
                locationId,
                persistToProfile,
                connectIfIdle,
            } = message.data;
            return locationsService.setSelectedLocation(
                profileId,
                locationId,
                {
                    tunnel: connectIfIdle
                        ? TunnelAction.Connect
                        : TunnelAction.Reconnect,
                    persistToProfile,
                    isUserPick: true,
                },
            );
        }
        case MessageType.DEAUTHENTICATE_USER: {
            await auth.deauthenticate();
            await credentials.persistVpnToken(null);
            break;
        }
        case MessageType.UPDATE_AUTH_CACHE: {
            const { field, value } = message.data;
            authCache.updateCache(field, value);
            break;
        }
        case MessageType.GET_CAN_CONTROL_PROXY: {
            return appStatus.canControlProxy();
        }
        case MessageType.ENABLE_PROXY: {
            const { force, displayedLocation } = message.data;
            if (displayedLocation) {
                try {
                    await locationsService.applyDisplayedLocation(displayedLocation);
                } catch (e) {
                    log.error('[vpn.messaging]: Failed to apply the displayed location', e);
                }
            }
            return settings.enableProxy(force);
        }
        case MessageType.DISABLE_PROXY: {
            const { force } = message.data;
            return settings.disableProxy(force);
        }
        case MessageType.ADD_URL_TO_EXCLUSIONS: {
            const { url, profileId } = message.data;
            try {
                return await exclusions.addUrlToExclusions(profileId, url);
            } catch (e) {
                throw new Error(e.message);
            }
        }
        case MessageType.DISABLE_VPN_BY_URL: {
            const { url } = message.data;
            return exclusions.disableVpnByUrl(url);
        }
        case MessageType.ENABLE_VPN_BY_URL: {
            const { url } = message.data;
            return exclusions.enableVpnByUrl(url);
        }
        case MessageType.IS_VPN_ENABLED_BY_URL: {
            const { url } = message.data;
            return exclusions.isVpnEnabledByUrl(url);
        }
        case MessageType.REMOVE_EXCLUSION: {
            const { id, profileId } = message.data;
            return exclusions.removeExclusion(profileId, id);
        }
        case MessageType.TOGGLE_EXCLUSION_STATE: {
            const { id, profileId } = message.data;
            return exclusions.toggleExclusionState(profileId, id);
        }
        case MessageType.TOGGLE_SERVICES: {
            const { ids, profileId } = message.data;
            return exclusions.toggleServices(profileId, ids);
        }
        case MessageType.RESET_SERVICE_DATA: {
            const { serviceId, profileId } = message.data;
            return exclusions.resetServiceData(profileId, serviceId);
        }
        case MessageType.CLEAR_EXCLUSIONS_LIST: {
            const { profileId } = message.data;
            return exclusions.clearExclusionsData(profileId);
        }
        case MessageType.DISABLE_OTHER_EXTENSIONS: {
            await management.turnOffProxyExtensions();
            break;
        }
        case MessageType.IS_AUTHENTICATED: {
            return auth.isAuthenticated();
        }
        case MessageType.CLEAR_PERMISSIONS_ERROR: {
            permissionsError.clearError();
            break;
        }
        case MessageType.CHECK_PERMISSIONS: {
            await permissionsChecker.checkPermissions();
            break;
        }
        case MessageType.GET_EXCLUSIONS_DATA: {
            const { profileId } = message.data;
            return exclusions.getExclusionsDataForProfile(profileId);
        }
        case MessageType.SET_EXCLUSIONS_MODE: {
            const { mode, profileId } = message.data;
            await exclusions.setMode(profileId, mode, false);
            break;
        }
        case MessageType.ADD_REGULAR_EXCLUSIONS: {
            const { exclusions: exclusionsList, profileId } = message.data;
            return exclusions.addGeneralExclusions(profileId, exclusionsList);
        }
        case MessageType.ADD_SELECTIVE_EXCLUSIONS: {
            const { exclusions: exclusionsList, profileId } = message.data;
            return exclusions.addSelectiveExclusions(profileId, exclusionsList);
        }
        case MessageType.ADD_EXCLUSIONS_MAP: {
            const { exclusionsMap, profileId } = message.data;
            return exclusions.addExclusionsMap(profileId, exclusionsMap);
        }
        case MessageType.GET_SELECTED_LOCATION: {
            return endpoints.getSelectedLocation();
        }
        case MessageType.GET_EXCLUSIONS_INVERTED: {
            const { profileId } = message.data;
            return exclusions.isInverted(profileId);
        }
        case MessageType.GET_SETTING_VALUE: {
            const { settingId } = message.data;
            return settings.getSetting(settingId);
        }
        case MessageType.SET_SETTING_VALUE: {
            const { settingId, value } = message.data;
            return settings.setSetting(settingId, value);
        }
        case MessageType.GET_USERNAME: {
            return credentials.getUsername();
        }
        case MessageType.UPDATE_MARKETING_CONSENT: {
            const { newMarketingConsent } = message.data;
            return credentials.updateUserMarketingConsent(newMarketingConsent);
        }
        case MessageType.CHECK_IS_PREMIUM_TOKEN: {
            return credentials.isPremiumToken();
        }
        case MessageType.SET_NOTIFICATION_VIEWED: {
            const { withDelay } = message.data;
            return promoNotifications.setNotificationViewed(withDelay);
        }
        case MessageType.OPEN_TAB: {
            const { url } = message.data;
            return tabs.openTab(url);
        }
        case MessageType.REPORT_BUG: {
            const { email, message: bugMessage, includeLog } = message.data;
            const appId = await credentials.getAppId();
            let token;
            try {
                const vpnToken = await credentials.gainVpnToken();
                token = vpnToken?.token;
            } catch (e) {
                log.error('[vpn.messaging]: Was unable to get token');
            }
            const { version } = appStatus;

            if (!token) {
                log.error('[vpn.messaging]: Was unable to get token');
                break;
            }

            const reportData: RequestSupportParameters = {
                appId,
                token,
                email,
                message: bugMessage,
                version,
            };

            if (includeLog) {
                reportData.appLogs = await logStorage.getLogsString();
            }

            return vpnProvider.requestSupport(reportData);
        }
        case MessageType.OPEN_FORWARDER_URL_WITH_EMAIL: {
            const { forwarderUrlQueryKey } = message.data;
            return actions.openForwarderUrlWithEmail(forwarderUrlQueryKey);
        }
        case MessageType.SET_FLAG: {
            const { key, value } = message.data;
            return flagsStorage.set(key, value);
        }
        case MessageType.SET_ONBOARDING_GOAL: {
            const { goal } = message.data;
            return flagsStorage.setOnboardingGoal(goal);
        }
        case MessageType.HIDE_RATE_MODAL_AFTER_CANCEL: {
            await rateModal.hideAfterCancel();
            break;
        }
        case MessageType.HIDE_RATE_MODAL_AFTER_RATE: {
            await rateModal.hideAfterRate();
            break;
        }
        case MessageType.HIDE_MOBILE_EDGE_PROMO_BANNER: {
            await mobileEdgePromoService.hideBanner();
            break;
        }
        case MessageType.MARK_DOWNLOAD_APP_DIALOG_AS_DISMISSED: {
            const { action } = message.data;
            await desktopAppPromoService.markDialogDismissed(action);
            break;
        }
        case MessageType.DESKTOP_APP_PROMO_MENU_OPENED: {
            await desktopAppPromoService.registerMenuOpened();
            break;
        }
        case MessageType.DESKTOP_APP_PROMO_INDICATOR_HIDE: {
            await desktopAppPromoService.hideIndicator();
            break;
        }
        case MessageType.GET_GENERAL_EXCLUSIONS: {
            const { profileId } = message.data;
            return exclusions.getRegularExclusions(profileId);
        }
        case MessageType.GET_SELECTIVE_EXCLUSIONS: {
            const { profileId } = message.data;
            return exclusions.getSelectiveExclusions(profileId);
        }
        case MessageType.RESTORE_EXCLUSIONS: {
            const { profileId } = message.data;
            return exclusions.restoreExclusions(profileId);
        }
        case MessageType.HANDLE_CUSTOM_DNS_LINK: {
            const { name, address, source } = message.data;
            if (!name || !address || typeof source !== 'string') {
                log.error('[vpn.messaging]: Invalid custom DNS link', { name, address, source });
                return null;
            }
            await actions.openOptionsPage(
                {
                    anchorName: CUSTOM_DNS_ANCHOR_NAME,
                    queryParams: {
                        [CUSTOM_DNS_NAME_PARAMETER]: name,
                        [CUSTOM_DNS_ADDRESS_PARAMETER]: address,
                        [CUSTOM_DNS_SOURCE_PARAMETER]: source,
                    },
                },
            );
            return null;
        }
        case MessageType.EDIT_CUSTOM_DNS_SERVER: {
            const { profileId, dnsServerData } = message.data;
            return dns.editCustomDnsServer(profileId, dnsServerData);
        }
        case MessageType.SET_DNS_SERVER: {
            const { profileId, dnsServerId } = message.data;
            await dns.setDnsServer(profileId, dnsServerId);
            break;
        }
        case MessageType.ADD_CUSTOM_DNS_SERVER: {
            const { profileId, dnsServerData } = message.data;
            await dns.addCustomDnsServer(profileId, dnsServerData);
            break;
        }

        case MessageType.REMOVE_CUSTOM_DNS_SERVER: {
            const { profileId, dnsServerId } = message.data;
            await dns.removeCustomDnsServer(profileId, dnsServerId);
            break;
        }
        case MessageType.RESTORE_CUSTOM_DNS_SERVERS_DATA: {
            const { profileId } = message.data;
            return dns.restoreCustomDnsServersData(profileId);
        }
        case MessageType.GET_LOGS: {
            return logStorage.getLogsString();
        }
        case MessageType.GET_APP_VERSION: {
            return appStatus.version;
        }
        case MessageType.SET_HINT_POPUP_VIEWED: {
            await hintPopup.setViewed();
            break;
        }
        case MessageType.MARK_REGION_NOTICE_AS_SHOWN: {
            await vpnBlockedNotice.markAsShown();
            break;
        }
        case MessageType.REFRESH_LOCATIONS: {
            await endpoints.getLocationsFromServer();
            break;
        }
        case MessageType.TELEMETRY_EVENT_SEND_PAGE_VIEW: {
            const { screenName, pageId } = message.data;
            await telemetry.sendPageViewEventDebounced(screenName, pageId);
            break;
        }
        case MessageType.TELEMETRY_EVENT_SEND_CUSTOM: {
            const {
                actionName,
                screenName,
                label,
            } = message.data;
            await telemetry.sendCustomEventDebounced(actionName, screenName, label);
            break;
        }
        case MessageType.TELEMETRY_EVENT_REMOVE_OPENED_PAGE: {
            const { pageId } = message.data;
            telemetry.removeOpenedPage(pageId);
            break;
        }
        case MessageType.STATISTICS_GET_BY_RANGE: {
            const { range } = message.data;
            return statisticsService.getStatsByRange(range);
        }
        case MessageType.STATISTICS_CLEAR: {
            return statisticsService.clearStatistics();
        }
        case MessageType.STATISTICS_SET_IS_DISABLED: {
            const { isDisabled } = message.data;
            return statisticsService.setIsDisabled(isDisabled);
        }
        case MessageType.SEND_WEB_AUTH_ACTION: {
            const { action } = message.data;
            const appId = await credentials.getAppId();
            return webAuth.handleAction(appId, action);
        }
        case MessageType.SET_INTERFACE_LANGUAGE: {
            const { language } = message.data;
            await settings.setSetting(SETTINGS_IDS.SELECTED_LANGUAGE, language);
            await i18n.setLocalePreference(language);
            notifier.notifyListeners(notifier.types.LANGUAGE_CHANGED, language);
            // Refetch locations with the new language (fire-and-forget).
            endpoints.getLocationsFromServer().catch((e) => {
                log.error('[vpn.messaging]: Failed to refetch locations after language change:', e);
            });

            // Refetch exclusions services with the new language (fire-and-forget).
            const resolvedLocale = language === LANGUAGE_AUTO
                ? i18n.getUILanguage()
                : language;
            exclusions.refreshServicesForCurrentLocale(resolvedLocale).catch((e) => {
                log.error('[vpn.messaging]: Failed to refetch exclusions services after language change:', e);
            });
            break;
        }
        case MessageType.GET_INTERFACE_LANGUAGE: {
            return settings.getSelectedLanguage();
        }
        case MessageType.GET_PROFILES_DATA: {
            return profilesService.getProfilesData();
        }
        case MessageType.CREATE_PROFILE: {
            const { name } = message.data;
            return profilesService.createProfile(name);
        }
        case MessageType.RENAME_PROFILE: {
            const { profileId, newName } = message.data;
            return profilesService.renameProfile(profileId, newName);
        }
        case MessageType.DELETE_PROFILE: {
            const { profileId } = message.data;
            try {
                await ProfileManager.deleteProfile(profileId);
            } catch (e) {
                if (!(e instanceof CancelledError)) {
                    throw e;
                }
                log.debug('[vpn.messaging]: Delete profile cancelled', profileId);
            }
            break;
        }
        case MessageType.SWITCH_PROFILE: {
            const { profileId } = message.data;
            try {
                await ProfileManager.switchProfile(profileId);
            } catch (e) {
                if (!(e instanceof CancelledError)) {
                    throw e;
                }
                log.debug('[vpn.messaging]: Switch profile cancelled', profileId);
            }
            break;
        }
        case MessageType.SET_PROFILE_WEBRTC: {
            const { profileId, enabled } = message.data;
            await profileWebRtcService.setProfileWebRtc(profileId, enabled);
            break;
        }
        case MessageType.SET_PROFILE_GEO_SPOOFING: {
            const { profileId, enabled } = message.data;
            await profilesService.updateProfileSettings(profileId, { geoSpoofingEnabled: enabled });
            if (profileId === profilesService.getActiveProfileId()) {
                await geoSpoofingContentScriptRegistrar.sync();
            }
            break;
        }
        case MessageType.GET_GEO_SPOOFING_POSITION: {
            return geoSpoofingService.getSpoofedPosition(sender);
        }
        case MessageType.SET_PROFILE_QUICK_CONNECT: {
            const { profileId, quickConnect } = message.data;
            await profilesService.updateProfileSettings(profileId, { quickConnect });

            const shouldReapplyLocation = quickConnect === QuickConnectSetting.FastestLocation
                || quickConnect === QuickConnectSetting.LastUsedLocation;

            if (shouldReapplyLocation && profileId === profilesService.getActiveProfileId()) {
                await locationsService.applyProfileLocation(profileId);
            }
            break;
        }
        default:
            throw new Error(`Unknown message type received: ${type}`);
    }
    return Promise.resolve();
};

/**
 * This handler used to subscribe for notifications from popup page
 * https://developer.chrome.com/extensions/messaging#connect
 * We can't use simple one-time connections, because they can intercept each other
 * Causing issues like AG-2074
 */
const longLivedMessageHandler = (port: Runtime.Port): void => {
    let listenerId: string;

    log.debug(`[vpn.messaging]: Connecting to the port "${port.name}"`);
    notifier.notifyListeners(notifier.types.PORT_CONNECTED, port.name);

    port.onMessage.addListener((message) => {
        if (!isMessage(message)) {
            log.error('[vpn.messaging]: Invalid message received:', message);
            return;
        }

        const { type } = message;
        if (type === MessageType.ADD_LONG_LIVED_CONNECTION) {
            const { events } = message.data;
            listenerId = notifier.addSpecifiedListener(events, async (...data) => {
                const type = MessageType.NOTIFY_LISTENERS;
                try {
                    port.postMessage({ type, data });
                } catch (e) {
                    log.error('[vpn.messaging]: ', e.message);
                }
            });
        }
    });

    port.onDisconnect.addListener(() => {
        log.debug(`[vpn.messaging]: Removing listener: ${listenerId} for port ${port.name}`);
        notifier.removeListener(listenerId);
        notifier.notifyListeners(notifier.types.PORT_DISCONNECTED, port.name);
    });
};

const init = (): void => {
    browser.runtime.onMessage.addListener(messagesHandler);
    browser.runtime.onConnect.addListener(longLivedMessageHandler);
};

export const messaging = {
    init,
};
