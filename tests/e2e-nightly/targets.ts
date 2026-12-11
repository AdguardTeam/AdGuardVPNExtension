import path from 'node:path';

import {
    Browser,
    BUILD_DIR,
    BUILD_ENV_MAP,
    isValidBuildEnv,
    type Env,
} from '../../tasks/consts';

/**
 * Identifiers of the targets the nightly E2E suite runs against.
 */
export enum E2ENightlyTargetId {
    Chrome = 'chrome',
    Firefox = 'firefox',
}

/**
 * Browser engines the nightly E2E suite drives.
 */
export enum E2ENightlyBrowser {
    Chromium = 'chromium',
    Firefox = 'firefox',
}

/**
 * URL schemes used by extension pages of the supported browsers.
 */
export enum ExtensionUrlScheme {
    Chromium = 'chrome-extension://',
    Firefox = 'moz-extension://',
}

/**
 * Description of one nightly E2E target.
 */
export type E2ENightlyTarget = {
    /**
     * Target identifier used on the command line and in the report paths.
     */
    id: E2ENightlyTargetId;

    /**
     * Browser build the extension is taken from.
     */
    buildBrowser: Browser.Chrome | Browser.Firefox;

    /**
     * Browser engine that loads the extension.
     */
    browser: E2ENightlyBrowser;

    /**
     * URL scheme of the extension pages of the target browser.
     */
    extensionUrlScheme: ExtensionUrlScheme;
};

/**
 * All nightly E2E targets by identifier.
 */
export const E2E_NIGHTLY_TARGETS: Record<E2ENightlyTargetId, E2ENightlyTarget> = {
    [E2ENightlyTargetId.Chrome]: {
        id: E2ENightlyTargetId.Chrome,
        buildBrowser: Browser.Chrome,
        browser: E2ENightlyBrowser.Chromium,
        extensionUrlScheme: ExtensionUrlScheme.Chromium,
    },
    [E2ENightlyTargetId.Firefox]: {
        id: E2ENightlyTargetId.Firefox,
        buildBrowser: Browser.Firefox,
        browser: E2ENightlyBrowser.Firefox,
        extensionUrlScheme: ExtensionUrlScheme.Firefox,
    },
};

/**
 * Environment variable key used to pass the selected build env to the Vitest process.
 */
export const E2E_NIGHTLY_ENV_KEY = 'E2E_NIGHTLY_ENV';

/**
 * Environment variable key used to pass the selected target to the Vitest process.
 */
export const E2E_NIGHTLY_TARGET_KEY = 'E2E_NIGHTLY_TARGET';

const USAGE_HINT = 'Run pnpm test:e2e:nightly <env> --target <target>';

/**
 * Checks whether a value is a known nightly E2E target identifier.
 *
 * @param value Value to check.
 *
 * @returns True when the value is a target identifier.
 */
export const isE2ENightlyTargetId = (value: unknown): value is E2ENightlyTargetId => {
    const targetIds: string[] = Object.values(E2ENightlyTargetId);

    return typeof value === 'string' && targetIds.includes(value);
};

/**
 * Returns the build env selected for the current run.
 *
 * @returns Selected build env.
 *
 * @throws Error if the build env is not selected or unknown.
 */
export const getSelectedEnv = (): Env => {
    const env = process.env[E2E_NIGHTLY_ENV_KEY];

    if (!env) {
        throw new Error(`No nightly E2E build env selected. ${USAGE_HINT}.`);
    }

    if (!isValidBuildEnv(env)) {
        throw new Error(`No nightly E2E build env selected. ${USAGE_HINT}.`);
    }

    return env;
};

/**
 * Returns the target selected for the current run.
 *
 * @returns Selected target.
 *
 * @throws Error if the target is not selected or unknown.
 */
export const getSelectedTarget = (): E2ENightlyTarget => {
    const targetId = process.env[E2E_NIGHTLY_TARGET_KEY];

    if (!targetId || !isE2ENightlyTargetId(targetId)) {
        throw new Error(`No nightly E2E target selected. ${USAGE_HINT}.`);
    }

    return E2E_NIGHTLY_TARGETS[targetId];
};

/**
 * Checks whether the target selected for the current run is a Firefox target.
 *
 * @returns True when the selected target runs in Firefox.
 */
export const isFirefoxTarget = (): boolean => getSelectedTarget().browser === E2ENightlyBrowser.Firefox;

/**
 * Returns the unpacked extension build directory for an env and a target.
 *
 * @param env Build env.
 * @param target Nightly E2E target.
 *
 * @returns Absolute path to the unpacked build.
 */
export const getExtensionPath = (env: Env, target: E2ENightlyTarget): string => {
    return path.resolve(BUILD_DIR, BUILD_ENV_MAP[env].outputPath, target.buildBrowser);
};

/**
 * Returns the directory where the reports of a target are written.
 *
 * @param targetId Target identifier.
 *
 * @returns Report directory relative to the repository root.
 */
export const getReportDir = (targetId: E2ENightlyTargetId): string => {
    return path.join('tests-reports', 'e2e-nightly', targetId);
};
