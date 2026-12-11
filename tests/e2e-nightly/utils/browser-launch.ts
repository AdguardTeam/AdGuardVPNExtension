/*
 * Chromium loads the extension through command-line switches
 * (`--load-extension`), which Firefox does not support. Firefox add-ons are
 * installed as temporary add-ons over the remote debugging protocol (handled by
 * `playwright-webextext`), and the internal `moz-extension://` UUID is resolved
 * from the profile preference `extensions.webextensions.uuids`.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { chromium, firefox, type BrowserContext } from 'playwright';
import { withExtension } from 'playwright-webextext';

import { isHeadless } from '../env';
import { E2ENightlyBrowser, type E2ENightlyTarget } from '../targets';

import { CHROMIUM_HEADLESS_ARG, getStoredChromiumUserAgent } from './chromium-user-agent';
import { logger } from './logger';
import {
    sleep,
    WAIT_KEYBOARD_MS,
    WAIT_SERVICE_WORKER_MS,
    WAIT_STANDARD_MS,
    WAIT_TOGGLE_MS,
} from './time-utils';
import { withTimeout } from './with-timeout';

/**
 * Result of a browser launch with the extension loaded.
 */
export type ExtensionLaunchResult = {
    context: BrowserContext;
    extensionId: string;
};

/**
 * Number of Chromium launch attempts before giving up.
 */
const CHROMIUM_LAUNCH_MAX_ATTEMPTS = 2;

/**
 * Timeout for a single Firefox launch attempt, in milliseconds. The RDP add-on
 * handshake in `playwright-webextext` has no timeout of its own and can hang.
 */
const FIREFOX_LAUNCH_TIMEOUT_MS = 30_000;

/**
 * Number of Firefox launch attempts before giving up.
 */
const FIREFOX_LAUNCH_MAX_ATTEMPTS = 2;

/**
 * Prefix of the temporary Firefox profile directory.
 */
const FIREFOX_PROFILE_PREFIX = 'e2e-nightly-vpn-firefox-';

/**
 * Log tag of the browser launch helpers.
 */
const LOG_TAG = '[vpn.browser-launch]:';

/**
 * Build manifest fields used by the Firefox launcher.
 */
type ExtensionManifest = {
    browser_specific_settings: {
        gecko: {
            id: string;
        };
    };
    name: string;
};

/**
 * Creates Chromium launch arguments for the unpacked extension build.
 *
 * @param extensionPath Path to the unpacked extension build.
 *
 * @returns Chromium launch arguments.
 */
export const createChromiumLaunchArgs = (extensionPath: string): string[] => {
    const args = [
        `--disable-extensions-except=${extensionPath}`,
        `--load-extension=${extensionPath}`,
        '--lang=en-US',
    ];

    if (isHeadless()) {
        args.push(CHROMIUM_HEADLESS_ARG, `--user-agent=${getStoredChromiumUserAgent()}`);
    }

    return args;
};

/**
 * Launches Chromium with the unpacked extension build.
 *
 * @param extensionPath Path to the unpacked extension build.
 *
 * @returns Browser context.
 */
const launchChromiumContext = (extensionPath: string): Promise<BrowserContext> => {
    return chromium.launchPersistentContext('', {
        // The window is not shown, but the full browser is required: the
        // headless shell does not load extensions.
        headless: false,
        slowMo: WAIT_TOGGLE_MS,
        args: createChromiumLaunchArgs(extensionPath),
    });
};

/**
 * Launches Chromium, takes the extension ID from the service worker address and
 * returns the result right after the ID is read.
 *
 * A cold browser can fail to start or register the service worker later than
 * the wait timeout, so the launch is retried from scratch once. A failure after
 * the service worker appeared is not retried.
 *
 * @param extensionPath Path to the unpacked extension build.
 *
 * @returns Browser context and the extension ID.
 *
 * @throws Error when the extension does not load.
 */
