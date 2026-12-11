import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
    afterAll,
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';

import { E2E_NIGHTLY_TARGETS, E2ENightlyTargetId } from '../targets';

import { createChromiumLaunchArgs, launchExtension, parseFirefoxExtensionUuid } from './browser-launch';
import { E2E_NIGHTLY_CHROMIUM_USER_AGENT_KEY } from './chromium-user-agent';
import { WAIT_SERVICE_WORKER_MS, WAIT_STANDARD_MS } from './time-utils';

const mocks = vi.hoisted(() => ({
    chromiumLaunchPersistentContext: vi.fn(),
    firefoxLaunchPersistentContext: vi.fn(),
    execFileSync: vi.fn(),
    withExtension: vi.fn(),
    logWarn: vi.fn(),
}));

vi.mock('playwright', () => ({
    chromium: {
        launch: vi.fn(),
        launchPersistentContext: mocks.chromiumLaunchPersistentContext,
    },
    firefox: {
        executablePath: (): string => '/opt/playwright/firefox',
    },
}));

vi.mock('playwright-webextext', () => ({
    withExtension: mocks.withExtension,
}));

vi.mock('node:child_process', () => {
    const childProcess = { execFileSync: mocks.execFileSync };

    return { ...childProcess, default: childProcess };
});

vi.mock('./logger', () => ({
    logger: {
        info: vi.fn(),
        warn: mocks.logWarn,
    },
}));

const GECKO_ID = 'e2e-nightly-extension';

const FIREFOX_UUID = '01234567-89ab-cdef-0123-456789abcdef';

const FIREFOX_ATTEMPT_TIMEOUT_MS = 30_000;

const FIREFOX_PROFILE_PREFIX = 'e2e-nightly-vpn-firefox-';

const PKILL_FAILURE_LOG_TEXT = 'Failed to kill';

const CHROMIUM_USER_AGENT = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) '
    + 'Chrome/140.0.0.0 Safari/537.36';

const chromeTarget = E2E_NIGHTLY_TARGETS[E2ENightlyTargetId.Chrome];

const firefoxTarget = E2E_NIGHTLY_TARGETS[E2ENightlyTargetId.Firefox];

let buildDir: string;

/**
 * Creates a page test double.
 *
 * @param url Page address.
 *
 * @returns Page test double.
 */
const createPage = (url: string) => ({
    url: (): string => url,
    close: vi.fn(async () => {}),
});

/**
 * Creates a browser context test double.
 *
 * @param overrides Methods to override.
 *
 * @returns Context test double.
 */
const createContext = (overrides: Record<string, unknown> = {}) => ({
    pages: vi.fn(() => []),
    newPage: vi.fn(async () => createPage('about:blank')),
    waitForEvent: vi.fn(),
    serviceWorkers: vi.fn(() => []),
    close: vi.fn(async () => {}),
    ...overrides,
});

/**
 * Returns the options of a Chromium launch call with defaults.
 *
 * @param callIndex Launch call index.
 *
 * @returns Chromium launch options.
 */
const getChromiumLaunchOptions = (callIndex = 0): { headless: boolean; args: string[] } => {
    const options = mocks.chromiumLaunchPersistentContext.mock.calls[callIndex]?.[1] as
        { headless?: boolean; args?: string[] } | undefined;

    return {
        headless: options?.headless ?? false,
        args: options?.args ?? [],
    };
};

/**
 * Returns the options of a Firefox launch call with defaults.
 *
 * @param callIndex Launch call index.
 *
 * @returns Firefox launch options.
 */
const getFirefoxLaunchOptions = (callIndex = 0): { headless: boolean; slowMo?: number } => {
    const options = mocks.firefoxLaunchPersistentContext.mock.calls[callIndex]?.[1] as
        { headless?: boolean; slowMo?: number } | undefined;

    return {
        headless: options?.headless ?? false,
        slowMo: options?.slowMo,
    };
};

/**
 * Builds the `extensions.webextensions.uuids` preference line stored in prefs.js.
 *
 * @param mapping Add-on ID to UUID mapping.
 *
 * @returns prefs.js line.
 */
