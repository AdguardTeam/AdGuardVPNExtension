/**
 * This module provides initialization for modules, divided in two parts:
 * 1. First raw of modules with synchronous initializations,
 *    to be called on top level of service worker.
 * 2. Second raw of modules with asynchronous initializations
 *    contains all other required modules.
 */
import { LogLevel } from '@adguard/logger';

import { stateStorage } from '../stateStorage';
import { actions } from '../actions';
import { appStatus } from '../appStatus';
import { auth } from '../auth';
import { authSideEffects } from '../authSideEffects';
import { authCache } from '../authentication';
import { connectivity } from '../connectivity';
import { contextMenu } from '../contextMenu';
import { credentials } from '../credentials';
import { endpoints } from '../endpoints';
import { exclusions } from '../exclusions';
import { log } from '../../common/logger';
import { management } from '../management';
import { messaging } from '../messaging';
import { nonRoutable } from '../routability/nonRoutable';
import { networkConnectionObserver } from '../networkConnectionObserver';
import { permissionsChecker } from '../permissionsChecker';
import { permissionsError } from '../permissionsChecker/permissionsError';
import { popupData } from '../popupData';
import { proxy } from '../proxy';
import { settings } from '../settings';
import { dns } from '../dns';
import { tabs } from '../../common/tabs';
import { updateService } from '../updateService';
import { vpnApi } from '../api';
import { browserActionIcon } from '../browserActionIcon';
import { openPostInstallPage } from '../postinstall';
import { endpointsTldExclusions } from '../proxy/endpointsTldExclusions';
import { logStorage } from '../../common/log-storage';
import { fallbackApi } from '../api/fallbackApi';
import { flagsStorage } from '../flagsStorage';
import { connectivityService } from '../connectivity/connectivityService';
import { proxyApi } from '../proxy/abstractProxyApi';
import { updateOptionsPageListeners } from '../stateStorage/helper';
import { i18n } from '../../common/i18n';
import { logStorageManager } from '../../common/log-storage/LogStorageManager';
import { setUninstallUrl } from '../uninstall';
import { telemetry } from '../telemetry';
import { notifications } from '../notifications';
import { rateModal } from '../rateModal';
import { desktopAppPromoService } from '../desktopAppPromo';
import { runtime } from '../browserApi/runtime';
import { BROWSER, BUILD_ENV, STAGE_ENV } from '../config';
import { statisticsService } from '../statistics';
import { userLocationService } from '../userLocationService';
import { profileWebRtcService } from '../WebRtcService';
import { geoSpoofingContentScriptRegistrar } from '../geoSpoofing/contentScriptRegistrar';
import { markGeoSpoofingDependenciesReady } from '../geoSpoofing/dependenciesReady';
import { profilesService } from '../profiles';

declare global {
    module globalThis {
        // eslint-disable-next-line no-var,vars-on-top
        var adguard: any;
    }
}

/**
 * Initializes synchronous modules and adds adguard variables to the global scope.
 * This method must be invoked on the top level of service worker.
 */
const syncInitModules = (): void => {
    if (!global.adguard) {
        global.adguard = {};
    }
    global.adguard = {
        ...global.adguard,
        settings,
        actions,
        proxy,
        vpnApi,
        tabs,
        exclusions,
        auth,
        connectivity,
        appStatus,
        authCache,
        endpoints,
        popupData,
        permissionsChecker,
        permissionsError,
        credentials,
        nonRoutable,
        management,
        logStorage,
    };

    // register onAuthRequired listener on the top level
    // to handle authorization for active proxy
    proxyApi.init();

    // messaging, context menu and tabs inits are on the top-level
    // because popup should be able to wake up the service worker
    messaging.init();
    // context menu listener must be registered synchronously
    // to catch clicks that wake up the service worker
    contextMenu.init();
    tabs.init();
    // the auth side effects listener must be registered synchronously as well,
    // because the web auth redirect can wake up the service worker and the event
    // may be emitted before the asynchronous init chain finishes
    authSideEffects.init();
    // permission change listeners must be registered synchronously, so that
    // an event that wakes the service worker is not lost
    geoSpoofingContentScriptRegistrar.init();
};