const launchChromiumExtension = async (extensionPath: string): Promise<ExtensionLaunchResult> => {
    let lastError: Error | undefined;

    for (let attempt = 1; attempt <= CHROMIUM_LAUNCH_MAX_ATTEMPTS; attempt += 1) {
        let context: BrowserContext | undefined;

        try {
            // eslint-disable-next-line no-await-in-loop
            context = await launchChromiumContext(extensionPath);

            const worker = context.serviceWorkers()[0]
                // eslint-disable-next-line no-await-in-loop
                ?? await context.waitForEvent('serviceworker', { timeout: WAIT_SERVICE_WORKER_MS });
            const extensionId = new URL(worker.url()).hostname;

            logger.info(`${LOG_TAG} Extension ID: ${extensionId}`);

            return { context, extensionId };
        } catch (error) {
            lastError = error instanceof Error ? error : new Error(String(error));
            // eslint-disable-next-line no-await-in-loop
            await context?.close().catch(() => {});
            logger.warn(
                `${LOG_TAG} Chromium did not start or the extension service worker did not register `
                + `(attempt ${attempt}/${CHROMIUM_LAUNCH_MAX_ATTEMPTS}): ${lastError.message}`,
            );
        }
    }

    throw lastError ?? new Error('The extension service worker did not register');
};

/**
 * Parses the extension UUID out of the `extensions.webextensions.uuids`
 * preference.
 *
 * @param prefsContent Content of the profile's prefs.js.
 * @param geckoId Add-on ID to look up.
 *
 * @returns Extension UUID without braces, lower-case, or null when absent.
 */