const createUuidsPreference = (mapping: Record<string, string>): string => {
    return `user_pref("extensions.webextensions.uuids", ${JSON.stringify(JSON.stringify(mapping))});`;
};

/**
 * Creates a Firefox launch mock that registers the add-on UUID in the profile.
 *
 * @param uuid Add-on UUID written to the profile.
 */
const prepareFirefoxLaunch = (uuid = FIREFOX_UUID): void => {
    mocks.firefoxLaunchPersistentContext.mockImplementationOnce(async (profileDir: string) => {
        fs.writeFileSync(
            path.join(profileDir, 'prefs.js'),
            createUuidsPreference({ [GECKO_ID]: `{${uuid}}` }),
        );

        return createContext();
    });
};

/**
 * Launches Firefox with the first attempt timing out.
 *
 * @returns Result of the retry attempt.
 */
const launchAfterTimedOutAttempt = async () => {
    vi.useFakeTimers();
    mocks.firefoxLaunchPersistentContext.mockImplementationOnce(() => new Promise(() => {}));
    prepareFirefoxLaunch();

    const launchPromise = launchExtension(firefoxTarget, buildDir);
    await vi.advanceTimersByTimeAsync(FIREFOX_ATTEMPT_TIMEOUT_MS);

    return launchPromise;
};

beforeAll(() => {
    buildDir = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-nightly-build-'));
    fs.writeFileSync(
        path.join(buildDir, 'manifest.json'),
        JSON.stringify({
            name: 'Nightly E2E extension',
            browser_specific_settings: { gecko: { id: GECKO_ID } },
        }),
    );
});

afterAll(() => {
    fs.rmSync(buildDir, { recursive: true, force: true });
});

beforeEach(() => {
    mocks.chromiumLaunchPersistentContext.mockReset();
    mocks.firefoxLaunchPersistentContext.mockReset();
    mocks.execFileSync.mockReset();
    mocks.withExtension.mockReset();
    mocks.logWarn.mockReset();

    mocks.withExtension.mockReturnValue({ launchPersistentContext: mocks.firefoxLaunchPersistentContext });
    vi.stubEnv(E2E_NIGHTLY_CHROMIUM_USER_AGENT_KEY, CHROMIUM_USER_AGENT);
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
});

