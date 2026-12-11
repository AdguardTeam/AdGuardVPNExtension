import { type Locator, type Page } from 'playwright';

import { logger } from '../utils/logger';
import { clickForTarget } from '../utils/safe-click';
import {
    sleep,
    WAIT_EXTRA_LONG_MS,
    WAIT_KEYBOARD_MS,
    WAIT_LONG_MS,
    WAIT_MEDIUM_MS,
    WAIT_SHORT_MS,
    WAIT_STANDARD_MS,
} from '../utils/time-utils';

/**
 * Clipping metrics of the longest location title in the locations list.
 */
export interface LocationTitleClipping {
    /**
     * Text of the longest location title.
     */
    text: string;

    /**
     * True when the title overflows its container and is cut with an ellipsis.
     */
    clipped: boolean;

    /**
     * Computed text-overflow value of the title.
     */
    textOverflow: string;

    /**
     * Computed white-space value of the title.
     */
    whiteSpace: string;

    /**
     * Computed overflow value of the title.
     */
    overflow: string;
}

/**
 * Page Object for VPN Locations Screen.
 */
export class VpnLocationsPage {
    public readonly page: Page;

    private readonly extensionId: string;

    public readonly locationItemLocator = '.endpoint';

    public readonly locationResultsLocator = '.endpoints__list .endpoint';

    public readonly savedLocationModifierLocator = '.endpoint--saved';

    public readonly saveButtonLocator = '.endpoint__save-btn';

    public readonly tabButtonLocator = '.endpoints__tab-btn';

    public readonly notificationLocator = '.endpoints__notification';

    public readonly notificationTitleLocator = '.endpoints__notification-title';

    public readonly notificationUndoLocator = '.endpoints__notification-undo';

    public readonly locationSearchInputLocator = '.endpoints-search__input';

    public readonly locationSearchClearLocator = '.endpoints-search__clear';

    public readonly locationNotFoundLocator = '.endpoints__not-found';

    // The refresh button is icon-only: it has no accessible name and no title,
    // so it can only be located by its CSS class. The refresh is in progress
    // while the button carries the active modifier.
    public readonly refreshButtonLocator = '.endpoints__reload-btn';

    public readonly refreshButtonActiveLocator = '.endpoints__reload-btn--active';

    public readonly pingLocator = '.endpoints__list .endpoint .ping';

    public readonly pingDotsLoaderLocator = '.ping-dots-loader';

    public readonly pingDotsLocator = '.ping-dots-loader__dot';

    // The "Good for streaming services" label is a div without a role nested in
    // the row button, so it can only be located by its CSS class.
    public readonly streamingIndicatorLocator = '.endpoint__streaming-indicator';

    // The modal is rendered by ReactModal into a portal on document.body, outside
    // the popup root, and the root gets aria-hidden while the modal is open, so
    // role queries cannot be used here and CSS locators are required.
    public readonly streamingModalLocator = '.streaming-modal';

    public readonly streamingModalTitleLocator = '.streaming-modal__title';

    public readonly streamingModalPlatformLocator = '.streaming-modal__platform-item';

    public readonly streamingModalCloseLocator = '.streaming-modal__close';

    public readonly streamingModalGotItLocator = '.streaming-modal__footer button';

    public readonly streamingModalOverlayLocator = '.streaming-modal__overlay';

    constructor(page: Page, extensionId: string) {
        this.page = page;
        this.extensionId = extensionId;
    }

