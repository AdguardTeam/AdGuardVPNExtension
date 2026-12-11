import { chromium } from 'playwright';

/**
 * Environment variable key used to pass the user agent to the Vitest workers.
 */
export const E2E_NIGHTLY_CHROMIUM_USER_AGENT_KEY = 'E2E_NIGHTLY_CHROMIUM_USER_AGENT';

/**
 * Chromium switch that starts the full browser in the new headless mode. The
 * headless shell does not load extensions, so `headless: true` cannot be used.
 */
export const CHROMIUM_HEADLESS_ARG = '--headless=new';

/**
 * Replaces the headless browser token of a user agent with the regular one.
 *
 * @param userAgent User agent reported by a headless browser.
 *
 * @returns User agent of the same browser in the headed mode.
 */
export const toHeadedUserAgent = (userAgent: string): string => userAgent.replace('HeadlessChrome/', 'Chrome/');

/**
 * Reads the user agent Chromium reports in the new headless mode. The browser is
 * launched the same way as the tests launch it, but without the extension.
 *
 * @returns User agent reported by the browser.
 */
export const readHeadlessChromiumUserAgent = async (): Promise<string> => {
    const browser = await chromium.launch({ headless: false, args: [CHROMIUM_HEADLESS_ARG] });

    try {
        const page = await browser.newPage();

        return await page.evaluate(() => navigator.userAgent);
    } finally {
        await browser.close();
    }
};

/**
 * Returns the user agent stored by the suite global setup.
 *
 * @returns Stored user agent.
 *
 * @throws Error when the user agent is not stored.
 */
export const getStoredChromiumUserAgent = (): string => {
    const userAgent = process.env[E2E_NIGHTLY_CHROMIUM_USER_AGENT_KEY];

    if (!userAgent) {
        throw new Error(
            `${E2E_NIGHTLY_CHROMIUM_USER_AGENT_KEY} is not set. `
            + 'The suite global setup stores it before the tests start.',
        );
    }

    return userAgent;
};