describe('launchExtension for Chromium', () => {
    it('loads the unpacked extension and sets the en-US locale', async () => {
        const context = createContext({
            serviceWorkers: vi.fn(() => [
                { url: (): string => 'chrome-extension://extension-id/service-worker.js' },
            ]),
        });
        mocks.chromiumLaunchPersistentContext.mockResolvedValue(context);

        const result = await launchExtension(chromeTarget, buildDir);

        const { args } = getChromiumLaunchOptions();
        expect(args).toContain(`--disable-extensions-except=${buildDir}`);
        expect(args).toContain(`--load-extension=${buildDir}`);
        expect(args).toContain('--lang=en-US');
        expect(result.extensionId).toBe('extension-id');
    });

    it('adds --headless=new for Chromium unless E2E_HEADLESS is false', () => {
        expect(createChromiumLaunchArgs(buildDir)).toContain('--headless=new');

        vi.stubEnv('E2E_HEADLESS', 'false');

        expect(createChromiumLaunchArgs(buildDir)).not.toContain('--headless=new');
    });

    it('passes the stored user agent to a headless Chromium', () => {
        const args = createChromiumLaunchArgs(buildDir);
        const headlessIndex = args.indexOf('--headless=new');

        expect(args[headlessIndex + 1]).toBe(`--user-agent=${CHROMIUM_USER_AGENT}`);
    });

    it('does not override the user agent in headed mode', () => {
        vi.stubEnv('E2E_HEADLESS', 'false');

        const args = createChromiumLaunchArgs(buildDir);

        expect(args.some((arg) => arg.startsWith('--user-agent='))).toBe(false);
    });

    it('throws when a headless Chromium has no stored user agent', () => {
        vi.stubEnv(E2E_NIGHTLY_CHROMIUM_USER_AGENT_KEY, undefined);

        expect(() => createChromiumLaunchArgs(buildDir))
            .toThrow(E2E_NIGHTLY_CHROMIUM_USER_AGENT_KEY);
    });

    it('takes the extension id from the service worker address', async () => {
        const context = createContext({
            serviceWorkers: vi.fn(() => [
                { url: (): string => 'chrome-extension://from-worker-id/service-worker.js' },
            ]),
        });
        mocks.chromiumLaunchPersistentContext.mockResolvedValue(context);

        const result = await launchExtension(chromeTarget, buildDir);

        expect(result.extensionId).toBe('from-worker-id');
        expect(context.waitForEvent).not.toHaveBeenCalled();
    });

    it('retries the Chromium launch once when the service worker does not register', async () => {
        const workerError = new Error('service worker did not appear');
        const firstContext = createContext({
            waitForEvent: vi.fn(async () => {
                throw workerError;
            }),
        });
        const secondContext = createContext({
            serviceWorkers: vi.fn(() => [
                { url: (): string => 'chrome-extension://retried-extension-id/service-worker.js' },
            ]),
        });
        mocks.chromiumLaunchPersistentContext
            .mockResolvedValueOnce(firstContext)
            .mockResolvedValueOnce(secondContext);

        const result = await launchExtension(chromeTarget, buildDir);

        expect(result.extensionId).toBe('retried-extension-id');
        expect(firstContext.close).toHaveBeenCalledTimes(1);
        expect(mocks.chromiumLaunchPersistentContext).toHaveBeenCalledTimes(2);
        expect(mocks.logWarn).toHaveBeenCalledTimes(1);
        expect(mocks.logWarn).toHaveBeenCalledWith(expect.stringContaining('attempt 1/2'));
    });

    it('throws after two Chromium launch attempts without a service worker', async () => {
        const firstError = new Error('first service worker timeout');
        const lastError = new Error('second service worker timeout');
        const firstContext = createContext({
            waitForEvent: vi.fn(async () => {
                throw firstError;
            }),
        });
        const secondContext = createContext({
            waitForEvent: vi.fn(async () => {
                throw lastError;
            }),
        });
        mocks.chromiumLaunchPersistentContext
            .mockResolvedValueOnce(firstContext)
            .mockResolvedValueOnce(secondContext);

        await expect(launchExtension(chromeTarget, buildDir)).rejects.toThrow(lastError);

        expect(firstContext.close).toHaveBeenCalledTimes(1);
        expect(secondContext.close).toHaveBeenCalledTimes(1);
        expect(mocks.chromiumLaunchPersistentContext).toHaveBeenCalledTimes(2);
    });

    it('waits up to 60 seconds for the service worker', async () => {
        const context = createContext({
            waitForEvent: vi.fn(async () => ({
                url: (): string => 'chrome-extension://waited-extension-id/service-worker.js',
            })),
        });
        mocks.chromiumLaunchPersistentContext.mockResolvedValue(context);

        const result = await launchExtension(chromeTarget, buildDir);

        expect(result.extensionId).toBe('waited-extension-id');
        expect(context.waitForEvent).toHaveBeenCalledWith('serviceworker', { timeout: WAIT_SERVICE_WORKER_MS });
    });
});

