import { type BrowserContext, type Page } from 'playwright';

import { type ZendeskCredentials } from '../env';
import {
    fetchTicketWithComments,
    findTicketIds,
    type ZendeskTicketWithComments,
    ZENDESK_POLL_MAX_ATTEMPTS,
} from '../helpers/zendesk-api';
import { logger } from '../utils/logger';
import {
    sleep,
    WAIT_EXTENSION_LOAD_MS,
    WAIT_MEDIUM_MS,
    WAIT_STANDARD_MS,
} from '../utils/time-utils';

import { VpnPopupPage } from './vpn-popup-page';

/**
 * Available settings tabs.
 */
enum SettingsTab {
    // In 2.12 the sidebar tab for the general settings screen is labeled "Settings"
    // (settings_title); "General settings" is only the content heading.
    General = 'Settings',
    Support = 'Support',
}

/**
 * Timeout for the settings page to open as a new tab.
 */
const SETTINGS_PAGE_OPEN_TIMEOUT_MS = 5000;

/**
 * Delay between Zendesk ticket polling attempts.
 */
const ZENDESK_POLL_DELAY_MS = 20_000;

/**
 * Page Object for the VPN extension settings page.
 */
export class VpnSettingsPage {
    /**
     * Get the underlying Playwright Page object.
     */
    public readonly page: Page;

    public readonly generalTabLocator = { role: 'link' as const, name: SettingsTab.General, exact: true };

    public readonly supportTabLocator = { role: 'link' as const, name: SettingsTab.Support, exact: true };

    public readonly reportBugButtonLocator = '.support-items .controls:nth-child(2)';

    public readonly reportBugBackButtonLocator = '.title--hoverable';

    public readonly reportBugEmailFieldLocator = '#email';

    public readonly reportBugMessageTextareaLocator = '#message';

    public readonly reportBugDiagnosticReportCheckBox = 'label[for="includeLog"]';

    public readonly reportBugSubmitButtonLocator = '.bug-report__form button[type="submit"]';

    public readonly reportBugEmailErrorLocator = '.input__error';

    public readonly reportBugSuccessMessageLocator = '.bug-report__success';

    public readonly reportBugNewReportButtonLocator = '.bug-report__success-btn';

    constructor(page: Page) {
        this.page = page;
    }

    /**
     * Navigate to settings from the popup menu.
     *
     * @param context Playwright browser context.
     * @param extensionId Extension ID.
     *
     * @returns New instance of VpnSettingsPage.
     */
    public static async navigateFromPopup(
        context: BrowserContext,
        extensionId: string,
    ): Promise<VpnSettingsPage> {
        const popupPage = await VpnPopupPage.create(context, extensionId);

        try {
            await popupPage.bringToFront();
            await popupPage.dismissRateModalIfVisible();

            // Wait for a new page or an existing settings page to be activated.
            const pagePromise = context
                .waitForEvent('page', { timeout: SETTINGS_PAGE_OPEN_TIMEOUT_MS })
                .catch(() => null);
            await popupPage.clickPopupBurgerButton();
            await popupPage.clickSettingsInPopupMenu();

            const newPage = await pagePromise;
            let settingsPage: Page;

            if (newPage) {
                settingsPage = newPage;
                await settingsPage.waitForLoadState('domcontentloaded');
            } else {
                const pages = context.pages();
                const foundPage = pages.find((p) => p.url().includes('options.html'));

                if (!foundPage) {
                    throw new Error('Failed to find settings page after navigation');
                }

                settingsPage = foundPage;
                await settingsPage.bringToFront();
            }

            await settingsPage.waitForTimeout(WAIT_STANDARD_MS);

            return new VpnSettingsPage(settingsPage);
        } finally {
            if (!popupPage.page.isClosed()) {
                await popupPage.close();
            }
        }
    }

    /**
     * Navigate to a specific tab in the settings.
     *
     * @param tabLocator The locator for the tab to navigate to.
     * @param tabLocator.role The role of the element (must be 'link').
     * @param tabLocator.name The name/label of the tab.
     * @param tabLocator.exact Whether to match the name exactly.
     */
    public async navigateToTab(tabLocator: { role: 'link'; name: string; exact: boolean }): Promise<void> {
        const tabName = tabLocator.name;
        logger.step(`Navigating to '${tabName}' tab`);

        try {
            const tab = this.page.getByRole(tabLocator.role, {
                name: tabLocator.name,
                exact: tabLocator.exact,
            });

            await tab.waitFor({ state: 'visible', timeout: WAIT_MEDIUM_MS });
            await tab.click();

            // Wait for the page to stabilize after navigation.
            await this.page.waitForLoadState('networkidle');

            logger.step(`Successfully navigated to '${tabName}' tab`);
        } catch (error) {
            logger.error(`Failed to navigate to '${tabName}' tab: ${error}`);
            throw new Error(`Failed to navigate to '${tabName}' tab: ${error}`);
        }
    }

