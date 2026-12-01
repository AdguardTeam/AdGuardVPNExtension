import { NO_SPOOF } from '../../common/geoSpoofing/types';

import { createBackgroundTransport, type SendMessage } from './core/backgroundTransport';
import { installGeolocationOverride, type PageRealm } from './core/geolocationOverride';
import { queryGeolocationPermission } from './core/permissionState';

declare global {
    interface Window {
        /**
         * Xray view of the page realm, available to content scripts.
         */
        wrappedJSObject: PageRealm;
    }

    /**
     * Firefox's native promise-based extension API.
     */
    // eslint-disable-next-line no-var,vars-on-top
    var browser: {
        runtime: {
            sendMessage: SendMessage;
        };
    };

    /**
     * Firefox-only Xray API: exports a function from the content-script
     * world into the page realm so page scripts can call it.
     *
     * @param fn Function to export.
     * @param targetScope Page realm to export it into.
     *
     * @returns Function visible to page scripts.
     */
    // eslint-disable-next-line no-var,vars-on-top
    var exportFunction: <T extends (...args: never[]) => unknown>(fn: T, targetScope: object) => T;
}

// Native promise-based `browser.runtime.sendMessage`: keeps the polyfill out
// of this bundle.
const requestSpoofDecisionFromBackground = createBackgroundTransport((message) => browser.runtime.sendMessage(message));

const pageRealm: PageRealm = window.wrappedJSObject;

// Asks the background directly from the isolated world — no bridge, no
// page-visible channel. The isolated world's permission state mirrors the
// page's on Firefox.
installGeolocationOverride(pageRealm, (callback) => {
    // This script's own Promise lives in the extension's world, which page
    // scripts cannot tamper with.
    requestSpoofDecisionFromBackground().then(callback, () => callback(NO_SPOOF));
}, {
    exportFunction: <T extends (...args: never[]) => unknown>(fn: T): T => exportFunction(fn, pageRealm),
    queryPermissionState: () => queryGeolocationPermission(navigator.permissions),
});