    /**
     * Find a visible location item by city name.
     *
     * @param cityName City name.
     *
     * @returns Locator for the found item.
     */
    private async findLocationItem(cityName: string): Promise<Locator> {
        // The locations list is loaded from the server, so it can be empty
        // right after opening. Wait for at least one row to appear first.
        await this.page
            .locator(this.locationItemLocator)
            .first()
            .waitFor({ state: 'visible', timeout: WAIT_EXTRA_LONG_MS })
            .catch(() => logger.info('Locations list is still empty after wait'));
        let allItems = this.page.locator(this.locationItemLocator).filter({ hasText: cityName });
        let count = await allItems.count();
        if (count === 0) {
            // The list is long and only renders the visible rows, so a location
            // far from the start (e.g. Turkey) is not in the DOM. Use the search
            // box to filter the list to the requested location.
            logger.info(`Location "${cityName}" not found directly, searching`);
            const search = this.page.locator('.endpoints-search__input');
            await search
                .waitFor({ state: 'visible', timeout: WAIT_EXTRA_LONG_MS })
                .catch(() => logger.info('Locations search input not visible'));
            await search.fill(cityName);
            await sleep(WAIT_SHORT_MS);
            allItems = this.page.locator(this.locationItemLocator).filter({ hasText: cityName });
            count = await allItems.count();
            logger.info(`Found ${count} items with text "${cityName}" after search`);
        } else {
            logger.info(`Found ${count} items with text "${cityName}"`);
        }

        if (count === 0) {
            throw new Error(`Location "${cityName}" not found in the list`);
        }

        if (count > 1) {
            for (let i = 0; i < count; i += 1) {
                const item = allItems.nth(i);
                // eslint-disable-next-line no-await-in-loop
                if (await item.isVisible()) {
                    logger.info(`Selected item ${i} as the target`);

                    return item;
                }
            }
            throw new Error(`Location "${cityName}" found ${count} times but none are visible`);
        }

        logger.info('Only one item found, using it');

        return allItems.first();
    }

    /**
     * Select a location from the list to connect to it.
     *
     * @param cityName City name.
     */
    public async selectLocation(cityName: string): Promise<void> {
        const locationItem = await this.findLocationItem(cityName);
        await locationItem.click();
        await sleep(WAIT_SHORT_MS);
        logger.info(`Selected location: ${cityName}`);
    }

    /**
     * Click save icon for location.
     *
     * @param cityName City name.
     */
    public async clickSaveIconForLocation(cityName: string): Promise<void> {
        const locationItem = await this.findLocationItem(cityName);

        logger.info(`Hovering over ${cityName}`);
        await locationItem.hover();
        await sleep(WAIT_SHORT_MS);

        const saveButton = locationItem.locator(this.saveButtonLocator);
        logger.info(`Save button visible: ${await saveButton.isVisible()}`);
        await saveButton.click();
        await sleep(WAIT_SHORT_MS);
        logger.info(`Clicked save icon for ${cityName}`);
    }

    /**
     * Check if location is saved.
     *
     * @param cityName City name.
     *
     * @returns True if location is saved.
     */
    public async isLocationSaved(cityName: string): Promise<boolean> {
        // Several rows can match the city name (e.g. the list also contains a
        // virtual location with the same city), and isVisible() only inspects the
        // first match, which can be the hidden one, so count the visible rows.
        const savedLocation = this.page.locator(`${this.savedLocationModifierLocator}:visible`)
            .filter({ hasText: cityName });

        return (await savedLocation.count()) > 0;
    }

    /**
     * Check if location is visible.
     *
     * @param cityName City name.
     *
     * @returns True if location is visible.
     */
    public async isLocationVisible(cityName: string): Promise<boolean> {
        // Same as isLocationSaved: match only the visible rows, not just the
        // first one, and wait for the list to render before checking.
        const location = this.page.locator(`${this.locationItemLocator}:visible`)
            .filter({ hasText: cityName });
        try {
            await location.first().waitFor({ state: 'visible', timeout: WAIT_STANDARD_MS });

            return true;
        } catch {
            return false;
        }
    }

    /**
     * Switch to Saved locations tab.
     */
    public async switchToSavedLocationsTab(): Promise<void> {
        await this.page.locator(this.tabButtonLocator)
            .filter({ hasText: 'Saved' })
            .click();
        await sleep(WAIT_MEDIUM_MS);
        logger.step('Switched to Saved tab');
    }

    /**
     * Get notification text.
     *
     * @returns Notification text or null if not visible.
     */
    public async getNotificationText(): Promise<string | null> {
        try {
            logger.info(`Looking for notification with selector: ${this.notificationTitleLocator}`);
            const notification = this.page.locator(this.notificationTitleLocator);
            const isVisible = await notification.isVisible({ timeout: WAIT_LONG_MS });
            logger.info(`Notification visible: ${isVisible}`);
            if (isVisible) {
                const text = await notification.textContent();
                logger.info(`Notification text: ${text}`);

                return text;
            }
        } catch (error) {
            logger.error(`Error getting notification text: ${error}`);

            return null;
        }
        logger.info('Notification not visible, returning null');

        return null;
    }

