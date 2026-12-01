import browser, { type ExtensionTypes, type Scripting } from 'webextension-polyfill';

import { log } from '../../common/logger';
import { Permissions } from '../../common/permissions';
import { Prefs } from '../../common/prefs';
import { PromiseQueue } from '../../common/promiseQueue';
import { profilesService } from '../profiles';

import { geoSpoofingDependenciesReady } from './dependenciesReady';

/**
 * Injection timing: before any page script runs.
 */
const DOCUMENT_START: ExtensionTypes.RunAt = 'document_start';

/**
 * Pages the scripts are injected into: only http(s) origins can be routed
 * through the VPN, so other schemes (`file:`, `ftp:`, ...) are left alone.
 * `about:blank`, `srcdoc`, `data:` and `blob:` frames of these pages are
 * covered by `matchOriginAsFallback`.
 */
const SCRIPT_MATCH_PATTERNS = ['http://*/*', 'https://*/*'];

/**
 * Registration of one geo-spoofing content script.
 */
type GeoSpoofingScript = {
    id: string;
    file: string;
    world?: Scripting.ExecutionWorld;
};

/**
 * Chromium scripts: the override in the page's own JS world and the bridge
 * in the isolated world that relays its requests to the background.
 */
const CHROMIUM_SCRIPTS: GeoSpoofingScript[] = [
    {
        id: 'geo-spoofing-main',
        file: 'geo-spoofing-main.js',
        world: 'MAIN',
    },
    {
        id: 'geo-spoofing-bridge',
        file: 'geo-spoofing-bridge.js',
    },
];

/**
 * Firefox script: the isolated-world script that patches the page through
 * the Xray API and asks the background directly.
 */
const FIREFOX_SCRIPTS: GeoSpoofingScript[] = [
    {
        id: 'geo-spoofing-firefox',
        file: 'geo-spoofing-firefox.js',
    },
];

/**
 * Whether the browser accepts `matchOriginAsFallback` (Chromium 119+,
 * Firefox 128+). Cleared once a registration is rejected because of it.
 */
let isMatchOriginAsFallbackSupported = true;

/**
 * Error messages of browsers that do not know the `matchOriginAsFallback`
 * key, e.g. "Unexpected property: 'matchOriginAsFallback'".
 */
const UNSUPPORTED_KEY_ERROR_REGEXP = /matchOriginAsFallback|Unexpected property/i;

/**
 * Serializes syncs, so a toggle, a profile switch and a permission event
 * never interleave their register/unregister calls.
 */
const syncQueue = new PromiseQueue();

/**
 * Builds the registration of a script.
 *
 * @param script Script description.
 * @param withOriginFallback Whether to also cover `about:blank`, `srcdoc`,
 * `data:` and `blob:` frames that inherit the origin of their creator.
 *
 * @returns Registration to pass to the scripting API.
 */
const toRegistration = (
    script: GeoSpoofingScript,
    withOriginFallback: boolean,
): Scripting.RegisteredContentScript => ({
    id: script.id,
    js: [script.file],
    matches: SCRIPT_MATCH_PATTERNS,
    allFrames: true,
    runAt: DOCUMENT_START,
    persistAcrossSessions: true,
    ...(script.world ? { world: script.world } : {}),
    ...(withOriginFallback ? { matchOriginAsFallback: true } : {}),
});

/**
 * Checks whether a registered script already matches the desired registration,
 * so that an unchanged registration is not rewritten on every worker start.
 *
 * @param registered Registration reported by the browser.
 * @param desired Registration the extension wants.
 *
 * @returns True if the registration needs no update.
 */
const isRegistrationUpToDate = (
    registered: Scripting.RegisteredContentScript,
    desired: Scripting.RegisteredContentScript,
): boolean => {
    const isSame = <T>(a: T[] | undefined, b: T[] | undefined): boolean => {
        return JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
    };

    return isSame(registered.js, desired.js)
        && isSame(registered.matches, desired.matches)
        && registered.allFrames === desired.allFrames
        && registered.runAt === desired.runAt
        && registered.persistAcrossSessions === desired.persistAcrossSessions
        && Boolean(registered.matchOriginAsFallback) === Boolean(desired.matchOriginAsFallback)
        && (!desired.world || registered.world === desired.world);
};

/**
 * Returns the scripts used in the current browser.
 *
 * @returns Script descriptions.
 */
const getScripts = (): GeoSpoofingScript[] => (Prefs.isFirefox() ? FIREFOX_SCRIPTS : CHROMIUM_SCRIPTS);

/**
 * Registers or updates the scripts, idempotently.
 *
 * @param scripts Scripts to register.
 */