    /**
     * Check if a specific tab is currently active.
     *
     * @param tabLocator The locator for the tab to check.
     * @param tabLocator.role The role of the element (must be 'link').
     * @param tabLocator.name The name/label of the tab.
     * @param tabLocator.exact Whether to match the name exactly.
     *
     * @returns True if the tab is active.
     */
    public async isTabActive(tabLocator: { role: 'link'; name: string; exact: boolean }): Promise<boolean> {
        try {
            const tab = this.page.getByRole(tabLocator.role, {
                name: tabLocator.name,
                exact: tabLocator.exact,
            });

            const isActive = await tab.evaluate((element) => element.getAttribute('aria-current') === 'page'
                || element.classList.contains('active'));

            logger.debug(`Tab '${tabLocator.name}' is ${isActive ? 'active' : 'not active'}`);

            return isActive;
        } catch (error) {
            logger.error(`Failed to check tab status for '${tabLocator.name}': ${error}`);

            return false;
        }
    }

    /**
     * Open the DNS server settings page by clicking the DNS server card on the
     * General settings page.
     */
    public async openDnsServerMenu(): Promise<void> {
        logger.step('Opening DNS server settings page');

        try {
            await this.page.locator('.dns-settings__btn').click();
            await this.page.waitForURL(/#profiles\/.+\/dns/, { timeout: WAIT_STANDARD_MS });
            await this.page.waitForTimeout(WAIT_STANDARD_MS);
            logger.step('DNS server settings page opened');
        } catch (error) {
            logger.error(`Failed to open DNS server settings page: ${error}`);
            throw new Error(`Failed to open DNS server settings page: ${error}`);
        }
    }

    /**
     * Select a DNS server by clicking the radio button with the given title.
     *
     * @param dnsTitle Title of the DNS option (e.g. 'AdGuard DNS', 'Default').
     */
    public async selectDnsServer(dnsTitle: string): Promise<void> {
        logger.step(`Selecting DNS server: ${dnsTitle}`);

        try {
            await this.openDnsServerMenu();
            // Click the radio label whose title attribute matches the DNS server
            // name: the title avoids matching sidebar links with the same text.
            await this.page.locator(`label.radio[title="${dnsTitle}"]`).click();
            await this.page.waitForTimeout(WAIT_STANDARD_MS);
            logger.step(`DNS server selected: ${dnsTitle}`);
        } catch (error) {
            logger.error(`Failed to select DNS server '${dnsTitle}': ${error}`);
            throw new Error(`Failed to select DNS server '${dnsTitle}': ${error}`);
        }
    }

    /**
     * Enable AdGuard DNS (removes ads and trackers).
     */
    public async enableAdGuardDns(): Promise<void> {
        logger.step('Enabling AdGuard DNS');
        await this.selectDnsServer('AdGuard DNS');
    }

    /**
     * Enable AdGuard DNS Family Protection.
     */
    public async enableAdGuardFamilyProtectionDns(): Promise<void> {
        logger.step('Enabling AdGuard DNS Family Protection');
        await this.selectDnsServer('AdGuard DNS Family Protection');
    }

    /**
     * Enable Default DNS.
     */
    public async enableDefaultDns(): Promise<void> {
        logger.step('Enabling Default DNS');
        await this.selectDnsServer('Default');
    }

    /**
     * Open the Report Bug modal.
     */
    public async openReportBugModal(): Promise<void> {
        logger.step('Opening Report Bug modal');
        await this.page.locator(this.reportBugButtonLocator).click();
    }

    /**
     * Click the back button on the Report Bug page.
     */
    public async clickReportBugBackButton(): Promise<void> {
        logger.step('Clicking back button on Report Bug page');
        await this.page.locator(this.reportBugBackButtonLocator).click();
    }

    /**
     * Fill the email field of the bug report form.
     *
     * @param email Email address.
     */
    public async fillReportBugEmail(email: string): Promise<void> {
        logger.step('Filling bug report email');
        await this.page.locator(this.reportBugEmailFieldLocator).fill(email);
    }

    /**
     * Fill the message field of the bug report form.
     *
     * @param message Bug report message.
     */
    public async fillReportBugMessage(message: string): Promise<void> {
        logger.step('Filling bug report message');
        await this.page.locator(this.reportBugMessageTextareaLocator).fill(message);
    }

    /**
     * Check the diagnostic report checkbox.
     */
    public async checkDiagnosticReportCheckbox(): Promise<void> {
        logger.step('Checking diagnostic report checkbox');
        await this.page.locator(this.reportBugDiagnosticReportCheckBox).click();
    }

    /**
     * Submit the bug report form.
     */
    public async submitBugReport(): Promise<void> {
        logger.step('Submitting bug report');
        await this.page.locator(this.reportBugSubmitButtonLocator).click();
    }

    /**
     * Get the email field value of the bug report form.
     *
     * @returns Email field value.
     */
    public async getReportBugEmailValue(): Promise<string> {
        return this.page.locator(this.reportBugEmailFieldLocator).inputValue();
    }

    /**
     * Check if the email error is visible.
     *
     * @returns True if the error is visible.
     */
    public async isEmailErrorVisible(): Promise<boolean> {
        return this.page.locator(this.reportBugEmailErrorLocator).isVisible();
    }

    /**
     * Waits for the success message, which shows up after the extension has
     * uploaded the report.
     *
     * @returns True if the success message appears within WAIT_EXTENSION_LOAD_MS.
     */
    public async isSuccessMessageVisible(): Promise<boolean> {
        try {
            await this.page.locator(this.reportBugSuccessMessageLocator)
                .waitFor({ state: 'visible', timeout: WAIT_EXTENSION_LOAD_MS });

            return true;
        } catch {
            return false;
        }
    }

    /**
     * Click the New Report button.
     */
    public async clickNewReportButton(): Promise<void> {
        logger.step('Clicking New Report button');
        await this.page.locator(this.reportBugNewReportButtonLocator).click();
    }

    /**
     * Close the settings page.
     */
    public async close(): Promise<void> {
        logger.step('Closing settings page');
        await this.page.close();
    }

    /**
     * Poll for tickets whose description contains the match text, retrying with
     * a delay between attempts.
     *
     * @param credentials Zendesk credentials.
     * @param queryText Text searched for in the tickets.
     * @param matchText Text the ticket description must contain.
     * @param maxAttempts Maximum number of polling attempts.
     * @param delayMs Delay between attempts in milliseconds.
     * @param createdAfter Only tickets created at or after this time are returned.
     *
     * @returns Ids of the matching tickets, newest first.
     */
    public async pollForTicketsBySubject(
        credentials: ZendeskCredentials,
        queryText: string,
        matchText: string,
        maxAttempts: number = ZENDESK_POLL_MAX_ATTEMPTS,
        delayMs: number = ZENDESK_POLL_DELAY_MS,
        createdAfter: Date = new Date(),
    ): Promise<number[]> {
        logger.step('Starting polling for Zendesk tickets with the report label');
        logger.info(`Will attempt ${maxAttempts} times with ${delayMs / 1000}s delay between attempts`);

        let attempt = 1;

        while (attempt <= maxAttempts) {
            try {
                logger.step(`Polling attempt ${attempt}/${maxAttempts}`);

                // eslint-disable-next-line no-await-in-loop
                const ticketIds = await findTicketIds(credentials, queryText, matchText, createdAfter);

                if (ticketIds.length > 0) {
                    logger.step(`Successfully found ${ticketIds.length} tickets on attempt ${attempt}`);

                    return ticketIds;
                }

                if (attempt < maxAttempts) {
                    logger.info(`No tickets found. Waiting ${delayMs / 1000}s before next attempt...`);
                    // eslint-disable-next-line no-await-in-loop
                    await sleep(delayMs);
                } else {
                    logger.warn(`No tickets found after ${maxAttempts} attempts`);
                }

                attempt += 1;
            } catch (error: unknown) {
                const errorMessage = error instanceof Error ? error.message : String(error);
                logger.error(`Error on attempt ${attempt}: ${errorMessage}`);

                if (attempt < maxAttempts) {
                    logger.info(`Retrying after ${delayMs / 1000}s...`);
                    // eslint-disable-next-line no-await-in-loop
                    await sleep(delayMs);
                    attempt += 1;
                } else {
                    throw new Error(`Failed to poll for tickets after ${maxAttempts} attempts: ${errorMessage}`);
                }
            }
        }

        return [];
    }

    /**
     * Fetch a ticket together with its comments.
     *
     * @param credentials Zendesk credentials.
     * @param ticketId Ticket id to fetch.
     *
     * @returns Ticket and its comments.
     */
    public async fetchZendeskTicketById(
        credentials: ZendeskCredentials,
        ticketId: number,
    ): Promise<ZendeskTicketWithComments> {
        return fetchTicketWithComments(credentials, ticketId);
    }
}
