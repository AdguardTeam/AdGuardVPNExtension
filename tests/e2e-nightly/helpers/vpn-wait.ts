import { type Page } from 'playwright';

import { type AdguardTestPage, type VpnTestPageStatus } from '../pages/adguard-test-page';
import { type ExclusionsPage } from '../pages/exclusions-page';
import {
    sleep,
    WAIT_EXTRA_LONG_MS,
    WAIT_LONG_MS,
    WAIT_SHORT_MS,
    WAIT_STANDARD_MS,
    WAIT_VPN_CONNECTION_MS,
} from '../utils/time-utils';

/**
 * Opens youtube.com and dismisses the consent window when it appears.
 *
 * @param page Playwright page for youtube.com.
 */
export const openYoutubePage = async (page: Page): Promise<void> => {
    await page.goto('https://www.youtube.com', {
        waitUntil: 'domcontentloaded',
        timeout: WAIT_VPN_CONNECTION_MS,
    });
    // The consent dialog shows up only in some regions and renders after
    // domcontentloaded, so wait briefly for either button instead of checking once.
    const consentButton = page.getByRole('button', { name: 'Accept all', exact: true })
        .or(page.getByRole('button', { name: 'Reject all', exact: true }))
        .first();
    try {
        await consentButton.waitFor({ state: 'visible', timeout: WAIT_LONG_MS });
    } catch {
        return;
    }
    await consentButton.click();
};

/**
 * Selector of the country code YouTube shows next to its logo.
 */
const YOUTUBE_COUNTRY_CODE_SELECTOR = '#start span#country-code';

/**
 * Reads the country code YouTube shows next to its logo.
 *
 * YouTube fills the code after the page loads, and an empty read would let a
 * before/after comparison pass without checking anything. The code is shown for
 * the runner's real location and for the VPN locations the tests use.
 *
 * @param page YouTube page.
 *
 * @returns The country code.
 *
 * @throws Error when no country code appears.
 */
export const readYoutubeCountryCode = async (page: Page): Promise<string> => {
    const deadline = Date.now() + WAIT_EXTRA_LONG_MS;

    while (Date.now() < deadline) {
        // eslint-disable-next-line no-await-in-loop
        const code = ((await page.locator(YOUTUBE_COUNTRY_CODE_SELECTOR).first().textContent()
            .catch(() => null)) ?? '').trim();

        if (code) {
            return code;
        }

        // eslint-disable-next-line no-await-in-loop
        await sleep(WAIT_SHORT_MS);
    }

    throw new Error('YouTube shows no country code next to its logo');
};

/**
 * Waits until the test page reports the expected VPN status.
 *
 * A status read can fail while the tunnel comes up or goes down: the page then
 * shows an unknown status or does not finish loading. Such an error does not
 * stop the polling, the page is reloaded and read again until the timeout.
 *
 * @param testPage Test page to read the status from.
 * @param expected Expected VPN status.
 *
 * @throws Error when the test page does not report the expected status within
 * the timeout. The error carries the last read status or the text of the last
 * read error.
 */
export const waitForVpnStatus = async (
    testPage: AdguardTestPage,
    expected: VpnTestPageStatus,
): Promise<void> => {
    const deadline = Date.now() + WAIT_VPN_CONNECTION_MS;
    let status: VpnTestPageStatus | null = null;
    let lastError: string | null = null;

    const readStatus = async (): Promise<void> => {
        try {
            status = await testPage.getVpnStatus();
            lastError = null;
        } catch (error: unknown) {
            lastError = error instanceof Error ? error.message : String(error);
        }
    };

    await readStatus();

    while (status !== expected && Date.now() < deadline) {
        // eslint-disable-next-line no-await-in-loop
        await sleep(WAIT_STANDARD_MS);
        // eslint-disable-next-line no-await-in-loop
        await testPage.goto();
        // eslint-disable-next-line no-await-in-loop
        await readStatus();
    }

    if (status === expected) {
        return;
    }

    if (lastError !== null) {
        throw new Error(
            `Test page VPN status is unknown, expected "${expected}" after ${WAIT_VPN_CONNECTION_MS}ms: ${lastError}`,
        );
    }

    throw new Error(
        `Test page VPN status is "${status}", expected "${expected}" after ${WAIT_VPN_CONNECTION_MS}ms`,
    );
};

/**
 * Waits until the test page reports a non-empty DNS configuration.
 *
 * @param testPage Test page to read the DNS configuration from.
 *
 * @returns The DNS configuration text.
 *
 * @throws Error when the DNS configuration stays empty within the timeout.
 */
export const waitForDnsConfig = async (testPage: AdguardTestPage): Promise<string> => {
    const deadline = Date.now() + WAIT_VPN_CONNECTION_MS;
    let config = await testPage.getDnsConfiguration();
    while (config.length === 0 && Date.now() < deadline) {
        // eslint-disable-next-line no-await-in-loop
        await sleep(WAIT_STANDARD_MS);
        // eslint-disable-next-line no-await-in-loop
        await testPage.goto();
        // eslint-disable-next-line no-await-in-loop
        config = await testPage.getDnsConfiguration();
    }
    if (config.length === 0) {
        throw new Error(`DNS config is empty after ${WAIT_VPN_CONNECTION_MS}ms`);
    }

    return config;
};

/**
 * Waits until an exclusion appears in the exclusions list.
 *
 * @param exclusionsPage Exclusions page to read the list from.
 * @param domain Expected exclusion domain.
 *
 * @throws Error when the domain is not in the list within the timeout.
 */
export const waitForExclusionPresent = async (
    exclusionsPage: ExclusionsPage,
    domain: string,
): Promise<void> => {
    const deadline = Date.now() + WAIT_VPN_CONNECTION_MS;
    let domains = await exclusionsPage.getExclusionDomains();
    while (!domains.includes(domain) && Date.now() < deadline) {
        // eslint-disable-next-line no-await-in-loop
        await sleep(WAIT_STANDARD_MS);
        // eslint-disable-next-line no-await-in-loop
        domains = await exclusionsPage.getExclusionDomains();
    }

    if (!domains.includes(domain)) {
        throw new Error(`Exclusion "${domain}" is not in the list after ${WAIT_VPN_CONNECTION_MS}ms`);
    }
};