const registerScripts = async (scripts: GeoSpoofingScript[]): Promise<void> => {
    const registered = await browser.scripting.getRegisteredContentScripts({
        ids: scripts.map(({ id }) => id),
    });
    const registeredById = new Map(registered.map((script) => [script.id, script]));

    const apply = async (withOriginFallback: boolean): Promise<void> => {
        const toUpdate = scripts
            .filter(({ id }) => registeredById.has(id))
            .map((script) => toRegistration(script, withOriginFallback))
            .filter((desired) => {
                const current = registeredById.get(desired.id);
                return !current || !isRegistrationUpToDate(current, desired);
            });
        const toRegister = scripts.filter(({ id }) => !registeredById.has(id));

        if (toUpdate.length > 0) {
            await browser.scripting.updateContentScripts(toUpdate);
        }
        if (toRegister.length > 0) {
            await browser.scripting.registerContentScripts(
                toRegister.map((script) => toRegistration(script, withOriginFallback)),
            );
        }
    };

    if (!isMatchOriginAsFallbackSupported) {
        await apply(false);
        return;
    }

    try {
        await apply(true);
    } catch (e) {
        // Anything but the unknown key is a real failure and must not
        // downgrade the registration for the rest of the worker lifetime.
        if (!(e instanceof Error) || !UNSUPPORTED_KEY_ERROR_REGEXP.test(e.message)) {
            throw e;
        }
        // Older browsers reject the unknown key; register without it, which
        // leaves `about:blank` / `srcdoc` frames of the page uncovered.
        log.info('[vpn.contentScriptRegistrar]: matchOriginAsFallback is not supported, registering without it', e);
        isMatchOriginAsFallbackSupported = false;
        await apply(false);
    }
};

/**
 * Removes the registrations of the scripts, if there are any.
 *
 * @param scripts Scripts to unregister.
 */
const unregisterScripts = async (scripts: GeoSpoofingScript[]): Promise<void> => {
    const registered = await browser.scripting.getRegisteredContentScripts({
        ids: scripts.map(({ id }) => id),
    });
    if (registered.length === 0) {
        return;
    }
    await browser.scripting.unregisterContentScripts({ ids: registered.map(({ id }) => id) });
};

/**
 * Checks whether the scripts are needed: the "Hide precise location"
 * setting is on in the active profile and, on Chromium, the optional
 * `scripting` permission is granted.
 *
 * @returns True if the scripts have to be registered.
 */
const isRegistrationNeeded = async (): Promise<boolean> => {
    if (!profilesService.getActiveProfileSettings().geoSpoofingEnabled) {
        return false;
    }
    return Permissions.isScriptingAvailable();
};

/**
 * Keeps the geo-spoofing content scripts registered only while the "Hide
 * precise location" setting is on for the active profile, so pages are not
 * touched at all when the feature is off.
 *
 * Registrations persist across browser sessions; `sync` reconciles them
 * with the current state and is called on every service-worker start, on
 * toggling the setting, on switching the profile and on permission changes.
 * `world: 'MAIN'` needs Chromium 102+. Frames such as `about:blank` and
 * `srcdoc` are covered with `matchOriginAsFallback` where the browser
 * supports it (Chromium 119+, Firefox 128+).
 */
export const geoSpoofingContentScriptRegistrar = {
    /**
     * Subscribes to permission change events. Must be called on the top
     * level of the service worker, synchronously, so that an event that
     * wakes the worker is not lost.
     *
     * Tabs that are already open are intentionally not injected: a page whose
     * scripts are already running could capture the private channel during
     * the handshake. The setting takes effect after the page is reloaded.
     */
    init(): void {
        if (!Permissions.isScriptingPermissionOptional()) {
            return;
        }

        browser.permissions.onAdded.addListener((permissions) => {
            if (!Permissions.includesScriptingPermission(permissions)) {
                return;
            }
            geoSpoofingDependenciesReady.then(() => this.sync());
        });

        browser.permissions.onRemoved.addListener((permissions) => {
            if (!Permissions.includesScriptingPermission(permissions)) {
                return;
            }
            // Chromium makes the scripting API unavailable once the
            // permission is revoked, so unregistering is expected to fail
            // there; the background then refuses to spoof instead.
            geoSpoofingDependenciesReady.then(() => this.sync());
        });
    },

    /**
     * Brings the registrations in line with the setting and permission.
     * Failures are logged, never thrown, so that callers such as profile
     * switching are not broken by an unavailable scripting API.
     *
     * @returns Promise resolved when the registrations are reconciled.
     */
    sync(): Promise<void> {
        return syncQueue.enqueue(async () => {
            try {
                if (!browser.scripting?.registerContentScripts) {
                    return;
                }
                const scripts = getScripts();
                if (await isRegistrationNeeded()) {
                    await registerScripts(scripts);
                } else {
                    await unregisterScripts(scripts);
                }
            } catch (e) {
                log.error('[vpn.contentScriptRegistrar]: Failed to sync content scripts', e);
            }
        });
    },
};
