import { type Page } from 'playwright';

import { captureScreenshot } from '../utils/test-utils';
import { waitForElementText } from '../utils/wait-utils';
import { WAIT_EXTRA_LONG_MS } from '../utils/time-utils';

/**
 * VPN statuses the test page shows.
 */
export enum VpnTestPageStatus {
    Running = 'Running',
    NotRunning = 'Not running',
}

/**
 * Timeout for the IP element of the test page to become visible.
 */
const WAIT_IP_VISIBLE_MS = 30_000;

/**
 * Checks whether a text is one of the VPN statuses the test page shows.
 *
 * @param text Text read from the page.
 *
 * @returns True when the text is a known VPN status.
 */
const isVpnTestPageStatus = (text: string): text is VpnTestPageStatus => {
    return Object.values<string>(VpnTestPageStatus).includes(text);
};

/**
 * Page Object for https://adguard.com/en/test.html.
 * This page is used to verify the VPN status.
 */
export class AdguardTestPage {
    private page: Page;

    private readonly url = 'https://adguard.com/en/test.html';

    public readonly adBlockerStatusLocator = "[data-testid='blocker-status']";

    public readonly vpnStatusLocator = "[data-testid='vpn-status']";

    public readonly vpnIpLocator = "[data-testid='vpn-ip']";

    public readonly vpnLocationLocator = "[data-testid='vpn-country']";

    public readonly dnsStatusLocator = "[data-testid='dns-status']";

    public readonly dnsConfigLocator = "[data-testid='dns-server']";

    constructor(page: Page) {
        this.page = page;
    }

    /**
     * Navigate to the test page and wait for content to load.
     */
    public async goto(): Promise<void> {
        await this.page.goto(this.url);
        await this.page.waitForLoadState('domcontentloaded');
        // Wait until the page finishes its checks and fills in the status
        await waitForElementText(
            this.page,
            this.adBlockerStatusLocator,
            (text) => text.length > 0,
            WAIT_EXTRA_LONG_MS,
        );
    }

    /**
     * Get the VPN status the page shows.
     *
     * @returns Status shown on the page.
     *
     * @throws Error when the page does not show a known VPN status, so an empty
     * or changed page fails the test instead of passing a comparison.
     */
    public async getVpnStatus(): Promise<VpnTestPageStatus> {
        // Wait until the page fills in the status before reading it
        await waitForElementText(
            this.page,
            this.vpnStatusLocator,
            (text) => text.length > 0,
            WAIT_EXTRA_LONG_MS,
        );
        const status = (await this.page.locator(this.vpnStatusLocator).locator('visible=true').textContent())?.trim() ?? '';

        if (!isVpnTestPageStatus(status)) {
            throw new Error(`The test page shows the VPN status "${status}", expected "${VpnTestPageStatus.Running}" or "${VpnTestPageStatus.NotRunning}"`);
        }

        return status;
    }

    /**
     * Get the VPN location the page shows.
     *
     * @returns Location string (e.g. "Location: Moldova").
     */
    public async getVpnLocation(): Promise<string> {
        // The page fills the VPN fields later than the ad blocker status that goto() waits for
        await waitForElementText(
            this.page,
            this.vpnLocationLocator,
            (text) => text.length > 0,
            WAIT_EXTRA_LONG_MS,
        );
        const location = (await this.page.locator(this.vpnLocationLocator).textContent())?.trim() ?? '';

        if (!location) {
            throw new Error('The test page shows no VPN location');
        }

        return location;
    }

    /**
     * Get the DNS status the page shows.
     *
     * The page renders two DNS status elements (running and "Not running") and
     * shows only one, so the visible one is awaited before reading it.
     *
     * @returns DNS status text (e.g. "Public server: running" or "Not running").
     *
     * @throws Error when the visible element stays empty, so an unfinished check
     * does not pass a comparison.
     */
    public async getDnsStatus(): Promise<string> {
        const visibleStatus = this.page.locator(this.dnsStatusLocator).locator('visible=true');
        await visibleStatus.waitFor({ state: 'visible', timeout: WAIT_EXTRA_LONG_MS });
        const status = (await visibleStatus.textContent())?.trim() ?? '';

        if (!status) {
            throw new Error('The test page shows no DNS status');
        }

        return status;
    }

    /**
     * Get the DNS configuration the page shows.
     *
     * @returns DNS configuration text (e.g. "You are using the Non-filtering
     * AdGuard DNS configuration").
     */
    public async getDnsConfiguration(): Promise<string> {
        // Wait until the page fills in the DNS configuration before reading it.
        await waitForElementText(
            this.page,
            this.dnsConfigLocator,
            (text) => text.length > 0,
            WAIT_EXTRA_LONG_MS,
        );
        const config = await this.page.locator(this.dnsConfigLocator).textContent();

        return config?.trim() || '';
    }

    /**
     * Check if VPN is running.
     *
     * @returns True if VPN status is "Running".
     */
    public async isVpnRunning(): Promise<boolean> {
        const status = await this.getVpnStatus();

        return status === VpnTestPageStatus.Running;
    }

    /**
     * Get IP address from VPN section.
     *
     * @returns IP address string (e.g., "IP: 103.113.71.42").
     *
     * @throws Error when the page does not show an IP address, so an empty page
     * fails the test instead of passing a comparison.
     */
    public async getIpAddress(): Promise<string> {
        // Wait for IP element to be visible before reading
        try {
            await this.page.locator(this.vpnIpLocator).waitFor({ state: 'visible', timeout: WAIT_IP_VISIBLE_MS });
        } catch (error) {
            await captureScreenshot(this.page, 'AdguardTestPage_getIpAddress', 'timeout');
            throw error;
        }
        const ip = await this.page.locator(this.vpnIpLocator).textContent();
        const value = ip?.trim() || '';

        if (!value) {
            throw new Error('The test page does not show the IP address');
        }

        return value;
    }

    /**
     * Close the page.
     */
    public async close(): Promise<void> {
        await this.page.close();
    }
}
