import { type Page } from 'playwright';

import { captureScreenshot } from '../utils/test-utils';

/**
 * Page Object for https://blockads.fivefilters.org.
 * The page is used to verify that AdGuard DNS blocks ads.
 */
export class TestBlockAdsPage {
    private page: Page;

    private readonly url = 'https://blockads.fivefilters.org';

    private hasVisited = false;

    public readonly noAdblockDetected = '#no-blocking';

    public readonly adBlockingDetected = '#all-good';

    constructor(page: Page) {
        this.page = page;
    }

    /**
     * Navigate to the test page and wait for content to load.
     */
    public async goto(): Promise<void> {
        if (this.hasVisited && this.page.url().startsWith(this.url)) {
            await this.page.reload({ waitUntil: 'domcontentloaded' });
        } else {
            await this.page.goto(this.url, { waitUntil: 'domcontentloaded' });
            this.hasVisited = true;
        }
    }

    /**
     * Get the ad blocking status text.
     *
     * @returns Status text from the page.
     */
    public async getAdBlockStatus(): Promise<string> {
        try {
            await this.goto();
            const status = this.page.locator(this.noAdblockDetected);
            await status.waitFor({ state: 'attached' });
            await this.page.waitForFunction(
                (element) => element?.textContent?.includes('No ad blocking detected') ?? false,
                await status.elementHandle(),
            );

            return (await status.textContent()) ?? '';
        } catch (error) {
            await captureScreenshot(this.page, 'blockads.fivefilters changed ads locator');
            throw error;
        }
    }

    /**
     * Get the ad blocking enabled status text.
     *
     * @returns Status text from the #all-good element.
     */
    public async getAdBlockingEnabledStatus(): Promise<string> {
        try {
            await this.goto();
            const status = this.page.locator(this.adBlockingDetected);
            await status.waitFor({ state: 'attached' });
            await this.page.waitForFunction(
                (element) => element?.textContent?.includes('Ad blocking enabled!') ?? false,
                await status.elementHandle(),
            );

            return (await status.textContent()) ?? '';
        } catch (error) {
            await captureScreenshot(this.page, 'blockads.fivefilters_adblock_enabled_locator');
            throw error;
        }
    }

    /**
     * Close the page.
     */
    public async close(): Promise<void> {
        await this.page.close();
    }
}