    /**
     * Click Undo button on notification.
     */
    public async clickUndoOnNotification(): Promise<void> {
        await this.page.locator(this.notificationUndoLocator)
            .click({ timeout: WAIT_LONG_MS });
        await sleep(WAIT_SHORT_MS);
        logger.info('Clicked Undo on notification');
    }

    /**
     * Close notification using X button.
     */
    public async closeNotification(): Promise<void> {
        await this.page.locator(this.notificationLocator)
            .getByRole('button')
            .filter({ has: this.page.locator('svg') })
            .click();
        await sleep(WAIT_SHORT_MS);
        logger.info('Closed notification');
    }

    /**
     * Check if notification is visible.
     *
     * @returns True if notification is visible.
     */
    public async isNotificationVisible(): Promise<boolean> {
        return this.page.locator(this.notificationLocator)
            .isVisible({ timeout: WAIT_LONG_MS })
            .catch(() => false);
    }

    /**
     * Fill the location search input to filter the locations list.
     *
     * @param text Search text to enter (e.g. 'Germany' or 'US').
     */
    public async fillLocationSearch(text: string): Promise<void> {
        logger.step(`Filling location search with: ${text}`);
        await this.page.locator(this.locationSearchInputLocator).fill(text);
        await sleep(WAIT_MEDIUM_MS);
        logger.info(`Location search filled with: ${text}`);
    }

    /**
     * Clear the location search input by clicking the X button.
     * The X button is hidden while the search field is empty, so an empty field is
     * already the desired state and nothing is clicked in that case.
     */
    public async clearLocationSearch(): Promise<void> {
        logger.step('Clearing location search field');
        const clearButton = this.page.locator(this.locationSearchClearLocator);
        if (await clearButton.isVisible()) {
            await clearButton.click();
            await sleep(WAIT_MEDIUM_MS);
        }
        logger.info('Location search field cleared');
    }

    /**
     * Check if the "Location not found" message is visible in the search results.
     *
     * @returns True if the not-found message is shown.
     */
    public async isLocationNotFoundVisible(): Promise<boolean> {
        const visible = await this.page
            .locator(this.locationNotFoundLocator)
            .isVisible()
            .catch(() => false);
        logger.info(`Location not found visible: ${visible}`);

        return visible;
    }

    /**
     * Get the titles (Country - City) of all currently visible location items in
     * the search results list.
     *
     * @returns Array of location titles from the title attribute of each endpoint.
     */
    public async getVisibleLocationTitles(): Promise<string[]> {
        const items = this.page.locator(this.locationResultsLocator);
        const count = await items.count();
        const titles: string[] = [];
        for (let i = 0; i < count; i += 1) {
            const item = items.nth(i);
            // eslint-disable-next-line no-await-in-loop
            if (await item.isVisible()) {
                // eslint-disable-next-line no-await-in-loop
                const title = await item.getAttribute('title');
                if (title) {
                    titles.push(title);
                }
            }
        }
        logger.info(`Visible location titles (${titles.length}): ${titles.join('; ')}`);

        return titles;
    }

    /**
     * Get the clipping metrics of the longest location title in the locations
     * list. Used to verify that long country names are trimmed with an ellipsis.
     *
     * @returns Text and clipping styles of the longest title, empty values when the
     * list is empty.
     */
    public async getLongestLocationTitleClipping(): Promise<LocationTitleClipping> {
        const clipping = await this.page.evaluate(() => {
            const titles = Array.from(
                document.querySelectorAll('.endpoints__list .endpoint .endpoint__title'),
            );
            const longest = titles.reduce<Element | null>((current, title) => {
                const text = (title.textContent ?? '').trim();
                const currentText = (current?.textContent ?? '').trim();

                return text.length > currentText.length ? title : current;
            }, null);
            if (!longest) {
                return {
                    text: '',
                    clipped: false,
                    textOverflow: '',
                    whiteSpace: '',
                    overflow: '',
                };
            }
            const style = window.getComputedStyle(longest);

            return {
                text: (longest.textContent ?? '').trim(),
                clipped: longest.scrollWidth > longest.clientWidth,
                textOverflow: style.textOverflow,
                whiteSpace: style.whiteSpace,
                overflow: style.overflow,
            };
        });
        logger.info(`Longest location title "${clipping.text}" clipped: ${clipping.clipped}, `
            + `text-overflow: ${clipping.textOverflow}, white-space: ${clipping.whiteSpace}`);

        return clipping;
    }