/**
 * Initializes asynchronous and dependant synchronous modules.
 *
 * When the chain finishes — successfully or not — the auth side effects dependencies
 * are marked as ready. The web auth redirect can wake the service worker before the
 * chain finishes, and the auth side effects handler waits for them; resolving even on
 * failure keeps a completed login from hanging forever.
 */
const asyncInitModules = async (): Promise<void> => {
    log.info(`[vpn.main]: Starting AdGuard VPN ${appStatus.appVersion}`);
    try {
        const initStartDate = Date.now();
        // Set the current log level from session storage.
        await log.init();
        await stateStorage.init();

        /**
         * Statistics service should be initiated before any other module,
         * in order to hop into first load event emission.
         */
        await statisticsService.init();
        await connectivityService.start();
        await proxy.init();
        await settings.init();
        // The geolocation decision needs settings, connectivity, the stored
        // non-routable list and the persisted exclusions. Opening the gate
        // before the network-bound steps below keeps pages from waiting for
        // them, which would exceed the content script timeout and expose the
        // real position. The non-routable listeners are registered later, in
        // `nonRoutable.init()`, after the exclusions subscribed to its events.
        await nonRoutable.load();
        markGeoSpoofingDependenciesReady();
        await geoSpoofingContentScriptRegistrar.sync();
        await fallbackApi.init();
        await updateService.init();
        // Must run after settings.init() because active profile DNS settings
        // are read from profiles state initialized by settings.
        await dns.init();
        // should be initiated after settings.init() to get the selected language
        await i18n.init(settings.getSelectedLanguage());
        await userLocationService.init();
        // the consent page uses settings, so it should be initiated after settings.init()
        await openPostInstallPage();
        await flagsStorage.init();
        await credentials.init();
        permissionsChecker.init(); // should be initiated before auth module
        networkConnectionObserver.init(); // uses permissionsChecker and connectivityService
        await auth.init();
        await telemetry.initState();
        notifications.init(telemetry);
        // update browser action items after settings.init() because it uses settings
        await contextMenu.updateBrowserActionItems();
        // the checkAndSwitchStorage is called after settings.init() because it uses settings
        await logStorageManager.checkAndSwitchStorage(settings.isDebugModeEnabled());
        await exclusions.init();
        await endpointsTldExclusions.init();
        await rateModal.initState();
        await desktopAppPromoService.initState();
        await profileWebRtcService.init(profilesService.getActiveProfileId());
        await settings.applySettings(); // we have to apply settings when credentials are ready
        await endpoints.init(); // update endpoints list on extension or browser restart
        await nonRoutable.init();
        browserActionIcon.init();
        await updateOptionsPageListeners();
        // set uninstall url for the extension at the end
        await setUninstallUrl();
        const initDoneDate = Date.now();
        log.info(`[vpn.main]: Extension loaded all necessary modules in ${initDoneDate - initStartDate} ms`);
    } catch (e) {
        log.error('[vpn.main]: Unable to start extension because of error:', e && e.message);
    } finally {
        authSideEffects.markDependenciesReady();
        // The promo status gate must settle even when an earlier init step throws,
        // otherwise the popup data request waits for it forever.
        desktopAppPromoService.markDependenciesReady();
        // Normally opened right after settings.init(); this releases pending
        // geolocation decision requests when an earlier init step throws.
        markGeoSpoofingDependenciesReady();
    }
};

/**
 * Main function to be called on service worker start.
 */
export const main = (): void => {
    if (log.currentLevel === LogLevel.Debug) {
        runtime.getPlatformOs().then((res) => {
            log.debug(`[vpn.main]: Current os: '${res}'`);
        });

        log.debug(`[vpn.main]: Current browser: "${BROWSER}"`);
        log.debug(`[vpn.main]: Current build env: "${BUILD_ENV}"`);
        log.debug(`[vpn.main]: Current stage env: "${STAGE_ENV}"`);
    }

    syncInitModules();
    asyncInitModules();
};
