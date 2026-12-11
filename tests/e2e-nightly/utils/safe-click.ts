import { type Locator } from 'playwright';

import { isFirefoxTarget } from '../targets';

import { WAIT_EXTRA_LONG_MS } from './time-utils';

/**
 * Options of a click performed by the helpers of this module.
 */
type ClickOptions = { timeout?: number; force?: boolean };

/**
 * Click a locator, falling back to a native DOM click when Playwright's
 * click() cannot complete.
 *
 * On Firefox, Playwright's synthetic click action sometimes never resolves for
 * certain elements (listbox options, menu items, contenteditable editors,
 * anchors that open a new page, checkbox inputs without a label wrapper): the
 * events are received but the action promise stays pending until the action
 * timeout (10s by default here). A native `el.click()` dispatches the same
 * click synchronously and the page's handlers (including React onChange) still
 * run, so it is an equivalent interaction that does not hang.
 *
 * On Chromium the normal click always succeeds, so the fallback is never used.
 *
 * @param locator Locator to click
 * @param options click options (timeout, force)
 */
export async function clickWithFallback(
    locator: Locator,
    options: ClickOptions = {},
): Promise<void> {
    try {
        await locator.click({ timeout: options.timeout ?? WAIT_EXTRA_LONG_MS, force: options.force });
    } catch (error) {
        // Only fall back for timeout-type failures. If the element is genuinely
        // missing or not actionable, re-throw the original error.
        const isTimeout = error instanceof Error
            && (error.message.includes('Timeout') || error.message.includes('timed out'));
        if (!isTimeout) {
            throw error;
        }
        try {
            await locator.evaluate((el: HTMLElement) => el.click());
        } catch {
            throw error;
        }
    }
}

/**
 * Clicks a locator with the interaction that works on the selected target.
 *
 * Firefox uses {@link clickWithFallback}, Chromium clicks the locator directly.
 *
 * @param locator Locator to click
 * @param options click options (timeout, force)
 */
export async function clickForTarget(
    locator: Locator,
    options?: ClickOptions,
): Promise<void> {
    if (isFirefoxTarget()) {
        await clickWithFallback(locator, options);

        return;
    }

    await locator.click(options);
}