    /**
     * Count the visible location rows of the list.
     *
     * @returns Number of visible location rows.
     */
    public async getVisibleRowCount(): Promise<number> {
        const count = await this.page.locator(`${this.locationResultsLocator}:visible`).count();
        logger.info(`Visible location rows: ${count}`);

        return count;
    }

    /**
     * Get the ping texts of the visible location rows in the list order.
     *
     * @returns Trimmed ping texts: 'NN ms' for available locations and 'Offline'
     * for unavailable ones.
     */
    public async getPingTexts(): Promise<string[]> {
        const texts = await this.page.locator(`${this.pingLocator}:visible`).allTextContents();

        return texts.map((text) => text.trim());
    }

    /**
     * Count the refresh loaders rendered in place of the location pings.
     *
     * @returns Number of loader containers, one per refreshing location.
     */
    public async getPingLoaderCount(): Promise<number> {
        const count = await this.page.locator(this.pingDotsLoaderLocator).count();
        logger.info(`Refresh loaders count: ${count}`);

        return count;
    }

    /**
     * Count the refresh dots rendered inside the location ping loaders.
     *
     * @returns Number of dot elements, three per refreshing location.
     */
    public async getPingDotsCount(): Promise<number> {
        const count = await this.page.locator(this.pingDotsLocator).count();
        logger.info(`Refresh dots count: ${count}`);

        return count;
    }

    /**
     * Click the refresh button of the locations list.
     */
    public async clickRefresh(): Promise<void> {
        logger.step('Clicking the locations refresh button');
        await clickForTarget(this.page.locator(this.refreshButtonLocator));
        logger.info('Clicked the locations refresh button');
    }

    /**
     * Check whether the locations refresh is in progress.
     *
     * @returns True while the refresh button carries the active modifier.
     */
    public async isRefreshInProgress(): Promise<boolean> {
        return (await this.page.locator(this.refreshButtonActiveLocator).count()) > 0;
    }

    /**
     * Wait until the locations refresh is finished.
     *
     * @param timeoutMs Maximum time to wait in milliseconds.
     *
     * @throws Error when the refresh is still in progress after the timeout.
     */
    public async waitForRefreshFinished(timeoutMs: number = WAIT_EXTRA_LONG_MS): Promise<void> {
        const deadline = Date.now() + timeoutMs;
        while (Date.now() < deadline) {
            // eslint-disable-next-line no-await-in-loop
            if (!(await this.isRefreshInProgress())) {
                logger.info('Locations refresh finished');

                return;
            }
            // eslint-disable-next-line no-await-in-loop
            await sleep(WAIT_KEYBOARD_MS);
        }
        throw new Error(`Locations refresh did not finish within ${timeoutMs} ms`);
    }

    /**
     * Check whether the locations list is open in the popup.
     *
     * @returns True once the location search field of the list is visible.
     */
    public async isLocationsListOpen(): Promise<boolean> {
        await this.page.locator(this.locationSearchInputLocator)
            .waitFor({ state: 'visible', timeout: WAIT_LONG_MS });

        return true;
    }

    /**
     * Get the locations list row of a country and city.
     *
     * @param country Country name of the row title.
     * @param city City name of the row title.
     *
     * @returns Locator of the row whose title starts with "Country - City".
     */
    private getLocationRowLocator(country: string, city: string): Locator {
        // The title also carries the live ping ("Country - City: NN ms"), so only
        // the location part is matched by prefix.
        return this.page.locator(`${this.locationResultsLocator}[title^="${country} - ${city}"]`);
    }

