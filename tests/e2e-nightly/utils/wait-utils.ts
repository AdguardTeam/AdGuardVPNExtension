import { type Page } from 'playwright';

import { logger } from './logger';
import { sleep, WAIT_LONG_MS } from './time-utils';

const POLL_INTERVAL_MS = 100;

/**
 * Wait until the text content of an element matching the selector satisfies the predicate.
 *
 * @param page Playwright page
 * @param selector CSS selector of the element
 * @param predicate Function receiving the trimmed text content and returning true when satisfied
 * @param timeoutMs Maximum time to wait in milliseconds
 */
export async function waitForElementText(
    page: Page,
    selector: string,
    predicate: (text: string) => boolean,
    timeoutMs: number = WAIT_LONG_MS,
): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        const element = page.locator(selector).first();
        // eslint-disable-next-line no-await-in-loop
        if (await element.count() > 0) {
            // eslint-disable-next-line no-await-in-loop
            const text = ((await element.textContent()) ?? '').trim();
            if (predicate(text)) {
                return;
            }
        }
        // eslint-disable-next-line no-await-in-loop
        await sleep(POLL_INTERVAL_MS);
    }
    logger.warn(`[vpn.wait-utils]: Element ${selector} text did not satisfy predicate after ${timeoutMs}ms`);
}