describe('launchExtension for Firefox', () => {
    it('launches Firefox headless unless E2E_HEADLESS is false', async () => {
        prepareFirefoxLaunch();

        const headlessResult = await launchExtension(firefoxTarget, buildDir);

        expect(getFirefoxLaunchOptions().headless).toBe(true);
        expect(headlessResult.extensionId).toBe(FIREFOX_UUID);

        await headlessResult.context.close();

        vi.stubEnv('E2E_HEADLESS', 'false');
        mocks.firefoxLaunchPersistentContext.mockClear();
        prepareFirefoxLaunch();

        const headedResult = await launchExtension(firefoxTarget, buildDir);

        expect(getFirefoxLaunchOptions().headless).toBe(false);

        await headedResult.context.close();
    });

    it('retries the Firefox launch once after a timed-out attempt', async () => {
        const result = await launchAfterTimedOutAttempt();

        expect(result.extensionId).toBe(FIREFOX_UUID);
        expect(mocks.firefoxLaunchPersistentContext).toHaveBeenCalledTimes(2);

        const pkillCall = mocks.execFileSync.mock.calls[0] as unknown[] | undefined;
        expect(pkillCall?.[0]).toBe('pkill');
        expect(pkillCall?.[1]).toEqual(['-f', expect.stringContaining(FIREFOX_PROFILE_PREFIX)]);

        await result.context.close();
    });

    it('closes a Firefox context that arrives after the attempt timed out', async () => {
        vi.useFakeTimers();

        const lateContext = createContext();
        let resolveLateAttempt: ((value: ReturnType<typeof createContext>) => void) | undefined;
        let lateProfileDir: string | undefined;

        mocks.firefoxLaunchPersistentContext.mockImplementationOnce(async (profileDir: string) => {
            lateProfileDir = profileDir;

            return new Promise<ReturnType<typeof createContext>>((resolve) => {
                resolveLateAttempt = resolve;
            });
        });
        prepareFirefoxLaunch();

        const launchPromise = launchExtension(firefoxTarget, buildDir);
        await vi.advanceTimersByTimeAsync(FIREFOX_ATTEMPT_TIMEOUT_MS);
        const result = await launchPromise;

        expect(result.extensionId).toBe(FIREFOX_UUID);

        // The failed attempt's profile is already removed, so the add-on UUID
        // preference has to be written again before the late context arrives.
        fs.mkdirSync(lateProfileDir as string, { recursive: true });
        fs.writeFileSync(
            path.join(lateProfileDir as string, 'prefs.js'),
            createUuidsPreference({ [GECKO_ID]: `{${FIREFOX_UUID}}` }),
        );
        resolveLateAttempt?.(lateContext);
        await vi.advanceTimersByTimeAsync(WAIT_STANDARD_MS);

        expect(lateContext.close).toHaveBeenCalledTimes(1);

        await result.context.close();
        fs.rmSync(lateProfileDir as string, { recursive: true, force: true });
    });

    it('does not warn when pkill finds no process', async () => {
        mocks.execFileSync.mockImplementation(() => {
            throw Object.assign(new Error('Command failed: pkill'), { status: 1 });
        });

        const result = await launchAfterTimedOutAttempt();

        expect(mocks.execFileSync).toHaveBeenCalledWith(
            'pkill',
            ['-f', expect.stringContaining(FIREFOX_PROFILE_PREFIX)],
            expect.anything(),
        );
        expect(mocks.logWarn).not.toHaveBeenCalledWith(expect.stringContaining(PKILL_FAILURE_LOG_TEXT));

        await result.context.close();
    });

    it('warns when pkill fails for another reason', async () => {
        mocks.execFileSync.mockImplementation(() => {
            throw Object.assign(new Error('pkill: invalid option'), { status: 2 });
        });

        const result = await launchAfterTimedOutAttempt();

        expect(mocks.logWarn).toHaveBeenCalledWith(expect.stringContaining(PKILL_FAILURE_LOG_TEXT));

        await result.context.close();
    });

    it('throws after two failed Firefox launch attempts', async () => {
        const lastError = new Error('add-on installation failed');

        mocks.firefoxLaunchPersistentContext
            .mockRejectedValueOnce(new Error('first attempt failed'))
            .mockRejectedValueOnce(lastError);

        await expect(launchExtension(firefoxTarget, buildDir)).rejects.toThrow(lastError);
        expect(mocks.firefoxLaunchPersistentContext).toHaveBeenCalledTimes(2);
    });
});

describe('parseFirefoxExtensionUuid', () => {
    it('returns the add-on UUID from the uuids preference', () => {
        const prefsContent = createUuidsPreference({ [GECKO_ID]: `{${FIREFOX_UUID.toUpperCase()}}` });

        expect(parseFirefoxExtensionUuid(prefsContent, GECKO_ID)).toBe(FIREFOX_UUID);
    });

    it('returns null when the uuids preference is absent', () => {
        expect(parseFirefoxExtensionUuid('user_pref("browser.startup.homepage", "about:blank");', GECKO_ID))
            .toBeNull();
    });

    it('returns null when the add-on is not in the mapping', () => {
        const prefsContent = createUuidsPreference({ 'another-extension': `{${FIREFOX_UUID}}` });

        expect(parseFirefoxExtensionUuid(prefsContent, GECKO_ID)).toBeNull();
    });
});