export const parseFirefoxExtensionUuid = (prefsContent: string, geckoId: string): string | null => {
    const match = prefsContent.match(/user_pref\("extensions\.webextensions\.uuids",\s*"(.*)"\);/);

    if (!match?.[1]) {
        return null;
    }

    // The pref value is a JSON string stored with escaped quotes in prefs.js.
    const rawValue = match[1].replace(/\\"/g, '"').replace(/\\\\/g, '\\');

    try {
        const mapping = JSON.parse(rawValue) as Record<string, string>;
        const uuid = mapping[geckoId];

        if (!uuid) {
            return null;
        }

        return uuid.replace(/[{}]/g, '').toLowerCase();
    } catch (error) {
        logger.warn(
            `${LOG_TAG} Failed to parse extensions.webextensions.uuids: `
            + `${error instanceof Error ? error.message : String(error)}`,
        );

        return null;
    }
};

/**
 * Fallback UUID resolution: reads the Internal UUID from the about:debugging
 * page.
 *
 * @param context Launched browser context.
 * @param displayName Add-on name to look up (when known).
 *
 * @returns Extension UUID without braces, lower-case, or null when not found.
 */
const resolveUuidFromAboutDebugging = async (
    context: BrowserContext,
    displayName: string,
): Promise<string | null> => {
    const page = await context.newPage();

    try {
        await page.goto('about:debugging#/runtime/this-firefox');
        await page.waitForLoadState('domcontentloaded');
        await sleep(WAIT_STANDARD_MS);

        // Collect every UUID-like string shown on the page and, when the add-on
        // name is known, the one from the element that mentions it.
        const found = await page.locator('body').evaluate((body, name) => {
            const pattern = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
            const uuids = (body.textContent ?? '').match(pattern) ?? [];

            if (uuids.length <= 1) {
                return { uuids, matched: null };
            }

            // about:debugging renders one card per add-on, so the innermost
            // element that contains the add-on name holds its UUID.
            const candidates = Array.from(body.querySelectorAll('*'))
                .filter((element) => (element.textContent ?? '').includes(name))
                .sort((a, b) => (a.textContent?.length ?? 0) - (b.textContent?.length ?? 0));
            const matchedUuid = candidates
                .map((element) => (element.textContent ?? '').match(pattern))
                .find((candidate) => candidate !== null);

            return { uuids, matched: matchedUuid?.[0] ?? null };
        }, displayName);

        if (found.matched) {
            return found.matched.toLowerCase();
        }

        if (found.uuids.length === 1) {
            return found.uuids[0]?.toLowerCase() ?? null;
        }

        if (found.uuids.length > 1) {
            logger.warn(
                `${LOG_TAG} Multiple extensions found on about:debugging, `
                + `using the first UUID (${found.uuids[0]})`,
            );

            return found.uuids[0]?.toLowerCase() ?? null;
        }

        return null;
    } catch (error) {
        logger.warn(
            `${LOG_TAG} Failed to read the extension UUID from about:debugging: `
            + `${error instanceof Error ? error.message : String(error)}`,
        );

        return null;
    } finally {
        await page.close().catch(() => {});
    }
};

/**
 * Resolves the internal moz-extension UUID of an installed temporary add-on.
 *
 * Primary source: the `extensions.webextensions.uuids` preference in the
 * profile's prefs.js, polled because Firefox writes preferences asynchronously.
 * Fallback: the Internal UUID shown on the about:debugging page.
 *
 * @param profileDir Profile directory passed to launchPersistentContext.
 * @param geckoId Add-on ID declared in browser_specific_settings.gecko.id.
 * @param displayName Add-on name from manifest.json (used by the fallback).
 * @param context Launched browser context.
 *
 * @returns Extension UUID without braces, lower-case.
 *
 * @throws Error when the UUID cannot be resolved.
 */
const resolveFirefoxExtensionUuid = async (
    profileDir: string,
    geckoId: string,
    displayName: string,
    context: BrowserContext,
): Promise<string> => {
    const prefsPath = path.join(profileDir, 'prefs.js');
    const deadline = Date.now() + 20_000;

    while (Date.now() < deadline) {
        if (fs.existsSync(prefsPath)) {
            const uuid = parseFirefoxExtensionUuid(fs.readFileSync(prefsPath, 'utf-8'), geckoId);

            if (uuid) {
                return uuid;
            }
        }

        // eslint-disable-next-line no-await-in-loop
        await sleep(WAIT_STANDARD_MS);
    }

    logger.warn(`${LOG_TAG} extensions.webextensions.uuids not found in ${prefsPath}, trying about:debugging`);
    const uuid = await resolveUuidFromAboutDebugging(context, displayName);

    if (uuid) {
        return uuid;
    }

    throw new Error(
        `Unable to resolve the Firefox extension UUID for the add-on "${geckoId}". `
        + 'The add-on may have failed to load; check the browser console.',
    );
};

/**
 * Launches Firefox once with the unpacked add-on installed as a temporary
 * add-on.
 *
 * @param extensionPath Path to the unpacked add-on directory.
 * @param geckoId Add-on ID from the manifest.
 * @param displayName Add-on name from the manifest.
 * @param profileDir Profile directory for this attempt.
 *
 * @returns Browser context and the extension UUID.
 */
const launchFirefoxOnce = async (
    extensionPath: string,
    geckoId: string,
    displayName: string,
    profileDir: string,
): Promise<ExtensionLaunchResult> => {
    const context = await withExtension(firefox, extensionPath).launchPersistentContext(profileDir, {
        headless: isHeadless(),
        slowMo: WAIT_KEYBOARD_MS,
        firefoxUserPrefs: {
            'intl.accept_languages': 'en-US',
            // Required for temporary add-on install and content-script injection.
            'xpinstall.signatures.required': false,
            'extensions.autoDisableScopes': 0,
            'extensions.enabledScopes': 15,
        },
    });

    let extensionId: string;

    try {
        extensionId = await resolveFirefoxExtensionUuid(profileDir, geckoId, displayName, context);
    } catch (error) {
        // Never leak a running browser when the add-on did not register.
        await context.close().catch(() => {});
        throw error;
    }

    logger.info(`${LOG_TAG} Extension UUID: ${extensionId}`);

    return { context, extensionId };
};

/**
 * Kills the Firefox processes that use the given profile after a timed-out
 * launch, so a stuck RDP handshake cannot leak browsers.
 *
 * @param profileDir Profile directory of the stuck launch.
 */
const killFirefoxProcessesForProfile = (profileDir: string): void => {
    try {
        // No shell: the pattern is a unique absolute profile path.
        execFileSync('pkill', ['-f', profileDir], { stdio: 'ignore' });
    } catch (error) {
        // `pkill` exits with status 1 when no process matched, which is the
        // normal case after a failed (not hung) launch.
        if (error instanceof Error && 'status' in error && error.status === 1) {
            return;
        }

        // Best-effort cleanup only — never fail the launch because of it.
        logger.warn(
            `${LOG_TAG} Failed to kill Firefox processes using ${profileDir}: `
            + `${error instanceof Error ? error.message : String(error)}`,
        );
    }
};

/**
 * Removes a temporary Firefox profile directory.
 *
 * @param profileDir Profile directory to remove.
 */
const removeFirefoxProfileDir = (profileDir: string): void => {
    try {
        fs.rmSync(profileDir, { recursive: true, force: true });
    } catch (error) {
        // Best-effort cleanup only — never fail a launch because of it.
        logger.warn(
            `${LOG_TAG} Failed to remove the Firefox profile ${profileDir}: `
            + `${error instanceof Error ? error.message : String(error)}`,
        );
    }
};

/**
 * Launches Firefox with the unpacked add-on installed as a temporary add-on.
 *
 * Each attempt is bounded by a timeout and a stuck browser is killed before
 * retrying once, because the RDP handshake in `playwright-webextext` can hang.
 *
 * @param extensionPath Path to the unpacked add-on directory.
 *
 * @returns Browser context and the extension UUID.
 *
 * @throws Error when both launch attempts fail.
 */
const launchFirefoxWithExtension = async (extensionPath: string): Promise<ExtensionLaunchResult> => {
    const manifest = JSON.parse(
        fs.readFileSync(path.join(extensionPath, 'manifest.json'), 'utf-8'),
    ) as ExtensionManifest;
    const geckoId = manifest.browser_specific_settings.gecko.id;

    let lastError: unknown;

    for (let attempt = 1; attempt <= FIREFOX_LAUNCH_MAX_ATTEMPTS; attempt += 1) {
        const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), FIREFOX_PROFILE_PREFIX));
        const attemptPromise = launchFirefoxOnce(extensionPath, geckoId, manifest.name, profileDir);

        try {
            // eslint-disable-next-line no-await-in-loop
            const result = await withTimeout(
                attemptPromise,
                FIREFOX_LAUNCH_TIMEOUT_MS,
                `Firefox launch timed out after ${FIREFOX_LAUNCH_TIMEOUT_MS} ms`,
            );

            // The profile is needed only while the browser runs: remove it
            // together with the context, otherwise a full suite run leaves its
            // profiles in the system temp directory.
            const closeContext = result.context.close.bind(result.context);

            result.context.close = async (): Promise<void> => {
                try {
                    await closeContext();
                } finally {
                    removeFirefoxProfileDir(profileDir);
                }
            };

            return result;
        } catch (error) {
            // `withTimeout` does not cancel the attempt: close a context that
            // arrives after the timeout, so a slow start cannot leave a browser
            // running.
            attemptPromise.then((late) => late.context.close()).catch(() => {});

            killFirefoxProcessesForProfile(profileDir);
            removeFirefoxProfileDir(profileDir);
            lastError = error;

            logger.warn(
                `${LOG_TAG} Firefox launch attempt ${attempt} failed: `
                + `${error instanceof Error ? error.message : String(error)}`,
            );
        }
    }

    throw lastError;
};

/**
 * Launches a browser with the unpacked extension build loaded.
 *
 * @param target Nightly E2E target.
 * @param extensionPath Path to the unpacked extension build.
 *
 * @returns Browser context and the extension ID.
 *
 * @throws Error when the extension does not load.
 */
export const launchExtension = async (
    target: E2ENightlyTarget,
    extensionPath: string,
): Promise<ExtensionLaunchResult> => {
    if (target.browser === E2ENightlyBrowser.Firefox) {
        return launchFirefoxWithExtension(extensionPath);
    }

    return launchChromiumExtension(extensionPath);
};
