import fs from 'node:fs';
import path from 'node:path';

import { firefox } from 'playwright';

import { getVpnCredentials, isHeadless } from './env';
import {
    E2ENightlyBrowser,
    getExtensionPath,
    getSelectedEnv,
    getSelectedTarget,
} from './targets';
import {
    E2E_NIGHTLY_CHROMIUM_USER_AGENT_KEY,
    readHeadlessChromiumUserAgent,
    toHeadedUserAgent,
} from './utils/chromium-user-agent';
import { ensureFirefoxPatched } from './utils/firefox-patch';

/**
 * Asserts that the extension build directory contains a manifest.
 *
 * @param extensionPath Path to the unpacked extension build.
 *
 * @throws Error when the build is missing.
 */
export const assertExtensionBuild = (extensionPath: string): void => {
    const manifestPath = path.join(extensionPath, 'manifest.json');

    if (!fs.existsSync(manifestPath)) {
        throw new Error(
            `Extension build not found: ${manifestPath}. `
            + 'Build the selected target before running the nightly suite.',
        );
    }
};

/**
 * Checks whether the Playwright Firefox build is installed.
 *
 * @returns True when the executable resolved by Playwright exists.
 */
const isFirefoxInstalled = (): boolean => {
    try {
        return fs.existsSync(firefox.executablePath());
    } catch {
        return false;
    }
};

/**
 * Verifies the build of the selected target, stores the headed user agent for a
 * headless Chromium target and prepares Firefox for extension tests. Runs once
 * in the main process, before workers spawn.
 *
 * @throws Error when a credential variable is empty, the build is missing,
 * Playwright Firefox is not installed or the installed build is incompatible
 * with the patch.
 */
const globalSetup = async (): Promise<void> => {
    getVpnCredentials();

    const target = getSelectedTarget();

    assertExtensionBuild(getExtensionPath(getSelectedEnv(), target));

    if (target.browser === E2ENightlyBrowser.Firefox) {
        if (!isFirefoxInstalled()) {
            throw new Error('Playwright Firefox is not installed. Run: pnpm exec playwright install firefox');
        }

        await ensureFirefoxPatched();

        return;
    }

    if (isHeadless()) {
        process.env[E2E_NIGHTLY_CHROMIUM_USER_AGENT_KEY] = toHeadedUserAgent(
            await readHeadlessChromiumUserAgent(),
        );
    }
};

export default globalSetup;