    /**
     * Open the "Available streamings at this location" modal of a location.
     *
     * @param country Country name of the location.
     * @param city City name of the location.
     */
    public async openStreamingModalForLocation(country: string, city: string): Promise<void> {
        logger.step(`Opening the streaming modal for ${country} - ${city}`);
        await this.fillLocationSearch(city);
        const row = this.getLocationRowLocator(country, city);
        // The label is looked up across all rows with the "Country - City" title, so
        // a virtual duplicate of the location cannot hide the indicator.
        const indicator = row.locator(this.streamingIndicatorLocator).first();

        await indicator.waitFor({ state: 'visible', timeout: WAIT_EXTRA_LONG_MS });

        // The indicator stops the propagation, so the click opens the modal
        // without selecting the location.
        await clickForTarget(indicator, { timeout: WAIT_EXTRA_LONG_MS });
        await sleep(WAIT_SHORT_MS);
        await this.page.locator(this.streamingModalTitleLocator)
            .waitFor({ state: 'visible', timeout: WAIT_EXTRA_LONG_MS });
        logger.info(`Streaming modal for ${country} - ${city} is opened`);
    }

    /**
     * Get the title of the opened streaming modal.
     *
     * @returns Trimmed modal title.
     */
    public async getStreamingModalTitle(): Promise<string> {
        const title = await this.page.locator(this.streamingModalTitleLocator).textContent();

        return (title ?? '').trim();
    }

    /**
     * Get the platforms listed in the opened streaming modal.
     *
     * @returns Platform names in display order, without the leading bullet.
     */
    public async getStreamingModalPlatforms(): Promise<string[]> {
        const texts = await this.page.locator(this.streamingModalPlatformLocator).allTextContents();
        const platforms = texts.map((text) => text.trim().replace(/^•\s*/, ''));
        logger.info(`Streaming platforms: ${platforms.join(', ')}`);

        return platforms;
    }

    /**
     * Check whether the streaming modal is open.
     *
     * @returns True when the modal is visible.
     */
    public async isStreamingModalVisible(): Promise<boolean> {
        return this.page.locator(this.streamingModalLocator)
            .isVisible({ timeout: WAIT_LONG_MS })
            .catch(() => false);
    }

    /**
     * Wait until the streaming modal is removed from the DOM.
     *
     * @param timeoutMs Maximum time to wait in milliseconds.
     *
     * @returns True when the modal is closed.
     */
    public async waitForStreamingModalClosed(timeoutMs: number = WAIT_STANDARD_MS): Promise<boolean> {
        // The modal is unmounted on close, so the closed state is the absence of
        // the element rather than a hidden one.
        const modal = this.page.locator(this.streamingModalLocator);
        const deadline = Date.now() + timeoutMs;
        while (Date.now() < deadline) {
            // eslint-disable-next-line no-await-in-loop
            if ((await modal.count()) === 0) {
                logger.info('Streaming modal is closed');

                return true;
            }
            // eslint-disable-next-line no-await-in-loop
            await sleep(WAIT_KEYBOARD_MS);
        }

        return (await modal.count()) === 0;
    }

    /**
     * Close the streaming modal with its X button.
     */
    public async closeStreamingModalByX(): Promise<void> {
        logger.step('Closing the streaming modal by the X button');
        await clickForTarget(this.page.locator(this.streamingModalCloseLocator), { timeout: WAIT_LONG_MS });
        await sleep(WAIT_SHORT_MS);
        logger.info('Clicked the X button of the streaming modal');
    }

    /**
     * Close the streaming modal with its "Got it" button.
     */
    public async closeStreamingModalByGotIt(): Promise<void> {
        logger.step('Closing the streaming modal by the "Got it" button');
        await clickForTarget(this.page.locator(this.streamingModalGotItLocator), { timeout: WAIT_LONG_MS });
        await sleep(WAIT_SHORT_MS);
        logger.info('Clicked the "Got it" button of the streaming modal');
    }

    /**
     * Close the streaming modal by clicking the overlay outside its panel.
     */
    public async closeStreamingModalByOverlayClick(): Promise<void> {
        logger.step('Closing the streaming modal by the overlay click');
        await this.page.locator(this.streamingModalOverlayLocator).click({
            position: { x: 5, y: 5 },
            timeout: WAIT_LONG_MS,
        });
        await sleep(WAIT_SHORT_MS);
        logger.info('Clicked the streaming modal overlay outside the panel');
    }
}
